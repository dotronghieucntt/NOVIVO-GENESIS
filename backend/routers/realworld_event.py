"""
Module 17 — Real World Events Router

Endpoints:
  GET  /api/events/active              — Active / detected events (all or by universe)
  GET  /api/events/list                — Paginated list with filters
  GET  /api/events/upcoming            — Recurring events in next N days
  GET  /api/events/catalog             — Full recurring event catalog
  POST /api/events/scan                — Trigger web scan (admin)
  POST /api/events/create              — Manually log an event (founder/admin)
  POST /api/events/{id}/approve        — Approve Level 2 event
  POST /api/events/{id}/reject         — Reject any event
  GET  /api/events/universe/{id}       — Events matched to a specific universe
"""

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from pydantic import BaseModel, Field
from typing import Optional

from database import get_db
from core.deps import get_current_user, require_admin
from services import realworld_event_service as ev_svc

router = APIRouter(prefix="/api/events", tags=["Real World Events"])


# ─── Request schemas ─────────────────────────────────────────────────────────

class CreateEventRequest(BaseModel):
    title:             str   = Field(..., min_length=3, max_length=400)
    summary:           str   = Field("", max_length=2000)
    event_type:        str   = Field("social_trend")
    social_emotion:    str   = Field("", max_length=300)
    time_window_hours: int   = Field(48, ge=1, le=8760)
    source_url:        Optional[str] = None
    is_political:      bool  = False
    is_sensitive:      bool  = False


# ─── Endpoints ────────────────────────────────────────────────────────────────

@router.get("/active")
def get_active_events(
    universe_id: Optional[int] = Query(None),
    db: Session = Depends(get_db),
    _user = Depends(get_current_user),
):
    """Return active (non-expired, non-rejected) events. Optionally filter by universe."""
    return ev_svc.get_active_events(db, universe_id=universe_id)


@router.get("/list")
def list_events(
    skip:        int            = Query(0, ge=0),
    limit:       int            = Query(50, ge=1, le=200),
    event_type:  Optional[str]  = Query(None),
    status:      Optional[str]  = Query(None),
    db:          Session        = Depends(get_db),
    _user                       = Depends(get_current_user),
):
    """Paginated event list with optional type/status filters."""
    return ev_svc.get_events_list(db, skip=skip, limit=limit,
                                  event_type=event_type, status=status)


@router.get("/upcoming")
def get_upcoming_events(
    days_ahead: int = Query(90, ge=1, le=365),
    _user = Depends(get_current_user),
):
    """Return recurring events happening in the next N days."""
    return ev_svc.get_upcoming_recurring(days_ahead=days_ahead)


@router.get("/catalog")
def get_catalog(_user = Depends(get_current_user)):
    """Return the full recurring event catalog (static — no DB)."""
    return {
        key: {
            **val,
            "key": key,
        }
        for key, val in ev_svc.RECURRING_EVENTS.items()
    }


@router.post("/scan")
async def trigger_scan(
    db: Session = Depends(get_db),
    current_user = Depends(require_admin),
):
    """Admin-only: trigger a web search scan to detect trending events."""
    results = await ev_svc.scan_trending_events(db, user_id=current_user.id)
    return {"scanned": len(results), "events": results}


@router.post("/create")
def create_event(
    body: CreateEventRequest,
    db: Session = Depends(get_db),
    current_user = Depends(get_current_user),
):
    """Manually log a real world event (founder or admin)."""
    return ev_svc.create_event(
        db,
        title=body.title,
        summary=body.summary,
        event_type=body.event_type,
        social_emotion=body.social_emotion,
        time_window_hours=body.time_window_hours,
        source_url=body.source_url,
        is_political=body.is_political,
        is_sensitive=body.is_sensitive,
        user_id=current_user.id,
    )


@router.post("/{event_id}/approve")
def approve_event(
    event_id: int,
    db: Session = Depends(get_db),
    current_user = Depends(get_current_user),
):
    """Founder approves a Level 2 (needs_review) event for integration."""
    try:
        result = ev_svc.approve_event(db, event_id)
    except ValueError as e:
        raise HTTPException(400, str(e))
    if not result:
        raise HTTPException(status_code=404, detail="Event not found")
    try:
        from services import trail_service
        from models.trail import ActionType
        trail_service.record(
            db=db, actor_id=current_user.id, action_type=ActionType.event_approved,
            detail={"event_id": event_id, "title": result.get("title", "")},
            summary=f"✅ {current_user.full_name or current_user.username} — Duyệt sự kiện: {result.get('title', event_id)}",
        )
    except Exception:
        pass
    return result


@router.post("/{event_id}/reject")
def reject_event(
    event_id: int,
    db: Session = Depends(get_db),
    current_user = Depends(get_current_user),
):
    """Founder rejects an event — will no longer appear in radar."""
    try:
        result = ev_svc.reject_event(db, event_id)
    except ValueError as e:
        raise HTTPException(400, str(e))
    if not result:
        raise HTTPException(status_code=404, detail="Event not found")
    try:
        from services import trail_service
        from models.trail import ActionType
        trail_service.record(
            db=db, actor_id=current_user.id, action_type=ActionType.event_rejected,
            detail={"event_id": event_id, "title": result.get("title", "")},
            summary=f"❌ {current_user.full_name or current_user.username} — Từ chối sự kiện: {result.get('title', event_id)}",
        )
    except Exception:
        pass
    return result


@router.get("/universe/{universe_id}")
def get_events_for_universe(
    universe_id: int,
    db: Session = Depends(get_db),
    _user = Depends(get_current_user),
):
    """Return active events matched to a specific universe + upcoming recurring."""
    active   = ev_svc.get_active_events(db, universe_id=universe_id)
    upcoming = ev_svc.get_upcoming_recurring(days_ahead=60)
    return {
        "universe_id":       universe_id,
        "active_events":     active,
        "upcoming_recurring": upcoming,
    }


# ─── Trend Hijacking: Tự Động Sinh Kịch Bản Từ Sự Kiện ───────────────────────

class GenerateScriptBody(BaseModel):
    universe_id:    int
    episode_count:  Optional[int] = 1    # Số tập muốn sinh
    urgency_hours:  Optional[int] = 2    # Deadline sinh kịch bản (tính theo giờ)


@router.post("/{event_id}/generate-script", status_code=202)
async def generate_script_from_event(
    event_id: int,
    body: GenerateScriptBody,
    db: Session = Depends(get_db),
    current_user = Depends(get_current_user),
):
    """
    Trend Hijacking: Sinh kịch bản đặc biệt từ sự kiện đang viral.

    Flow:
      1. Lấy thông tin event đã approve
      2. Ghép với Universe context (arc, society, lore)
      3. Orchestrator sinh kịch bản lồng ghép tự nhiên
      4. Trả về Episode ID + script draft để review

    Chỉ hoạt động với event status = approved.
    """
    from models.realworld_event import RealWorldEvent, EventStatus
    from models.universe import Universe
    from services import orchestrator_service as orch_svc

    # Lấy event
    event = db.query(RealWorldEvent).filter(RealWorldEvent.id == event_id).first()
    if not event:
        raise HTTPException(404, "Event not found")

    from models.realworld_event import ResponseLevel, EventStatus as _ES
    # Level 1 (natural_integrate) → no approval needed, any active status works
    # Level 2 (needs_review) → must be approved by Founder first
    # Level 3 (high_risk) → never auto-generate
    if event.response_level == ResponseLevel.high_risk:
        raise HTTPException(422, "Sự kiện rủi ro cao (Level 3) — hệ thống không tự sinh kịch bản. Founder tự quyết định.")
    if event.response_level == ResponseLevel.needs_review and event.status != _ES.approved:
        raise HTTPException(422, f"Sự kiện Level 2 cần Founder phê duyệt trước. Trạng thái hiện tại: {event.status.value}")
    if event.status in (_ES.rejected, _ES.expired):
        raise HTTPException(422, f"Sự kiện đã bị từ chối hoặc hết hạn. Trạng thái: {event.status.value}")

    # Lấy universe
    universe = db.query(Universe).filter(Universe.id == body.universe_id).first()
    if not universe:
        raise HTTPException(404, f"Universe {body.universe_id} not found")

    # Build event context block
    event_context = (
        f"SỰ KIỆN ĐANG VIRAL — LỒNG GHÉP TỰ NHIÊN:\n"
        f"  Tên: {event.title}\n"
        f"  Loại: {event.event_type.value if event.event_type else 'trending'}\n"
        f"  Cảm xúc xã hội: {event.social_emotion or ''}\n"
        f"  Mô tả: {event.summary or ''}\n\n"
        f"YÊU CẦU ĐẶC BIỆT:\n"
        f"  - Lồng ghép năng lượng/cảm xúc của sự kiện này vào tập, KHÔNG nhắc tên trực tiếp\n"
        f"  - Đây là bản đặc biệt — cần ăn theo window tâm lý {body.urgency_hours}h tới\n"
        f"  - Ưu tiên hook mạnh về chủ đề đang viral ngoài đời thực"
    )

    # Trigger Orchestrator với event context inject
    try:
        result = await orch_svc.run_orchestrator(
            db=db,
            universe_id=universe.id,
            extra_instructions=event_context,
        )
    except Exception as e:
        return {
            "universe_id":  universe.id,
            "event_id":     event_id,
            "status":       "failed",
            "message":      f"Orchestrator gặp lỗi: {e}. Chạy lại từ Production page.",
        }

    # Đánh dấu event đã dùng
    try:
        ev_svc.mark_integrated(db, event_id)
    except Exception:
        pass

    return {
        "episode_id":  result.id if hasattr(result, 'id') else None,
        "universe_id": universe.id,
        "event_id":    event_id,
        "status":      result.status.value if hasattr(result, 'status') else "scripted",
        "message":     f"Kịch bản đặc biệt đã sinh từ sự kiện '{event.title}'",
    }
