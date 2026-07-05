"""
Mạng Lưới Sống — Living Timeline Node Model

Mỗi Universe có 1 mạng lưới sự kiện phi tuyến tính:
  - Không phải A→B→C→Kết thúc
  - Mà là: mỗi sự kiện sinh ra 2-3 hướng tiếp theo
  - Agent chọn/đề xuất hướng đi
  - Câu chuyện không bao giờ có điểm kết thúc

5 loại Node:
  root      🔴 — Sự kiện khai sinh (chỉ 1 per Universe)
  main      🟡 — Sự kiện chính, bắt buộc xảy ra
  secondary 🔵 — Sự kiện phụ, làm giàu cốt truyện
  potential ⚪ — Sự kiện tiềm năng, Agent đề xuất
  branch    🟢 — Điểm phân nhánh, câu chuyện có thể đi nhiều hướng

3 Quy tắc sống mãi:
  1. Mỗi kết thúc → đầu mới (consequences tạo xung đột mới)
  2. Gieo hạt trước khi cần (seeds_planted cho 10-20 tập sau)
  3. Cán cân luôn dịch chuyển (power_balance không bao giờ 100-0)
"""

import enum
from datetime import datetime, timezone

from sqlalchemy import (
    Column, Integer, String, Text, Boolean,
    DateTime, ForeignKey, Float,
    Enum as SAEnum, JSON,
)
from sqlalchemy.orm import relationship

from database import Base


class NodeType(str, enum.Enum):
    root      = "root"       # 🔴 Sự kiện khai sinh — chỉ có 1
    main      = "main"       # 🟡 Sự kiện chính — bắt buộc xảy ra
    secondary = "secondary"  # 🔵 Sự kiện phụ — có thể có hoặc không
    potential = "potential"  # ⚪ Sự kiện tiềm năng — chưa xảy ra, Agent đề xuất
    branch    = "branch"     # 🟢 Điểm phân nhánh — câu chuyện có thể đi nhiều hướng


class NodeStatus(str, enum.Enum):
    potential = "potential"  # chưa xảy ra — Agent đề xuất
    happened  = "happened"   # đã xảy ra — đã được làm thành video
    skipped   = "skipped"    # bỏ qua — đã chọn nhánh khác tại điểm phân nhánh


_NODE_EMOJI = {
    NodeType.root:      "🔴",
    NodeType.main:      "🟡",
    NodeType.secondary: "🔵",
    NodeType.potential: "⚪",
    NodeType.branch:    "🟢",
}


class TimelineNode(Base):
    """
    1 sự kiện trong mạng lưới câu chuyện của 1 Universe.

    Mỗi node đã xảy ra (happened) tự động sinh ra 2-3 node tiềm năng (potential)
    thông qua timeline_service.auto_generate_potential_nodes().

    Cấu trúc cây: parent_id → con node có thể là potential hoặc main tùy founder chọn.
    """
    __tablename__ = "timeline_nodes"

    id          = Column(Integer, primary_key=True, index=True)
    universe_id = Column(Integer, ForeignKey("universes.id"), nullable=False, index=True)
    parent_id   = Column(Integer, ForeignKey("timeline_nodes.id"), nullable=True)

    # ── Identity ───────────────────────────────────────────────────────────────
    title       = Column(String(256), nullable=False)
    description = Column(Text, nullable=True)
    node_type   = Column(SAEnum(NodeType), nullable=False, index=True, default=NodeType.potential)
    status      = Column(SAEnum(NodeStatus), nullable=False, default=NodeStatus.potential, index=True)

    # ── Episode Range (filled when status → happened) ─────────────────────────
    episode_from = Column(Integer, nullable=True)   # tập bắt đầu sự kiện
    episode_to   = Column(Integer, nullable=True)   # tập kết thúc sự kiện

    # ── Emotional Design ──────────────────────────────────────────────────────
    primary_emotion = Column(String(128), nullable=True)
    # e.g. "Phẫn nộ", "Tò mò", "Bàng hoàng", "Hy vọng", "Tuyệt vọng"

    # ── Branch Probability (for potential/branch nodes) ───────────────────────
    probability_pct = Column(Integer, default=50)   # 0-100, Agent's recommendation
    agent_reasoning = Column(Text, nullable=True)   # "Tại sao Agent đề xuất hướng này"

    # ── Power Balance Snapshot ────────────────────────────────────────────────
    # Quy tắc 3: cán cân luôn dịch chuyển, không bao giờ 100-0
    power_balance_before = Column(String(128), nullable=True)
    # e.g. "65-35 nghiêng về Phe A"
    power_balance_after  = Column(String(128), nullable=True)
    # e.g. "50-50 cân bằng sau xung đột"

    # ── Chekhov's Gun — Quy tắc 2: Gieo Hạt ─────────────────────────────────
    # seeds_planted: chi tiết nhỏ node này gieo cho 10-20 tập sau
    # Format: [{"detail": "Nhân vật X nhặt chìa khóa nhỏ", "target_episode": 25, "seed_id": "key_001"}]
    seeds_planted = Column(JSON, default=list)

    # seeds_harvested: seeds từ node quá khứ mà node này "thu hoạch" (reveal)
    # Format: [{"node_id": 3, "seed_id": "key_001", "detail": "Chìa khóa từ tập 5 mở ra..."}]
    seeds_harvested = Column(JSON, default=list)

    # ── Consequences (Quy tắc 1: Mỗi kết thúc là một đầu mới) ───────────────
    consequences = Column(Text, nullable=True)
    # Mô tả hệ quả của node này — chính là lý do các node con tồn tại

    # ── Metadata ──────────────────────────────────────────────────────────────
    created_by = Column(String(64), default="system")   # "founder" | "agent" | "system"
    order_hint = Column(Integer, default=0)              # Sắp xếp trong cùng level

    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime, onupdate=lambda: datetime.now(timezone.utc))

    # ── Relationships ─────────────────────────────────────────────────────────
    children = relationship(
        "TimelineNode",
        back_populates="parent",
        foreign_keys=[parent_id],
        cascade="all, delete-orphan",
        order_by="TimelineNode.order_hint",
    )
    parent = relationship(
        "TimelineNode",
        back_populates="children",
        foreign_keys=[parent_id],
        remote_side="TimelineNode.id",
    )

    @property
    def emoji(self) -> str:
        return _NODE_EMOJI.get(self.node_type, "⚫")

    @property
    def ep_label(self) -> str:
        if self.episode_from and self.episode_to:
            if self.episode_from == self.episode_to:
                return f"Tập {self.episode_from}"
            return f"Tập {self.episode_from}–{self.episode_to}"
        if self.episode_from:
            return f"Tập {self.episode_from}+"
        return "Chưa xác định tập"
