"""
Module 24 — Employee Workflow Service

Vòng lặp hoạt động:
  Admin tạo TaskTemplate → Giao việc (TaskAssignment) → Nhân viên làm từng bước →
  Hệ thống ghi hành vi → Cập nhật streak → Trao huy hiệu → Hệ thống tự học.

Nhân viên không cần biết gì đang chạy phía sau.
"""

import logging
from datetime import datetime, timezone, date as _date
from typing import Optional

from sqlalchemy.orm import Session, joinedload, selectinload
from sqlalchemy import func

from models.employee_workflow import (
    TaskTemplate, TaskStep, TaskAssignment, StepCompletion,
    EmployeeStreak, BadgeDefinition, BadgeAward, BehaviorLog,
    AssignmentStatus, StepType, BadgeRequirement,
)
from models.user import User

logger = logging.getLogger(__name__)

# ── Badge seed data ────────────────────────────────────────────────────────────

_DEFAULT_BADGES = [
    # Streak badges
    {"code": "OAN_DINH",       "name": "Ổn định",       "emoji": "🔥",
     "description": "Hoàn thành nhiệm vụ 7 ngày liên tiếp",
     "requirement_type": BadgeRequirement.streak, "requirement_value": 7},
    {"code": "DANG_TIN_CAY",   "name": "Đáng tin cậy",  "emoji": "⭐",
     "description": "Hoàn thành nhiệm vụ 30 ngày liên tiếp",
     "requirement_type": BadgeRequirement.streak, "requirement_value": 30},
    {"code": "TRU_COT",        "name": "Trụ cột",        "emoji": "🏆",
     "description": "Hoàn thành nhiệm vụ 90 ngày liên tiếp",
     "requirement_type": BadgeRequirement.streak, "requirement_value": 90},
    # Accuracy badges
    {"code": "KHONG_CO_LOI",   "name": "Không có lỗi",  "emoji": "✅",
     "description": "Accuracy rate ≥ 90% sau 10 task đầu tiên",
     "requirement_type": BadgeRequirement.accuracy, "requirement_value": 90},
    {"code": "HOAN_HAO",       "name": "Hoàn hảo",       "emoji": "💎",
     "description": "Accuracy rate ≥ 95% sau 30 task",
     "requirement_type": BadgeRequirement.accuracy, "requirement_value": 95},
    # Volume badges
    {"code": "SAP_VAO_NGHIEP", "name": "Sắp vào nghề",  "emoji": "🌱",
     "description": "Hoàn thành 10 nhiệm vụ đầu tiên",
     "requirement_type": BadgeRequirement.tasks_count, "requirement_value": 10},
    {"code": "CHUYEN_NGHIEP",  "name": "Chuyên nghiệp", "emoji": "🎯",
     "description": "Hoàn thành 50 nhiệm vụ",
     "requirement_type": BadgeRequirement.tasks_count, "requirement_value": 50},
    {"code": "CHIEN_BINH",     "name": "Chiến binh",     "emoji": "⚡",
     "description": "Hoàn thành 100 nhiệm vụ",
     "requirement_type": BadgeRequirement.tasks_count, "requirement_value": 100},
]


def seed_default_badges(db: Session) -> None:
    """Seed default badge definitions. Called at startup."""
    for b in _DEFAULT_BADGES:
        exists = db.query(BadgeDefinition).filter(BadgeDefinition.code == b["code"]).first()
        if not exists:
            badge = BadgeDefinition(**b)
            db.add(badge)
    db.commit()


# ── Helpers ───────────────────────────────────────────────────────────────────

def _get_or_create_streak(db: Session, user_id: int) -> EmployeeStreak:
    streak = db.query(EmployeeStreak).filter(EmployeeStreak.user_id == user_id).first()
    if not streak:
        streak = EmployeeStreak(user_id=user_id)
        db.add(streak)
        db.flush()
    return streak


def _template_to_dict(t: TaskTemplate) -> dict:
    return {
        "id":                t.id,
        "title":             t.title,
        "description":       t.description,
        "universe_id":       t.universe_id,
        "estimated_minutes": t.estimated_minutes,
        "complexity_level":  t.complexity_level,
        "is_active":         t.is_active,
        "step_count":        len(t.steps),
        "created_at":        t.created_at.isoformat() if t.created_at else None,
    }


def _step_to_dict(s: TaskStep, completed_info: Optional[dict] = None) -> dict:
    return {
        "id":           s.id,
        "order_index":  s.order_index,
        "step_type":    s.step_type,
        "title":        s.title,
        "instruction":  s.instruction,
        "content":      s.content,
        "options":      s.options or [],
        "external_url": s.external_url,
        "is_required":  s.is_required,
        "completed":    completed_info is not None,
        "completion":   completed_info,
    }


def _assignment_to_dict(a: TaskAssignment, include_steps: bool = False, db: Session = None) -> dict:
    completions_map: dict = {}
    if db and include_steps:
        for sc in a.step_completions:
            completions_map[sc.step_id] = {
                "completed_at":       sc.completed_at.isoformat() if sc.completed_at else None,
                "response":           sc.response,
                "hesitation_seconds": sc.hesitation_seconds,
                "retry_count":        sc.retry_count,
            }

    steps = []
    if include_steps and a.template:
        for s in a.template.steps:
            ci = completions_map.get(s.id)
            steps.append(_step_to_dict(s, ci))

    completed_step_ids = {sc.step_id for sc in a.step_completions}
    total_required = len([s for s in (a.template.steps if a.template else []) if s.is_required])
    done_required = sum(1 for s in (a.template.steps if a.template else []) if s.is_required and s.id in completed_step_ids)

    return {
        "id":             a.id,
        "template_id":    a.template_id,
        "template_title": a.template.title if a.template else None,
        "estimated_minutes": a.template.estimated_minutes if a.template else None,
        "assigned_to_id": a.assigned_to_id,
        "assigned_date":  a.assigned_date.isoformat() if a.assigned_date else None,
        "due_date":        a.due_date.isoformat() if a.due_date else None,
        "status":          a.status,
        "context_data":    a.context_data or {},
        "started_at":      a.started_at.isoformat() if a.started_at else None,
        "completed_at":    a.completed_at.isoformat() if a.completed_at else None,
        "progress": {
            "total_required":  total_required,
            "done_required":   done_required,
            "total_steps":     len(a.template.steps) if a.template else 0,
            "done_steps":      len(completed_step_ids),
            "pct":             round(done_required / total_required * 100) if total_required else 0,
        },
        "steps": steps,
    }


def _streak_to_dict(streak: EmployeeStreak, badges: list) -> dict:
    return {
        "current_streak":        streak.current_streak,
        "longest_streak":        streak.longest_streak,
        "last_completion_date":  streak.last_completion_date.isoformat() if streak.last_completion_date else None,
        "total_tasks_completed": streak.total_tasks_completed,
        "total_tasks_assigned":  streak.total_tasks_assigned,
        "accuracy_rate":         round(streak.accuracy_rate * 100, 1),  # as percent
        "level_score":           streak.level_score,
        "badges":                badges,
    }


def _badge_to_dict(award: BadgeAward) -> dict:
    return {
        "code":        award.badge.code,
        "name":        award.badge.name,
        "emoji":       award.badge.emoji,
        "description": award.badge.description,
        "awarded_at":  award.awarded_at.isoformat() if award.awarded_at else None,
    }


# ── Badge Logic ───────────────────────────────────────────────────────────────

def _check_and_award_badges(db: Session, user_id: int, streak: EmployeeStreak) -> list:
    """Check all badge conditions; award newly earned badges. Returns list of newly awarded badge codes."""
    all_badges = db.query(BadgeDefinition).filter(BadgeDefinition.is_active == True).all()  # noqa: E712
    already_awarded = {a.badge_id for a in db.query(BadgeAward).filter(BadgeAward.user_id == user_id).all()}

    newly_awarded = []
    for badge in all_badges:
        if badge.id in already_awarded:
            continue
        earned = False
        if badge.requirement_type == BadgeRequirement.streak:
            earned = streak.current_streak >= badge.requirement_value
        elif badge.requirement_type == BadgeRequirement.accuracy:
            if streak.total_tasks_completed >= 10:
                earned = (streak.accuracy_rate * 100) >= badge.requirement_value
        elif badge.requirement_type == BadgeRequirement.tasks_count:
            earned = streak.total_tasks_completed >= badge.requirement_value
        elif badge.requirement_type == BadgeRequirement.level:
            user = db.query(User).filter(User.id == user_id).first()
            if user:
                earned = user.company_tier <= badge.requirement_value  # lower tier = higher rank
        if earned:
            award = BadgeAward(user_id=user_id, badge_id=badge.id)
            db.add(award)
            newly_awarded.append(badge.code)

    if newly_awarded:
        db.commit()
    return newly_awarded


def _update_streak(db: Session, user_id: int, completion_date: _date,
                   is_error_free: bool) -> EmployeeStreak:
    """Update streak after task completion. Returns updated streak object."""
    streak = _get_or_create_streak(db, user_id)
    today = completion_date

    if streak.last_completion_date is None:
        streak.current_streak = 1
    else:
        days_gap = (today - streak.last_completion_date).days
        if days_gap == 1:
            streak.current_streak += 1
        elif days_gap == 0:
            pass  # already completed today — don't change streak
        else:
            streak.current_streak = 1  # streak broken

    if streak.current_streak > streak.longest_streak:
        streak.longest_streak = streak.current_streak

    streak.last_completion_date = today
    streak.total_tasks_completed += 1
    if is_error_free:
        streak.error_free_count += 1

    if streak.total_tasks_completed > 0:
        streak.accuracy_rate = streak.error_free_count / streak.total_tasks_completed

    # Level score: +10 per task, +5 bonus for streak milestone, +10 bonus error-free
    streak.level_score += 10
    if streak.current_streak % 7 == 0:
        streak.level_score += 5
    if is_error_free:
        streak.level_score += 10

    db.flush()
    return streak


# ── Dashboard ─────────────────────────────────────────────────────────────────

def get_employee_dashboard(db: Session, user: User) -> dict:
    """
    Màn hình 1 — CHÀO BUỔI SÁNG.
    Trả về: tên, nhiệm vụ hôm nay (nếu có), streak, huy hiệu mới nhất.
    """
    today = _date.today()
    assignment = _get_today_assignment_obj(db, user.id, today)
    streak = _get_or_create_streak(db, user.id)

    my_badges = db.query(BadgeAward).filter(BadgeAward.user_id == user.id)\
                  .order_by(BadgeAward.awarded_at.desc()).limit(3).all()

    name = user.full_name or user.username

    task_info = None
    if assignment:
        task_info = {
            "assignment_id":     assignment.id,
            "title":             assignment.template.title if assignment.template else "Nhiệm vụ hôm nay",
            "estimated_minutes": assignment.template.estimated_minutes if assignment.template else 45,
            "status":            assignment.status,
            "context":           assignment.context_data or {},
        }

    return {
        "greeting":       f"Chào {name}!",
        "date":           today.isoformat(),
        "has_task":       assignment is not None,
        "task":           task_info,
        "streak": {
            "current":  streak.current_streak,
            "longest":  streak.longest_streak,
        },
        "recent_badges":  [_badge_to_dict(a) for a in my_badges],
        "stats": {
            "total_completed": streak.total_tasks_completed,
            "accuracy_pct":    round(streak.accuracy_rate * 100, 1),
        },
    }


# ── Assignment CRUD ───────────────────────────────────────────────────────────

def _get_today_assignment_obj(db: Session, user_id: int,
                               today: _date) -> Optional[TaskAssignment]:
    return (
        db.query(TaskAssignment)
        .filter(
            TaskAssignment.assigned_to_id == user_id,
            TaskAssignment.assigned_date == today,
            TaskAssignment.status != AssignmentStatus.completed,
        )
        .order_by(TaskAssignment.created_at.asc())
        .first()
    )


def get_today_assignment(db: Session, user_id: int) -> Optional[dict]:
    """
    Get today's assignment for the employee.
    Returns full assignment with steps and completion status.
    """
    today = _date.today()
    assignment = _get_today_assignment_obj(db, user_id, today)
    if not assignment:
        return None
    return _assignment_to_dict(assignment, include_steps=True, db=db)


def get_assignment_detail(db: Session, user_id: int, assignment_id: int) -> Optional[dict]:
    assignment = db.query(TaskAssignment).filter(
        TaskAssignment.id == assignment_id,
        TaskAssignment.assigned_to_id == user_id,
    ).first()
    if not assignment:
        return None
    return _assignment_to_dict(assignment, include_steps=True, db=db)


def start_assignment(db: Session, user_id: int, assignment_id: int) -> dict:
    """Mark assignment as IN_PROGRESS. Idempotent."""
    a = db.query(TaskAssignment).filter(
        TaskAssignment.id == assignment_id,
        TaskAssignment.assigned_to_id == user_id,
    ).first()
    if not a:
        raise ValueError("Assignment not found")
    if a.status == AssignmentStatus.pending:
        a.status = AssignmentStatus.in_progress
        a.started_at = datetime.now(timezone.utc)
        db.commit()
    return _assignment_to_dict(a, include_steps=True, db=db)


def complete_step(
    db: Session,
    user_id: int,
    assignment_id: int,
    step_id: int,
    response: Optional[dict] = None,
    hesitation_seconds: int = 0,
    retry_count: int = 0,
) -> dict:
    """
    Record that employee completed a step.
    response: {value, label} for question steps; None for copy_paste/link steps.
    Returns: {completed_step, next_step, all_required_done (bool)}.
    """
    a = db.query(TaskAssignment).filter(
        TaskAssignment.id == assignment_id,
        TaskAssignment.assigned_to_id == user_id,
    ).first()
    if not a:
        raise ValueError("Assignment not found")

    # Ensure step belongs to this template
    step = db.query(TaskStep).filter(
        TaskStep.id == step_id,
        TaskStep.template_id == a.template_id,
    ).first()
    if not step:
        raise ValueError("Step not found in this assignment")

    # Check for existing completion (idempotent — update if retry)
    existing = db.query(StepCompletion).filter(
        StepCompletion.assignment_id == assignment_id,
        StepCompletion.step_id == step_id,
    ).first()

    if existing:
        existing.retry_count = max(existing.retry_count, retry_count)
        if response:
            existing.response = response
        db.commit()
    else:
        sc = StepCompletion(
            assignment_id=assignment_id,
            step_id=step_id,
            response=response,
            hesitation_seconds=hesitation_seconds,
            retry_count=retry_count,
        )
        db.add(sc)
        # Auto-start assignment if still PENDING
        if a.status == AssignmentStatus.pending:
            a.status = AssignmentStatus.in_progress
            a.started_at = datetime.now(timezone.utc)
        db.commit()

    # Refresh completions
    db.refresh(a)
    completed_step_ids = {sc.step_id for sc in a.step_completions}
    required_steps = [s for s in a.template.steps if s.is_required]
    all_required_done = all(s.id in completed_step_ids for s in required_steps)

    # Next step
    all_steps = sorted(a.template.steps, key=lambda s: s.order_index)
    next_step = None
    found_current = False
    for s in all_steps:
        if found_current and s.id not in completed_step_ids:
            next_step = _step_to_dict(s)
            break
        if s.id == step_id:
            found_current = True

    return {
        "completed_step":    _step_to_dict(step, {"completed_at": datetime.now(timezone.utc).isoformat()}),
        "next_step":          next_step,
        "all_required_done":  all_required_done,
    }


def complete_assignment(db: Session, user_id: int, assignment_id: int) -> dict:
    """
    Màn hình 7 — HOÀN THÀNH.
    Finalize assignment, update streak, check badges.
    Returns celebration data.
    """
    a = db.query(TaskAssignment).filter(
        TaskAssignment.id == assignment_id,
        TaskAssignment.assigned_to_id == user_id,
    ).first()
    if not a:
        raise ValueError("Assignment not found")
    if a.status == AssignmentStatus.completed:
        # Already completed — return existing data
        streak = _get_or_create_streak(db, user_id)
        badges = db.query(BadgeAward).filter(BadgeAward.user_id == user_id).all()
        return {"already_completed": True, "streak": _streak_to_dict(streak, [_badge_to_dict(b) for b in badges])}

    # Verify all required steps done
    completed_step_ids = {sc.step_id for sc in a.step_completions}
    required_steps = [s for s in a.template.steps if s.is_required]
    missing = [s.id for s in required_steps if s.id not in completed_step_ids]
    if missing:
        raise ValueError(f"Còn {len(missing)} bước bắt buộc chưa hoàn thành")

    # Mark completed
    a.status = AssignmentStatus.completed
    a.completed_at = datetime.now(timezone.utc)
    db.commit()

    # Determine error-free: no step had retry_count > 0
    total_retries = sum(sc.retry_count for sc in a.step_completions)
    is_error_free = total_retries == 0

    # Update streak
    streak = _update_streak(db, user_id, _date.today(), is_error_free)

    # Check badges
    newly_awarded = _check_and_award_badges(db, user_id, streak)

    # Load full badge list
    all_badge_awards = db.query(BadgeAward).filter(BadgeAward.user_id == user_id).all()

    task_title = a.template.title if a.template else "Nhiệm vụ"

    return {
        "success":       True,
        "task_title":    task_title,
        "is_error_free": is_error_free,
        "streak":        _streak_to_dict(streak, [_badge_to_dict(b) for b in all_badge_awards]),
        "newly_awarded_badges": newly_awarded,
        "message": (
            f"Xong rồi! Streak hiện tại: {streak.current_streak} ngày 🔥"
            + (f" Huy hiệu mới: {', '.join(newly_awarded)} 🎉" if newly_awarded else "")
        ),
    }


# ── Behavior Logging ──────────────────────────────────────────────────────────

def log_behavior(
    db: Session,
    user_id: int,
    action: str,
    assignment_id: Optional[int] = None,
    step_id: Optional[int] = None,
    action_data: Optional[dict] = None,
) -> None:
    """Log a UI action. Lightweight fire-and-forget."""
    log = BehaviorLog(
        user_id=user_id,
        assignment_id=assignment_id,
        step_id=step_id,
        action=action,
        action_data=action_data,
    )
    db.add(log)
    db.commit()


# ── Streak & Stats ────────────────────────────────────────────────────────────

def get_streak_info(db: Session, user_id: int) -> dict:
    streak = _get_or_create_streak(db, user_id)
    badges = db.query(BadgeAward).filter(BadgeAward.user_id == user_id)\
               .order_by(BadgeAward.awarded_at.desc()).all()
    return _streak_to_dict(streak, [_badge_to_dict(b) for b in badges])


def get_my_badges(db: Session, user_id: int) -> list:
    awards = db.query(BadgeAward).filter(BadgeAward.user_id == user_id)\
               .order_by(BadgeAward.awarded_at.desc()).all()
    return [_badge_to_dict(a) for a in awards]


def get_my_stats(db: Session, user_id: int) -> dict:
    streak = _get_or_create_streak(db, user_id)
    today = _date.today()

    # Recent assignments
    recent = (
        db.query(TaskAssignment)
        .filter(TaskAssignment.assigned_to_id == user_id)
        .order_by(TaskAssignment.assigned_date.desc())
        .limit(30)
        .all()
    )
    completed_recent = [a for a in recent if a.status == AssignmentStatus.completed]

    # Avg completion time (minutes)
    times = []
    for a in completed_recent:
        if a.started_at and a.completed_at:
            delta = (a.completed_at - a.started_at).total_seconds() / 60
            times.append(delta)
    avg_minutes = round(sum(times) / len(times), 1) if times else None

    # Behavior: steps with most retries
    problem_steps = (
        db.query(
            TaskStep.title,
            func.avg(StepCompletion.retry_count).label("avg_retry"),
        )
        .join(StepCompletion, TaskStep.id == StepCompletion.step_id)
        .join(TaskAssignment, StepCompletion.assignment_id == TaskAssignment.id)
        .filter(TaskAssignment.assigned_to_id == user_id)
        .group_by(TaskStep.id)
        .order_by(func.avg(StepCompletion.retry_count).desc())
        .limit(3)
        .all()
    )

    return {
        "streak":               _streak_to_dict(streak, []),
        "avg_completion_minutes": avg_minutes,
        "recent_30_days": {
            "assigned":   len(recent),
            "completed":  len(completed_recent),
            "completion_rate": round(len(completed_recent) / len(recent) * 100) if recent else 0,
        },
        "steps_needing_attention": [
            {"step_title": row.title, "avg_retries": round(row.avg_retry, 1)}
            for row in problem_steps if row.avg_retry > 0
        ],
    }


# ── Admin — Task Templates ─────────────────────────────────────────────────────

def list_templates(db: Session, universe_id: Optional[int] = None,
                   active_only: bool = True) -> list:
    q = db.query(TaskTemplate)
    if active_only:
        q = q.filter(TaskTemplate.is_active == True)  # noqa: E712
    if universe_id is not None:
        q = q.filter(TaskTemplate.universe_id == universe_id)
    return [_template_to_dict(t) for t in q.order_by(TaskTemplate.created_at.desc()).all()]


def get_template(db: Session, template_id: int) -> Optional[dict]:
    t = db.query(TaskTemplate).filter(TaskTemplate.id == template_id).first()
    if not t:
        return None
    d = _template_to_dict(t)
    d["steps"] = [_step_to_dict(s) for s in t.steps]
    return d


def create_task_template(db: Session, data: dict, creator_id: int) -> dict:
    """
    data = {
      title, description, universe_id, estimated_minutes, complexity_level,
      steps: [{step_type, title, instruction, content, options, external_url, is_required}]
    }
    """
    steps_data = data.pop("steps", [])
    template = TaskTemplate(**data, created_by_id=creator_id)
    db.add(template)
    db.flush()

    for i, s in enumerate(steps_data):
        step = TaskStep(template_id=template.id, order_index=i, **s)
        db.add(step)

    db.commit()
    db.refresh(template)
    return get_template(db, template.id)


def update_task_template(db: Session, template_id: int, data: dict) -> Optional[dict]:
    t = db.query(TaskTemplate).filter(TaskTemplate.id == template_id).first()
    if not t:
        return None
    steps_data = data.pop("steps", None)
    for k, v in data.items():
        if hasattr(t, k):
            setattr(t, k, v)

    if steps_data is not None:
        # Replace steps
        for existing_step in t.steps:
            db.delete(existing_step)
        db.flush()
        for i, s in enumerate(steps_data):
            step = TaskStep(template_id=t.id, order_index=i, **s)
            db.add(step)

    db.commit()
    db.refresh(t)
    return get_template(db, t.id)


def delete_task_template(db: Session, template_id: int) -> bool:
    """
    Xóa template và tất cả bước (cascade).
    Assignments đã tạo từ template này không bị ảnh hưởng — chúng giữ snapshot bước riêng.
    Trả về True nếu xóa thành công, False nếu không tìm thấy.
    """
    t = db.query(TaskTemplate).filter(TaskTemplate.id == template_id).first()
    if not t:
        return False
    # Cascade delete steps first
    for step in t.steps:
        db.delete(step)
    db.flush()
    db.delete(t)
    db.commit()
    return True


# ── Admin — Assignment ────────────────────────────────────────────────────────

def assign_task(
    db: Session,
    template_id: int,
    user_id: int,
    admin_id: Optional[int],
    assigned_date: Optional[_date] = None,
    context_data: Optional[dict] = None,
) -> dict:
    if assigned_date is None:
        assigned_date = _date.today()

    # Check template exists
    t = db.query(TaskTemplate).filter(TaskTemplate.id == template_id).first()
    if not t:
        raise ValueError("Template not found")

    # Check user exists
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise ValueError("User not found")

    assignment = TaskAssignment(
        template_id=template_id,
        assigned_to_id=user_id,
        assigned_by_id=admin_id,
        assigned_date=assigned_date,
        due_date=assigned_date,
        context_data=context_data or {},
    )
    db.add(assignment)

    # Increment assigned count on streak
    streak = _get_or_create_streak(db, user_id)
    streak.total_tasks_assigned += 1

    db.commit()
    db.refresh(assignment)
    return _assignment_to_dict(assignment, include_steps=True, db=db)


def get_all_assignments(
    db: Session,
    user_id: Optional[int] = None,
    status: Optional[str] = None,
    date_from: Optional[_date] = None,
    date_to: Optional[_date] = None,
    limit: int = 50,
) -> list:
    # _assignment_to_dict() always touches .template, .template.steps and
    # .step_completions (even with include_steps=False) — eager-load them
    # here to avoid an N+1 query per assignment in the list below.
    q = db.query(TaskAssignment).options(
        joinedload(TaskAssignment.template).selectinload(TaskTemplate.steps),
        selectinload(TaskAssignment.step_completions),
    )
    if user_id:
        q = q.filter(TaskAssignment.assigned_to_id == user_id)
    if status:
        q = q.filter(TaskAssignment.status == status)
    if date_from:
        q = q.filter(TaskAssignment.assigned_date >= date_from)
    if date_to:
        q = q.filter(TaskAssignment.assigned_date <= date_to)
    results = q.order_by(TaskAssignment.assigned_date.desc()).limit(limit).all()
    return [_assignment_to_dict(a) for a in results]


# ── Admin — Team Overview ─────────────────────────────────────────────────────

def get_team_overview(db: Session) -> list:
    """
    Admin view: all staff members + their streak, accuracy, recent task status.
    Sorted by current_streak descending (leaderboard feel).
    """
    staff = db.query(User).filter(User.is_active == True).all()  # noqa: E712
    if not staff:
        return []
    user_ids = [u.id for u in staff]

    # Bulk-load streaks (avoid N+1 queries — one per staff member).
    streaks_by_user = {
        s.user_id: s
        for s in db.query(EmployeeStreak).filter(EmployeeStreak.user_id.in_(user_ids)).all()
    }
    for uid in user_ids:
        if uid not in streaks_by_user:
            streaks_by_user[uid] = _get_or_create_streak(db, uid)

    # Bulk-load today's assignments (avoid N+1) — keep earliest per user,
    # same tie-break as _get_today_assignment_obj's order_by(created_at.asc()).
    today = _date.today()
    today_assignments = (
        db.query(TaskAssignment)
        .filter(
            TaskAssignment.assigned_to_id.in_(user_ids),
            TaskAssignment.assigned_date == today,
            TaskAssignment.status != AssignmentStatus.completed,
        )
        .order_by(TaskAssignment.created_at.asc())
        .all()
    )
    today_by_user: dict = {}
    for a in today_assignments:
        today_by_user.setdefault(a.assigned_to_id, a)

    # Bulk-load badge counts (avoid N+1).
    badge_counts = dict(
        db.query(BadgeAward.user_id, func.count(BadgeAward.id))
        .filter(BadgeAward.user_id.in_(user_ids))
        .group_by(BadgeAward.user_id)
        .all()
    )

    result = []
    for user in staff:
        streak = streaks_by_user[user.id]
        today_assignment = today_by_user.get(user.id)
        badge_count = badge_counts.get(user.id, 0)

        result.append({
            "user_id":         user.id,
            "username":        user.username,
            "full_name":       user.full_name,
            "role":            user.role,
            "company_tier":    user.company_tier,
            "current_streak":  streak.current_streak,
            "accuracy_pct":    round(streak.accuracy_rate * 100, 1),
            "total_completed": streak.total_tasks_completed,
            "level_score":     streak.level_score,
            "badge_count":     badge_count,
            "today_status":    today_assignment.status if today_assignment else "NO_TASK",
        })

    result.sort(key=lambda x: (x["current_streak"], x["accuracy_pct"]), reverse=True)
    return result


# ── Admin — Behavior Insights ─────────────────────────────────────────────────

def get_behavior_insights(db: Session, limit: int = 20) -> dict:
    """
    Hệ thống tự học:
    - Bước nào nhân viên hay retry nhiều nhất? → thêm hướng dẫn
    - Bước nào mất nhiều thời gian nhất? → đơn giản hóa
    - Ai làm nhanh nhất? → nâng cấp nhiệm vụ
    """
    # Top steps by avg retry count
    slow_steps = (
        db.query(
            TaskStep.id,
            TaskStep.title,
            TaskStep.step_type,
            TaskTemplate.title.label("template_title"),
            func.avg(StepCompletion.retry_count).label("avg_retry"),
            func.avg(StepCompletion.hesitation_seconds).label("avg_hesitation"),
            func.count(StepCompletion.id).label("sample_count"),
        )
        .join(StepCompletion, TaskStep.id == StepCompletion.step_id)
        .join(TaskTemplate, TaskStep.template_id == TaskTemplate.id)
        .group_by(TaskStep.id)
        .order_by(func.avg(StepCompletion.retry_count).desc())
        .limit(limit)
        .all()
    )

    # Fastest employees
    fast_employees = (
        db.query(
            User.id,
            User.username,
            User.full_name,
            func.avg(
                func.julianday(TaskAssignment.completed_at) -
                func.julianday(TaskAssignment.started_at)
            ).label("avg_days"),
        )
        .join(TaskAssignment, User.id == TaskAssignment.assigned_to_id)
        .filter(
            TaskAssignment.status == AssignmentStatus.completed,
            TaskAssignment.started_at != None,  # noqa: E711
            TaskAssignment.completed_at != None,  # noqa: E711
        )
        .group_by(User.id)
        .order_by(func.avg(
            func.julianday(TaskAssignment.completed_at) -
            func.julianday(TaskAssignment.started_at)
        ).asc())
        .limit(5)
        .all()
    )

    return {
        "problem_steps": [
            {
                "step_id":         row.id,
                "step_title":      row.title,
                "template_title":  row.template_title,
                "step_type":       row.step_type,
                "avg_retries":     round(row.avg_retry, 2),
                "avg_hesitation_s": round(row.avg_hesitation, 1),
                "sample_count":    row.sample_count,
                "recommendation":  (
                    "Thêm video hướng dẫn 30 giây" if row.avg_retry > 1.5
                    else "Đơn giản hóa hướng dẫn"
                ),
            }
            for row in slow_steps if row.avg_retry > 0 or row.avg_hesitation > 30
        ],
        "fastest_employees": [
            {
                "user_id":    row.id,
                "username":   row.username,
                "full_name":  row.full_name,
                "avg_minutes": round(row.avg_days * 24 * 60, 1) if row.avg_days else None,
                "recommendation": "Sẵn sàng nhiệm vụ phức tạp hơn",
            }
            for row in fast_employees
        ],
    }


# ── Overdue Auto-Mark ──────────────────────────────────────────────────────────

def mark_overdue_assignments(db: Session) -> int:
    """
    Runs daily at startup.
    Any PENDING or IN_PROGRESS assignment whose due_date < today → mark OVERDUE.
    Returns count of newly marked-overdue assignments.
    """
    today = _date.today()
    expired = (
        db.query(TaskAssignment)
        .filter(
            TaskAssignment.status.in_([AssignmentStatus.pending, AssignmentStatus.in_progress]),
            TaskAssignment.due_date < today,
        )
        .all()
    )
    count = len(expired)
    for a in expired:
        a.status = AssignmentStatus.overdue
    if count:
        db.commit()
        logger.info(f"[EmployeeWorkflow] Marked {count} assignments as OVERDUE")
    return count


# ── Auto-Apply Behavior Suggestions ───────────────────────────────────────────

def auto_apply_behavior_suggestions(db: Session, min_sample: int = 5,
                                     retry_threshold: float = 1.5) -> int:
    """
    Hệ thống tự học → tự động hành động (không chỉ báo cáo):

    Nếu avg_retry > retry_threshold và sample_count >= min_sample:
      → Tự động thêm "[💡 Gợi ý: Đọc kỹ hướng dẫn bên dưới trước khi thực hiện]"
        vào đầu instruction của step đó (idempotent — không thêm lại nếu đã có).

    Nếu avg_hesitation > 60 giây:
      → Tự động thêm "[⏱ Bước này có thể mất 1–2 phút — đừng lo]"
        vào đầu instruction.

    Returns count of steps updated.
    """
    slow_steps = (
        db.query(
            TaskStep.id,
            func.avg(StepCompletion.retry_count).label("avg_retry"),
            func.avg(StepCompletion.hesitation_seconds).label("avg_hesitation"),
            func.count(StepCompletion.id).label("sample_count"),
        )
        .join(StepCompletion, TaskStep.id == StepCompletion.step_id)
        .group_by(TaskStep.id)
        .having(func.count(StepCompletion.id) >= min_sample)
        .all()
    )

    updated = 0
    for row in slow_steps:
        step = db.query(TaskStep).filter(TaskStep.id == row.id).first()
        if not step:
            continue

        current_instruction = step.instruction or ""
        addition = ""

        if row.avg_retry > retry_threshold:
            hint = "[💡 Gợi ý: Đọc kỹ hướng dẫn bên dưới trước khi thực hiện]"
            if hint not in current_instruction:
                addition = hint + "\n" + current_instruction
        elif row.avg_hesitation > 60:
            hint = "[⏱ Bước này có thể mất 1–2 phút — đừng lo]"
            if hint not in current_instruction:
                addition = hint + "\n" + current_instruction

        if addition:
            step.instruction = addition.strip()
            updated += 1

    if updated:
        db.commit()
        logger.info(f"[EmployeeWorkflow] Auto-applied behavior hints to {updated} steps")

    return updated


# ── AI Dynamic Question Generation ────────────────────────────────────────────

async def ai_generate_question_options(
    db: Session,
    user_id: int,
    assignment_id: int,
    step_id: int,
) -> list:
    """
    HỆ THỐNG CÂU HỎI TRẮC NGHIỆM ĐỘNG — thay đổi theo ngữ cảnh:

    Đọc từ context_data của assignment:
      - universe_id → arc stage (giai đoạn hiện tại), recent video performance
      - employee streak/tenure → độ sâu câu hỏi (mới/lâu năm)

    Rồi dùng Gemini AI generate options phù hợp ngữ cảnh.

    Returns list of options: [{emoji, label, value}]
    Fallback to step.options nếu AI fail.
    """
    from services.gemini_service import generate_text  # standard Gemini AI helper

    # Scoped to the requesting employee's own assignment — same ownership rule
    # as get_assignment_detail/start_assignment/complete_step/complete_assignment.
    assignment = db.query(TaskAssignment).filter(
        TaskAssignment.id == assignment_id,
        TaskAssignment.assigned_to_id == user_id,
    ).first()
    step = db.query(TaskStep).filter(TaskStep.id == step_id).first()

    if not assignment or not step:
        return step.options or [] if step else []

    context = assignment.context_data or {}
    universe_id = context.get("universe_id")
    video_title = context.get("video_title", "video hôm nay")
    video_number = context.get("video_number", "")

    # Employee tenure context
    streak = _get_or_create_streak(db, assignment.assigned_to_id)
    total_tasks = streak.total_tasks_completed
    if total_tasks < 10:
        depth = "mới (tuần đầu tiên) — câu hỏi cơ bản, giải thích nhiều"
        depth_level = "basic"
    elif total_tasks < 50:
        depth = "trung cấp (1–3 tháng) — câu hỏi vừa phải"
        depth_level = "intermediate"
    else:
        depth = "lâu năm (3+ tháng) — câu hỏi sâu, ít giải thích"
        depth_level = "expert"

    # Universe arc stage context
    arc_stage_info = ""
    recent_perf_info = ""
    if universe_id:
        try:
            from models.universe import MacroArc
            macro = db.query(MacroArc).filter(MacroArc.universe_id == universe_id).first()
            if macro and hasattr(macro, "current_stage"):
                arc_stage_info = f"Universe đang ở giai đoạn: {macro.current_stage.value}."
        except Exception:
            pass

        try:
            from models.universe import PerformanceMetric, Episode
            # Get episodes for this universe, then their recent metrics
            ep_ids = [
                e.id for e in db.query(Episode.id).filter(
                    Episode.universe_id == universe_id
                ).all()
            ]
            if ep_ids:
                recent_metrics = (
                    db.query(PerformanceMetric)
                    .filter(PerformanceMetric.episode_id.in_(ep_ids[-10:]))
                    .order_by(PerformanceMetric.created_at.desc())
                    .limit(3)
                    .all()
                )
                if recent_metrics:
                    views_list = [m.views for m in recent_metrics if m.views]
                    if views_list:
                        avg_recent = sum(views_list) / len(views_list)
                        if avg_recent < 1000:
                            recent_perf_info = "Video gần đây có view thấp (< 1000 view)."
                        elif avg_recent > 10000:
                            recent_perf_info = "Video gần đây đang viral (> 10000 view)."
        except Exception:
            pass

    prompt = f"""Bạn là hệ thống câu hỏi trắc nghiệm thông minh cho nhân viên content.

CONTEXT:
- Video cần làm hôm nay: {video_title} {('#' + str(video_number)) if video_number else ''}
- Nhân viên: {depth}
- {arc_stage_info}
- {recent_perf_info}

BƯỚC CẦN GENERATE CÂU HỎI:
Title: {step.title}
Hướng dẫn gốc: {step.instruction or '(không có)'}

YÊU CẦU:
Tạo ĐÚNG 4 lựa chọn trắc nghiệm phù hợp ngữ cảnh trên.
- Nếu nhân viên mới: câu hỏi cảm tính đơn giản, ít jargon
- Nếu lâu năm: câu hỏi sâu về kỹ thuật/strategy
- Nếu universe đang Biến Cố/Sa Ngã: hỏi về cảm xúc, tension
- Nếu video thấp view: thêm option so sánh với video trước
- Mỗi option có: emoji + label ngắn + value (snake_case)

Trả về JSON array:
[
  {{"emoji": "😄", "label": "Hay — xem cuốn", "value": "good_engaging"}},
  {{"emoji": "😐", "label": "Bình thường", "value": "neutral"}},
  {{"emoji": "😕", "label": "Có gì đó chưa ổn", "value": "something_off"}},
  {{"emoji": "🤔", "label": "Cần xem lại hook", "value": "hook_issue"}}
]

Chỉ trả JSON array, không giải thích thêm."""

    try:
        raw = await generate_text(prompt)
        import json as _json
        # Strip markdown fences if present
        raw = raw.strip()
        if raw.startswith("```"):
            raw = raw.split("```")[1]
            if raw.startswith("json"):
                raw = raw[4:]
        options = _json.loads(raw.strip())
        if isinstance(options, list) and len(options) >= 2:
            return options
    except Exception as exc:
        logger.warning(f"[EmployeeWorkflow] AI question generation failed: {exc}")

    # Fallback: return existing static options or a sensible default
    return step.options or [
        {"emoji": "😄", "label": "Hay — xem cuốn", "value": "good_engaging"},
        {"emoji": "😐", "label": "Bình thường", "value": "neutral"},
        {"emoji": "😕", "label": "Có gì đó chưa ổn", "value": "something_off"},
        {"emoji": "🤔", "label": "Cần xem lại", "value": "needs_review"},
    ]


# ── AUTO-REVIEW TASK — tự động giao việc khi video dựng xong ─────────────────

_REVIEW_TEMPLATE_TITLE = "__system__review_episode__"


def _get_or_create_review_template(db: Session) -> TaskTemplate:
    """Get or lazily create the system-level 'review episode' task template."""
    tmpl = db.query(TaskTemplate).filter(
        TaskTemplate.title == _REVIEW_TEMPLATE_TITLE,
        TaskTemplate.is_active == True,
    ).first()
    if tmpl:
        return tmpl

    tmpl = TaskTemplate(
        title=_REVIEW_TEMPLATE_TITLE,
        description=(
            "Nhiệm vụ hệ thống: Xem xét và duyệt tập vừa được FFmpeg pipeline dựng xong. "
            "Hoàn thành 3 bước: xem video → chạy QC → quyết định duyệt/từ chối."
        ),
        universe_id=None,
        created_by_id=None,
        estimated_minutes=15,
        complexity_level=2,
        is_active=True,
    )
    db.add(tmpl)
    db.flush()

    steps_data = [
        {
            "order_index": 0,
            "step_type":   StepType.link,
            "title":       "Xem video tập",
            "instruction": (
                "Mở và xem toàn bộ video rough cut vừa được dựng. "
                "Kiểm tra: hình ảnh rõ chưa, âm thanh khớp chưa, nhịp cắt có tự nhiên không."
            ),
            "content":     "▶ Mở video →",
            "is_required": True,
        },
        {
            "order_index": 1,
            "step_type":   StepType.link,
            "title":       "Xem báo cáo QC tự động",
            "instruction": (
                "Mở báo cáo QC (Quality Control) tự động. "
                "Đọc kỹ phần CRITICAL FAIL — nếu có thì KHÔNG được duyệt."
            ),
            "content":     "📋 Mở QC Report →",
            "is_required": True,
        },
        {
            "order_index": 2,
            "step_type":   StepType.question,
            "title":       "Quyết định",
            "instruction": (
                "Dựa trên video và QC report, quyết định tập này có đạt yêu cầu không? "
                "Nếu duyệt → Vào trang approve và bấm Duyệt. "
                "Nếu từ chối → Báo cáo cho founder biết lý do."
            ),
            "content":     None,
            "options": [
                {"emoji": "✅", "label": "Duyệt — video đạt yêu cầu",    "value": "approve"},
                {"emoji": "❌", "label": "Từ chối — cần làm lại",         "value": "reject"},
                {"emoji": "⚠️", "label": "Duyệt có điều kiện — cần sửa nhỏ", "value": "approve_with_note"},
            ],
            "is_required": True,
        },
    ]

    for s in steps_data:
        step = TaskStep(template_id=tmpl.id, **s)
        db.add(step)

    db.commit()
    db.refresh(tmpl)
    return tmpl


def auto_assign_review_task(db: Session, episode_id: int) -> Optional[dict]:
    """
    Tự động tạo nhiệm vụ 'duyệt tập' cho nhân viên khi rough_cut sẵn sàng.

    Logic chọn người:
      1. Lấy tất cả nhân viên (role=staff) đang active
      2. Fallback sang admin nếu không có staff nào
      3. Chọn người có ÍT pending task nhất hôm nay (cân bằng tải)

    Idempotent: Nếu đã có pending review task cho episode này → bỏ qua.

    Returns assignment info dict or None.
    """
    from models.universe import Episode
    from models.user import User as UserModel, UserRole

    ep = db.query(Episode).filter(Episode.id == episode_id).first()
    if not ep:
        logger.warning(f"[AutoReview] Episode {episode_id} not found, skipping auto-assign")
        return None

    # Idempotency: check for existing pending review task for this episode
    today = _date.today()
    existing_assignments = (
        db.query(TaskAssignment)
        .filter(
            TaskAssignment.assigned_date == today,
            TaskAssignment.status.in_([AssignmentStatus.pending, AssignmentStatus.in_progress]),
        )
        .all()
    )
    for a in existing_assignments:
        ctx = a.context_data or {}
        if ctx.get("episode_id") == episode_id and ctx.get("auto_review"):
            logger.info(f"[AutoReview] Episode {episode_id} already has pending review task — skip")
            return None

    # Find available staff (role=staff → company_tier 2-4, not admin)
    candidates = (
        db.query(UserModel)
        .filter(UserModel.is_active == True, UserModel.role == UserRole.staff)
        .all()
    )
    if not candidates:
        # Fallback: any active user
        candidates = db.query(UserModel).filter(UserModel.is_active == True).all()

    if not candidates:
        logger.warning(f"[AutoReview] No active users found, cannot auto-assign review for episode {episode_id}")
        return None

    # Pick least-busy: fewest pending/in-progress assignments today
    def _pending_count(user: UserModel) -> int:
        return (
            db.query(TaskAssignment)
            .filter(
                TaskAssignment.assigned_to_id == user.id,
                TaskAssignment.assigned_date == today,
                TaskAssignment.status.in_([AssignmentStatus.pending, AssignmentStatus.in_progress]),
            )
            .count()
        )

    best_user = min(candidates, key=_pending_count)

    # Get or create the system review template
    tmpl = _get_or_create_review_template(db)

    # Inject actual links into template context
    context_data = {
        "auto_review":     True,
        "episode_id":      episode_id,
        "universe_id":     ep.universe_id,
        "episode_number":  ep.episode_number,
        "video_url":       f"/api/production/episodes/{episode_id}/video",
        "qc_url":          f"/api/production/episodes/{episode_id}/qc",
        "approve_url":     f"/api/production/episodes/{episode_id}/approve",
        "note":            f"Tập #{ep.episode_number} vừa dựng xong — hệ thống tự giao.",
    }

    assignment = TaskAssignment(
        template_id=tmpl.id,
        assigned_to_id=best_user.id,
        assigned_by_id=None,   # system-created
        assigned_date=today,
        due_date=today,
        context_data=context_data,
    )
    db.add(assignment)

    streak = _get_or_create_streak(db, best_user.id)
    streak.total_tasks_assigned += 1

    db.commit()
    db.refresh(assignment)

    logger.info(
        f"[AutoReview] Auto-assigned review of episode {episode_id} "
        f"to {best_user.username} (assignment {assignment.id})"
    )

    return {
        "assignment_id":   assignment.id,
        "assigned_to_id":  best_user.id,
        "assigned_to":     best_user.username,
        "episode_id":      episode_id,
        "episode_number":  ep.episode_number,
        "universe_id":     ep.universe_id,
    }


def get_pending_reviews(db: Session, user_id: int) -> dict:
    """
    Danh sách các tập đang chờ duyệt — cho nhân viên xem.

    Trả về:
      - my_tasks: TaskAssignments của user này có episode_id trong context_data
      - unassigned: Episodes có status=rough_cut chưa có ai được assign hôm nay
    """
    from models.universe import Episode, EpisodeStatus

    today = _date.today()

    # My pending review assignments
    my_pending = (
        db.query(TaskAssignment)
        .filter(
            TaskAssignment.assigned_to_id == user_id,
            TaskAssignment.status.in_([AssignmentStatus.pending, AssignmentStatus.in_progress]),
        )
        .order_by(TaskAssignment.assigned_date.desc())
        .all()
    )
    my_review_tasks = [
        {
            "assignment_id":  a.id,
            "episode_id":     (a.context_data or {}).get("episode_id"),
            "episode_number": (a.context_data or {}).get("episode_number"),
            "universe_id":    (a.context_data or {}).get("universe_id"),
            "status":         a.status,
            "video_url":      (a.context_data or {}).get("video_url"),
            "qc_url":         (a.context_data or {}).get("qc_url"),
            "approve_url":    (a.context_data or {}).get("approve_url"),
            "assigned_date":  a.assigned_date.isoformat() if a.assigned_date else None,
        }
        for a in my_pending
        if (a.context_data or {}).get("auto_review")
    ]

    # All rough_cut episodes (system-wide, for context)
    rough_cut_eps = (
        db.query(Episode)
        .filter(Episode.status == EpisodeStatus.rough_cut)
        .order_by(Episode.updated_at.desc())
        .limit(20)
        .all()
    )

    return {
        "my_review_tasks":    my_review_tasks,
        "rough_cut_episodes": [
            {
                "episode_id":     ep.id,
                "episode_number": ep.episode_number,
                "universe_id":    ep.universe_id,
                "video_url":      f"/api/production/episodes/{ep.id}/video",
                "qc_url":         f"/api/production/episodes/{ep.id}/qc",
                "approve_url":    f"/api/production/episodes/{ep.id}/approve",
                "updated_at":     ep.updated_at.isoformat() if ep.updated_at else None,
            }
            for ep in rough_cut_eps
        ],
        "total_pending_review": len(rough_cut_eps),
    }

