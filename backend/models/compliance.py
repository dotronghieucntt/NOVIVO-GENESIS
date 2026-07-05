from database import Base
from sqlalchemy import Column, Integer, String, Text, Boolean, DateTime, Enum as SAEnum
from datetime import datetime, timezone
import enum


class ComplianceCategory(str, enum.Enum):
    copyright = "copyright"
    ai_asset = "ai_asset"
    style_risk = "style_risk"
    platform_policy = "platform_policy"
    channel_safety = "channel_safety"
    custom = "custom"


class ComplianceSeverity(str, enum.Enum):
    critical = "critical"
    high = "high"
    medium = "medium"
    low = "low"


class ComplianceRule(Base):
    __tablename__ = "compliance_rules"

    id = Column(Integer, primary_key=True, index=True)
    platform = Column(String(64), nullable=True, index=True)
    category = Column(SAEnum(ComplianceCategory), nullable=False, index=True)
    title = Column(String(256), nullable=False)
    description = Column(Text, nullable=False)
    severity = Column(SAEnum(ComplianceSeverity), default=ComplianceSeverity.medium)
    source = Column(String(16), default="default")
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime, onupdate=lambda: datetime.now(timezone.utc))
