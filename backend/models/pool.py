"""
NOVIVO GENESIS Universe Engine — Pooling Idea (Hồ Tổng Hợp)

3 models:
  PoolSignal   — mỗi module đẩy 1 tín hiệu vào đây (6 loại tín hiệu)
  MasterPrompt — Sonnet tổng hợp toàn bộ signals thành 1 văn bản ngữ cảnh đầy đủ
  IdeaResult   — kết quả concept/kịch bản được sinh từ MasterPrompt

Flow:
  Module → push PoolSignal → Engine collect/filter/synthesize
  → MasterPrompt → AI Phòng Sáng Tạo → IdeaResult → production
"""

from database import Base
from sqlalchemy import (
    Column, Integer, String, Text, Float, Boolean,
    DateTime, ForeignKey, JSON, Enum as SAEnum,
)
from sqlalchemy.orm import relationship
from datetime import datetime, timezone
import enum


class SignalType(str, enum.Enum):
    co_hoi    = "co_hoi"    # Cơ hội: "Có thể làm điều gì đó hay ở đây"
    canh_bao  = "canh_bao"  # Cảnh báo: "Có gì đó đang sai hoặc sắp sai"
    yeu_cau   = "yeu_cau"   # Yêu cầu: "Khán giả / hệ thống đang cần điều này"
    ghi_nhan  = "ghi_nhan"  # Ghi nhận: "Điều này đang hoạt động tốt"
    mau_thuan = "mau_thuan" # Mâu thuẫn: "Điều này đang xung đột với điều kia"
    tiem_nang = "tiem_nang" # Tiềm năng: "Chưa ai làm nhưng có thể rất hay"


class SignalUrgency(str, enum.Enum):
    khan_cap  = "khan_cap"   # 🔴 Cần xử lý ngay
    quan_trong = "quan_trong" # 🟡 Quan trọng nhưng chưa khẩn
    tham_khao  = "tham_khao"  # 🟢 Lưu để tham khảo


class SignalStatus(str, enum.Enum):
    pending   = "pending"   # Chưa xử lý
    processed = "processed" # Đã đưa vào MasterPrompt
    used      = "used"      # Đã được dùng để sinh ý tưởng
    archived  = "archived"  # Đã xử lý, lưu để tham khảo
    failed    = "failed"    # Đã thử nhưng không hiệu quả


class IdeaStatus(str, enum.Enum):
    draft    = "draft"    # Mới sinh
    selected = "selected" # Đã được chọn
    rejected = "rejected" # Bị từ chối
    used     = "used"     # Đã đưa vào sản xuất


class PoolSignal(Base):
    """
    Mỗi module đẩy 1 tín hiệu vào Hồ Tổng Hợp.
    Pool không bao giờ xóa — mọi tín hiệu đều được lưu vĩnh viễn.
    """
    __tablename__ = "pool_signals"

    id             = Column(Integer, primary_key=True, index=True)
    pool_id        = Column(String(16), unique=True, nullable=False, index=True)  # POOL_0001
    universe_id    = Column(Integer, ForeignKey("universes.id", ondelete="SET NULL"), nullable=True, index=True)
    nguon_module   = Column(String(64), nullable=False)   # tên module nguồn
    loai_tin_hieu  = Column(SAEnum(SignalType), nullable=False, index=True)
    do_khan_cap    = Column(SAEnum(SignalUrgency), default=SignalUrgency.tham_khao, index=True)
    noi_dung       = Column(Text, nullable=False)         # Mô tả tín hiệu
    de_xuat_hanh_dong = Column(Text, nullable=True)       # Đề xuất hành động
    du_lieu_ho_tro = Column(JSON, nullable=True)          # Dữ liệu số bổ trợ
    tags           = Column(JSON, nullable=True)           # list of string tags
    status         = Column(SAEnum(SignalStatus), default=SignalStatus.pending, index=True)
    master_prompt_id = Column(Integer, ForeignKey("pool_master_prompts.id", ondelete="SET NULL"), nullable=True)
    is_real_time   = Column(Boolean, default=False)       # True = push ngay, False = batch
    created_at     = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at     = Column(DateTime, onupdate=lambda: datetime.now(timezone.utc))

    universe      = relationship("Universe", foreign_keys=[universe_id], lazy="select")
    master_prompt = relationship("MasterPrompt", back_populates="signals", foreign_keys=[master_prompt_id])


class MasterPrompt(Base):
    """
    Văn bản tổng hợp đầy đủ — được tạo ra từ tập hợp signals đã lọc.
    Được gửi đồng thời tới Phòng Sáng Tạo Ảo (multi-agent).
    """
    __tablename__ = "pool_master_prompts"

    id              = Column(Integer, primary_key=True, index=True)
    universe_id     = Column(Integer, ForeignKey("universes.id", ondelete="SET NULL"), nullable=True, index=True)
    episode_ref     = Column(String(32), nullable=True)       # Tập số / ID tập tham chiếu
    signal_ids      = Column(JSON, nullable=True)             # list of PoolSignal IDs included
    signal_count    = Column(Integer, default=0)
    urgent_count    = Column(Integer, default=0)
    important_count = Column(Integer, default=0)
    token_count     = Column(Integer, default=0)
    body            = Column(Text, nullable=False)            # Toàn bộ văn bản Master Prompt
    synthesis_notes = Column(Text, nullable=True)             # Ghi chú của AI khi tổng hợp
    ideas_generated = Column(Integer, default=0)              # Số concept đã sinh
    selected_idea_id = Column(Integer, nullable=True)         # ID concept được chọn
    created_at      = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    universe = relationship("Universe", foreign_keys=[universe_id], lazy="select")
    signals  = relationship("PoolSignal", back_populates="master_prompt", foreign_keys="PoolSignal.master_prompt_id")
    ideas    = relationship("IdeaResult", back_populates="master_prompt", cascade="all, delete-orphan")


class IdeaResult(Base):
    """
    Concept / kịch bản được sinh từ MasterPrompt bởi Phòng Sáng Tạo Ảo.
    Nhiều IdeaResult có thể được sinh từ 1 MasterPrompt.
    """
    __tablename__ = "pool_idea_results"

    id               = Column(Integer, primary_key=True, index=True)
    master_prompt_id = Column(Integer, ForeignKey("pool_master_prompts.id", ondelete="CASCADE"), nullable=False, index=True)
    universe_id      = Column(Integer, ForeignKey("universes.id", ondelete="SET NULL"), nullable=True, index=True)
    concept_label    = Column(String(8), nullable=True)       # "Concept A", "Concept B", ...
    agent_role       = Column(String(64), nullable=True)      # "Gemini Pro (Script)", "Flash (Trend)", ...
    title            = Column(String(256), nullable=True)
    body             = Column(Text, nullable=False)            # Nội dung concept/kịch bản
    signals_addressed = Column(JSON, nullable=True)           # List signal IDs được giải quyết
    why_chosen       = Column(Text, nullable=True)            # Lý do chọn concept này
    qc_notes         = Column(Text, nullable=True)            # Kết quả QC Haiku
    qc_passed        = Column(Boolean, nullable=True)
    status           = Column(SAEnum(IdeaStatus), default=IdeaStatus.draft, index=True)
    created_at       = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    master_prompt = relationship("MasterPrompt", back_populates="ideas")
    universe      = relationship("Universe", foreign_keys=[universe_id], lazy="select")
