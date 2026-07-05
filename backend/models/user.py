from database import Base
from sqlalchemy import Column, Integer, String, Boolean, DateTime, Enum as SAEnum, Text
from sqlalchemy.orm import relationship
from datetime import datetime, timezone
import enum


class UserRole(str, enum.Enum):
    admin = "admin"
    staff = "staff"


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(64), unique=True, index=True, nullable=False)
    email = Column(String(128), unique=True, index=True, nullable=False)
    hashed_password = Column(String(256), nullable=False)
    role = Column(SAEnum(UserRole), default=UserRole.staff, nullable=False)
    full_name = Column(String(128), nullable=True)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    last_login = Column(DateTime, nullable=True)
    # Tầng 2 — PHÂN QUYỀN CỨNG: Luật 3+4 — tầng công ty (1=Founder, 2=AI Engine, 3=Staff cao, 4=Staff thấp)
    company_tier = Column(Integer, default=4, nullable=False)
    # Tầng 3 — PHÂN QUYỀN MỀM: per-feature toggles (JSON)
    # Ví dụ: {"caption": true, "thumbnail": true, "timeline": false, "schedule": true, "rules": false}
    # None = use tier defaults. Explicit values override tier.
    permissions = Column(Text, nullable=True, default=None)

    scripts = relationship("Script", back_populates="owner")
    content_history = relationship("ContentHistory", back_populates="owner")
