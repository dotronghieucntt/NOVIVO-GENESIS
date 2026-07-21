"""
Module 18 — Audience Demographics (Nhân khẩu học)

"Nếu không biết AI xem — mọi công thức viral đều bắn mù."

4 tầng sâu:
  Tầng 1 — Dữ liệu cứng:   Tuổi / Giới tính / Địa lý / Nghề nghiệp / Thiết bị
  Tầng 2 — Tâm lý học:     Nỗi sợ / Khao khát / Tự hình dung / Xấu hổ / Tự hào
  Tầng 3 — Hành vi:        Giờ xem / Nơi xem / Share khi nào / Comment khi nào
  Tầng 4 — Văn hóa:        Subculture / Reference / Idol / Ghét gì / Muốn trở thành ai

Mỗi Universe có 1 AudienceProfile riêng.
Founder dạy trực tiếp qua chatbot → Bot parse và lưu vào profile.
System tự cập nhật từ comment pattern + performance data.
"""

from database import Base
from sqlalchemy import (
    Column, Integer, String, Text, Boolean,
    DateTime, ForeignKey, JSON,
)
import datetime


class AudienceProfile(Base):
    """
    4-tier audience profile for a Universe.
    One record per Universe (upsert pattern).
    """
    __tablename__ = "audience_profiles"

    id           = Column(Integer, primary_key=True)
    universe_id  = Column(Integer, ForeignKey("universes.id"), unique=True, nullable=False, index=True)

    # ── TẦNG 1: DỮ LIỆU CỨNG (Hard Data) ─────────────────────────────────
    age_range_min  = Column(Integer, nullable=True)   # e.g. 25
    age_range_max  = Column(Integer, nullable=True)   # e.g. 45
    gender         = Column(String(50), nullable=True)  # "Nữ", "Nam", "Hỗn hợp"
    target_country_code = Column(String(16), nullable=True)   # "VN", "US", "JP", "GLOBAL"
    target_country_name = Column(String(100), nullable=True)  # "Việt Nam", "United States"
    target_market       = Column(String(150), nullable=True)  # "Vietnam Gen Z", "US Vietnamese diaspora"
    primary_language    = Column(String(50), nullable=True)   # "vi", "en-US", "ja"
    local_references    = Column(JSON, nullable=True)         # references địa phương nên dùng
    local_slang         = Column(JSON, nullable=True)         # slang / meme / cụm từ địa phương
    cultural_taboos     = Column(JSON, nullable=True)         # chủ đề / cách nói cần tránh
    localization_notes  = Column(Text, nullable=True)         # founder notes về giọng văn thị trường
    locations      = Column(JSON, nullable=True)      # ["Hà Nội", "TP.HCM", ...]
    income_level   = Column(String(100), nullable=True)  # "Trung bình", "Khá", "Cao"
    occupations    = Column(JSON, nullable=True)      # ["Nội trợ", "Văn phòng", ...]
    education      = Column(String(100), nullable=True)  # "THPT", "Đại học", ...
    devices        = Column(JSON, nullable=True)      # ["Điện thoại", "TV", ...]
    peak_hours     = Column(JSON, nullable=True)      # ["21:00-23:00", ...]
    platforms      = Column(JSON, nullable=True)      # ["TikTok", "YouTube", ...]

    # ── TẦNG 2: TÂM LÝ HỌC (Psychology) ─────────────────────────────────
    biggest_fears    = Column(JSON, nullable=True)    # ["Nhà bừa = thất bại", ...]
    deepest_desires  = Column(JSON, nullable=True)    # ["Cảm giác kiểm soát cuộc sống"]
    self_image       = Column(Text, nullable=True)    # Họ tự nhìn mình như thế nào
    desired_image    = Column(Text, nullable=True)    # Họ muốn người khác nhìn họ thế nào
    shame_triggers   = Column(JSON, nullable=True)    # Điều gì khiến họ xấu hổ
    pride_triggers   = Column(JSON, nullable=True)    # Điều gì khiến họ tự hào
    watch_motivation = Column(Text, nullable=True)    # Tại sao họ xem content này

    # ── TẦNG 3: HÀNH VI (Behavior) ───────────────────────────────────────
    watch_context     = Column(JSON, nullable=True)   # ["Một mình", "Trước khi ngủ", ...]
    watch_environment = Column(JSON, nullable=True)   # ["Giường", "Toilet", "Xe bus"]
    share_triggers    = Column(JSON, nullable=True)   # Họ share khi nào / loại gì
    comment_triggers  = Column(JSON, nullable=True)   # Họ comment khi cảm xúc gì
    post_watch_action = Column(Text, nullable=True)   # Sau khi xem họ làm gì
    avg_watch_session = Column(String(50), nullable=True)  # "15-30 phút"
    binge_pattern     = Column(Text, nullable=True)   # Có xem liên tục không, điều kiện nào

    # ── TẦNG 4: VĂN HÓA (Culture) ────────────────────────────────────────
    subcultures      = Column(JSON, nullable=True)    # ["Aesthetic", "Dark humor", ...]
    cultural_refs    = Column(JSON, nullable=True)    # References họ hiểu ngay
    meme_language    = Column(JSON, nullable=True)    # Inside jokes / meme họ dùng
    hated_things     = Column(JSON, nullable=True)    # Họ ghét ai / ghét gì
    idols            = Column(JSON, nullable=True)    # Idol / creator họ follow
    aspiration       = Column(Text, nullable=True)    # Họ muốn trở thành ai / gì

    # ── Meta ──────────────────────────────────────────────────────────────
    # Free-form summary written by Founder via chatbot training
    founder_summary  = Column(Text, nullable=True)
    # Auto-detected from performance/comment analytics
    auto_insights    = Column(JSON, nullable=True)
    confidence_score = Column(Integer, default=0)     # 0-100: how complete the profile is

    created_at = Column(DateTime(timezone=True),
                        default=lambda: datetime.datetime.now(datetime.timezone.utc))
    updated_at = Column(DateTime(timezone=True),
                        onupdate=lambda: datetime.datetime.now(datetime.timezone.utc))
