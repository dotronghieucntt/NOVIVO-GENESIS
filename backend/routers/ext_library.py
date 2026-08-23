"""
KHO TƯ LIỆU THỰC TẾ — External Library Router

Endpoints:
  GET  /api/ext-library/{universe_id}/stats          — Dashboard counts + warnings
  GET  /api/ext-library/{universe_id}/items          — List items (filter by type, status)
  GET  /api/ext-library/{universe_id}/items/{id}     — Item detail
  POST /api/ext-library/{universe_id}/items          — Add item manually
  POST /api/ext-library/{universe_id}/process        — Trigger AI processing for pending items
  POST /api/ext-library/{universe_id}/crawl          — Trigger manual crawl
  GET  /api/ext-library/{universe_id}/crawl/config   — Get crawl config
  PUT  /api/ext-library/{universe_id}/crawl/config   — Update crawl config (sources + schedule)
  GET  /api/ext-library/{universe_id}/jobs           — List recent crawl jobs
  GET  /api/ext-library/{universe_id}/search         — Semantic search across external library
  DELETE /api/ext-library/{universe_id}/items/{id}   — Delete an item
"""

import asyncio
import logging
from typing import Any, Optional

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from core.deps import get_current_user, get_db
from models.ext_library import ExtCrawlJob, ExtDocType, ExtItemStatus, ExtLibraryItem
from models.user import User, UserRole
from services import ext_library_service as svc

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/ext-library", tags=["ext-library"])

def _require_manager(user: User):
    if user.role != UserRole.admin and (user.company_tier or 4) > 2:
        raise HTTPException(403, "Chỉ Manager / Admin mới được cấu hình thư viện.")


# ─── Schemas ──────────────────────────────────────────────────────────────────

class AddItemBody(BaseModel):
    doc_type: ExtDocType
    title: str = Field(..., max_length=512)
    source_url: Optional[str] = None
    raw_content: Optional[str] = None
    metadata_json: Optional[dict] = None
    tags: Optional[list[str]] = None


class CrawlConfigBody(BaseModel):
    sources: dict = Field(
        default_factory=dict,
        description=(
            "Keys: kien_thuc_nen, doi_thu, hinh_anh_ref, am_thanh, nghien_cuu, xu_huong. "
            "Values: list of query strings."
        )
    )
    schedule: dict = Field(
        default_factory=dict,
        description="Keys same as sources. Values: 'daily' | 'weekly' | 'monthly'."
    )


# ─── Endpoints ────────────────────────────────────────────────────────────────

@router.get("/{universe_id}/stats")
def get_stats(
    universe_id: int,
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    """Dashboard: tổng số tài liệu theo loại, last crawl, warnings."""
    return svc.get_library_stats(universe_id, db)


@router.get("/{universe_id}/items")
def list_items(
    universe_id: int,
    doc_type: Optional[ExtDocType] = Query(None),
    status: Optional[ExtItemStatus] = Query(None),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    """List external library items (paginated, filterable by type and status)."""
    q = db.query(ExtLibraryItem).filter(ExtLibraryItem.universe_id == universe_id)
    if doc_type:
        q = q.filter(ExtLibraryItem.doc_type == doc_type)
    if status:
        q = q.filter(ExtLibraryItem.status == status)
    total = q.count()
    items = q.order_by(ExtLibraryItem.created_at.desc()).offset(offset).limit(limit).all()
    return {
        "total": total,
        "offset": offset,
        "limit": limit,
        "items": [_item_summary(i) for i in items],
    }


@router.get("/{universe_id}/items/{item_id}")
def get_item(
    universe_id: int,
    item_id: int,
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    """Get full detail of one external library item."""
    item = (
        db.query(ExtLibraryItem)
        .filter(ExtLibraryItem.id == item_id, ExtLibraryItem.universe_id == universe_id)
        .first()
    )
    if not item:
        raise HTTPException(404, "Không tìm thấy item.")
    return _item_detail(item)


@router.post("/{universe_id}/items", status_code=201)
def add_item(
    universe_id: int,
    body: AddItemBody,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Thêm tài liệu thủ công vào kho (không qua crawl)."""
    _require_manager(user)
    item = ExtLibraryItem(
        universe_id=universe_id,
        doc_type=body.doc_type,
        title=body.title,
        source_url=body.source_url,
        raw_content=body.raw_content,
        metadata_json=body.metadata_json or {},
        tags=body.tags or [],
        crawl_source="manual",
        status=ExtItemStatus.raw,
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return _item_summary(item)


@router.delete("/{universe_id}/items/{item_id}")
def delete_item(
    universe_id: int,
    item_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Xóa item khỏi thư viện (và ChromaDB nếu đã embed)."""
    _require_manager(user)
    item = (
        db.query(ExtLibraryItem)
        .filter(ExtLibraryItem.id == item_id, ExtLibraryItem.universe_id == universe_id)
        .first()
    )
    if not item:
        raise HTTPException(404, "Không tìm thấy item.")

    # Remove from ChromaDB if embedded
    if item.chroma_id:
        try:
            col = svc._get_ext_collection()
            if col:
                col.delete(ids=[item.chroma_id])
        except Exception as exc:
            logger.warning("[ExtLibrary] ChromaDB delete failed: %s", exc)

    db.delete(item)
    db.commit()
    return {"ok": True, "deleted_id": item_id}


@router.post("/{universe_id}/process")
async def trigger_process(
    universe_id: int,
    background_tasks: BackgroundTasks,
    batch: int = Query(20, ge=1, le=100),
    user: User = Depends(get_current_user),
):
    """Trigger AI processing for all pending (raw) items in this universe."""
    _require_manager(user)

    async def _bg():
        # Own DB session — the request-scoped `db` dependency is closed once
        # this endpoint's response is sent, which races with (and can precede)
        # this task actually running. Reusing it here caused intermittent
        # "closed session" failures in the background job.
        from database import SessionLocal
        bg_db = SessionLocal()
        try:
            ok = await svc.process_pending_items(bg_db, universe_id=universe_id, batch=batch)
            svc.embed_processed_items(bg_db, universe_id=universe_id)
            logger.info("[ExtLibrary] bg process done: %d items for universe %d", ok, universe_id)
        finally:
            bg_db.close()

    background_tasks.add_task(asyncio.ensure_future, _bg())
    return {"ok": True, "message": f"AI processing started (batch={batch})"}


@router.post("/{universe_id}/crawl")
async def trigger_crawl(
    universe_id: int,
    background_tasks: BackgroundTasks,
    doc_types: Optional[list[str]] = Query(None),
    user: User = Depends(get_current_user),
):
    """Trigger manual crawl for this universe. doc_types=None → crawl all types."""
    _require_manager(user)

    async def _bg():
        # Own DB session — see note in trigger_process above.
        from database import SessionLocal
        bg_db = SessionLocal()
        try:
            await svc.crawl_for_universe(universe_id, bg_db, doc_types=doc_types)
        finally:
            bg_db.close()

    background_tasks.add_task(asyncio.ensure_future, _bg())
    return {"ok": True, "message": "Crawl started in background", "universe_id": universe_id}


@router.get("/{universe_id}/crawl/config")
def get_crawl_config(
    universe_id: int,
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    """Get crawl configuration for this universe."""
    config = svc.get_or_create_crawl_config(universe_id, db)
    return {
        "universe_id": universe_id,
        "sources": config.sources_json,
        "schedule": config.schedule_json,
        "last_crawl": config.last_crawl_json,
        "is_active": config.is_active,
    }


@router.put("/{universe_id}/crawl/config")
def update_crawl_config(
    universe_id: int,
    body: CrawlConfigBody,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Update crawl sources and schedule for this universe."""
    _require_manager(user)
    config = svc.upsert_crawl_config(universe_id, body.sources, body.schedule, db)
    return {
        "ok": True,
        "sources": config.sources_json,
        "schedule": config.schedule_json,
    }


@router.get("/{universe_id}/jobs")
def list_crawl_jobs(
    universe_id: int,
    limit: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    """List recent crawl jobs for this universe."""
    jobs = (
        db.query(ExtCrawlJob)
        .filter(ExtCrawlJob.universe_id == universe_id)
        .order_by(ExtCrawlJob.started_at.desc())
        .limit(limit)
        .all()
    )
    return {
        "jobs": [
            {
                "id": j.id,
                "doc_type": j.doc_type.value,
                "status": j.status.value,
                "source_query": j.source_query,
                "items_found": j.items_found,
                "items_saved": j.items_saved,
                "error_msg": j.error_msg,
                "started_at": j.started_at.isoformat() if j.started_at else None,
                "finished_at": j.finished_at.isoformat() if j.finished_at else None,
            }
            for j in jobs
        ]
    }


@router.get("/{universe_id}/search")
def search_library(
    universe_id: int,
    q: str = Query(..., min_length=2),
    doc_type: Optional[ExtDocType] = Query(None),
    n: int = Query(10, ge=1, le=50),
    _user: User = Depends(get_current_user),
):
    """Semantic search across external library items for this universe."""
    results = svc.query_ext_library(
        universe_id=universe_id,
        query=q,
        doc_type=doc_type,
        n=n,
    )
    return {"query": q, "results": results}


# ─── Internal helpers ──────────────────────────────────────────────────────────

def _item_summary(item: ExtLibraryItem) -> dict:
    return {
        "id": item.id,
        "universe_id": item.universe_id,
        "doc_type": item.doc_type.value,
        "status": item.status.value,
        "title": item.title,
        "source_url": item.source_url,
        "tags": item.tags,
        "relevance_score": item.relevance_score,
        "priority": item.priority,
        "crawl_source": item.crawl_source,
        "created_at": item.created_at.isoformat() if item.created_at else None,
    }


def _item_detail(item: ExtLibraryItem) -> dict:
    return {
        **_item_summary(item),
        "summary": item.summary,
        "raw_content": item.raw_content,
        "metadata_json": item.metadata_json,
        "universe_fit_json": item.universe_fit_json,
        "chroma_id": item.chroma_id,
        "crawl_job_id": item.crawl_job_id,
        "updated_at": item.updated_at.isoformat() if item.updated_at else None,
    }
