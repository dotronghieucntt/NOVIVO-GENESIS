"""
NOVIVO GENESIS — Active Learning Loop Router (Module 12)

Prefix: /api/learning
"""
from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks
from pydantic import BaseModel
from sqlalchemy.orm import Session
from typing import Optional

from core.deps import get_db, get_current_user, require_admin
from services import learning_service
from models.learning import CheckInTiming, CheckInStatus, LessonStatus, LessonCategory

router = APIRouter(prefix="/api/learning", tags=["learning"])

def _enum_value(value):
    return getattr(value, "value", value)


def _dt_iso(value):
    return value.isoformat() if value else None



# ─── Request bodies ───────────────────────────────────────────────────────────

class AnswerRequest(BaseModel):
    answers: dict   # {question_index_str: answer_text}


class ManualLessonRequest(BaseModel):
    universe_id:  Optional[int] = None
    bai_hoc:      str
    chung_minh:   str
    hanh_dong:    str
    ap_dung_cho:  list = []
    category:     str  = "other"


# ─── Check-in endpoints ───────────────────────────────────────────────────────

@router.get("/checkins/pending")
def list_pending(
    universe_id: Optional[int] = None,
    overdue_only: bool         = False,
    db: Session                = Depends(get_db),
    _                          = Depends(get_current_user),
):
    """All pending check-ins (staff's todo list)."""
    checkins = learning_service.get_pending_checkins(db, universe_id, overdue_only=overdue_only)
    return [
        {
            "id":           ci.id,
            "episode_id":   ci.episode_id,
            "universe_id":  ci.universe_id,
            "timing":       _enum_value(ci.timing),
            "status":       _enum_value(ci.status),
            "questions":    ci.questions or [],
            "has_questions": bool(ci.questions),
            "due_at":       _dt_iso(ci.due_at),
            "context":      ci.question_context,
        }
        for ci in checkins
    ]


@router.get("/checkins/due")
def list_due(db: Session = Depends(get_db), _ = Depends(get_current_user)):
    """Check-ins that are past their due_at (trigger question generation)."""
    checkins = learning_service.get_due_checkins(db)
    return [
        {
            "id":         ci.id,
            "episode_id": ci.episode_id,
            "universe_id":ci.universe_id,
            "timing":     _enum_value(ci.timing),
            "due_at":     _dt_iso(ci.due_at),
            "has_questions": bool(ci.questions),
        }
        for ci in checkins
    ]


# NOTE: this must stay ABOVE the "/checkins/{checkin_id}" route. FastAPI matches
# routes in declaration order, so with {checkin_id} first the literal path
# /checkins/history was swallowed by it and always answered 422
# ("history" is not a valid int) — the Learning page's history tab could never load.
@router.get("/checkins/history")
def list_checkin_history(
    universe_id: Optional[int] = None,
    limit: int = 30,
    db: Session = Depends(get_db),
    _ = Depends(get_current_user),
):
    """Answered + skipped + expired check-ins history."""
    from models.learning import EpisodeCheckIn, CheckInStatus
    q = db.query(EpisodeCheckIn).filter(
        EpisodeCheckIn.status.in_([CheckInStatus.answered, CheckInStatus.skipped, CheckInStatus.expired])
    )
    if universe_id:
        q = q.filter(EpisodeCheckIn.universe_id == universe_id)
    checkins = q.order_by(EpisodeCheckIn.answered_at.desc().nullslast()).limit(limit).all()
    return [
        {
            "id":           ci.id,
            "episode_id":   ci.episode_id,
            "universe_id":  ci.universe_id,
            "timing":       _enum_value(ci.timing),
            "status":       _enum_value(ci.status),
            "questions":    ci.questions or [],
            "answers":      ci.answers or {},
            "due_at":       _dt_iso(ci.due_at),
            "answered_at":  _dt_iso(ci.answered_at),
        }
        for ci in checkins
    ]


@router.get("/checkins/{checkin_id}")
def get_checkin(checkin_id: int, db: Session = Depends(get_db), _ = Depends(get_current_user)):
    from models.learning import EpisodeCheckIn
    ci = db.query(EpisodeCheckIn).filter(EpisodeCheckIn.id == checkin_id).first()
    if not ci:
        raise HTTPException(status_code=404, detail="CheckIn not found")
    return {
        "id":           ci.id,
        "episode_id":   ci.episode_id,
        "universe_id":  ci.universe_id,
        "timing":       _enum_value(ci.timing),
        "status":       _enum_value(ci.status),
        "questions":    ci.questions,
        "answers":      ci.answers,
        "question_context": ci.question_context,
        "due_at":       _dt_iso(ci.due_at),
        "answered_at":  _dt_iso(ci.answered_at),
    }


@router.post("/checkins/{checkin_id}/generate-questions")
async def generate_questions(
    checkin_id: int,
    db: Session  = Depends(get_db),
    _            = Depends(get_current_user),
):
    """Generate context-aware questions for a pending check-in."""
    ci = await learning_service.generate_questions(db, checkin_id)
    return {"ok": True, "questions": ci.questions, "context": ci.question_context}


@router.post("/checkins/{checkin_id}/answer")
async def submit_answers(
    checkin_id: int,
    body: AnswerRequest,
    background: BackgroundTasks,
    db: Session  = Depends(get_db),
    current_user = Depends(get_current_user),
):
    """
    Staff submits answers → AI extracts structured lesson.
    Lesson extraction runs as a background task (non-blocking).
    """
    # Ensure questions have been generated
    from models.learning import EpisodeCheckIn
    ci = db.query(EpisodeCheckIn).filter(EpisodeCheckIn.id == checkin_id).first()
    if not ci:
        raise HTTPException(status_code=404, detail="CheckIn not found")
    if ci.status == CheckInStatus.answered:
        raise HTTPException(status_code=400, detail="Already answered")
    if not ci.questions:
        raise HTTPException(status_code=400, detail="Questions not yet generated — call /generate-questions first")

    # Save answers immediately (fast)
    ci.answers     = body.answers
    ci.answered_by = current_user.id
    ci.answered_at = __import__("datetime").datetime.now(__import__("datetime").timezone.utc)
    ci.status      = CheckInStatus.answered
    db.commit()

    # Extract lesson in background
    background.add_task(
        _extract_lesson_bg,
        checkin_id   = checkin_id,
        answers      = body.answers,
        answered_by  = current_user.id,
    )

    return {"ok": True, "message": "Câu trả lời đã được lưu — bài học đang được rút ra trong nền."}


async def _extract_lesson_bg(checkin_id: int, answers: dict, answered_by: int):
    """Background task: extract lesson from checkin answers + record skill observation."""
    from database import SessionLocal
    db = SessionLocal()
    try:
        await learning_service.process_answers(db, checkin_id, answers, answered_by)

        # Record a positive observation: answering check-ins = active learning habit
        # Skill domain depends on timing: post → hook_recognition, day_1 → retention_analysis, day_7 → data_speed
        try:
            from models.learning import EpisodeCheckIn, CheckInTiming
            from services.academy_service import record_observation
            from models.academy import ObservationSource
            ci = db.query(EpisodeCheckIn).filter(EpisodeCheckIn.id == checkin_id).first()
            if ci:
                domain_map = {
                    CheckInTiming.post:  "hook_recognition",
                    CheckInTiming.day_1: "retention_analysis",
                    CheckInTiming.day_7: "data_speed",
                }
                skill_domain = domain_map.get(ci.timing, "hook_recognition")
                # Count total answers given — more thoughtful answers = higher signal
                answer_count = len(answers) if isinstance(answers, dict) else 0
                obs_val = 0.2 + min(0.2, answer_count * 0.05)  # 0.2–0.4
                record_observation(
                    db,
                    user_id      = answered_by,
                    skill_domain = skill_domain,
                    value        = obs_val,
                    source       = ObservationSource.checkin_answer,
                    source_id    = checkin_id,
                    notes        = f"Trả lời check-in {_enum_value(ci.timing)} ({answer_count} câu)",
                )
                # Activity Trail
                try:
                    from services import trail_service
                    from models.trail import ActionType
                    trail_service.record(
                        db,
                        actor_id    = answered_by,
                        action_type = ActionType.checkin_answer,
                        detail      = {
                            "checkin_id":   checkin_id,
                            "timing":       _enum_value(ci.timing),
                            "answer_count": answer_count,
                            "skill_domain": skill_domain,
                        },
                        summary    = f"💬 Trả lời check-in {_enum_value(ci.timing)} ({answer_count} câu)",
                        episode_id = ci.episode_id,
                    )
                except Exception:
                    pass
        except Exception as _oe:
            import logging
            logging.getLogger(__name__).warning("[Learning BG] Observation failed: %s", _oe)

    except Exception as e:
        import logging
        logging.getLogger(__name__).error(f"[Learning BG] Lesson extraction failed: {e}")
    finally:
        db.close()


@router.post("/checkins/{checkin_id}/skip")
def skip_checkin(
    checkin_id: int,
    db: Session  = Depends(get_db),
    _            = Depends(get_current_user),
):
    from models.learning import EpisodeCheckIn, CheckInStatus
    ci = db.query(EpisodeCheckIn).filter(EpisodeCheckIn.id == checkin_id).first()
    if not ci:
        raise HTTPException(status_code=404, detail="CheckIn not found")
    ci.status = CheckInStatus.skipped
    db.commit()
    return {"ok": True}


# ─── Lesson library endpoints ─────────────────────────────────────────────────

@router.get("/lessons")
def list_lessons(
    universe_id: Optional[int]     = None,
    status:      Optional[str]     = None,
    category:    Optional[str]     = None,
    limit:       int               = 50,
    db:          Session           = Depends(get_db),
    _                              = Depends(get_current_user),
):
    """Lesson library — all structured lessons sorted by confidence."""
    status_enum   = LessonStatus(status) if status else None
    category_enum = LessonCategory(category) if category else None
    lessons = learning_service.get_lesson_library(db, universe_id, status_enum, category_enum, limit)
    return [_lesson_dict(l) for l in lessons]


@router.get("/lessons/{lesson_id}")
def get_lesson(lesson_id: int, db: Session = Depends(get_db), _ = Depends(get_current_user)):
    from models.learning import StructuredLesson
    lesson = db.query(StructuredLesson).filter(StructuredLesson.id == lesson_id).first()
    if not lesson:
        raise HTTPException(status_code=404, detail="Lesson not found")
    return _lesson_dict(lesson)


@router.post("/lessons", status_code=201)
async def create_manual_lesson(
    body: ManualLessonRequest,
    db:   Session = Depends(get_db),
    _           = Depends(require_admin),
):
    """Founder manually creates a lesson."""
    try:
        cat = LessonCategory(body.category)
    except ValueError:
        cat = LessonCategory.other
    lesson = await learning_service.find_or_merge_lesson(
        db, body.bai_hoc, body.chung_minh, body.hanh_dong,
        body.ap_dung_cho, cat, body.universe_id,
        episode_id=0, checkin_id=0,
    )
    return _lesson_dict(lesson)


@router.delete("/lessons/{lesson_id}", status_code=204)
def delete_lesson(
    lesson_id: int,
    db: Session = Depends(get_db),
    _         = Depends(require_admin),
):
    """Admin deletes a wrong/duplicate lesson."""
    from models.learning import StructuredLesson
    lesson = db.query(StructuredLesson).filter(StructuredLesson.id == lesson_id).first()
    if not lesson:
        raise HTTPException(status_code=404, detail="Lesson not found")
    db.delete(lesson)
    db.commit()


@router.patch("/lessons/{lesson_id}")
def update_lesson(
    lesson_id: int,
    body: dict,
    db: Session = Depends(get_db),
    _         = Depends(require_admin),
):
    """Admin corrects a lesson's content or category."""
    from models.learning import StructuredLesson, LessonCategory
    lesson = db.query(StructuredLesson).filter(StructuredLesson.id == lesson_id).first()
    if not lesson:
        raise HTTPException(status_code=404, detail="Lesson not found")
    allowed = {"bai_hoc", "chung_minh", "hanh_dong", "category", "ap_dung_cho"}
    for k, v in body.items():
        if k in allowed:
            if k == "category":
                try: setattr(lesson, k, LessonCategory(v))
                except ValueError: pass
            else:
                setattr(lesson, k, v)
    db.commit()
    db.refresh(lesson)
    return _lesson_dict(lesson)


@router.post("/promote")
async def run_promotion(
    db: Session = Depends(get_db),
    _         = Depends(require_admin),
):
    """Scan lessons and auto-promote to ViralRules if threshold reached."""
    events = await learning_service.check_and_promote(db)
    return {"ok": True, "events": events, "promoted": len(events)}


# ─── Episode schedule endpoint ────────────────────────────────────────────────

@router.post("/schedule/{episode_id}", status_code=201)
def schedule_checkins(
    episode_id: int,
    db: Session = Depends(get_db),
    _         = Depends(get_current_user),
):
    """Manually schedule check-ins for an episode (auto-triggered on publish)."""
    checkins = learning_service.schedule_checkins(db, episode_id)
    return {"ok": True, "created": len(checkins)}


# ─── Stats ────────────────────────────────────────────────────────────────────

@router.get("/stats")
def learning_stats(
    universe_id: Optional[int] = None,
    db: Session = Depends(get_db),
    _ = Depends(get_current_user),
):
    """Loop health: answer rate, lesson confidence distribution, promotions."""
    return learning_service.get_learning_stats(db, universe_id=universe_id)


# ─── Helpers ──────────────────────────────────────────────────────────────────

def _lesson_dict(l) -> dict:
    return {
        "id":              l.id,
        "universe_id":     l.universe_id,
        "bai_hoc":         l.bai_hoc,
        "chung_minh":      l.chung_minh,
        "hanh_dong":       l.hanh_dong,
        "ap_dung_cho":     l.ap_dung_cho,
        "category":        l.category.value if l.category else "other",
        "do_tin_cay":      l.do_tin_cay,
        "status":          l.status.value,
        "episode_ids":     l.episode_ids,
        "promoted_to_rule_id": l.promoted_to_rule_id,
        "promoted_at":     l.promoted_at.isoformat() if l.promoted_at else None,
        "created_at":      l.created_at.isoformat(),
    }
