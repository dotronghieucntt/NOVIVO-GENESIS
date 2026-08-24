"""
NOVIVO GENESIS — Failure Library Router

Prefix: /api/failure
"""
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session
from typing import Optional

from core.deps import get_db, get_current_user, require_admin
from core.ai_errors import ai_http_error
from services import failure_service

router = APIRouter(prefix="/api/failure", tags=["failure"])


class EntryCreate(BaseModel):
    failure_type:   str
    title:          str
    what_happened:  str
    root_cause:     Optional[str] = None
    lesson:         str
    never_again:    Optional[str] = None
    retention_rate: Optional[float] = None
    view_count:     Optional[int] = None
    share_count:    Optional[int] = None
    genre:          Optional[str] = None
    platform:       Optional[str] = None
    episode_id:     Optional[int] = None
    universe_id:    Optional[int] = None
    is_active:      bool = True


class EntryUpdate(BaseModel):
    failure_type:   Optional[str] = None
    title:          Optional[str] = None
    what_happened:  Optional[str] = None
    root_cause:     Optional[str] = None
    lesson:         Optional[str] = None
    never_again:    Optional[str] = None
    retention_rate: Optional[float] = None
    view_count:     Optional[int] = None
    share_count:    Optional[int] = None
    genre:          Optional[str] = None
    platform:       Optional[str] = None
    is_active:      Optional[bool] = None


class ParseRequest(BaseModel):
    description:          str
    universe_id:          Optional[int] = None
    follow_up_context:    Optional[str] = None   # previous description for multi-turn clarification


class ConfirmRequest(BaseModel):
    draft:        dict
    universe_id:  Optional[int] = None


@router.get("/entries")
def list_entries(
    universe_id: Optional[int] = None,
    failure_type: Optional[str] = None,
    db: Session = Depends(get_db),
    _=Depends(get_current_user),
):
    from models.universe import FailureEntry
    q = db.query(FailureEntry).filter(FailureEntry.is_active == True)
    if universe_id is not None:
        from sqlalchemy import or_
        q = q.filter(or_(FailureEntry.universe_id == universe_id,
                         FailureEntry.universe_id == None))
    if failure_type:
        q = q.filter(FailureEntry.failure_type == failure_type)
    entries = q.order_by(FailureEntry.created_at.desc()).all()
    return [
        {
            "id":             e.id,
            "failure_type":   e.failure_type.value,
            "title":          e.title,
            "what_happened":  e.what_happened,
            "root_cause":     e.root_cause,
            "lesson":         e.lesson,
            "never_again":    e.never_again,
            "retention_rate": e.retention_rate,
            "view_count":     e.view_count,
            "share_count":    e.share_count,
            "genre":          e.genre,
            "platform":       e.platform,
            "episode_id":     e.episode_id,
            "universe_id":    e.universe_id,
            "is_active":      e.is_active,
            "created_at":     e.created_at.isoformat() if e.created_at else None,
        }
        for e in entries
    ]


@router.get("/entries/{entry_id}")
def get_entry(entry_id: int, db: Session = Depends(get_db), _=Depends(get_current_user)):
    from models.universe import FailureEntry
    e = db.query(FailureEntry).filter(FailureEntry.id == entry_id).first()
    if not e:
        raise HTTPException(status_code=404, detail="Entry not found")
    return {
        "id":             e.id,
        "failure_type":   e.failure_type.value,
        "title":          e.title,
        "what_happened":  e.what_happened,
        "root_cause":     e.root_cause,
        "lesson":         e.lesson,
        "never_again":    e.never_again,
        "retention_rate": e.retention_rate,
        "view_count":     e.view_count,
        "share_count":    e.share_count,
        "genre":          e.genre,
        "platform":       e.platform,
        "episode_id":     e.episode_id,
        "universe_id":    e.universe_id,
        "is_active":      e.is_active,
        "created_at":     e.created_at.isoformat() if e.created_at else None,
    }


@router.post("/entries", status_code=201)
def create_entry(body: EntryCreate, db: Session = Depends(get_db), _=Depends(require_admin)):
    entry = failure_service.create_entry(db, body.model_dump())
    return {"ok": True, "id": entry.id}


@router.patch("/entries/{entry_id}")
def update_entry(entry_id: int, body: EntryUpdate, db: Session = Depends(get_db), _=Depends(require_admin)):
    entry = failure_service.update_entry(db, entry_id, body.model_dump(exclude_none=True))
    if not entry:
        raise HTTPException(status_code=404, detail="Entry not found")
    return {"ok": True}


@router.delete("/entries/{entry_id}", status_code=204)
def delete_entry(entry_id: int, db: Session = Depends(get_db), _=Depends(require_admin)):
    if not failure_service.delete_entry(db, entry_id):
        raise HTTPException(status_code=404, detail="Entry not found")


@router.post("/chatbot/parse")
async def chatbot_parse(body: ParseRequest, _=Depends(require_admin)):
    try:
        return await failure_service.parse_failure_report(
            body.description,
            body.universe_id,
            body.follow_up_context,
        )
    except Exception as e:
        raise ai_http_error(e, "phân tích báo cáo thất bại")


@router.post("/chatbot/confirm", status_code=201)
def chatbot_confirm(body: ConfirmRequest, db: Session = Depends(get_db), _=Depends(require_admin)):
    data = body.draft.copy()
    if body.universe_id:
        data["universe_id"] = body.universe_id
    entry = failure_service.create_entry(db, data)
    return {"ok": True, "id": entry.id}


@router.post("/reindex")
def reindex(db: Session = Depends(get_db), _=Depends(require_admin)):
    count = failure_service.reindex_all(db)
    return {"ok": True, "indexed": count}


@router.get("/query")
def query_failures_rag(
    hint: str,
    universe_id: Optional[int] = None,
    genre: Optional[str] = None,
    top_k: int = 5,
    db: Session = Depends(get_db),
    _=Depends(get_current_user),
):
    """
    Semantic (RAG) search trong Failure Library.
    Dùng để tìm các thất bại tương tự trước khi sinh kịch bản mới.
    """
    entries = failure_service.query_failures(db, hint, universe_id, genre, top_k)
    return [
        {
            "id":           e.id,
            "failure_type": e.failure_type.value,
            "title":        e.title,
            "what_happened": e.what_happened,
            "lesson":       e.lesson,
            "never_again":  e.never_again,
            "retention_rate": e.retention_rate,
        }
        for e in entries
    ]


@router.get("/stats")
def stats(db: Session = Depends(get_db), _=Depends(get_current_user)):
    return failure_service.get_stats(db)
