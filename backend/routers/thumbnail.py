"""
Router: Module Thumbnail & Tiêu Đề — Click Trigger
AI sinh A/B thumbnail concept + tiêu đề tâm lý cho mỗi Episode.
"""
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session
from database import get_db
from core.http_errors import from_value_error
from core.deps import get_current_user
from models.user import User
from services import thumbnail_service as thumb_svc

router = APIRouter(prefix="/api/thumbnail", tags=["Thumbnail"])


class UpdateCTRBody(BaseModel):
    variant: str     # "A" or "B"
    ctr:     float   # percentage 0-100 (e.g. 5.2 = 5.2%) — matches frontend display/input


# ─── Generate ─────────────────────────────────────────────────────────────────

@router.post("/episodes/{episode_id}/generate")
async def generate_variants(
    episode_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """
    AI sinh 2 phương án A/B thumbnail concept + tiêu đề cho Episode.
    Sử dụng 5 trigger tâm lý: curiosity, fear, transform, social, identity.
    Xoá variants cũ trước khi sinh mới.
    """
    try:
        return await thumb_svc.generate_variants(db, episode_id)
    except ValueError as e:
        # 404 chỉ đúng khi bản ghi không tồn tại; giá trị sai phải là 422.
        raise from_value_error(e)


@router.get("/episodes/{episode_id}")
def get_variants(
    episode_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """Trả về danh sách thumbnail variants của Episode."""
    return thumb_svc.get_variants(db, episode_id)


@router.post("/episodes/{episode_id}/select/{variant}")
def select_variant(
    episode_id: int,
    variant: str,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """Chọn variant A hoặc B để dùng cho bài đăng."""
    try:
        return thumb_svc.select_variant(db, episode_id, variant)
    except ValueError as e:
        # 404 chỉ đúng khi bản ghi không tồn tại; giá trị sai phải là 422.
        raise from_value_error(e)


@router.post("/episodes/{episode_id}/auto-select")
def auto_select_winner(
    episode_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """Tự động chọn variant thắng cuộc dựa trên CTR."""
    try:
        return thumb_svc.auto_select_winner(db, episode_id)
    except ValueError as e:
        # 404 chỉ đúng khi bản ghi không tồn tại; giá trị sai phải là 422.
        raise from_value_error(e)


@router.patch("/episodes/{episode_id}/ctr")
def update_ctr(
    episode_id: int,
    body: UpdateCTRBody,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """Cập nhật CTR thực tế sau khi đăng bài — feedback loop CTR."""
    try:
        return thumb_svc.update_ctr(db, episode_id, body.variant, body.ctr)
    except ValueError as e:
        # 404 chỉ đúng khi bản ghi không tồn tại; giá trị sai phải là 422.
        raise from_value_error(e)


@router.get("/list")
def list_all(
    universe_id: Optional[int] = Query(None),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """Danh sách tất cả thumbnail variants (có thể filter theo Universe)."""
    return thumb_svc.list_all(db, universe_id=universe_id)
