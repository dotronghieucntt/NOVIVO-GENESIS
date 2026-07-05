from database import Base
from sqlalchemy import Column, Integer, String, Text, DateTime, ForeignKey, Enum as SAEnum
from sqlalchemy.orm import relationship
from datetime import datetime, timezone
import enum


class ContentStatus(str, enum.Enum):
    idea = "Ý tưởng"
    generating = "Đang tạo AI"
    ready = "Hoàn thiện"
    published = "Đã đăng"


class ContentHistory(Base):
    """Tracks all topics/ideas generated — used for anti-duplication."""
    __tablename__ = "content_history"

    id = Column(Integer, primary_key=True, index=True)
    topic = Column(String(512), nullable=False)
    angle = Column(String(512), nullable=True)
    channel = Column(String(128), nullable=True)
    status = Column(SAEnum(ContentStatus), default=ContentStatus.idea)
    owner_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    universe_id = Column(Integer, ForeignKey("universes.id"), nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    published_at = Column(DateTime, nullable=True)

    owner = relationship("User", back_populates="content_history")



