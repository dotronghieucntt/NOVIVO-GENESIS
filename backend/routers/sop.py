"""
SOP Router — /api/sop

NGƯỜI GIAO VIỆC: Tạo, quản lý, giao quy trình làm việc chuẩn.

Endpoints:
  GET  /                          — List SOPs (admin sees all, staff sees active)
  POST /                          — Create SOP (admin)
  GET  /{id}                      — Get SOP detail
  PUT  /{id}                      — Update SOP (admin)
  DELETE /{id}                    — Delete SOP (admin)
  POST /{id}/assign               — Assign SOP to one or more staff (admin)
  GET  /assignments/me            — My assignments
  POST /assignments/{id}/start    — Mark as in_progress
  POST /assignments/{id}/complete — Mark as completed → auto observation
  GET  /assignments               — All assignments (admin)
  GET  /stats                     — SOP health stats (admin)
"""

import json
from datetime import datetime, timezone, timedelta
from typing import Optional, List

from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks
from pydantic import BaseModel
from sqlalchemy.orm import Session, joinedload

from database import get_db
from core.deps import get_current_user, require_admin
from models.user import User, UserRole
from models.sop import SOP, SOPAssignment, SOPCategory, SOPAssignmentStatus
from utils.json_helpers import safe_json_loads

router = APIRouter(prefix="/api/sop", tags=["sop"])


# ─── Schemas ──────────────────────────────────────────────────────────────────

class SOPStep(BaseModel):
    step_num:         int
    what:             str
    how:              str
    standard:         str
    duration_minutes: int = 5
    tips:             Optional[str] = None


class SOPCreate(BaseModel):
    title:        str
    description:  Optional[str] = None
    category:     str = "other"
    version:      str = "1.0"
    steps:        List[SOPStep] = []
    skill_domain: Optional[str] = None
    universe_id:  Optional[int] = None


class SOPUpdate(BaseModel):
    title:        Optional[str] = None
    description:  Optional[str] = None
    category:     Optional[str] = None
    version:      Optional[str] = None
    steps:        Optional[List[SOPStep]] = None
    skill_domain: Optional[str] = None
    is_active:    Optional[bool] = None


class AssignRequest(BaseModel):
    user_ids:   List[int]
    due_hours:  Optional[int] = 48   # hours from now
    episode_id: Optional[int] = None


class CompleteRequest(BaseModel):
    self_rating: Optional[int] = None   # 1-5
    notes:       Optional[str] = None


# ─── Helpers ──────────────────────────────────────────────────────────────────

def _sop_out(s: SOP, include_steps: bool = True) -> dict:
    steps = safe_json_loads(s.steps, []) if include_steps else []
    return {
        "id":           s.id,
        "title":        s.title,
        "description":  s.description,
        "category":     s.category.value if s.category else "other",
        "version":      s.version,
        "skill_domain": s.skill_domain,
        "universe_id":  s.universe_id,
        "is_active":    s.is_active,
        "step_count":   len(steps),
        "steps":        steps,
        "created_at":   s.created_at.isoformat() if s.created_at else None,
        "updated_at":   s.updated_at.isoformat() if s.updated_at else None,
    }


def _assign_out(a: SOPAssignment) -> dict:
    sop = a.sop
    return {
        "id":           a.id,
        "sop_id":       a.sop_id,
        "sop_title":    sop.title if sop else None,
        "sop_category": sop.category.value if sop and sop.category else None,
        "sop_steps":    safe_json_loads(sop.steps, []) if sop else [],
        "skill_domain": sop.skill_domain if sop else None,
        "assigned_to":  a.assigned_to,
        "episode_id":   a.episode_id,
        "status":       a.status.value,
        "assigned_at":  a.assigned_at.isoformat() if a.assigned_at else None,
        "due_at":       a.due_at.isoformat() if a.due_at else None,
        "started_at":   a.started_at.isoformat() if a.started_at else None,
        "completed_at": a.completed_at.isoformat() if a.completed_at else None,
        "self_rating":  a.self_rating,
        "notes":        a.notes,
    }


# ─── SOP CRUD ─────────────────────────────────────────────────────────────────

@router.get("/")
def list_sops(
    category:    Optional[str] = None,
    active_only: bool          = True,
    db:          Session       = Depends(get_db),
    user:        User          = Depends(get_current_user),
):
    """List SOPs. Staff sees active only; admin can see all."""
    q = db.query(SOP)
    is_admin = user.role == UserRole.admin
    if active_only or not is_admin:
        q = q.filter(SOP.is_active == True)
    if category:
        try:
            q = q.filter(SOP.category == SOPCategory(category))
        except ValueError:
            pass
    sops = q.order_by(SOP.created_at.desc()).all()
    return [_sop_out(s, include_steps=False) for s in sops]


@router.post("/", status_code=201)
def create_sop(
    body: SOPCreate,
    db:   Session = Depends(get_db),
    user: User    = Depends(require_admin),
):
    """Create a new SOP (admin only)."""
    try:
        cat = SOPCategory(body.category)
    except ValueError:
        cat = SOPCategory.other

    sop = SOP(
        title        = body.title,
        description  = body.description,
        category     = cat,
        version      = body.version,
        steps        = json.dumps([s.model_dump() for s in body.steps]),
        skill_domain = body.skill_domain,
        universe_id  = body.universe_id,
        created_by   = user.id,
        is_active    = True,
    )
    db.add(sop)
    db.commit()
    db.refresh(sop)
    return _sop_out(sop)


@router.get("/stats")
def sop_stats(db: Session = Depends(get_db), _=Depends(require_admin)):
    """System-wide SOP health stats."""
    total_sops    = db.query(SOP).count()
    active_sops   = db.query(SOP).filter(SOP.is_active == True).count()
    total_assign  = db.query(SOPAssignment).count()
    pending_count = db.query(SOPAssignment).filter(
        SOPAssignment.status == SOPAssignmentStatus.pending).count()
    in_progress   = db.query(SOPAssignment).filter(
        SOPAssignment.status == SOPAssignmentStatus.in_progress).count()
    completed     = db.query(SOPAssignment).filter(
        SOPAssignment.status == SOPAssignmentStatus.completed).count()

    return {
        "total_sops":    total_sops,
        "active_sops":   active_sops,
        "total_assign":  total_assign,
        "pending":       pending_count,
        "in_progress":   in_progress,
        "completed":     completed,
        "completion_rate": round(completed / total_assign * 100, 1) if total_assign else 0.0,
    }


@router.get("/assignments")
def all_assignments(
    status: Optional[str] = None,
    db:     Session       = Depends(get_db),
    _:      User          = Depends(require_admin),
):
    """All SOP assignments (admin)."""
    q = db.query(SOPAssignment).options(joinedload(SOPAssignment.sop))
    if status:
        try:
            q = q.filter(SOPAssignment.status == SOPAssignmentStatus(status))
        except ValueError:
            pass
    return [_assign_out(a) for a in q.order_by(SOPAssignment.assigned_at.desc()).all()]


@router.get("/assignments/me")
def my_assignments(
    status: Optional[str] = None,
    db:     Session       = Depends(get_db),
    user:   User          = Depends(get_current_user),
):
    """My SOP assignments."""
    q = db.query(SOPAssignment).options(joinedload(SOPAssignment.sop)).filter(SOPAssignment.assigned_to == user.id)
    if status:
        try:
            q = q.filter(SOPAssignment.status == SOPAssignmentStatus(status))
        except ValueError:
            pass
    return [_assign_out(a) for a in q.order_by(SOPAssignment.assigned_at.desc()).all()]


@router.get("/{sop_id}")
def get_sop(sop_id: int, db: Session = Depends(get_db), _=Depends(get_current_user)):
    sop = db.query(SOP).filter(SOP.id == sop_id).first()
    if not sop:
        raise HTTPException(404, "SOP not found")
    return _sop_out(sop)


@router.put("/{sop_id}")
def update_sop(
    sop_id: int,
    body:   SOPUpdate,
    db:     Session = Depends(get_db),
    _:      User    = Depends(require_admin),
):
    sop = db.query(SOP).filter(SOP.id == sop_id).first()
    if not sop:
        raise HTTPException(404, "SOP not found")

    if body.title is not None:        sop.title       = body.title
    if body.description is not None:  sop.description = body.description
    if body.skill_domain is not None: sop.skill_domain = body.skill_domain
    if body.is_active is not None:    sop.is_active   = body.is_active
    if body.version is not None:      sop.version     = body.version
    if body.category is not None:
        try:
            sop.category = SOPCategory(body.category)
        except ValueError:
            pass
    if body.steps is not None:
        sop.steps = json.dumps([s.model_dump() for s in body.steps])

    sop.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(sop)
    return _sop_out(sop)


@router.delete("/{sop_id}", status_code=204)
def delete_sop(sop_id: int, db: Session = Depends(get_db), _=Depends(require_admin)):
    sop = db.query(SOP).filter(SOP.id == sop_id).first()
    if not sop:
        raise HTTPException(404, "SOP not found")
    db.delete(sop)
    db.commit()


# ─── Assignment ────────────────────────────────────────────────────────────────

@router.post("/{sop_id}/assign", status_code=201)
def assign_sop(
    sop_id:     int,
    body:       AssignRequest,
    db:         Session = Depends(get_db),
    user:       User    = Depends(require_admin),
):
    """Assign a SOP to one or more staff members."""
    sop = db.query(SOP).filter(SOP.id == sop_id, SOP.is_active == True).first()
    if not sop:
        raise HTTPException(404, "SOP not found or inactive")

    due_at = (datetime.now(timezone.utc) + timedelta(hours=body.due_hours)
              if body.due_hours else None)

    created = []
    for uid in body.user_ids:
        # Avoid duplicate pending assignment for same sop+user
        existing = db.query(SOPAssignment).filter(
            SOPAssignment.sop_id      == sop_id,
            SOPAssignment.assigned_to == uid,
            SOPAssignment.status.in_([SOPAssignmentStatus.pending, SOPAssignmentStatus.in_progress]),
        ).first()
        if existing:
            continue  # skip if already active

        a = SOPAssignment(
            sop_id      = sop_id,
            assigned_to = uid,
            assigned_by = user.id,
            episode_id  = body.episode_id,
            status      = SOPAssignmentStatus.pending,
            due_at      = due_at,
        )
        db.add(a)
        created.append(uid)

    db.commit()
    return {"assigned_to": created, "sop_id": sop_id, "due_at": due_at.isoformat() if due_at else None}


@router.post("/assignments/{assignment_id}/start")
def start_assignment(
    assignment_id: int,
    db:            Session = Depends(get_db),
    user:          User    = Depends(get_current_user),
):
    """Staff marks a SOP assignment as in-progress."""
    a = db.query(SOPAssignment).filter(SOPAssignment.id == assignment_id).first()
    if not a:
        raise HTTPException(404, "Assignment not found")
    if a.assigned_to != user.id and user.role != UserRole.admin:
        raise HTTPException(403, "Not your assignment")
    if a.status not in (SOPAssignmentStatus.pending,):
        raise HTTPException(400, f"Assignment is already {a.status.value}")

    a.status     = SOPAssignmentStatus.in_progress
    a.started_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(a)
    return _assign_out(a)


@router.post("/assignments/{assignment_id}/complete")
def complete_assignment(
    assignment_id: int,
    body:          CompleteRequest,
    background:    BackgroundTasks,
    db:            Session = Depends(get_db),
    user:          User    = Depends(get_current_user),
):
    """
    Staff marks a SOP assignment as completed.
    → Auto-records SkillObservation (task_result) for the SOP's skill_domain.
    → Updates StaffProfile via academy_service.
    """
    a = db.query(SOPAssignment).filter(SOPAssignment.id == assignment_id).first()
    if not a:
        raise HTTPException(404, "Assignment not found")
    if a.assigned_to != user.id and user.role != UserRole.admin:
        raise HTTPException(403, "Not your assignment")
    if a.status == SOPAssignmentStatus.completed:
        raise HTTPException(400, "Assignment already completed")

    now = datetime.now(timezone.utc)
    a.status       = SOPAssignmentStatus.completed
    a.completed_at = now
    a.self_rating  = body.self_rating
    a.notes        = body.notes

    sop = a.sop
    db.commit()

    # ── Auto-record SkillObservation ─────────────────────────────────────────
    background.add_task(_observe_completion, a.assigned_to, sop, body.self_rating)

    db.refresh(a)
    return _assign_out(a)


# ─── Background: record observation after SOP completion ─────────────────────

def _observe_completion(user_id: int, sop: SOP, self_rating: Optional[int]):
    """
    Record a positive SkillObservation when staff completes an SOP.
    observation_value: based on self_rating (1-5 → -0.4 to +0.6)
    """
    if not sop or not sop.skill_domain:
        return
    try:
        from database import SessionLocal
        from services.academy_service import record_observation
        from models.academy import ObservationSource

        # Map self-rating 1-5 → observation value -0.4 to +0.6
        # 3 = neutral (completed), 5 = excellent, 1 = struggled
        rating = self_rating or 3
        obs_value = round((rating - 3) * 0.2 + 0.2, 2)  # 1→-0.2, 3→+0.2, 5→+0.6

        db2 = SessionLocal()
        try:
            record_observation(
                db2,
                user_id      = user_id,
                skill_domain = sop.skill_domain,
                value        = obs_value,
                source       = ObservationSource.task_result,
                notes        = f"Hoàn thành SOP: {sop.title} (tự đánh giá: {rating}/5)",
            )
            # Activity Trail
            try:
                from services import trail_service
                from models.trail import ActionType
                trail_service.record(
                    db2,
                    actor_id    = user_id,
                    action_type = ActionType.exercise_submit,
                    detail      = {
                        "sop_id":       sop.id,
                        "sop_title":    sop.title,
                        "skill_domain": sop.skill_domain,
                        "self_rating":  rating,
                    },
                    summary = f"📝 Hoàn thành SOP: {sop.title} (tự đánh giá: {rating}⭐)",
                )
            except Exception:
                pass
        finally:
            db2.close()
    except Exception as _e:
        import logging
        logging.getLogger(__name__).warning("[SOP] observe_completion failed: %s", _e)
