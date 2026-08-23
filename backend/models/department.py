"""
NOVIVO GENESIS — Phong Ban AI (AI Department) Models

Tables:
  dept_sessions  — 1 phien lam viec cua phong ban cho 1 universe 1 ngay
  dept_tasks     — tung nhiem vu cu the cua moi persona trong phien
  trend_alerts   — canh bao xu huong tu Trend Spotter
"""
import enum
from datetime import datetime, timezone

from sqlalchemy import (
    Boolean, Column, DateTime, Enum as SAEnum,
    Float, ForeignKey, Integer, String, Text,
)
from sqlalchemy.orm import relationship

from database import Base


# ─── ENUMS ────────────────────────────────────────────────────────────────────

class PersonaRole(str, enum.Enum):
    creative_director = "creative_director"   # Giam doc sang tao (dung it, dung dung cho)
    content_manager   = "content_manager"     # Truong phong noi dung (workhorse hang ngay)
    senior_writer     = "senior_writer"       # Bien kich cao cap (draft dai)
    research_analyst  = "research_analyst"    # Nhan vien nghien cuu (song song)
    trend_spotter     = "trend_spotter"       # Nhan vien xu huong (lien tuc)
    qc                = "qc"                  # QC & Checklist (pass/fail)


class DeptSessionStatus(str, enum.Enum):
    running   = "running"     # Dang chay
    escalated = "escalated"   # Cho Creative Director duyet
    done      = "done"        # Hoan thanh
    failed    = "failed"      # That bai


class DeptTaskStatus(str, enum.Enum):
    pending = "pending"
    running = "running"
    done    = "done"
    failed  = "failed"


# ─── MODELS ───────────────────────────────────────────────────────────────────

class DeptSession(Base):
    """
    1 phien lam viec cua phong ban = chay day du workflow cho 1 universe.

    Workflow:
      Trend Spotter → Research Analyst → Senior Writer → QC → Content Manager
      → (neu can) Creative Director → run_orchestrator()
    """
    __tablename__ = "dept_sessions"

    id          = Column(Integer, primary_key=True, index=True)
    universe_id = Column(Integer, ForeignKey("universes.id"), nullable=False, index=True)
    session_date = Column(String(20), nullable=False)   # "2026-04-19"
    status       = Column(SAEnum(DeptSessionStatus), default=DeptSessionStatus.running, nullable=False)

    # ── Output cua tung persona (luu full text de debug / audit) ──────────────
    trend_report      = Column(Text, nullable=True)   # Trend Spotter output
    research_report   = Column(Text, nullable=True)   # Research Analyst output
    writer_draft      = Column(Text, nullable=True)   # Senior Writer draft
    qc_result         = Column(Text, nullable=True)   # QC JSON: {passed, items[]}
    creative_brief    = Column(Text, nullable=True)   # Content Manager synthesis
    director_notes    = Column(Text, nullable=True)   # Creative Director verdict (neu co)

    # ── Ket qua tich hop ───────────────────────────────────────────────────────
    escalated_to_director = Column(Boolean, default=False, nullable=False)
    episode_id_created    = Column(Integer, ForeignKey("episodes.id"), nullable=True)

    # ── Token / timing ─────────────────────────────────────────────────────────
    total_input_tokens  = Column(Integer, default=0)
    total_output_tokens = Column(Integer, default=0)
    started_at   = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    completed_at = Column(DateTime(timezone=True), nullable=True)
    error_msg    = Column(Text, nullable=True)

    tasks = relationship("DeptTask", back_populates="session", cascade="all, delete-orphan")


class DeptTask(Base):
    """
    Tung nhiem vu cu the ma 1 persona thuc hien trong 1 phien.
    Luu full input/output de audit va debug.
    """
    __tablename__ = "dept_tasks"

    id          = Column(Integer, primary_key=True, index=True)
    session_id  = Column(Integer, ForeignKey("dept_sessions.id"), nullable=False, index=True)
    persona_role = Column(SAEnum(PersonaRole), nullable=False)
    task_name    = Column(String(200), nullable=False)

    input_text  = Column(Text, nullable=True)
    output_text = Column(Text, nullable=True)
    status      = Column(SAEnum(DeptTaskStatus), default=DeptTaskStatus.pending, nullable=False)

    input_tokens  = Column(Integer, default=0)
    output_tokens = Column(Integer, default=0)
    duration_ms   = Column(Integer, nullable=True)

    created_at   = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    completed_at = Column(DateTime(timezone=True), nullable=True)

    session = relationship("DeptSession", back_populates="tasks")


class TrendAlert(Base):
    """
    Canh bao xu huong tu Trend Spotter.
    universe_id=None nghia la xu huong toan cau (ap dung cho moi universe).
    """
    __tablename__ = "trend_alerts"

    id          = Column(Integer, primary_key=True, index=True)
    universe_id = Column(Integer, ForeignKey("universes.id"), nullable=True, index=True)

    trend_title       = Column(String(300), nullable=False)
    trend_description = Column(Text, nullable=True)
    opportunity_score = Column(Float, default=0.0)   # 0-10 (do phu hop voi universe)
    universe_fit      = Column(Text, nullable=True)  # Giai thich tai sao phu hop
    recommended_action = Column(Text, nullable=True)  # De xuat hanh dong cu the

    scanned_at       = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    used_in_session_id = Column(Integer, ForeignKey("dept_sessions.id"), nullable=True)
