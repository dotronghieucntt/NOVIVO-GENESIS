"""
Link Tracker — theo dõi link video/article, AI tự phân tích transcript để rút bài học.
Bảng riêng, tách khỏi PerformanceMetric (nhập tay) — phục vụ tính năng "dán link → AI xem".
"""
from database import Base
from sqlalchemy import (
    Column, Integer, String, Text, Float, DateTime, ForeignKey, JSON
)
from sqlalchemy.orm import relationship
from datetime import datetime, timezone


class LinkTracker(Base):
    """Một link đang được theo dõi + phân tích bằng AI."""
    __tablename__ = "link_trackers"

    id                = Column(Integer, primary_key=True, index=True)
    universe_id       = Column(Integer, ForeignKey("universes.id"), nullable=True, index=True)
    url               = Column(String(1024), nullable=False)
    platform          = Column(String(64), nullable=False, default="unknown")  # youtube/tiktok/facebook/article
    title             = Column(String(512), nullable=True)
    kind              = Column(String(32), nullable=False, default="competitor")  # own/competitor/script
    status            = Column(String(16), nullable=False, default="active")  # active/paused/archived
    last_analyzed_at  = Column(DateTime, nullable=True)
    last_error        = Column(Text, nullable=True)
    transcript_excerpt = Column(Text, nullable=True)  # cache transcript (cắt ngắn)
    metadata_         = Column("metadata", JSON, nullable=True)  # views/likes/info_dict nếu có
    created_at        = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at        = Column(DateTime, onupdate=lambda: datetime.now(timezone.utc))

    lessons = relationship("LinkTrackerLesson", back_populates="link", cascade="all, delete-orphan")


class LinkTrackerLesson(Base):
    """Một lần AI phân tích link → rút ra bài học + nhận xét."""
    __tablename__ = "link_tracker_lessons"

    id            = Column(Integer, primary_key=True, index=True)
    link_id       = Column(Integer, ForeignKey("link_trackers.id"), nullable=False, index=True)
    analysis      = Column(Text, nullable=False)   # nhận xét AI
    lessons_json  = Column(JSON, nullable=True)     # array bài học
    score         = Column(Float, nullable=True)    # điểm tổng quan AI chấm (0-10)
    snapshot_json = Column(JSON, nullable=True)     # metadata tại thời điểm phân tích
    created_at    = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    link = relationship("LinkTracker", back_populates="lessons")
