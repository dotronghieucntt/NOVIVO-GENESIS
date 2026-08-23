"""
Trail Router — /api/trail

Endpoints:
  GET  /my                         — My own trail (current user)
  GET  /actor/{user_id}            — Another actor's trail (admin)
  GET  /actor/{user_id}/stats      — Stats + override accuracy for one actor
  POST /actor/{user_id}/override-check — Check if override warning needed
  GET  /system                     — Full system trail (admin, filterable)
  POST /record                     — Manually record an event (admin / internal)
  POST /link-outcome/{event_id}    — Manually link outcome to event (admin)
  POST /auto-link                  — Trigger automatic episode outcome linking
  GET  /weekly                     — Weekly report (current week)
  GET  /stats                      — System-wide stats
"""

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session
from typing import Optional

from database import get_db
from core.deps import get_current_user, require_admin
from models.trail import ActionType, OutcomeRating, ACTION_META
from services import trail_service

router = APIRouter(prefix="/api/trail", tags=["trail"])


# ─── Request bodies ────────────────────────────────────────────────────────────

class RecordRequest(BaseModel):
    actor_id:    int
    action_type: str
    detail:      Optional[dict] = None
    summary:     Optional[str]  = None
    universe_id: Optional[int]  = None
    episode_id:  Optional[int]  = None


class LinkOutcomeRequest(BaseModel):
    outcome_data: dict
    rating:       str   # good / neutral / bad


class OverrideCheckRequest(BaseModel):
    what:     str             # what they want to override
    context:  Optional[dict] = None


# ─── My trail ─────────────────────────────────────────────────────────────────

@router.get("/my")
def my_trail(
    action_type: Optional[str] = Query(None),
    outcome:     Optional[str] = Query(None),
    limit:       int           = Query(50, ge=1, le=200),
    db:          Session       = Depends(get_db),
    user=Depends(get_current_user),
):
    """My own activity trail."""
    events = trail_service.get_actor_trail(db, user.id, limit=limit,
                                           action_type=action_type, outcome=outcome)
    return _format_events(events, db)


@router.get("/my/stats")
def my_stats(
    days: int = Query(30, ge=1, le=365),
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    """My activity stats + override accuracy."""
    return trail_service.get_actor_stats(db, user.id, days=days)


# ─── Actor-specific (admin can see all) ───────────────────────────────────────

@router.get("/actor/{actor_id}")
def actor_trail(
    actor_id:    int,
    action_type: Optional[str] = Query(None),
    outcome:     Optional[str] = Query(None),
    limit:       int           = Query(50, ge=1, le=200),
    db:          Session       = Depends(get_db),
    user=Depends(get_current_user),
):
    from models.user import UserRole
    if actor_id != user.id and user.role != UserRole.admin:
        raise HTTPException(status_code=403, detail="Admin only")
    events = trail_service.get_actor_trail(db, actor_id, limit=limit,
                                           action_type=action_type, outcome=outcome)
    return _format_events(events, db)


@router.get("/actor/{actor_id}/stats")
def actor_stats(
    actor_id: int,
    days:     int = Query(30, ge=1, le=365),
    db:       Session = Depends(get_db),
    user=Depends(get_current_user),
):
    """Actor stats + override accuracy warning. Self-access allowed; others require admin."""
    from models.user import UserRole
    if actor_id != user.id and user.role != UserRole.admin:
        raise HTTPException(status_code=403, detail="Admin only")
    return trail_service.get_actor_stats(db, actor_id, days=days)


@router.post("/actor/{actor_id}/override-check")
def override_check(
    actor_id: int,
    body: OverrideCheckRequest,
    db:   Session = Depends(get_db),
    user=Depends(get_current_user),
):
    """
    Before applying an override, check if this actor has a history
    of overrides leading to bad outcomes.
    Returns {warning: bool, message: str, accuracy_pct: float|null}.
    Self-access allowed; checking another actor requires admin.
    """
    from models.user import UserRole
    if actor_id != user.id and user.role != UserRole.admin:
        raise HTTPException(status_code=403, detail="Admin only")
    acc = trail_service.get_override_accuracy(db, actor_id)
    return acc


# ─── System trail (admin) ─────────────────────────────────────────────────────

@router.get("/system")
def system_trail(
    actor_id:    Optional[int] = Query(None),
    actor_role:  Optional[str] = Query(None),
    action_type: Optional[str] = Query(None),
    universe_id: Optional[int] = Query(None),
    episode_id:  Optional[int] = Query(None),
    outcome:     Optional[str] = Query(None),
    limit:       int           = Query(100, ge=1, le=500),
    db:          Session       = Depends(get_db),
    _=Depends(require_admin),
):
    """Full system trail with filters (admin only)."""
    events = trail_service.get_system_trail(
        db,
        actor_id    = actor_id,
        actor_role  = actor_role,
        action_type = action_type,
        universe_id = universe_id,
        episode_id  = episode_id,
        outcome     = outcome,
        limit       = limit,
    )
    return _format_events(events, db)


# ─── Recording ────────────────────────────────────────────────────────────────

@router.post("/record", status_code=201)
def manual_record(
    body: RecordRequest,
    db:   Session = Depends(get_db),
    _=Depends(require_admin),
):
    """Manually record a trail event (admin or for testing)."""
    try:
        action = ActionType(body.action_type)
    except ValueError:
        raise HTTPException(status_code=422, detail=f"Unknown action_type: {body.action_type}")

    event = trail_service.record(
        db,
        actor_id    = body.actor_id,
        action_type = action,
        detail      = body.detail or {},
        summary     = body.summary,
        universe_id = body.universe_id,
        episode_id  = body.episode_id,
    )
    if not event:
        raise HTTPException(status_code=404, detail="Actor not found")
    return {"ok": True, "event_id": event.id}


# ─── Outcome linking ──────────────────────────────────────────────────────────

@router.post("/link-outcome/{event_id}")
def link_outcome(
    event_id: int,
    body: LinkOutcomeRequest,
    db:   Session = Depends(get_db),
    _=Depends(require_admin),
):
    """Manually attach an outcome rating to a trail event."""
    try:
        rating = OutcomeRating(body.rating)
    except ValueError:
        raise HTTPException(status_code=422, detail=f"Invalid rating: {body.rating}")
    event = trail_service.link_outcome(db, event_id, body.outcome_data, rating)
    if not event:
        raise HTTPException(status_code=404, detail="Event not found")
    return {"ok": True, "event_id": event.id, "rating": event.outcome_rating}


@router.post("/auto-link")
def auto_link(db: Session = Depends(get_db), _=Depends(require_admin)):
    """Trigger automatic episode outcome linking (runs scan on pending events)."""
    count = trail_service.auto_link_episode_outcomes(db)
    return {"linked": count}


# ─── Reports ─────────────────────────────────────────────────────────────────

@router.get("/weekly")
def weekly_report(
    weeks_back: int = Query(0, ge=0, le=52),
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    """
    Weekly activity report. weeks_back=0 → this week, 1 → last week, etc.
    Admins see the whole team's breakdown; non-admins only see their own summary.
    """
    from models.user import UserRole
    only_actor_id = None if user.role == UserRole.admin else user.id
    return trail_service.weekly_report(db, weeks_back=weeks_back, only_actor_id=only_actor_id)


@router.get("/stats")
def stats(db: Session = Depends(get_db), _=Depends(get_current_user)):
    """High-level trail stats."""
    return trail_service.get_system_stats(db)


@router.get("/meta/actions")
def action_meta(_=Depends(get_current_user)):
    """Return action type metadata for frontend display."""
    return [
        {"value": k.value, **v}
        for k, v in ACTION_META.items()
    ]


# ─── Helpers ─────────────────────────────────────────────────────────────────

def _format_events(events, db=None) -> list[dict]:
    # Bulk-load actor names
    actor_cache: dict = {}
    if db and events:
        from models.user import User
        actor_ids = list({e.actor_id for e in events})
        users = db.query(User).filter(User.id.in_(actor_ids)).all()
        actor_cache = {u.id: u for u in users}

    out = []
    for e in events:
        meta = ACTION_META.get(e.action_type, {})
        u = actor_cache.get(e.actor_id)
        out.append({
            "id":               e.id,
            "actor_id":         e.actor_id,
            "actor_name":       (u.full_name or u.username) if u else f"User #{e.actor_id}",
            "actor_username":   u.username if u else None,
            "actor_role":       e.actor_role.value,
            "action_type":      e.action_type.value,
            "action_label":     meta.get("label", e.action_type.value),
            "action_emoji":     meta.get("emoji", "•"),
            "action_group":     meta.get("group", "system"),
            "summary":          e.summary,
            "action_detail":    _parse_json(e.action_detail),
            "universe_id":      e.universe_id,
            "episode_id":       e.episode_id,
            "outcome_rating":   e.outcome_rating.value,
            "outcome_data":     _parse_json(e.outcome_data),
            "outcome_linked_at": e.outcome_linked_at.isoformat() if e.outcome_linked_at else None,
            "created_at":       e.created_at.isoformat(),
        })
    return out


def _parse_json(s) -> dict:
    if not s:
        return {}
    try:
        return json.loads(s) if isinstance(s, str) else s
    except Exception:
        return {}


import json
