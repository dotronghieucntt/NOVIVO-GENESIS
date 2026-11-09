"""
Link Tracker Router — dán link video/article, AI tự phân tích rút bài học.
Prefix: /api/link-tracker
"""
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session

from core.deps import get_current_user, require_admin
from database import get_db
from core.http_errors import from_value_error
from core.ai_errors import ai_http_error
from models.user import User
from services import link_tracker_service as svc

router = APIRouter(prefix="/api/link-tracker", tags=["link-tracker"])


class LinkCreate(BaseModel):
    url: str
    universe_id: Optional[int] = None
    kind: str = "competitor"  # own / competitor / script


class LinkUpdate(BaseModel):
    status: Optional[str] = None      # active / paused / archived
    kind: Optional[str] = None
    universe_id: Optional[int] = None


@router.post("")
async def create_link(
    body: LinkCreate,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    if not body.url or not body.url.strip().startswith(("http://", "https://")):
        raise HTTPException(400, "URL không hợp lệ")
    # bao-mat-20261104: chặn SSRF — chỉ nhận URL trỏ tới địa chỉ public.
    import asyncio
    from services.comment_fetcher_service import _is_public_url
    if not await asyncio.to_thread(_is_public_url, body.url.strip()):
        raise HTTPException(400, "URL phải trỏ tới địa chỉ public (không nhận localhost / mạng nội bộ)")
    if body.kind not in ("own", "competitor", "script"):
        raise HTTPException(400, "kind phải là own / competitor / script")
    try:
        return await svc.create_link(db, body.url.strip(), body.universe_id, body.kind)
    except Exception as e:
        raise ai_http_error(e, "tạo + phân tích link")


@router.get("")
def list_links(
    universe_id: Optional[int] = Query(None),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    return svc.list_links(db, universe_id)


@router.get("/{link_id}")
def get_link(
    link_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    out = svc.get_link(db, link_id)
    if not out:
        raise HTTPException(404, "Link not found")
    return out


@router.patch("/{link_id}")
def update_link(
    link_id: int,
    body: LinkUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    if body.status and body.status not in ("active", "paused", "archived"):
        raise HTTPException(400, "status phải là active / paused / archived")
    if body.kind and body.kind not in ("own", "competitor", "script"):
        raise HTTPException(400, "kind phải là own / competitor / script")
    try:
        return svc.update_link(db, link_id, body.model_dump(exclude_none=True))
    except ValueError as e:
        # 404 chỉ đúng khi bản ghi không tồn tại; giá trị sai phải là 422.
        raise from_value_error(e)


@router.delete("/{link_id}")
def delete_link(
    link_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    if not svc.delete_link(db, link_id):
        raise HTTPException(404, "Link not found")
    return {"status": "deleted"}


@router.post("/{link_id}/reanalyze")
async def reanalyze(
    link_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    try:
        return await svc.reanalyze(db, link_id)
    except ValueError as e:
        # 404 chỉ đúng khi bản ghi không tồn tại; giá trị sai phải là 422.
        raise from_value_error(e)
    except Exception as e:
        raise ai_http_error(e, "phân tích lại link")


@router.post("/run-cycle")
async def run_cycle(
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    """Admin: chạy ngay chu kỳ phân tích tất cả link active (test scheduler)."""
    return await svc.run_daily_cycle(db)
