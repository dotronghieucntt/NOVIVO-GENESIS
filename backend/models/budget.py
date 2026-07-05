"""
Module Ngân Sách & ROI — Budget & Return-on-Investment Models
Tự tính toán: chi X → thu Y → ROI Z% → đề xuất re-allocate ngân sách.
"""
from database import Base
from sqlalchemy import Column, Integer, String, Text, Float, DateTime, ForeignKey, JSON, Enum as SAEnum
from sqlalchemy.orm import relationship
from datetime import datetime, timezone
import enum


class BudgetCategory(str, enum.Enum):
    production   = "production"    # Chi phí sản xuất: AI tools, voice, editing
    ai_tools     = "ai_tools"      # Subscription AI: Gemini, Midjourney...
    marketing    = "marketing"     # Chạy quảng cáo, boost post
    distribution = "distribution"  # Phí đăng bài, tool scheduling
    staff        = "staff"         # Nhân sự
    equipment    = "equipment"     # Thiết bị
    other        = "other"         # Chi phí khác


class BudgetEntry(Base):
    """
    Một khoản chi trong hệ thống.
    Gắn với Universe (bắt buộc) và Episode (tuỳ chọn nếu chi phí theo tập).

    ROI Calculation:
      estimated_revenue_vnd = total_views × platform_cpm_vnd / 1000
      roi_percent = (estimated_revenue - total_cost) / total_cost × 100

    CPM default (VND):
      YouTube: 50,000 VND/1000 views
      Facebook: 25,000 VND/1000 views
      TikTok:  10,000 VND/1000 views

    Tích hợp:
      - Universe.episodes → tổng hợp views từ PerformanceMetric
      - BudgetPage: hiển thị waterfall chart chi phí + ROI per universe
      - Auto-alert: ROI < 0% sau 30 tập → đề xuất dừng hoặc pivot
    """
    __tablename__ = "budget_entries"

    id           = Column(Integer, primary_key=True, index=True)
    universe_id  = Column(Integer, ForeignKey("universes.id"), nullable=False, index=True)
    episode_id   = Column(Integer, ForeignKey("episodes.id"), nullable=True, index=True)  # None = overhead

    category     = Column(SAEnum(BudgetCategory), nullable=False, index=True)
    amount_vnd   = Column(Integer, nullable=False)                 # Số tiền (VND)
    description  = Column(String(512), nullable=True)             # Mô tả chi tiết
    period_month = Column(String(7), nullable=True)               # "2026-04" — tháng phát sinh
    entered_by   = Column(Integer, ForeignKey("users.id"), nullable=True)
    entered_at   = Column(DateTime, default=lambda: datetime.now(timezone.utc), index=True)

    universe     = relationship("Universe")
    entered_user = relationship("User", foreign_keys=[entered_by])
