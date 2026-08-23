"""
NOVIVO GENESIS Universe Engine — Giá Trị & Chân Lý (Values & Truth Layer)

This module encodes the "conscience layer" of every universe. Content generated
by the Orchestrator must pass 3 mandatory value questions before being approved.

Two models:
  UniversalTruth   — global truth library (7 categories, seeded at startup)
  UniverseValues   — per-universe value configuration (1 row per universe)
"""

from database import Base
from sqlalchemy import (
    Column, Integer, String, Text, Float, Boolean,
    DateTime, ForeignKey, JSON, Enum as SAEnum,
)
from sqlalchemy.orm import relationship
from datetime import datetime, timezone
import enum


class TruthCategory(str, enum.Enum):
    thoi_gian   = "thoi_gian"    # Về Thời Gian
    quyen_luc   = "quyen_luc"    # Về Quyền Lực
    su_thay_doi = "su_thay_doi"  # Về Sự Thay Đổi
    mat_mat     = "mat_mat"      # Về Mất Mát
    con_nguoi   = "con_nguoi"    # Về Con Người
    he_thong    = "he_thong"     # Về Hệ Thống
    y_nghia     = "y_nghia"      # Về Ý Nghĩa


class UniversalTruth(Base):
    """
    Kho Chân Lý — Universal Truth Library.
    Truths that have been true for 2000+ years and will remain true forever.
    Seeded at startup; Founder can add custom ones.
    """
    __tablename__ = "universal_truths"

    id                   = Column(Integer, primary_key=True, index=True)
    truth_id             = Column(String(16), unique=True, nullable=False, index=True)  # e.g. TRU_001
    category             = Column(SAEnum(TruthCategory), nullable=False, index=True)
    statement            = Column(Text, nullable=False)          # The truth statement
    origins              = Column(JSON, nullable=True)           # list of source citations
    life_manifestations  = Column(JSON, nullable=True)           # real-world examples
    emotion_created      = Column(String(128), nullable=True)    # emotion this truth triggers
    demographic          = Column(String(256), nullable=True)    # who resonates most
    strongest_in_phases  = Column(JSON, nullable=True)           # list of UniversePhase values
    used_in_videos       = Column(JSON, nullable=True)           # list of video/episode IDs
    share_rate           = Column(Float, nullable=True)          # average share rate when used
    is_active            = Column(Boolean, default=True)
    created_at           = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at           = Column(DateTime, onupdate=lambda: datetime.now(timezone.utc))


class UniverseValues(Base):
    """
    Giá Trị Vũ Trụ — Per-universe value configuration.
    One row per universe. Auto-created with defaults on first access.
    """
    __tablename__ = "universe_values"

    id                 = Column(Integer, primary_key=True, index=True)
    universe_id        = Column(Integer, ForeignKey("universes.id"), unique=True, nullable=False, index=True)
    core_values        = Column(JSON, nullable=True)    # list of value strings, e.g. ["Kiên nhẫn", "Công bằng"]
    central_truth      = Column(Text, nullable=True)    # The single truth this universe embodies
    lesson_per_episode = Column(Text, nullable=True)    # What viewer should feel/learn each ep
    forbidden          = Column(Text, nullable=True)    # Điều cấm kỵ — what this universe must NEVER do
    value_matrix       = Column(JSON, nullable=True)    # custom emotion×phase matrix config
    created_at         = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at         = Column(DateTime, onupdate=lambda: datetime.now(timezone.utc))
