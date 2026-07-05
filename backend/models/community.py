"""
Module Cộng Đồng — Community Signal Models
Cào comment → phân tích pattern → đưa vào hàng đợi ý tưởng cho Orchestrator.
"""
from database import Base
from sqlalchemy import Column, Integer, String, Text, Float, Boolean, DateTime, ForeignKey, JSON, Enum as SAEnum
from sqlalchemy.orm import relationship
from datetime import datetime, timezone
import enum


class SignalStatus(str, enum.Enum):
    raw      = "raw"       # Vừa nạp vào, chưa phân tích
    analyzed = "analyzed"  # Đã AI-phân tích, có pattern + idea_summary
    queued   = "queued"    # Được đưa vào hàng đợi — Orchestrator sẽ ưu tiên
    rejected = "rejected"  # Bị loại — không đủ chất lượng


class SignalPlatform(str, enum.Enum):
    youtube          = "youtube"
    facebook         = "facebook"
    tiktok           = "tiktok"
    instagram        = "instagram"
    manual           = "manual"   # Staff tay nhập


class CommunitySignal(Base):
    """
    Một tín hiệu từ cộng đồng khán giả — mỗi comment/cluster = 1 signal.

    Flow:
      1. Staff (hoặc tự động) cào comment từ platform → ingest
      2. AI phân tích: pattern gì? ý tưởng gì? cảm xúc gì?
      3. Admin/Founder duyệt → chuyển sang "queued"
      4. Orchestrator đọc queue khi sinh kịch bản → ưu tiên signal này

    Integration với hệ thống:
      - Gắn với Universe + Episode
      - priority_score = count × sentiment_weight × recency_weight
      - Queued signals → inject vào Orchestrator Layer 4 (Yêu cầu)
    """
    __tablename__ = "community_signals"

    id              = Column(Integer, primary_key=True, index=True)
    universe_id     = Column(Integer, ForeignKey("universes.id"), nullable=False, index=True)
    episode_id      = Column(Integer, ForeignKey("episodes.id"), nullable=True, index=True)   # Từ tập nào

    platform        = Column(SAEnum(SignalPlatform), nullable=False, index=True)
    comment_text    = Column(Text, nullable=False)                 # Nội dung comment gốc (hoặc tổng hợp)
    author_handle   = Column(String(128), nullable=True)           # @username
    comment_count   = Column(Integer, default=1)                   # Số comment tương tự gộp lại
    likes_on_comment= Column(Integer, default=0)                   # Số like trên comment

    # AI Analysis
    pattern         = Column(String(256), nullable=True)           # Pattern phát hiện: "Muốn thấy X", "Hỏi về Y"
    sentiment       = Column(String(32), nullable=True)            # positive / negative / neutral / curious
    idea_summary    = Column(Text, nullable=True)                  # AI tóm tắt: ý tưởng kịch bản từ comment này
    topic_tags      = Column(JSON, default=list)                   # ["gia_dinh", "mua_dong", "nhan_vat_X"]
    archetype_signal= Column(String(64), nullable=True)            # Archetype khán giả đang phản ứng: sa_nga | tien_tri | cam_do | muoi_dieu_ran | cong_dong_dau_tien | ngay_tan_the | phuc_sinh

    # Scoring + Status
    priority_score  = Column(Float, default=0.0)                   # Auto-computed: count × sentiment × recency
    status          = Column(SAEnum(SignalStatus), default=SignalStatus.raw, index=True)

    # Queue management
    approved_by     = Column(Integer, ForeignKey("users.id"), nullable=True)
    approved_at     = Column(DateTime, nullable=True)
    used_in_episode = Column(Integer, ForeignKey("episodes.id"), nullable=True)  # Đã dùng trong tập nào

    scraped_at      = Column(DateTime, default=lambda: datetime.now(timezone.utc), index=True)
    updated_at      = Column(DateTime, onupdate=lambda: datetime.now(timezone.utc))

    universe        = relationship("Universe")
    approver        = relationship("User", foreign_keys=[approved_by])
