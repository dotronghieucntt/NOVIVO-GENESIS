"""
Academy Service — Học viện đào tạo nhân sự (Module 13)

Vòng lặp:
  observe staff behavior
  → update skill scores
  → detect weaknesses
  → generate targeted exercise
  → grade submission
  → observe again → never stops

Ba vai trò của hệ thống:
  1. Người giao việc  (routers/production, routers/orchestrator)
  2. Người thầy       ← academy_service (phân tích, giải thích)
  3. Huấn luyện viên  ← academy_service (giao bài tập, chấm điểm)
"""

import json
import asyncio
from datetime import datetime, timezone, timedelta
from utils.json_helpers import safe_json_loads
from typing import Optional
from sqlalchemy.orm import Session

from models.academy import (
    StaffProfile, SkillObservation, StaffExercise, ExerciseSubmission,
    ExerciseLevel, ExerciseStatus, ExerciseSource,
    ObservationSignal, ObservationSource,
    SKILL_DOMAINS, SKILL_DOMAIN_KEYS, _default_skills,
)
from services.gemini_service import generate_text

# ─── Constants ────────────────────────────────────────────────────────────────
DECAY_FACTOR      = 0.92          # Older observations count less (per week)
SCORE_FLOOR       = 5.0
SCORE_CEILING     = 99.0
EXERCISE_DEADLINE_DAYS = {
    ExerciseLevel.observation: 1,
    ExerciseLevel.analysis:    2,
    ExerciseLevel.practice:    3,
    ExerciseLevel.creativity:  5,
}

# Score thresholds
STRENGTH_THRESHOLD   = 70.0  # ≥ this → listed as strength
WEAKNESS_THRESHOLD   = 45.0  # ≤ this → listed as weakness
COMPLEX_TASK_THRESHOLD = 72.0   # overall_score to unlock complex tasks
MENTOR_THRESHOLD       = 82.0   # overall_score to mentor others


# ─── Profile management ───────────────────────────────────────────────────────

def get_or_create_profile(db: Session, user_id: int) -> StaffProfile:
    """Ensure a StaffProfile exists for this user."""
    profile = db.query(StaffProfile).filter(StaffProfile.user_id == user_id).first()
    if not profile:
        profile = StaffProfile(user_id=user_id)
        db.add(profile)
        db.commit()
        db.refresh(profile)
    return profile


def record_observation(
    db: Session,
    user_id: int,
    skill_domain: str,
    value: float,
    source: ObservationSource,
    source_id: Optional[int] = None,
    notes: Optional[str] = None,
) -> SkillObservation:
    """
    Record a raw skill signal from any part of the system.
    value: -1.0 (negative) → 0.0 (neutral) → +1.0 (positive)
    Automatically recalculates the profile after recording.
    """
    if skill_domain not in SKILL_DOMAIN_KEYS:
        return  # Silently ignore unknown domains

    value = max(-1.0, min(1.0, float(value)))
    signal = (ObservationSignal.positive if value > 0.1 else
              ObservationSignal.negative if value < -0.1 else
              ObservationSignal.neutral)

    obs = SkillObservation(
        user_id      = user_id,
        skill_domain = skill_domain,
        signal       = signal,
        value        = value,
        source       = source,
        source_id    = source_id,
        notes        = notes,
    )
    db.add(obs)
    db.commit()

    # Recalculate profile scores after each observation
    _recalculate_profile(db, user_id)
    return obs


def _recalculate_profile(db: Session, user_id: int):
    """
    Rebuild skill_scores from SkillObservation history.
    Recent observations are weighted more heavily (exponential decay by week).
    Final score = 50 + sum(weighted_value * 20) clamped to [5, 99].
    """
    profile = get_or_create_profile(db, user_id)
    now = datetime.now(timezone.utc)

    # Load all observations
    all_obs = (
        db.query(SkillObservation)
        .filter(SkillObservation.user_id == user_id)
        .order_by(SkillObservation.observed_at.asc())
        .all()
    )

    # Accumulate weighted signals per domain
    domain_accum = {k: [] for k in SKILL_DOMAIN_KEYS}
    for obs in all_obs:
        if obs.skill_domain not in domain_accum:
            continue
        # Age in weeks
        age_dt = obs.observed_at
        if age_dt.tzinfo is None:
            age_dt = age_dt.replace(tzinfo=timezone.utc)
        weeks_ago = max(0, (now - age_dt).days / 7)
        weight = DECAY_FACTOR ** weeks_ago
        domain_accum[obs.skill_domain].append((obs.value, weight))

    # Compute score per domain
    scores: dict[str, float] = {}
    for domain, signals in domain_accum.items():
        if not signals:
            scores[domain] = 50.0
            continue
        total_weight = sum(w for _, w in signals)
        weighted_sum = sum(v * w for v, w in signals)
        avg_signal   = weighted_sum / total_weight  # −1 → +1
        # Map to 5–99 range (baseline 50, signal ±20 pts max)
        score = 50.0 + avg_signal * 20.0
        scores[domain] = max(SCORE_FLOOR, min(SCORE_CEILING, score))

    # Sort for strengths/weaknesses
    sorted_domains = sorted(SKILL_DOMAINS, key=lambda d: scores.get(d["key"], 50.0), reverse=True)
    strengths  = [dict(**d, score=round(scores.get(d["key"], 50.0), 1))
                  for d in sorted_domains if scores.get(d["key"], 50.0) >= STRENGTH_THRESHOLD][:4]
    weaknesses = [dict(**d, score=round(scores.get(d["key"], 50.0), 1))
                  for d in reversed(sorted_domains) if scores.get(d["key"], 50.0) <= WEAKNESS_THRESHOLD][:4]

    overall = sum(scores.values()) / len(scores) if scores else 50.0

    # Track monthly progress
    month_key = now.strftime("%Y-%m")
    month_data = safe_json_loads(profile.month_progress, {})
    month_data[month_key] = round(overall, 1)

    # Exercise stats
    exs = db.query(StaffExercise).filter(StaffExercise.assigned_to == user_id).all()
    total     = len(exs)
    completed = sum(1 for e in exs if e.status in (ExerciseStatus.submitted, ExerciseStatus.graded))
    graded    = sum(1 for e in exs if e.status == ExerciseStatus.graded)
    subs      = db.query(ExerciseSubmission).filter(ExerciseSubmission.submitted_by == user_id).all()
    graded_subs = [s for s in subs if s.score is not None]
    avg_ex_score = (sum(s.score for s in graded_subs) / len(graded_subs)) if graded_subs else 0.0

    profile.skill_scores        = json.dumps({k: round(v, 1) for k, v in scores.items()})
    profile.strengths           = json.dumps(strengths)
    profile.weaknesses          = json.dumps(weaknesses)
    profile.overall_score       = round(overall, 1)
    profile.exercises_total     = total
    profile.exercises_completed = completed
    profile.exercises_graded    = graded
    profile.avg_exercise_score  = round(avg_ex_score, 1)
    profile.month_progress      = json.dumps(month_data)
    profile.ready_for_complex   = overall >= COMPLEX_TASK_THRESHOLD
    profile.can_mentor_others   = overall >= MENTOR_THRESHOLD
    profile.last_observed_at    = now

    db.commit()


# ─── Exercise generation ──────────────────────────────────────────────────────

async def generate_exercise(
    db: Session,
    user_id: int,
    source: ExerciseSource = ExerciseSource.weakness,
    source_ref: dict = None,
    level_override: Optional[ExerciseLevel] = None,
    universe_id: Optional[int] = None,
) -> Optional[StaffExercise]:
    """
    Generate a targeted exercise for a staff member using Gemini.

    Strategy:
      1. Load weaknesses from their profile
      2. Check Failure Library for recurring failure patterns
      3. Check pending lessons from learning_service
      4. Pick the most urgent skill gap
      5. Pick appropriate level based on current score
      6. Call Gemini to author the exercise
    """
    profile  = get_or_create_profile(db, user_id)
    weaknesses = safe_json_loads(profile.weaknesses, [])

    # Pick target skill — most urgent weakness first
    target_skill = None
    target_info  = None
    if weaknesses:
        worst = min(weaknesses, key=lambda w: w.get("score", 50.0))
        target_skill = worst["key"]
        target_info  = worst
    else:
        # No clear weakness — pick skill_scores to find lowest
        scores = safe_json_loads(profile.skill_scores, {})
        if scores:
            target_skill = min(scores, key=lambda k: scores[k])
            target_info = next((d for d in SKILL_DOMAINS if d["key"] == target_skill), None)

    if not target_skill:
        target_skill = "hook_recognition"
        target_info  = SKILL_DOMAINS[3]

    # Determine exercise level from current score
    if level_override:
        level = level_override
    else:
        score = safe_json_loads(profile.skill_scores, {}).get(target_skill, 50.0)
        if score < 35:
            level = ExerciseLevel.observation
        elif score < 50:
            level = ExerciseLevel.analysis
        elif score < 65:
            level = ExerciseLevel.practice
        else:
            level = ExerciseLevel.creativity

    # Gather context for Gemini
    failure_context = _get_failure_context(db)
    lesson_context  = _get_lesson_context(db)

    skill_label = target_info.get("label", target_skill) if target_info else target_skill
    skill_emoji = target_info.get("emoji", "") if target_info else ""

    level_descriptions = {
        ExerciseLevel.observation: "CẤP 1 — QUAN SÁT: Nhân viên xem tài liệu và mô tả/liệt kê. Mục tiêu: train mắt nhận biết.",
        ExerciseLevel.analysis:    "CẤP 2 — PHÂN TÍCH: So sánh 2 tình huống và giải thích nguyên nhân. Mục tiêu: train tư duy.",
        ExerciseLevel.practice:    "CẤP 3 — THỰC HÀNH: Áp dụng kỹ thuật vào video/tình huống thật. Báo lại kết quả.",
        ExerciseLevel.creativity:  "CẤP 4 — SÁNG TẠO: Tự đề xuất giải pháp với lý giải chi tiết. Train phán đoán độc lập.",
    }

    prompt = f"""Bạn là Huấn Luyện Viên của hệ thống sản xuất nội dung video.

THÔNG TIN NHÂN VIÊN:
- Kỹ năng cần cải thiện: {skill_emoji} {skill_label}
- Điểm hiện tại: {safe_json_loads(profile.skill_scores, {}).get(target_skill, 50):.1f}/100
- Cấp độ bài tập: {level_descriptions[level]}
- Overall score: {profile.overall_score:.1f}/100

{failure_context}
{lesson_context}

YÊU CẦU:
Tạo 1 bài tập cụ thể để cải thiện kỹ năng "{skill_label}" theo cấp độ đã nêu.

Bài tập phải:
- Có mục tiêu rõ ràng, đo lường được
- Cụ thể (không chung chung)
- Phù hợp cấp độ
- Có thể hoàn thành trong thời hạn phù hợp

Trả về JSON (chỉ JSON, không giải thích):
{{
  "title": "Tiêu đề bài tập ngắn gọn",
  "instruction": "Hướng dẫn chi tiết cho nhân viên làm gì, bước nào, nộp gì",
  "expected_outcome": "Mô tả một bài làm tốt trông như thế nào",
  "hint": "Gợi ý nhẹ (không giải đáp hẳn)",
  "skill_domain": "{target_skill}"
}}"""

    try:
        raw = await generate_text(prompt, temperature=0.7, system_instruction="Trả về JSON thuần túy, không markdown, không giải thích.")
        raw = raw.strip().strip("```json").strip("```").strip()
        data = json.loads(raw)
    except Exception:
        # Fallback static exercise
        data = {
            "title":            f"Bài tập nhận biết: {skill_label}",
            "instruction":      f"Xem lại 3 video gần nhất của bất kỳ universe nào. Ghi chú cụ thể cách từng video xử lý '{skill_label}'. So sánh điểm khác biệt giữa video hiệu quả và không hiệu quả.",
            "expected_outcome": f"Danh sách ít nhất 5 quan sát cụ thể về '{skill_label}', kèm phân tích tại sao mỗi cách tiếp cận đúng/sai.",
            "hint":             "Chú ý đến chi tiết nhỏ, không chỉ nhìn vào con số view tổng.",
            "skill_domain":     target_skill,
        }

    deadline = datetime.now(timezone.utc) + timedelta(days=EXERCISE_DEADLINE_DAYS.get(level, 2))

    exercise = StaffExercise(
        assigned_to      = user_id,
        universe_id      = universe_id,
        level            = level,
        skill_domain     = data.get("skill_domain", target_skill),
        title            = data.get("title", "Bài tập"),
        instruction      = data.get("instruction", ""),
        expected_outcome = data.get("expected_outcome"),
        hint             = data.get("hint"),
        source           = source,
        source_ref       = json.dumps(source_ref or {}),
        deadline         = deadline,
        status           = ExerciseStatus.pending,
    )
    db.add(exercise)

    # Update exercise count on profile
    profile = get_or_create_profile(db, user_id)
    profile.exercises_total = (profile.exercises_total or 0) + 1
    db.commit()
    db.refresh(exercise)
    return exercise


def _get_failure_context(db: Session) -> str:
    """Fetch top recurring failures from Failure Library for exercise context."""
    try:
        from models.universe import FailureEntry
        recent = (
            db.query(FailureEntry)
            .order_by(FailureEntry.created_at.desc())
            .limit(3)
            .all()
        )
        if not recent:
            return ""
        items = "\n".join(f"- {f.failure_type}: {f.what_happened[:100]}" for f in recent)
        return f"\nLỖI GẦN ĐÂY TỪ FAILURE LIBRARY:\n{items}\n"
    except Exception:
        return ""


def _get_lesson_context(db: Session) -> str:
    """Fetch hypothesis-level lessons (need more confirmation) for exercise context."""
    try:
        from models.learning import StructuredLesson, LessonStatus
        lessons = (
            db.query(StructuredLesson)
            .filter(StructuredLesson.status == LessonStatus.hypothesis)
            .order_by(StructuredLesson.created_at.desc())
            .limit(2)
            .all()
        )
        if not lessons:
            return ""
        items = "\n".join(f"- {l.bai_hoc[:100]}" for l in lessons)
        return f"\nBÀI HỌC CẦN KIỂM CHỨNG THÊM:\n{items}\n"
    except Exception:
        return ""


# ─── Grading ─────────────────────────────────────────────────────────────────

async def grade_submission(db: Session, submission_id: int) -> ExerciseSubmission:
    """
    AI grades a submission:
      1. Compare response vs expected_outcome
      2. Identify correct elements and areas to improve
      3. Generate specific, non-judgmental feedback
      4. Create SkillObservation from result
      5. Recalculate profile
    """
    sub = db.query(ExerciseSubmission).filter(ExerciseSubmission.id == submission_id).first()
    if not sub or sub.score is not None:
        return sub  # Already graded

    exercise = sub.exercise
    skill_info = next((d for d in SKILL_DOMAINS if d["key"] == exercise.skill_domain), {})
    skill_label = skill_info.get("label", exercise.skill_domain)

    prompt = f"""Bạn là Người Thầy chấm bài cho nhân viên.

BÀI TẬP: {exercise.title}
KỸ NĂNG RÈN LUYỆN: {skill_label}
CẤP ĐỘ: {exercise.level.value}

HƯỚNG DẪN BÀI TẬP:
{exercise.instruction}

ĐÁP ÁN THAM KHẢO (tiêu chuẩn bài tốt):
{exercise.expected_outcome or "Không có đáp án tham khảo — chấm theo chuẩn thực tế"}

BÀI LÀM CỦA NHÂN VIÊN:
{sub.response_text}

NGUYÊN TẮC CHẤM:
- Không phán xét nhân viên — chỉ đánh giá bài làm
- Không chung chung — phải cụ thể
- Feedback mang tính xây dựng
- Điểm từ 0-10 (10 = hoàn hảo)

Trả về JSON thuần túy:
{{
  "score": 7.5,
  "feedback": "Phân tích chi tiết bài làm, điểm tốt và cần cải thiện, lời khuyên cụ thể",
  "correct_elements": ["điều này làm tốt", "điều kia cũng đúng"],
  "improvement_areas": ["cần chú ý điều này", "lần sau thử cách này"],
  "observation_value": 0.4
}}
(observation_value: -1.0 đến +1.0, thể hiện tín hiệu kỹ năng từ bài làm này)"""

    try:
        raw = await generate_text(prompt, temperature=0.4,
                                  system_instruction="Trả về JSON thuần túy, không markdown.")
        raw = raw.strip().strip("```json").strip("```").strip()
        data = json.loads(raw)
    except Exception:
        # Fallback grading
        response_len = len(sub.response_text.strip())
        base_score = min(6.0, 3.0 + response_len / 200)
        data = {
            "score":             base_score,
            "feedback":          "Bài làm đã được ghi nhận. Hãy tiếp tục thực hành để cải thiện.",
            "correct_elements":  ["Đã hoàn thành bài tập"],
            "improvement_areas": ["Cần chi tiết và phân tích sâu hơn"],
            "observation_value": (base_score - 5) / 5,
        }

    now = datetime.now(timezone.utc)
    sub.score             = round(max(0.0, min(10.0, float(data.get("score", 5.0)))), 1)
    sub.feedback          = data.get("feedback", "")
    sub.correct_elements  = json.dumps(data.get("correct_elements", []))
    sub.improvement_areas = json.dumps(data.get("improvement_areas", []))
    sub.graded_at         = now

    exercise.status = ExerciseStatus.graded
    db.commit()

    # Record skill observation from grade
    obs_value = float(data.get("observation_value", (sub.score - 5) / 5))
    record_observation(
        db,
        user_id      = sub.submitted_by,
        skill_domain = exercise.skill_domain,
        value        = obs_value,
        source       = ObservationSource.exercise_grade,
        source_id    = sub.id,
        notes        = f"Bài tập cấp {exercise.level.value}: điểm {sub.score}/10",
    )

    return sub


# ─── Team exercise ────────────────────────────────────────────────────────────

async def generate_team_exercise(
    db: Session,
    reason: str,
    skill_domain: str,
    failure_entry_id: Optional[int] = None,
    all_staff_ids: Optional[list[int]] = None,
) -> list[StaffExercise]:
    """
    Generate the same exercise for multiple staff members.
    Used when a Failure Library pattern affects the whole team.
    """
    if not all_staff_ids:
        # Get all active staff IDs
        from models.user import User, UserRole
        users = db.query(User).filter(
            User.role == UserRole.staff,
            User.is_active == True,
        ).all()
        all_staff_ids = [u.id for u in users]

    source_ref = {"failure_entry_id": failure_entry_id, "reason": reason}
    exercises  = []
    for uid in all_staff_ids:
        ex = await generate_exercise(
            db,
            user_id     = uid,
            source      = ExerciseSource.failure_lesson,
            source_ref  = source_ref,
            level_override = ExerciseLevel.observation,  # Team exercises start at observation
        )
        if ex:
            exercises.append(ex)
    return exercises


# ─── Queries ──────────────────────────────────────────────────────────────────

def get_staff_profile(db: Session, user_id: int) -> dict:
    """Full profile with parsed JSON fields for API response."""
    profile = get_or_create_profile(db, user_id)
    skills_raw = safe_json_loads(profile.skill_scores, {})
    skills_annotated = []
    for d in SKILL_DOMAINS:
        skills_annotated.append({
            **d,
            "score":  round(skills_raw.get(d["key"], 50.0), 1),
        })

    # Monthly progress as list for charting
    month_data = safe_json_loads(profile.month_progress, {})
    progress_series = [{"month": k, "score": v} for k, v in sorted(month_data.items())]

    return {
        "user_id":            profile.user_id,
        "overall_score":      profile.overall_score,
        "skills":             skills_annotated,
        "strengths":          safe_json_loads(profile.strengths, []),
        "weaknesses":         safe_json_loads(profile.weaknesses, []),
        "task_speed_score":   profile.task_speed_score,
        "error_rate_score":   profile.error_rate_score,
        "exercises_total":    profile.exercises_total,
        "exercises_completed": profile.exercises_completed,
        "exercises_graded":   profile.exercises_graded,
        "avg_exercise_score": profile.avg_exercise_score,
        "progress_series":    progress_series,
        "ready_for_complex":  profile.ready_for_complex,
        "can_mentor_others":  profile.can_mentor_others,
        "last_observed_at":   profile.last_observed_at.isoformat() if profile.last_observed_at else None,
    }


def get_my_exercises(db: Session, user_id: int, status: Optional[str] = None) -> list:
    """Get exercises assigned to a user, optionally filtered by status."""
    q = db.query(StaffExercise).filter(StaffExercise.assigned_to == user_id)
    if status:
        try:
            q = q.filter(StaffExercise.status == ExerciseStatus(status))
        except ValueError:
            pass
    return q.order_by(StaffExercise.created_at.desc()).all()


def get_team_leaderboard(db: Session) -> list[dict]:
    """All staff profiles ordered by overall_score (for admin leaderboard)."""
    from models.user import User
    profiles = (
        db.query(StaffProfile, User)
        .join(User, StaffProfile.user_id == User.id)
        .order_by(StaffProfile.overall_score.desc())
        .all()
    )
    result = []
    for profile, user in profiles:
        result.append({
            "user_id":          user.id,
            "username":         user.username,
            "full_name":        user.full_name,
            "overall_score":    profile.overall_score,
            "ready_for_complex": profile.ready_for_complex,
            "can_mentor_others": profile.can_mentor_others,
            "exercises_completed": profile.exercises_completed,
            "avg_exercise_score": profile.avg_exercise_score,
            "strengths":        safe_json_loads(profile.strengths, []),
            "weaknesses":       safe_json_loads(profile.weaknesses, []),
        })
    return result


def expire_overdue_exercises(db: Session) -> int:
    """Mark past-deadline exercises as expired. Returns count."""
    now = datetime.now(timezone.utc)
    overdue = (
        db.query(StaffExercise)
        .filter(
            StaffExercise.status == ExerciseStatus.pending,
            StaffExercise.deadline < now,
        )
        .all()
    )
    for ex in overdue:
        ex.status = ExerciseStatus.expired
        # Negative observation for not completing
        record_observation(
            db,
            user_id      = ex.assigned_to,
            skill_domain = ex.skill_domain,
            value        = -0.2,
            source       = ObservationSource.task_result,
            source_id    = ex.id,
            notes        = "Bài tập quá hạn, không nộp",
        )
    db.commit()
    return len(overdue)


def get_academy_stats(db: Session) -> dict:
    """System-wide academy health stats."""
    total_profiles    = db.query(StaffProfile).count()
    total_exercises   = db.query(StaffExercise).count()
    total_submissions = db.query(ExerciseSubmission).count()
    graded_subs       = db.query(ExerciseSubmission).filter(ExerciseSubmission.score.isnot(None)).all()
    avg_score         = (sum(s.score for s in graded_subs) / len(graded_subs)) if graded_subs else 0.0
    ready_count       = db.query(StaffProfile).filter(StaffProfile.ready_for_complex == True).count()
    mentor_count      = db.query(StaffProfile).filter(StaffProfile.can_mentor_others == True).count()

    completion_rate = round(total_submissions / total_exercises * 100, 1) if total_exercises > 0 else 0.0

    return {
        "total_staff_profiles": total_profiles,
        "total_exercises":      total_exercises,
        "total_submissions":    total_submissions,
        "completion_rate_pct":  completion_rate,
        "avg_grade":            round(avg_score, 1),
        "staff_ready_for_complex": ready_count,
        "staff_can_mentor":     mentor_count,
    }
