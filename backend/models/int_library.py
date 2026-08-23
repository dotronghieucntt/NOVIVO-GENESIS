"""
KHO NỘI BỘ — Internal Library Models

7 ngăn của thư viện nội bộ mỗi Universe:
  01. bien_nien_su    — Biên niên sử (Chronicle: các sự kiện theo thứ tự thời gian)
  02. ho_so_nhan_vat  — Hồ sơ nhân vật (→ link đến bảng universe_characters đã có)
  03. ban_do_the_gioi — Bản đồ thế giới / địa điểm (LoreLocation — MỚI)
  04. kho_vat_pham    — Kho vật phẩm / hiện vật (LoreArtifact — MỚI)
  05. luat_le_cam_ky  — Luật lệ & cấm kỵ (→ link đến unspoken_laws trong Universe)
  06. bi_an_chua_giai — Bí ẩn chưa giải (LoreMystery — MỚI)
  07. ky_uc_cong_dong — Ký ức cộng đồng (→ link đến CommunitySignal + Episode lore)

Ngăn 02, 05, 07 đã có dữ liệu trong các bảng khác — chỉ cần index vào ChromaDB.
Ngăn 01 (Chronicle) tự tạo ra từ Episode narrative — chỉ cần index.
Ngăn 03, 04, 06 là MỚI — cần bảng DB riêng.
"""

import enum
from datetime import datetime, timezone
from database import Base
from sqlalchemy import (
    Column, Integer, String, Text, Boolean,
    DateTime, ForeignKey, JSON
)


class LoreStatus(str, enum.Enum):
    active  = "active"    # Đang tồn tại / chưa giải
    solved  = "solved"    # Đã giải (mysteries)
    lost    = "lost"      # Đã mất / hủy (artifacts)
    destroyed = "destroyed"  # Địa điểm bị phá hủy


class LoreLocation(Base):
    """
    Ngăn 03 — Bản đồ thế giới / địa điểm trong Universe.

    Ví dụ: "Hầm ngầm trung tâm", "Khu rừng phía Tây", "Căn phòng bí mật tầng 7"
    """
    __tablename__ = "lore_locations"

    id              = Column(Integer, primary_key=True, index=True)
    universe_id     = Column(Integer, ForeignKey("universes.id"), nullable=False, index=True)

    name            = Column(String(256), nullable=False)
    location_type   = Column(String(64), nullable=True)   # "building", "room", "city", "underground", "forest"...
    description     = Column(Text, nullable=True)          # Mô tả chi tiết địa điểm
    significance    = Column(Text, nullable=True)          # Tại sao địa điểm này quan trọng với lore

    first_appeared_ep = Column(Integer, nullable=True)     # Tập đầu tiên xuất hiện
    status          = Column(String(16), default=LoreStatus.active.value)
    current_state   = Column(String(256), nullable=True)   # Trạng thái hiện tại (abandoned, locked, occupied...)

    connected_to    = Column(JSON, default=list)           # ["LOC_002", "LOC_005"] — địa điểm liên kết
    characters_here = Column(JSON, default=list)           # Nhân vật thường xuất hiện ở đây
    secrets         = Column(JSON, default=list)           # Bí mật của địa điểm này (IDs của mysteries)

    metadata_json   = Column(JSON, default=dict)           # Thêm chi tiết theo ngữ cảnh Universe

    chroma_id       = Column(String(128), nullable=True, unique=True)  # ID trong ChromaDB
    created_at      = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at      = Column(DateTime, default=lambda: datetime.now(timezone.utc),
                             onupdate=lambda: datetime.now(timezone.utc))


class LoreArtifact(Base):
    """
    Ngăn 04 — Kho vật phẩm / hiện vật trong Universe.

    Ví dụ: "Cuốn sổ đen", "Chìa khóa cổ", "Bức thư chưa gửi"
    """
    __tablename__ = "lore_artifacts"

    id              = Column(Integer, primary_key=True, index=True)
    universe_id     = Column(Integer, ForeignKey("universes.id"), nullable=False, index=True)

    name            = Column(String(256), nullable=False)
    artifact_type   = Column(String(64), nullable=True)    # "document", "weapon", "symbol", "relic"...
    description     = Column(Text, nullable=True)          # Mô tả vật phẩm
    significance    = Column(Text, nullable=True)          # Vai trò trong lore — tại sao quan trọng

    first_appeared_ep = Column(Integer, nullable=True)     # Tập đầu tiên xuất hiện
    status          = Column(String(16), default=LoreStatus.active.value)
    current_holder  = Column(String(256), nullable=True)   # Tên nhân vật / địa điểm đang giữ
    current_location = Column(String(256), nullable=True)  # Địa điểm hiện tại

    power_or_effect = Column(Text, nullable=True)          # Sức mạnh / hiệu ứng của vật phẩm
    origin_story    = Column(Text, nullable=True)          # Nguồn gốc vật phẩm
    related_characters = Column(JSON, default=list)        # Nhân vật liên quan
    related_mysteries  = Column(JSON, default=list)        # Bí ẩn liên quan

    metadata_json   = Column(JSON, default=dict)

    chroma_id       = Column(String(128), nullable=True, unique=True)
    created_at      = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at      = Column(DateTime, default=lambda: datetime.now(timezone.utc),
                             onupdate=lambda: datetime.now(timezone.utc))


class LoreMystery(Base):
    """
    Ngăn 06 — Bí ẩn chưa giải trong Universe.

    Ví dụ: "Ai giấu cuốn sổ đen?", "Tại sao NV_008 biến mất đêm đó?",
            "Giọng nói trong hầm ngầm là của ai?"
    """
    __tablename__ = "lore_mysteries"

    id              = Column(Integer, primary_key=True, index=True)
    universe_id     = Column(Integer, ForeignKey("universes.id"), nullable=False, index=True)

    title           = Column(String(512), nullable=False)  # Câu hỏi / tên bí ẩn
    description     = Column(Text, nullable=True)          # Mô tả chi tiết bí ẩn
    first_appeared_ep = Column(Integer, nullable=True)     # Tập gieo bí ẩn

    status          = Column(String(16), default=LoreStatus.active.value)  # active=chưa giải
    revealed_ep     = Column(Integer, nullable=True)       # Tập giải đáp (nếu solved)
    resolution      = Column(Text, nullable=True)          # Kết quả / giải thích (nếu solved)

    clues           = Column(JSON, default=list)           # [{"ep": 5, "clue": "..."}, ...]  
    tension_level   = Column(Integer, default=5)           # 1-10: mức độ căng thẳng
    audience_theories = Column(JSON, default=list)         # Lý thuyết khán giả (từ comment)

    related_characters = Column(JSON, default=list)        # Nhân vật liên quan
    related_locations  = Column(JSON, default=list)        # Địa điểm liên quan
    related_artifacts  = Column(JSON, default=list)        # Vật phẩm liên quan

    metadata_json   = Column(JSON, default=dict)

    chroma_id       = Column(String(128), nullable=True, unique=True)
    created_at      = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at      = Column(DateTime, default=lambda: datetime.now(timezone.utc),
                             onupdate=lambda: datetime.now(timezone.utc))


class LoreChronicleEvent(Base):
    """
    Ngăn 01 — Biên niên sử: các sự kiện quan trọng theo thứ tự thời gian trong Universe.

    Một phần được tự tạo từ Episode narrative (via AI extraction).
    Người dùng cũng có thể thêm sự kiện thủ công (era, world-building events...).
    """
    __tablename__ = "lore_chronicle_events"

    id              = Column(Integer, primary_key=True, index=True)
    universe_id     = Column(Integer, ForeignKey("universes.id"), nullable=False, index=True)

    title           = Column(String(512), nullable=False)
    description     = Column(Text, nullable=True)
    event_type      = Column(String(64), default="episode_event")
    # "episode_event" — tự động từ episode
    # "world_event"   — sự kiện thế giới trước ep 1
    # "background"    — lịch sử nền tảng

    episode_number  = Column(Integer, nullable=True)       # Tập nào xảy ra (nếu có)
    timeline_order  = Column(Integer, default=0)           # Thứ tự chronological (có thể khác ep_number)
    importance      = Column(Integer, default=5)           # 1-10: độ quan trọng

    source          = Column(String(32), default="manual") # "auto" (AI extract) | "manual"
    source_idea_id  = Column(Integer, nullable=True)       # ID IdeaResult gốc (nếu source=auto)
    characters_involved = Column(JSON, default=list)
    locations_involved  = Column(JSON, default=list)
    artifacts_involved  = Column(JSON, default=list)

    # Liên kết tới các sự kiện khác trong bản đồ ký ức (cạnh của graph)
    # [{"target_id": 12, "relation": "causes|continues|reveals|contradicts|parallel", "note": "..."}]
    linked_events   = Column(JSON, default=list)

    chroma_id       = Column(String(128), nullable=True, unique=True)
    created_at      = Column(DateTime, default=lambda: datetime.now(timezone.utc))
