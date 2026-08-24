"""
Academy Router — /api/academy

Endpoints:
  GET  /profile/me                 — My skill profile
  GET  /profile/{user_id}          — Staff profile (admin sees all)
  POST /profile/{user_id}/observe  — Manual observation (admin)
  GET  /exercises                  — My exercises (or filtered for admin)
  GET  /exercises/{id}             — Exercise detail
  POST /exercises/generate         — Generate exercise for me (or target user, admin)
  POST /exercises/team             — Generate same exercise for whole team (admin)
  POST /exercises/{id}/submit      — Submit answer
  POST /exercises/{id}/grade       — Trigger AI grading (admin or auto)
  POST /exercises/{id}/expire      — Mark single expired (admin)
  GET  /leaderboard                — Team overview (admin)
  GET  /stats                      — Academy health stats
  POST /expire-overdue             — Expire all overdue exercises (admin)
"""

from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks
from pydantic import BaseModel
from sqlalchemy.orm import Session
from typing import Optional
import asyncio

from database import get_db
from core.deps import get_current_user, require_admin
from models.academy import (
    StaffExercise, ExerciseSubmission, SkillObservation,
    ExerciseLevel, ExerciseStatus, ExerciseSource, ObservationSource,
)
from services import academy_service

router = APIRouter(prefix="/api/academy", tags=["academy"])

def _enum_value(value):
    return getattr(value, "value", value)


def _dt_iso(value):
    return value.isoformat() if value else None


def _serialize_submission(sub) -> Optional[dict]:
    if not sub:
        return None
    return {
        "id": sub.id,
        "response_text": sub.response_text,
        "submitted_at": _dt_iso(sub.submitted_at),
        "score": sub.score,
        "feedback": sub.feedback,
        "correct_elements": sub.correct_elements,
        "improvement_areas": sub.improvement_areas,
        "graded_at": _dt_iso(sub.graded_at),
    }


def _serialize_exercise(ex: StaffExercise) -> dict:
    return {
        "id": ex.id,
        "assigned_to": ex.assigned_to,
        "universe_id": ex.universe_id,
        "level": _enum_value(ex.level),
        "skill_domain": ex.skill_domain,
        "title": ex.title,
        "instruction": ex.instruction,
        "reference_urls": ex.reference_urls,
        "expected_outcome": ex.expected_outcome,
        "hint": ex.hint,
        "source": _enum_value(ex.source),
        "source_ref": ex.source_ref,
        "status": _enum_value(ex.status),
        "deadline": _dt_iso(ex.deadline),
        "created_at": _dt_iso(ex.created_at),
        "submission": _serialize_submission(ex.submission),
    }



# ─── Request bodies ────────────────────────────────────────────────────────────

class GenerateExerciseRequest(BaseModel):
    user_id:        Optional[int]          = None  # None → current user
    universe_id:    Optional[int]          = None
    source:         Optional[str]          = "weakness"
    level_override: Optional[str]          = None
    source_ref:     Optional[dict]         = None


class TeamExerciseRequest(BaseModel):
    reason:          str
    skill_domain:    str
    failure_entry_id: Optional[int] = None
    staff_ids:       Optional[list[int]] = None


class SubmitRequest(BaseModel):
    response_text: str


class ObserveRequest(BaseModel):
    user_id:      int
    skill_domain: str
    value:        float
    source:       str   = "manual"
    notes:        Optional[str] = None


# ─── Profile ──────────────────────────────────────────────────────────────────

@router.get("/profile/me")
def my_profile(db: Session = Depends(get_db), user=Depends(get_current_user)):
    """My own skill profile."""
    return academy_service.get_staff_profile(db, user.id)


@router.get("/profile/{user_id}")
def staff_profile(user_id: int, db: Session = Depends(get_db), user=Depends(get_current_user)):
    """
    Get staff profile.
    Staff can view their own. Admin can view any.
    """
    from models.user import UserRole
    if user.id != user_id and user.role not in (UserRole.admin,):
        raise HTTPException(status_code=403, detail="Access denied")
    return academy_service.get_staff_profile(db, user_id)


@router.post("/profile/{user_id}/observe")
def manual_observe(
    user_id: int,
    body: ObserveRequest,
    db: Session = Depends(get_db),
    _=Depends(require_admin),
):
    """Admin manually records a skill observation (e.g. after live review)."""
    try:
        source = ObservationSource(body.source)
    except ValueError:
        raise HTTPException(status_code=422, detail=f"Invalid source: {body.source}")

    academy_service.record_observation(
        db,
        user_id      = user_id,
        skill_domain = body.skill_domain,
        value        = float(body.value),
        source       = source,
        notes        = body.notes,
    )
    return {"ok": True, "profile": academy_service.get_staff_profile(db, user_id)}


# ─── Exercises ────────────────────────────────────────────────────────────────

@router.get("/exercises")
def list_exercises(
    user_id: Optional[int] = None,
    status:  Optional[str] = None,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    """
    List exercises.
    Staff → their own exercises only.
    Admin → can filter by user_id.
    """
    from models.user import UserRole
    if user.role == UserRole.admin and user_id:
        target_id = user_id
    else:
        target_id = user.id
    return [_serialize_exercise(ex) for ex in academy_service.get_my_exercises(db, target_id, status=status)]


@router.get("/exercises/{exercise_id}")
def get_exercise(
    exercise_id: int,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    """Get exercise detail (staff can only see their own)."""
    from models.user import UserRole
    ex = db.query(StaffExercise).filter(StaffExercise.id == exercise_id).first()
    if not ex:
        raise HTTPException(status_code=404, detail="Exercise not found")
    if ex.assigned_to != user.id and user.role != UserRole.admin:
        raise HTTPException(status_code=403, detail="Access denied")
    return _serialize_exercise(ex)


@router.post("/exercises/generate", status_code=201)
async def generate_exercise(
    body: GenerateExerciseRequest,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    """
    Generate a targeted exercise.
    Staff → generates for themselves.
    Admin → can target any user.
    """
    from models.user import UserRole
    if body.user_id and body.user_id != user.id and user.role != UserRole.admin:
        raise HTTPException(status_code=403, detail="Admin only")

    target_id = body.user_id or user.id
    source = ExerciseSource.weakness
    try:
        if body.source:
            source = ExerciseSource(body.source)
    except ValueError:
        pass

    level_override = None
    if body.level_override:
        try:
            level_override = ExerciseLevel(body.level_override)
        except ValueError:
            raise HTTPException(status_code=422, detail=f"Invalid level: {body.level_override}")

    exercise = await academy_service.generate_exercise(
        db,
        user_id         = target_id,
        source          = source,
        source_ref      = body.source_ref or {},
        level_override  = level_override,
        universe_id     = body.universe_id,
    )
    if not exercise:
        raise HTTPException(status_code=500, detail="Could not generate exercise")
    return _serialize_exercise(exercise)


@router.post("/exercises/team", status_code=201)
async def team_exercise(
    body: TeamExerciseRequest,
    db: Session = Depends(get_db),
    _=Depends(require_admin),
):
    """Generate the same exercise for all (or specified) staff — e.g. after a team-wide failure."""
    exercises = await academy_service.generate_team_exercise(
        db,
        reason           = body.reason,
        skill_domain     = body.skill_domain,
        failure_entry_id = body.failure_entry_id,
        all_staff_ids    = body.staff_ids,
    )
    return {"count": len(exercises), "exercise_ids": [e.id for e in exercises]}


@router.post("/exercises/{exercise_id}/submit")
async def submit_exercise(
    exercise_id: int,
    body: SubmitRequest,
    background: BackgroundTasks,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    """Submit an exercise answer. AI grading runs in background."""
    ex = db.query(StaffExercise).filter(StaffExercise.id == exercise_id).first()
    if not ex:
        raise HTTPException(status_code=404, detail="Exercise not found")
    if ex.assigned_to != user.id:
        raise HTTPException(status_code=403, detail="Not your exercise")
    if ex.status not in (ExerciseStatus.pending,):
        raise HTTPException(status_code=400, detail=f"Exercise is {ex.status.value}, cannot submit")
    if not body.response_text.strip():
        raise HTTPException(status_code=422, detail="Response cannot be empty")

    # Save submission
    sub = ExerciseSubmission(
        exercise_id  = exercise_id,
        submitted_by = user.id,
        response_text = body.response_text.strip(),
    )
    db.add(sub)
    ex.status = ExerciseStatus.submitted
    db.commit()
    db.refresh(sub)

    # Grade in background
    submission_id = sub.id

    def _run_grade():
        # Own DB session: the request-scoped `db` dependency is already closed by
        # the time a background task runs, and sharing a Session across the
        # request thread and the background threadpool is not safe. Every other
        # background task in this codebase opens its own session - this one did not.
        import asyncio
        from database import SessionLocal
        bg_db = SessionLocal()
        loop = asyncio.new_event_loop()
        try:
            loop.run_until_complete(academy_service.grade_submission(bg_db, submission_id))
        except Exception as exc:
            import logging
            logging.getLogger(__name__).error("[Academy] grade_submission failed: %s", exc)
        finally:
            loop.close()
            bg_db.close()

    background.add_task(_run_grade)
    return {"ok": True, "submission_id": sub.id, "message": "Đang chấm điểm — kết quả sẽ có trong vài giây..."}


@router.post("/exercises/{exercise_id}/grade")
async def grade_exercise(
    exercise_id: int,
    db: Session = Depends(get_db),
    _=Depends(require_admin),
):
    """Manually trigger AI grading (admin)."""
    ex = db.query(StaffExercise).filter(StaffExercise.id == exercise_id).first()
    if not ex or not ex.submission:
        raise HTTPException(status_code=404, detail="Exercise or submission not found")
    result = await academy_service.grade_submission(db, ex.submission.id)
    return _serialize_submission(result)


# ─── Admin ────────────────────────────────────────────────────────────────────

@router.get("/leaderboard")
def leaderboard(db: Session = Depends(get_db), _=Depends(require_admin)):
    """Team skill leaderboard."""
    return academy_service.get_team_leaderboard(db)


@router.get("/stats")
def stats(db: Session = Depends(get_db), _=Depends(get_current_user)):
    """Academy system-wide health stats."""
    return academy_service.get_academy_stats(db)


@router.post("/expire-overdue")
def expire_overdue(db: Session = Depends(get_db), _=Depends(require_admin)):
    """Mark all overdue exercises as expired and record negative signals."""
    count = academy_service.expire_overdue_exercises(db)
    return {"expired": count}
