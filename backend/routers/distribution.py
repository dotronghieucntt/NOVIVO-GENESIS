"""
Router: Module Phân Phối — Distribution Scheduler
Quản lý lịch đăng video lên platform, AI sinh caption + hashtag.
"""
from datetime import datetime
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session
from database import get_db
from core.http_errors import from_value_error
from core.deps import get_current_user, require_admin
from models.user import User
from services import distribution_service as dist_svc

router = APIRouter(prefix="/api/distribution", tags=["Distribution"])


class ScheduleCreate(BaseModel):
    episode_id:        int
    platform:          str
    scheduled_at:      datetime
    title:             Optional[str]  = None
    caption:           Optional[str]  = None
    hashtags:          Optional[list] = None
    thumbnail_variant: Optional[str]  = None
    notes:             Optional[str]  = None


class MarkPostedBody(BaseModel):
    post_url: Optional[str] = None


class ScheduleUpdate(BaseModel):
    title:             Optional[str]      = None
    caption:           Optional[str]      = None
    hashtags:          Optional[list]     = None
    scheduled_at:      Optional[datetime] = None
    notes:             Optional[str]      = None
    thumbnail_variant: Optional[str]      = None


# ─── CRUD ──────────────────────────────────────────────────────────────────────

@router.post("/schedules", status_code=201)
def create_schedule(
    body: ScheduleCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Tạo lịch phân phối cho một Episode."""
    try:
        return dist_svc.create_schedule(
            db,
            episode_id=body.episode_id,
            platform=body.platform,
            scheduled_at=body.scheduled_at,
            title=body.title,
            caption=body.caption,
            hashtags=body.hashtags,
            thumbnail_variant=body.thumbnail_variant,
            notes=body.notes,
            user_id=user.id,
        )
    except ValueError as e:
        # 404 chỉ đúng khi bản ghi không tồn tại; giá trị sai phải là 422.
        raise from_value_error(e)


@router.get("/schedules")
def list_schedules(
    episode_id:  Optional[int] = Query(None),
    universe_id: Optional[int] = Query(None),
    platform:    Optional[str] = Query(None),
    status:      Optional[str] = Query(None),
    skip:        int = Query(0, ge=0),
    limit:       int = Query(50, le=200),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """Danh sách lịch phân phối."""
    return dist_svc.list_schedules(
        db, episode_id=episode_id, universe_id=universe_id,
        platform=platform, status=status, skip=skip, limit=limit,
    )


@router.post("/schedules/{schedule_id}/posted")
def mark_posted(
    schedule_id: int,
    body: MarkPostedBody,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """Đánh dấu lịch đã đăng thành công."""
    try:
        return dist_svc.mark_posted(db, schedule_id, body.post_url)
    except ValueError as e:
        raise HTTPException(400, str(e))


@router.post("/schedules/{schedule_id}/failed")
def mark_failed(
    schedule_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    try:
        return dist_svc.mark_failed(db, schedule_id)
    except ValueError as e:
        raise HTTPException(400, str(e))


@router.post("/schedules/{schedule_id}/cancel")
def cancel_schedule(
    schedule_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    try:
        return dist_svc.cancel_schedule(db, schedule_id)
    except ValueError as e:
        raise HTTPException(400, str(e))


@router.patch("/schedules/{schedule_id}")
def update_schedule(
    schedule_id: int,
    body: ScheduleUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """Cập nhật lịch đăng (tiêu đề, caption, hashtag, giờ đăng, ghi chú)."""
    try:
        return dist_svc.update_schedule(
            db, schedule_id,
            title=body.title,
            caption=body.caption,
            hashtags=body.hashtags,
            scheduled_at=body.scheduled_at,
            notes=body.notes,
            thumbnail_variant=body.thumbnail_variant,
        )
    except ValueError as e:
        raise HTTPException(400, str(e))


@router.post("/schedules/{schedule_id}/retry")
def retry_schedule(
    schedule_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """Thử lại lịch đã thất bại hoặc đã huỷ."""
    try:
        return dist_svc.retry_schedule(db, schedule_id)
    except ValueError as e:
        raise HTTPException(400, str(e))


# ─── AI Generation ─────────────────────────────────────────────────────────────

@router.post("/episodes/{episode_id}/generate-plan")
async def generate_plan(
    episode_id:  int,
    universe_id: int = Query(..., description="Universe ID của tập này"),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """
    AI sinh kế hoạch phân phối đầy đủ: caption + hashtag + giờ đăng cho mỗi platform.
    Dựa trên PlatformRule (Module 8) + Thumbnail variants.
    """
    try:
        return await dist_svc.generate_distribution_plan(db, episode_id, universe_id)
    except ValueError as e:
        # 404 chỉ đúng khi bản ghi không tồn tại; giá trị sai phải là 422.
        raise from_value_error(e)


@router.get("/optimal-times/{platform}")
def optimal_times(
    platform: str,
    _: User = Depends(get_current_user),
):
    """Giờ vàng đăng bài theo platform."""
    raw = dist_svc.get_optimal_times(platform)
    # Normalize to {best_times: [...], peak_days: [...]} for frontend
    best_times = [item["time"] if isinstance(item, dict) else item for item in raw]
    peak_days = {
        "youtube_shorts": ["Thứ 3", "Thứ 4", "Thứ 6"],
        "facebook_reels":  ["Thứ 3", "Thứ 4", "Thứ 6"],
        "tiktok":          ["Thứ 2", "Thứ 5", "Thứ 6"],
        "instagram":       ["Thứ 2", "Thứ 3", "Thứ 4"],
    }.get(platform, [])
    return {"platform": platform, "best_times": best_times, "peak_days": peak_days}
