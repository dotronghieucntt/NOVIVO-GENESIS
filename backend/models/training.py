"""
NOVIVO GENESIS Training Chatbot — Database Models
3-phase flow: collect → extract → confirm
"""
from database import Base
from sqlalchemy import (
    Column, Integer, String, Text, Boolean,
    DateTime, ForeignKey, JSON, Enum as SAEnum
)
from sqlalchemy.orm import relationship
from datetime import datetime, timezone
import enum


class TrainingSessionStatus(str, enum.Enum):
    collecting = "collecting"   # Pha 1: đang hỏi chuyện
    extracted  = "extracted"    # Pha 2: đã trích xuất JSON, chờ duyệt
    confirmed  = "confirmed"    # Pha 3: đã lưu vào DB
    discarded  = "discarded"    # User bỏ qua


class StyleCategory(str, enum.Enum):
    visual      = "visual"      # Màu sắc, font, bố cục
    audio       = "audio"       # Nhạc nền, SFX, giọng đọc style
    narrative   = "narrative"   # Tone kể chuyện
    transition  = "transition"  # Kiểu chuyển cảnh
    branding    = "branding"    # Logo, watermark, CTA


class TrainingSession(Base):
    """Mỗi cuộc hội thoại huấn luyện = 1 session."""
    __tablename__ = "training_sessions"

    id           = Column(Integer, primary_key=True, index=True)
    universe_id  = Column(Integer, ForeignKey("universes.id", ondelete="SET NULL"), nullable=True)
    created_by   = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)

    status       = Column(SAEnum(TrainingSessionStatus), default=TrainingSessionStatus.collecting, nullable=False)
    title        = Column(String(200), nullable=True)  # Auto-generated from first user message

    # Pha 2 output — raw extracted JSON
    extracted_json  = Column(JSON, nullable=True)
    # Summary shown to user before confirm
    extraction_summary = Column(Text, nullable=True)

    # Timestamps
    created_at   = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    extracted_at = Column(DateTime(timezone=True), nullable=True)
    confirmed_at = Column(DateTime(timezone=True), nullable=True)

    # Relationships
    messages     = relationship("TrainingMessage", back_populates="session",
                                cascade="all, delete-orphan", order_by="TrainingMessage.id")
    universe     = relationship("Universe", foreign_keys=[universe_id])
    creator      = relationship("User", foreign_keys=[created_by])


class TrainingMessage(Base):
    """Từng tin nhắn trong một session huấn luyện."""
    __tablename__ = "training_messages"

    id           = Column(Integer, primary_key=True, index=True)
    session_id   = Column(Integer, ForeignKey("training_sessions.id", ondelete="CASCADE"), nullable=False, index=True)

    role         = Column(String(20), nullable=False)  # "user" | "assistant"
    content      = Column(Text, nullable=False)
    image_path   = Column(String(500), nullable=True)  # Path to uploaded image if any

    # Metadata flags
    is_extraction_trigger = Column(Boolean, default=False)  # True if this msg triggered extraction
    created_at   = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    session      = relationship("TrainingSession", back_populates="messages")


class StyleEntry(Base):
    """Style Bank — lưu style entries được trích xuất từ các training session."""
    __tablename__ = "style_bank"

    id           = Column(Integer, primary_key=True, index=True)
    universe_id  = Column(Integer, ForeignKey("universes.id", ondelete="CASCADE"), nullable=True)
    source_session_id = Column(Integer, ForeignKey("training_sessions.id", ondelete="SET NULL"), nullable=True)

    category     = Column(SAEnum(StyleCategory), nullable=False)
    key          = Column(String(200), nullable=False)   # e.g. "background_music_style"
    value        = Column(Text, nullable=False)           # e.g. "lo-fi hip hop, 85-95 BPM"
    confidence   = Column(Integer, default=100)           # 0-100, user can lower if unsure

    is_global    = Column(Boolean, default=False)  # True = applies to all universes
    created_at   = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    universe     = relationship("Universe", foreign_keys=[universe_id])
    source       = relationship("TrainingSession", foreign_keys=[source_session_id])
