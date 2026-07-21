"""
NOVIVO GENESIS — Canvas Intelligence Router

Prefix: /api/canvas
"""
from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks
from pydantic import BaseModel
from sqlalchemy.orm import Session
from typing import Optional
from datetime import datetime

from core.deps import get_db, get_current_user, require_admin
from services import canvas_service
from models.universe import PieceSource, PieceColor, CommentSentiment

router = APIRouter(prefix="/api/canvas", tags=["canvas"])


class AddPieceRequest(BaseModel):
    universe_id:   int
    dimension_key: str
    value_delta:   float
    reason:        str
    source:        str = "founder_note"
    color:         str = "neutral"
    episode_id:    Optional[int] = None


class StaffConfirmRequest(BaseModel):
    episode_id:          int
    posted_on_time:      Optional[bool]   = None
    actual_post_time:    Optional[str]    = None     # ISO datetime string
    thumbnail_chosen:    Optional[str]    = None
    thumbnail_notes:     Optional[str]    = None
    view_2h:             Optional[int]    = None
    view_target_2h:      Optional[int]    = None
    view_velocity:       Optional[str]    = None     # "above" / "below" / "on_track"
    comment_sentiment:   Optional[str]    = None
    comment_notes:       Optional[str]    = None
    questions_about:     Optional[str]    = None
    issues_encountered:  Optional[str]    = None
    what_worked:         Optional[str]    = None


@router.get("/state/{universe_id}")
def get_canvas_state(universe_id: int, db: Session = Depends(get_db), _=Depends(get_current_user)):
    """Full canvas state for a universe — dimensions, gaps, recent pieces."""
    return canvas_service.get_canvas_state(db, universe_id)


@router.get("/gaps/{universe_id}")
def get_gaps(universe_id: int, db: Session = Depends(get_db), _=Depends(get_current_user)):
    """Gap analysis — which dimensions are most needed, sorted by priority."""
    return canvas_service.get_gap_analysis(db, universe_id)


@router.get("/stats")
def global_stats(db: Session = Depends(get_db), _=Depends(get_current_user)):
    """Global canvas stats across all universes."""
    return canvas_service.get_global_stats(db)


@router.post("/pieces")
def add_piece(body: AddPieceRequest, db: Session = Depends(get_db), _=Depends(require_admin)):
    """Manually add a canvas piece (e.g. Founder note)."""
    try:
        source = PieceSource(body.source)
        color  = PieceColor(body.color)
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e))

    piece = canvas_service.add_piece(
        db,
        universe_id   = body.universe_id,
        source        = source,
        dimension_key = body.dimension_key,
        value_delta   = body.value_delta,
        reason        = body.reason,
        color         = color,
        episode_id    = body.episode_id,
    )
    return {"ok": True, "piece_id": piece.id}


@router.post("/confirm", status_code=201)
def staff_confirm(
    body: StaffConfirmRequest,
    db: Session = Depends(get_db),
    _=Depends(get_current_user),
):
    """
    Staff submits post-publication confirmation.
    Auto-generates canvas pieces from each data point.
    Also schedules Active Learning Loop check-ins (T+24h, T+7d) if not already done.
    """
    data = body.model_dump(exclude_none=True)
    # Parse actual_post_time if provided
    if "actual_post_time" in data and isinstance(data["actual_post_time"], str):
        try:
            data["actual_post_time"] = datetime.fromisoformat(data["actual_post_time"])
        except ValueError:
            data.pop("actual_post_time", None)

    conf = canvas_service.submit_staff_confirmation(
        db,
        episode_id      = body.episode_id,
        data            = data,
    )

    # Schedule Active Learning Loop check-ins (non-blocking)
    try:
        from services import learning_service
        learning_service.schedule_checkins(db, body.episode_id)
    except Exception:
        pass  # Don't block confirmation if scheduling fails

    # Record Activity Trail
    try:
        from services import trail_service
        from models.trail import ActionType
        # Need confirmed_by from the current user context — captured via _ (current_user)
        trail_service.record(
            db,
            actor_id    = _.id,
            action_type = ActionType.staff_confirm,
            detail      = {
                "episode_id":       body.episode_id,
                "thumbnail_chosen": data.get("thumbnail_chosen"),
                "view_2h":          data.get("view_2h"),
                "view_target_2h":   data.get("view_target_2h"),
                "comment_sentiment": data.get("comment_sentiment"),
            },
            summary     = f"✅ Xác nhận đăng tập #{body.episode_id}",
            episode_id  = body.episode_id,
        )
    except Exception:
        pass  # Trail recording must never block the main flow

    return {"ok": True, "confirmation_id": conf.id}


@router.get("/confirm/{episode_id}")
def get_confirmation(episode_id: int, db: Session = Depends(get_db), _=Depends(get_current_user)):
    """Get existing staff confirmation for an episode."""
    from models.universe import StaffConfirmation
    conf = db.query(StaffConfirmation).filter(StaffConfirmation.episode_id == episode_id).first()
    if not conf:
        raise HTTPException(status_code=404, detail="No confirmation found")
    return conf


@router.post("/daily-pulse")
def daily_pulse(db: Session = Depends(get_db), _=Depends(require_admin)):
    """Trigger daily time-passage pulse for all active universes."""
    count = canvas_service.record_daily_pulse(db)
    return {"ok": True, "universes_processed": count}
