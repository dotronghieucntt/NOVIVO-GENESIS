"""
Module 13-SOP — Standard Operating Procedures (Quy Trình Làm Việc Chuẩn)

Vai trò 1 trong vòng lặp đào tạo: NGƯỜI GIAO VIỆC
  → Mỗi loại nhiệm vụ có 1 SOP chuẩn:
       - Làm gì
       - Làm thế nào
       - Thứ tự các bước
       - Tiêu chuẩn đầu ra

Models:
  SOP            — Quy trình chuẩn (steps embedded as JSON)
  SOPAssignment  — Giao SOP cho nhân viên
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

class SOPCategory(str, enum.Enum):
    production  = "production"   # Làm video: quay, dựng
    qc          = "qc"           # Kiểm tra chất lượng
    publishing  = "publishing"   # Đăng tải, lên lịch
    analytics   = "analytics"    # Đọc số liệu, báo cáo
    planning    = "planning"     # Lên kế hoạch nội dung
    training    = "training"     # Tự đào tạo, học bài
    other       = "other"


class SOPAssignmentStatus(str, enum.Enum):
    pending     = "pending"       # Chưa bắt đầu
    in_progress = "in_progress"   # Đang làm
    completed   = "completed"     # Hoàn thành
    overdue     = "overdue"       # Quá hạn


def _empty_list() -> str:
    return json.dumps([])


# ─── SOP — Quy trình chuẩn ────────────────────────────────────────────────────

class SOP(Base):
    """
    Một quy trình làm việc chuẩn.

    steps: JSON list of {
        step_num: int,
        what: str,           # Làm gì
        how: str,            # Làm thế nào
        standard: str,       # Tiêu chuẩn đầu ra
        duration_minutes: int,
        tips: str (optional)
    }
    """
    __tablename__ = "sops"

    id          = Column(Integer, primary_key=True, index=True)
    title       = Column(String(256), nullable=False)
    description = Column(Text, nullable=True)
    category    = Column(SAEnum(SOPCategory), nullable=False, default=SOPCategory.other)
    version     = Column(String(16), default="1.0")

    # Steps embedded as JSON — no separate table needed
    steps       = Column(Text, nullable=False, default=_empty_list)

    # Which skill domain this SOP primarily trains
    skill_domain = Column(String(64), nullable=True)

    # Universe scoping (optional — None = applies to all)
    universe_id = Column(Integer, ForeignKey("universes.id"), nullable=True, index=True)

    is_active   = Column(Boolean, default=True)
    created_by  = Column(Integer, ForeignKey("users.id"), nullable=True)
    created_at  = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at  = Column(DateTime, onupdate=lambda: datetime.now(timezone.utc))

    # Relationships
    assignments = relationship("SOPAssignment", back_populates="sop",
                               cascade="all, delete-orphan")
    creator     = relationship("User", foreign_keys=[created_by])


# ─── SOPAssignment — Giao SOP cho nhân viên ──────────────────────────────────

class SOPAssignment(Base):
    """
    Một nhân viên được giao một SOP để thực hiện.

    Khi hoàn thành:
      → Hệ thống tự tạo SkillObservation (task_result) cho skill_domain của SOP
      → Cập nhật StaffProfile
    """
    __tablename__ = "sop_assignments"

    id          = Column(Integer, primary_key=True, index=True)
    sop_id      = Column(Integer, ForeignKey("sops.id"), nullable=False, index=True)
    assigned_to = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    assigned_by = Column(Integer, ForeignKey("users.id"), nullable=True)

    episode_id  = Column(Integer, ForeignKey("episodes.id"), nullable=True)  # Optional context

    # Lifecycle
    status       = Column(SAEnum(SOPAssignmentStatus), default=SOPAssignmentStatus.pending, nullable=False)
    assigned_at  = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    due_at       = Column(DateTime, nullable=True)
    started_at   = Column(DateTime, nullable=True)
    completed_at = Column(DateTime, nullable=True)

    # Staff feedback on completion
    self_rating  = Column(Integer, nullable=True)   # 1-5: nhân viên tự đánh giá
    notes        = Column(Text, nullable=True)        # ghi chú khi hoàn thành

    # Relationships
    sop      = relationship("SOP", back_populates="assignments")
    assignee = relationship("User", foreign_keys=[assigned_to])
    assigner = relationship("User", foreign_keys=[assigned_by])
