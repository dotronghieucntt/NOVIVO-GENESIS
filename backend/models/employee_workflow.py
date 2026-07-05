"""
Module 24 — Giao diện Nhân viên (Employee Workflow Interface)

Triết lý: Hệ thống phía sau cực kỳ phức tạp — Giao diện phía trước cực kỳ đơn giản.
Nhân viên chỉ thấy: Việc cần làm hôm nay / Làm từng bước một / Copy paste là xong.

Models:
  TaskTemplate    — Mẫu quy trình (admin tạo một lần, dùng nhiều lần)
  TaskStep        — Bước trong quy trình (copy_paste, question, checklist, upload, review, link, post_check)
  TaskAssignment  — Giao việc: template + user + ngày
  StepCompletion  — Ghi nhận hoàn thành từng bước (kèm hành vi: hesitation, retry)
  EmployeeStreak  — Streak & accuracy tracking mỗi nhân viên
  BadgeDefinition — Định nghĩa huy hiệu (seeded at startup)
  BadgeAward      — Huy hiệu đã trao
  BehaviorLog     — Ghi nhận hành vi UI → hệ thống tự học
"""

import enum
from datetime import datetime, timezone
from database import Base
from sqlalchemy import (
    Column, Integer, String, Float, Boolean,
    DateTime, Text, ForeignKey, Enum as SAEnum, Date, JSON,
)
from sqlalchemy.orm import relationship


# ─── Enums ────────────────────────────────────────────────────────────────────

class StepType(str, enum.Enum):
    copy_paste = "copy_paste"    # Màn hình 2: hiện text, nút COPY
    question   = "question"      # Màn hình 3: trắc nghiệm thu thập thông tin
    checklist  = "checklist"     # Màn hình 4: auto check + xác nhận
    upload     = "upload"        # Hướng dẫn upload file
    review     = "review"        # Xem + xác nhận
    link       = "link"          # Click link đến tool bên ngoài
    post_check = "post_check"    # Màn hình 6: câu hỏi sau khi đăng (30 phút sau)


class AssignmentStatus(str, enum.Enum):
    pending     = "PENDING"
    in_progress = "IN_PROGRESS"
    completed   = "COMPLETED"
    overdue     = "OVERDUE"


class BadgeRequirement(str, enum.Enum):
    streak       = "streak"        # streak ngày liên tiếp
    accuracy     = "accuracy"      # tỷ lệ % không lỗi (0-100)
    tasks_count  = "tasks_count"   # tổng số task hoàn thành
    level        = "level"         # company_tier đạt được


# ─── TaskTemplate ─────────────────────────────────────────────────────────────

class TaskTemplate(Base):
    """
    Mẫu quy trình — admin tạo một lần, dùng nhiều lần.
    Mỗi template có nhiều TaskStep định nghĩa các bước cần làm.
    complexity_level (1-5): 1=cơ bản, 5=chuyên gia.
    """
    __tablename__ = "task_templates"

    id                = Column(Integer, primary_key=True, index=True)
    title             = Column(String(256), nullable=False)
    description       = Column(Text, nullable=True)
    universe_id       = Column(Integer, ForeignKey("universes.id"), nullable=True)
    created_by_id     = Column(Integer, ForeignKey("users.id"), nullable=True)
    estimated_minutes = Column(Integer, default=45)
    complexity_level  = Column(Integer, default=1)   # 1–5
    is_active         = Column(Boolean, default=True)
    created_at        = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at        = Column(DateTime, default=lambda: datetime.now(timezone.utc),
                               onupdate=lambda: datetime.now(timezone.utc))

    steps       = relationship("TaskStep", back_populates="template",
                               cascade="all, delete-orphan",
                               order_by="TaskStep.order_index")
    assignments = relationship("TaskAssignment", back_populates="template")


# ─── TaskStep ─────────────────────────────────────────────────────────────────

class TaskStep(Base):
    """
    Bước trong quy trình.
    - copy_paste: content = đoạn text cần copy. Nhân viên bấm COPY rồi xác nhận.
    - question: options = [{emoji, label, value}, ...]. Nhân viên chọn 1. Hệ thống học.
    - checklist: options = [{label, auto_check (bool)}, ...]. Hiện kết quả auto check.
    - link: external_url = link đến YouTube Studio / Drive / v.v.
    - post_check: câu hỏi sau khi đăng 30 phút.
    """
    __tablename__ = "task_steps"

    id           = Column(Integer, primary_key=True, index=True)
    template_id  = Column(Integer, ForeignKey("task_templates.id"), nullable=False)
    order_index  = Column(Integer, nullable=False, default=0)
    step_type    = Column(SAEnum(StepType), nullable=False, default=StepType.copy_paste)
    title        = Column(String(256), nullable=False)
    instruction  = Column(Text, nullable=True)         # hướng dẫn hiển thị cho nhân viên
    content      = Column(Text, nullable=True)         # text để copy (copy_paste steps)
    options      = Column(JSON, nullable=True)         # [{emoji, label, value}] cho question
    external_url = Column(String(512), nullable=True)  # cho link steps
    is_required  = Column(Boolean, default=True)
    created_at   = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    template    = relationship("TaskTemplate", back_populates="steps")
    completions = relationship("StepCompletion", back_populates="step")


# ─── TaskAssignment ───────────────────────────────────────────────────────────

class TaskAssignment(Base):
    """
    Giao việc: ai làm gì ngày nào.
    context_data: thông tin bổ sung truyền vào khi giao việc
      {universe_id, video_title, video_number, special_instructions, ...}
    """
    __tablename__ = "task_assignments"

    id             = Column(Integer, primary_key=True, index=True)
    template_id    = Column(Integer, ForeignKey("task_templates.id"), nullable=False)
    assigned_to_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    assigned_by_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    assigned_date  = Column(Date, nullable=False)
    due_date       = Column(Date, nullable=True)
    status         = Column(SAEnum(AssignmentStatus), default=AssignmentStatus.pending)
    context_data   = Column(JSON, nullable=True)   # {universe_id, video_title, ...}
    started_at     = Column(DateTime, nullable=True)
    completed_at   = Column(DateTime, nullable=True)
    created_at     = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    template         = relationship("TaskTemplate", back_populates="assignments")
    step_completions = relationship("StepCompletion", back_populates="assignment",
                                    cascade="all, delete-orphan")


# ─── StepCompletion ───────────────────────────────────────────────────────────

class StepCompletion(Base):
    """
    Ghi nhận nhân viên đã hoàn thành 1 bước.
    response: câu trả lời (cho question steps) — value của option đã chọn.
    hesitation_seconds: hệ thống đo thời gian từ lúc hiện bước đến lúc hoàn thành.
    retry_count: số lần bấm "copy lại" / "thử lại".
    → Hệ thống học từ hesitation + retry để phát hiện bước khó.
    """
    __tablename__ = "step_completions"

    id                 = Column(Integer, primary_key=True, index=True)
    assignment_id      = Column(Integer, ForeignKey("task_assignments.id"), nullable=False)
    step_id            = Column(Integer, ForeignKey("task_steps.id"), nullable=False)
    completed_at       = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    response           = Column(JSON, nullable=True)       # {value, label} cho question
    hesitation_seconds = Column(Integer, default=0)
    retry_count        = Column(Integer, default=0)

    assignment = relationship("TaskAssignment", back_populates="step_completions")
    step       = relationship("TaskStep", back_populates="completions")


# ─── EmployeeStreak ───────────────────────────────────────────────────────────

class EmployeeStreak(Base):
    """
    Streak và accuracy tracking mỗi nhân viên.
    accuracy_rate = error_free_count / total_tasks_completed (0.0–1.0).
    Công khai trong team → tạo healthy competition.
    """
    __tablename__ = "employee_streaks"

    id                    = Column(Integer, primary_key=True, index=True)
    user_id               = Column(Integer, ForeignKey("users.id"), unique=True, nullable=False)
    current_streak        = Column(Integer, default=0)
    longest_streak        = Column(Integer, default=0)
    last_completion_date  = Column(Date, nullable=True)
    total_tasks_completed = Column(Integer, default=0)
    total_tasks_assigned  = Column(Integer, default=0)
    error_free_count      = Column(Integer, default=0)   # hoàn thành không có retry
    accuracy_rate         = Column(Float, default=0.0)   # 0.0–1.0
    level_score           = Column(Integer, default=0)   # điểm tích lũy → level up
    created_at            = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at            = Column(DateTime, default=lambda: datetime.now(timezone.utc),
                                   onupdate=lambda: datetime.now(timezone.utc))


# ─── BadgeDefinition ──────────────────────────────────────────────────────────

class BadgeDefinition(Base):
    """
    Huy hiệu định nghĩa sẵn. Seeded at startup.
    requirement_type + requirement_value xác định điều kiện nhận huy hiệu.
    """
    __tablename__ = "badge_definitions"

    id                = Column(Integer, primary_key=True, index=True)
    code              = Column(String(64), unique=True, nullable=False)
    name              = Column(String(128), nullable=False)
    description       = Column(Text, nullable=True)
    emoji             = Column(String(16), nullable=True)
    requirement_type  = Column(SAEnum(BadgeRequirement), nullable=False)
    requirement_value = Column(Integer, nullable=False)
    is_active         = Column(Boolean, default=True)
    created_at        = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    awards = relationship("BadgeAward", back_populates="badge")


# ─── BadgeAward ───────────────────────────────────────────────────────────────

class BadgeAward(Base):
    """Huy hiệu đã trao cho nhân viên."""
    __tablename__ = "badge_awards"

    id         = Column(Integer, primary_key=True, index=True)
    user_id    = Column(Integer, ForeignKey("users.id"), nullable=False)
    badge_id   = Column(Integer, ForeignKey("badge_definitions.id"), nullable=False)
    awarded_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    badge = relationship("BadgeDefinition", back_populates="awards")


# ─── BehaviorLog ──────────────────────────────────────────────────────────────

class BehaviorLog(Base):
    """
    Ghi nhận hành vi nhân viên khi dùng giao diện → hệ thống tự học.
    action:
      step_viewed     — nhân viên thấy bước này
      copy_clicked    — bấm COPY lần đầu
      copy_again      — bấm COPY LẠI (= chưa hiểu cần copy gì)
      question_answered — trả lời câu hỏi trắc nghiệm
      step_completed  — hoàn thành bước
      task_completed  — hoàn thành toàn bộ nhiệm vụ
    action_data: {value, duration_ms, ...}
    """
    __tablename__ = "behavior_logs"

    id            = Column(Integer, primary_key=True, index=True)
    user_id       = Column(Integer, ForeignKey("users.id"), nullable=False)
    assignment_id = Column(Integer, ForeignKey("task_assignments.id"), nullable=True)
    step_id       = Column(Integer, ForeignKey("task_steps.id"), nullable=True)
    action        = Column(String(64), nullable=False)
    action_data   = Column(JSON, nullable=True)
    logged_at     = Column(DateTime, default=lambda: datetime.now(timezone.utc))
