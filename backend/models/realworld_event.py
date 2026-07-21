"""
Module 17 — Real World Events (Sự kiện Thực tế)

Kết nối Vũ trụ bên trong với thế giới bên ngoài.

Triết lý:
  Các channel thông thường thấy trend → chạy theo → làm nội dung về trend → trông rẻ tiền.
  NOVIVO GENESIS thấy trend → lồng vào Vũ trụ đang có sẵn → trông tự nhiên / có chiều sâu.
  Khán giả không biết mày đang ăn theo trend.
  Họ chỉ thấy Vũ trụ họ yêu thích đang phản chiếu cuộc sống của họ.

4 loại sự kiện:
  1. recurring      — Tết / Giáng sinh / World Cup (có thể dự đoán trước 3 tháng)
  2. social_trend   — Âm thanh viral / hashtag bùng nổ (cửa sổ 6-48 tiếng)
  3. social_event   — Thiên tai / scandal / sự kiện xã hội lớn
  4. content_industry — Đối thủ, thuật toán, format mới nổi lên

3 mức độ phản ứng:
  1. natural_integrate — Tích hợp tự nhiên, Agent tự sinh kịch bản, không cần phê duyệt
  2. needs_review      — Cần điều chỉnh, hỏi Founder trong 2h
  3. high_risk         — Rủi ro cao, chỉ báo cáo, KHÔNG tự làm
"""

import enum
import datetime
from database import Base
from sqlalchemy import (
    Column, Integer, String, Text, DateTime,
    Enum as SAEnum, JSON, Boolean, ForeignKey,
)


# ─── Enums ────────────────────────────────────────────────────────────────────

class EventType(str, enum.Enum):
    recurring        = "recurring"         # Định kỳ: Tết, World Cup, mùa hè...
    social_trend     = "social_trend"      # Trend mạng xã hội bùng phát đột ngột
    social_event     = "social_event"      # Sự kiện xã hội lớn: thiên tai, scandal...
    content_industry = "content_industry"  # Ngành nội dung: đối thủ, thuật toán, format

_EVENT_TYPE_LABELS = {
    EventType.recurring:        "🗓️ Định kỳ",
    EventType.social_trend:     "🔥 Trend MXH",
    EventType.social_event:     "🌍 Sự kiện xã hội",
    EventType.content_industry: "📊 Ngành nội dung",
}


class ResponseLevel(str, enum.Enum):
    natural_integrate = "natural_integrate"  # Mức 1: Agent tự làm, không cần phê duyệt
    needs_review      = "needs_review"       # Mức 2: Đề xuất, hỏi Founder
    high_risk         = "high_risk"          # Mức 3: Báo cáo thôi, KHÔNG làm

_RESPONSE_LEVEL_LABELS = {
    ResponseLevel.natural_integrate: "✅ Tích hợp tự nhiên",
    ResponseLevel.needs_review:      "⚠️ Cần xem xét",
    ResponseLevel.high_risk:         "🚫 Rủi ro cao",
}


class EventStatus(str, enum.Enum):
    detected    = "detected"    # Mới phát hiện
    matched     = "matched"     # Đã match với ≥1 Universe
    approved    = "approved"    # Founder đã phê duyệt (Level 2)
    rejected    = "rejected"    # Founder từ chối
    integrated  = "integrated"  # Đã tích hợp vào kịch bản
    expired     = "expired"     # Cửa sổ thời gian đã qua


# ─── DB Model ─────────────────────────────────────────────────────────────────

class RealWorldEvent(Base):
    __tablename__ = "realworld_events"

    id               = Column(Integer, primary_key=True)

    # Core identity
    title            = Column(String(400), nullable=False)
    summary          = Column(Text, nullable=True)          # Mô tả ngắn gọn
    event_type       = Column(SAEnum(EventType), nullable=False, default=EventType.social_trend)
    response_level   = Column(SAEnum(ResponseLevel), nullable=False, default=ResponseLevel.needs_review)
    status           = Column(SAEnum(EventStatus), nullable=False, default=EventStatus.detected)

    # Emotional & timing context
    social_emotion   = Column(String(300), nullable=True)   # Cảm xúc xã hội: "Lo lắng / Đồng cảm / Đoàn kết"
    time_window_hours = Column(Integer, default=48)          # Cửa sổ còn mấy tiếng

    # Source
    source_url       = Column(String(500), nullable=True)
    raw_search_data  = Column(JSON, nullable=True)           # Raw kết quả từ web search

    # Recurring event meta
    is_recurring     = Column(Boolean, default=False)
    recurring_key    = Column(String(100), nullable=True)    # Key trong RECURRING_EVENTS catalog

    # Universe matching result
    universe_matches = Column(JSON, nullable=True)
    # Format: [{"universe_id": int, "universe_name": str,
    #            "match_reason": str, "match_score": float,
    #            "arc_stage": str, "suggested_angle": str}]

    # Brand safety flags
    is_political     = Column(Boolean, default=False)
    is_sensitive     = Column(Boolean, default=False)

    # Timestamps
    detected_at      = Column(DateTime(timezone=True),
                               default=lambda: datetime.datetime.now(datetime.timezone.utc))
    expires_at       = Column(DateTime(timezone=True), nullable=True)
    created_at       = Column(DateTime(timezone=True),
                               default=lambda: datetime.datetime.now(datetime.timezone.utc))
    created_by_id    = Column(Integer, ForeignKey("users.id"), nullable=True)
    # None = system auto-scan; user_id = manually created by founder
