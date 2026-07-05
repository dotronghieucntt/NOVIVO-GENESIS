"""
Module 13 — Staff Training Academy (Học viện đào tạo nhân sự)

Biến hệ thống thành Người Thầy + Huấn Luyện Viên song song với Người Giao Việc.
Vòng lặp: quan sát → phát hiện điểm yếu → giao bài tập → chấm → quan sát lại.

Models:
  StaffProfile     — Hồ sơ năng lực tự cập nhật của mỗi nhân viên
  SkillObservation — Tín hiệu quan sát từ mọi nguồn (check-in, task, exercise)
  StaffExercise    — Bài tập được giao (4 cấp độ)
  ExerciseSubmission — Bài nhân viên nộp, kèm chấm điểm AI
"""

import enum
import json
from datetime import datetime, timezone
from database import Base
from sqlalchemy import (
    Column, Integer, String, Float, Boolean,
    DateTime, Text, ForeignKey, Enum as SAEnum,
)
from sqlalchemy.orm import relationship


# ─── Enums ────────────────────────────────────────────────────────────────────

class ExerciseLevel(str, enum.Enum):
    observation = "observation"   # CẤP 1: Train mắt nhận biết kỹ thuật
    analysis    = "analysis"      # CẤP 2: Train tư duy phân tích
    practice    = "practice"      # CẤP 3: Train tay nghề thực chiến
    creativity  = "creativity"    # CẤP 4: Train phán đoán độc lập


class ExerciseStatus(str, enum.Enum):
    pending   = "pending"    # Chưa làm
    submitted = "submitted"  # Đã nộp, chờ chấm
    graded    = "graded"     # Đã chấm
    expired   = "expired"    # Quá hạn không nộp


class ExerciseSource(str, enum.Enum):
    weakness       = "weakness"        # Điểm yếu của nhân viên
    system_need    = "system_need"     # Nhu cầu của universe sắp tới
    failure_lesson = "failure_lesson"  # Từ Failure Library — lỗi lặp lại
    learning_loop  = "learning_loop"   # Từ bài học Module 12 cần củng cố
    manual         = "manual"          # Admin tạo tay


class ObservationSignal(str, enum.Enum):
    positive = "positive"   # +
    negative = "negative"   # −
    neutral  = "neutral"    # ~


class ObservationSource(str, enum.Enum):
    checkin_answer = "checkin_answer"  # Từ Active Learning Loop
    task_result    = "task_result"     # Từ kết quả task thực tế
    exercise_grade = "exercise_grade"  # Từ kết quả chấm bài
    staff_confirm  = "staff_confirm"   # Từ staff confirmation canvas
    manual         = "manual"          # Admin ghi nhận


# ─── Skill domains — 10 kỹ năng quan sát ─────────────────────────────────────
SKILL_DOMAINS = [
    { "key": "posting_timing",     "label": "Đăng đúng giờ",            "emoji": "🕐" },
    { "key": "thumbnail_quality",  "label": "Chọn thumbnail",            "emoji": "🖼️" },
    { "key": "qc_accuracy",        "label": "QC chính xác",              "emoji": "🔍" },
    { "key": "hook_recognition",   "label": "Nhận biết Hook",            "emoji": "⚡" },
    { "key": "retention_analysis", "label": "Phân tích Retention",       "emoji": "📊" },
    { "key": "transition_craft",   "label": "Nhịp điệu & Transition",    "emoji": "🎬" },
    { "key": "comment_pattern",    "label": "Đọc pattern comment",       "emoji": "💬" },
    { "key": "script_structure",   "label": "Cấu trúc kịch bản",         "emoji": "🏗️" },
    { "key": "data_speed",         "label": "Tốc độ xử lý dữ liệu",     "emoji": "⚡" },
    { "key": "creative_judgment",  "label": "Phán đoán sáng tạo",        "emoji": "🎯" },
]

SKILL_DOMAIN_KEYS = [s["key"] for s in SKILL_DOMAINS]


def _default_skills() -> str:
    """All skills start at 50.0 (neutral baseline)."""
    return json.dumps({k: 50.0 for k in SKILL_DOMAIN_KEYS})


def _empty_json_list() -> str:
    return json.dumps([])


def _empty_json_dict() -> str:
    return json.dumps({})


# ─── StaffProfile — auto-built, auto-updated hồ sơ năng lực ─────────────────

class StaffProfile(Base):
    """
    Hồ sơ kỹ năng của một nhân viên — hệ thống tự duy trì và cập nhật.

    skill_scores: JSON dict {domain_key → float 0-100}
    strengths:    JSON list [{key, label, score}] — top 3
    weaknesses:   JSON list [{key, label, score}] — bottom 3
    month_progress: JSON {month → avg_score} for trend
    """
    __tablename__ = "staff_profiles"

    id         = Column(Integer, primary_key=True, index=True)
    user_id    = Column(Integer, ForeignKey("users.id"), unique=True, nullable=False, index=True)

    # Skill matrix
    skill_scores  = Column(Text, default=_default_skills)    # JSON: {domain_key → 0-100}
    strengths     = Column(Text, default=_empty_json_list)   # JSON: [{key, label, emoji, score}]
    weaknesses    = Column(Text, default=_empty_json_list)   # JSON: [{key, label, emoji, score}]

    # Performance metrics
    task_speed_score   = Column(Float, default=50.0)   # 0-100 (percentile vs team)
    error_rate_score   = Column(Float, default=50.0)   # 0-100 (100 = no errors)
    overall_score      = Column(Float, default=50.0)   # weighted composite

    # Exercise tracking
    exercises_total     = Column(Integer, default=0)
    exercises_completed = Column(Integer, default=0)
    exercises_graded    = Column(Integer, default=0)
    avg_exercise_score  = Column(Float, default=0.0)

    # Progress over time
    month_progress = Column(Text, default=_empty_json_dict)  # JSON: {"2026-01": 52.4, ...}
    joined_at_score = Column(Float, default=50.0)             # Điểm khi mới vào

    # Status flags
    ready_for_complex = Column(Boolean, default=False)  # Sẵn sàng nhận việc phức tạp
    can_mentor_others = Column(Boolean, default=False)  # Đủ khả năng dạy người mới

    # Timestamps
    last_observed_at = Column(DateTime, nullable=True)
    updated_at       = Column(DateTime, default=lambda: datetime.now(timezone.utc),
                              onupdate=lambda: datetime.now(timezone.utc))

    # Relationships
    observations = relationship("SkillObservation", back_populates="staff_profile",
                                foreign_keys="SkillObservation.user_id",
                                primaryjoin="StaffProfile.user_id == SkillObservation.user_id")
    exercises    = relationship("StaffExercise",
                                primaryjoin="StaffProfile.user_id == StaffExercise.assigned_to",
                                foreign_keys="[StaffExercise.assigned_to]",
                                viewonly=True)


# ─── SkillObservation — tín hiệu thô, nguồn gốc của mọi điểm số ─────────────

class SkillObservation(Base):
    """
    Mỗi lần hệ thống quan sát nhân viên làm gì đó liên quan đến 1 kỹ năng,
    nó ghi lại một tín hiệu. Tổng hợp các tín hiệu → cập nhật skill_scores.

    value: float -1.0 (rất xấu) → 0.0 (trung lập) → +1.0 (xuất sắc)
    """
    __tablename__ = "skill_observations"

    id         = Column(Integer, primary_key=True, index=True)
    user_id    = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)

    skill_domain = Column(String(64), nullable=False)  # one of SKILL_DOMAIN_KEYS
    signal       = Column(SAEnum(ObservationSignal), nullable=False)
    value        = Column(Float, default=0.0)           # -1.0 → +1.0
    source       = Column(SAEnum(ObservationSource), nullable=False)
    source_id    = Column(Integer, nullable=True)        # FK to whatever source record
    notes        = Column(Text, nullable=True)

    observed_at  = Column(DateTime, default=lambda: datetime.now(timezone.utc), index=True)

    # Join to StaffProfile via user_id (non-FK relationship)
    staff_profile = relationship(
        "StaffProfile",
        primaryjoin="SkillObservation.user_id == StaffProfile.user_id",
        foreign_keys=[user_id],
        back_populates="observations",
        viewonly=True,
    )


# ─── StaffExercise — bài tập được giao ───────────────────────────────────────

class StaffExercise(Base):
    """
    Bài tập được hệ thống giao cho nhân viên, 4 cấp độ:
      1. Observation  — xem và mô tả
      2. Analysis     — so sánh và giải thích
      3. Practice     — áp dụng thực tế
      4. Creativity   — tự đề xuất + lý giải
    """
    __tablename__ = "staff_exercises"

    id          = Column(Integer, primary_key=True, index=True)
    assigned_to = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    universe_id = Column(Integer, ForeignKey("universes.id"), nullable=True)

    # Exercise content
    level            = Column(SAEnum(ExerciseLevel), nullable=False)
    skill_domain     = Column(String(64), nullable=False)  # which skill this trains
    title            = Column(String(256), nullable=False)
    instruction      = Column(Text, nullable=False)         # the actual exercise text
    reference_urls   = Column(Text, default=_empty_json_list)   # JSON: [url or episode_id]
    expected_outcome = Column(Text, nullable=True)           # what a good answer looks like
    hint             = Column(Text, nullable=True)           # optional hint from system

    # Why was this exercise generated?
    source     = Column(SAEnum(ExerciseSource), nullable=False, default=ExerciseSource.weakness)
    source_ref = Column(Text, default=_empty_json_dict)   # JSON context (lesson_id, failure_id, etc.)

    # Lifecycle
    status     = Column(SAEnum(ExerciseStatus), default=ExerciseStatus.pending, nullable=False)
    deadline   = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    # Relationships
    assignee    = relationship("User", foreign_keys=[assigned_to])
    submission  = relationship("ExerciseSubmission", back_populates="exercise",
                               uselist=False, cascade="all, delete-orphan")


# ─── ExerciseSubmission — bài nhân viên nộp ──────────────────────────────────

class ExerciseSubmission(Base):
    """
    Nhân viên nộp bài làm — AI chấm điểm, đưa feedback cụ thể.
    Kết quả chấm → tạo SkillObservation → cập nhật StaffProfile.
    """
    __tablename__ = "exercise_submissions"

    id          = Column(Integer, primary_key=True, index=True)
    exercise_id = Column(Integer, ForeignKey("staff_exercises.id"), nullable=False, unique=True)
    submitted_by = Column(Integer, ForeignKey("users.id"), nullable=False)

    # Submission content
    response_text = Column(Text, nullable=False)
    submitted_at  = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    # AI grading
    score             = Column(Float, nullable=True)        # 0-10
    feedback          = Column(Text, nullable=True)          # AI narrative feedback
    correct_elements  = Column(Text, default=_empty_json_list)    # JSON list of what was right
    improvement_areas = Column(Text, default=_empty_json_list)    # JSON list of what to fix
    graded_at         = Column(DateTime, nullable=True)

    # Relationships
    exercise = relationship("StaffExercise", back_populates="submission")
    submitter = relationship("User", foreign_keys=[submitted_by])
