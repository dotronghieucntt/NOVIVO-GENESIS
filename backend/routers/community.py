"""
Router: Module Cộng Đồng — Community Signal
Cào comment → AI phân tích → hàng đợi ý tưởng → Orchestrator ưu tiên.
"""
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session
from database import get_db
from core.deps import get_current_user, require_admin
from models.user import User
from services import community_service as comm_svc

router = APIRouter(prefix="/api/community", tags=["Community"])


class CommentItem(BaseModel):
    text:   str
    author: Optional[str]  = None
    likes:  Optional[int]  = 0
    count:  Optional[int]  = 1    # Số comment tương tự gộp lại


class IngestBody(BaseModel):
    universe_id: int
    episode_id:  Optional[int]  = None
    platform:    Optional[str]  = "manual"
    comments:    list[CommentItem]


# ─── Ingest + Analysis ────────────────────────────────────────────────────────

@router.post("/ingest", status_code=201)
def ingest_comments(
    body: IngestBody,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """
    Nạp batch comments vào hệ thống.
    Trạng thái ban đầu: raw — cần analyze mới thấy ý tưởng.
    """
    comments = [c.model_dump() for c in body.comments]
    result = comm_svc.ingest_comments(
        db,
        universe_id=body.universe_id,
        comments=comments,
        episode_id=body.episode_id,
        platform=body.platform or "manual",
    )
    return {"created": len(result), "signals": result}


@router.post("/universe/{universe_id}/analyze")
async def analyze_patterns(
    universe_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """
    AI phân tích tất cả raw signals của Universe:
    - Nhận diện pattern (Muốn thấy X, Hỏi về Y)
    - Tóm tắt thành ý tưởng kịch bản
    - Tính priority_score
    """
    return await comm_svc.analyze_patterns(db, universe_id)


# ─── List + Filter ────────────────────────────────────────────────────────────

@router.get("/universe/{universe_id}/stats")
def get_stats(
    universe_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """Thống kê nhanh: số tín hiệu theo status + archetype breakdown."""
    return comm_svc.get_stats(db, universe_id)


@router.get("/signals")
def get_signals(
    universe_id: Optional[int] = Query(None),
    status:      Optional[str] = Query(None),
    platform:    Optional[str] = Query(None),
    episode_id:  Optional[int] = Query(None),
    search:      Optional[str] = Query(None),
    skip:        int = Query(0, ge=0),
    limit:       int = Query(50, le=200),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """Danh sách signals, filter theo universe, status, platform, episode, search."""
    return comm_svc.list_signals(
        db, universe_id=universe_id, status=status,
        platform=platform, episode_id=episode_id,
        search=search, skip=skip, limit=limit,
    )


@router.get("/universe/{universe_id}/queue")
def get_idea_queue(
    universe_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """Trả về hàng đợi ý tưởng đã được duyệt cho Universe."""
    block = comm_svc.get_idea_queue(db, universe_id)
    signals = comm_svc.list_signals(db, universe_id=universe_id, status="queued")
    return {"universe_id": universe_id, "queue_size": len(signals), "signals": signals, "orchestrator_block": block}


# ─── Moderation ───────────────────────────────────────────────────────────────

@router.post("/signals/{signal_id}/queue")
def promote_to_queue(
    signal_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Duyệt signal vào hàng đợi ý tưởng — Orchestrator sẽ ưu tiên khi sinh kịch bản."""
    try:
        return comm_svc.promote_to_queue(db, signal_id, user.id)
    except ValueError as e:
        raise HTTPException(404, str(e))


@router.post("/signals/{signal_id}/reject")
def reject_signal(
    signal_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """Từ chối signal — không dùng vào ý tưởng."""
    try:
        return comm_svc.reject_signal(db, signal_id)
    except ValueError as e:
        raise HTTPException(404, str(e))


@router.post("/signals/{signal_id}/restore")
def restore_signal(
    signal_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """Khôi phục tín hiệu bị từ chối → analyzed."""
    try:
        return comm_svc.restore_signal(db, signal_id)
    except ValueError as e:
        raise HTTPException(404, str(e))
