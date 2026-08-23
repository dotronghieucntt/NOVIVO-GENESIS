"""
Module 19 — Political/Power/Class System (Chính Trị / Quyền Lực / Giai Cấp)

"Quyền lực không bao giờ đứng yên.
 Luôn có kẻ muốn lên. Luôn có kẻ sợ xuống.
 Luôn có kẻ muốn lật đổ."

3 tầng:
  Tầng 1 — Vũ trụ:     Cấu trúc quyền lực, giai cấp, xung đột trong Universe
  Tầng 2 — Công ty:     Cấu trúc quyền lực nội bộ + 4 luật chính trị
  Tầng 3 — Giao thoa:   Triết lý Founder phản chiếu nhất quán trong cả 2 hệ thống

Mỗi Universe có 1 PowerMap riêng.
"""

import enum
import datetime
from database import Base
from sqlalchemy import (
    Column, Integer, String, Text, Boolean,
    DateTime, ForeignKey, JSON,
)


class ConflictType(str, enum.Enum):
    vertical   = "vertical"   # Xung đột dọc: Trên vs Dưới
    horizontal = "horizontal" # Xung đột ngang: 2 thế lực ngang sức
    internal   = "internal"   # Xung đột nội tâm: Quyền lực vs Lương tâm
    multi      = "multi"      # Đa tuyến: nhiều loại đồng thời


class PowerMap(Base):
    """
    Power/class/political map for a Universe.
    One record per Universe (upsert pattern).
    """
    __tablename__ = "power_maps"

    id           = Column(Integer, primary_key=True)
    universe_id  = Column(Integer, ForeignKey("universes.id"), unique=True, nullable=False, index=True)

    # ── TẦNG 1A: HỆ THỐNG QUYỀN LỰC (Power Hierarchy) ───────────────────
    # 4 tầng quyền lực trong Universe
    power_absolute  = Column(JSON, nullable=True)   # Tuyệt đối: thực thể không ai thấy mặt
    power_indirect  = Column(JSON, nullable=True)   # Gián tiếp: hội đồng / tổ chức
    power_executive = Column(JSON, nullable=True)   # Thực thi: tướng lĩnh / thực quyền hàng ngày
    power_commons   = Column(JSON, nullable=True)   # Đại chúng: không có quyền nhưng có số đông

    # ── TẦNG 1B: GIAI CẤP (Class System) ─────────────────────────────────
    class_count     = Column(Integer, default=5)    # Số tầng giai cấp
    class_mobility  = Column(String(50), nullable=True)  # "easy", "hard", "impossible"
    class_symbols   = Column(JSON, nullable=True)   # {colors, objects, language}
    class_definitions = Column(JSON, nullable=True) # [{level, name, description, symbol, examples}]

    # ── TẦNG 1C: XUNG ĐỘT HIỆN TẠI (Current Conflict) ───────────────────
    conflict_type       = Column(String(20), default="horizontal")  # ConflictType
    conflict_faction_a  = Column(Text, nullable=True)   # Phe A mô tả
    conflict_faction_b  = Column(Text, nullable=True)   # Phe B mô tả
    conflict_balance    = Column(String(100), nullable=True)  # "60-40 nghiêng về phe A"
    conflict_stakes     = Column(Text, nullable=True)   # Điều gì đang bị đe dọa
    conflict_trigger    = Column(Text, nullable=True)   # Cái gì châm ngòi xung đột

    # Luật quyền lực trong Universe
    power_laws          = Column(JSON, nullable=True)   # ["Kẻ nắm thông tin nắm quyền", ...]

    # ── TẦNG 2: CẤU TRÚC QUYỀN LỰC NỘI BỘ (Company Power) ──────────────
    # Lưu cấu trúc quyền lực công ty của Founder
    # (thường giống mẫu NOVIVO GENESIS nhưng Founder có thể tùy chỉnh)
    company_tiers       = Column(JSON, nullable=True)   # [{tier, name, rights, responsibilities, limits}]
    company_laws        = Column(JSON, nullable=True)   # [{law_id, name, description, mechanism}]

    # ── TẦNG 3: GIAO THOA — TRIẾT LÝ (Philosophy Reflection) ────────────
    # Founder's beliefs → how they appear in Universe
    founder_beliefs     = Column(JSON, nullable=True)
    # [{
    #   "belief": "Quyền lực phải đi kèm trách nhiệm",
    #   "universe_expression": "Kẻ quyền lực nhất gánh hậu quả nặng nhất khi sai",
    #   "content_angle": "Cảnh nhân vật có quyền lực phải đối mặt hậu quả"
    # }]

    philosophy_summary  = Column(Text, nullable=True)  # Core philosophy (1-3 câu)
    philosophy_brand    = Column(String(200), nullable=True)  # NOVIVO GENESIS's equivalent of "ước mơ thành hiện thực"

    # Meta
    confidence_score    = Column(Integer, default=0)   # 0-100
    created_at   = Column(DateTime, default=datetime.datetime.utcnow)
    updated_at   = Column(DateTime, default=datetime.datetime.utcnow, onupdate=datetime.datetime.utcnow)
