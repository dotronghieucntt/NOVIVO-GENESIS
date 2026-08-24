"""
Module 20 — Evolutionary Framework (Cơ Cấu Tiến Hóa)

"Vũ trụ tự biết khi nào cần thay đổi.
 Tự biết thay đổi theo hướng nào.
 Tự biết giữ lại cái gì.
 → Không bao giờ bị bắt kịp."

5 cấp độ tiến hóa:
  Cấp 1 — Tiến hóa từng tập         (episode-level: thêm / cải thiện / bỏ)
  Cấp 2 — Tiến hóa nhân vật         (character arc: initial → catalyst → journey → new state)
  Cấp 3 — Tiến hóa xã hội Vũ trụ   (6 giai đoạn Biblical: Khai Sinh → Sa Ngã → Đồng Hoang → Phục Sinh → Vương Quốc → Khải Huyền)
  Cấp 4 — Tiến hóa luật lệ          (laws become complex, contradictory, reformed)
  Cấp 5 — Tiến hóa thế hệ           (Gen1 → Gen2: keep DNA, drop saturated, add new depth)

Tiến hóa phải có KÝ ỨC — mỗi thay đổi kế thừa từ quá khứ.

Mỗi Universe có 1 EvolutionMap riêng.
"""

import enum
import datetime
from database import Base
from sqlalchemy import (
    Column, Integer, String, Text, Boolean,
    DateTime, ForeignKey, JSON,
)


class EvolutionStage(str, enum.Enum):
    """Social-evolution stages of a universe's world.

    ORDER MATTERS and is the one in ``evolution_map_service.STAGE_ORDER``, which
    the whole module runs on (advance_stage, the stage cards, the frontend
    timeline): the society reaches its rotten peak (Vương Quốc) and only *then*
    is reborn (Phục Sinh). The members used to be declared with phuc_sinh before
    cuc_thinh, contradicting both the runtime order and the stage descriptions in
    the service ("Phục Sinh ... mang ký ức của 4 giai đoạn trước").

    Deliberately NOT the same order as ``MacroStage`` in models/universe.py, which
    tracks the *story* arc (resurrection then kingdom). The two live on separate
    tables and never read each other.
    """
    # ── 6-stage arc — keep in sync with evolution_map_service.STAGE_ORDER ─────
    khai_sinh  = "khai_sinh"   # 1. Vườn Địa Đàng — nguyên thủy, thuần khiết, hỗn loạn
    sa_nga     = "sa_nga"      # 2. Sa Ngã — con rắn xuất hiện, trật tự cũ sụp đổ
    dong_hoang = "dong_hoang"  # 3. Đồng Hoang — 40 năm sa mạc, xây lại từ đầu
    cuc_thinh  = "cuc_thinh"   # 4. Vương Quốc — đỉnh cao, giai cấp cứng, bất bình đẳng cực đại
    phuc_sinh  = "phuc_sinh"   # 5. Phục Sinh — từ tro tàn vươn lên, trật tự mới
    khai_huyen = "khai_huyen"  # 6. Khải Huyền — hoàn thành sứ mệnh, chuyển hóa sang tầm mới
    # ── Legacy (backward compat, still accepted in DB) ────────────────────────
    troi_day   = "troi_day"    # LEGACY → sa_nga
    bien_co    = "bien_co"     # LEGACY → dong_hoang


class EvolutionMap(Base):
    """
    Evolution framework for a Universe.
    Tracks all 5 evolution levels + auto-detection signals + memory.
    One record per Universe (upsert pattern).
    """
    __tablename__ = "evolution_maps"

    id           = Column(Integer, primary_key=True)
    universe_id  = Column(Integer, ForeignKey("universes.id"), unique=True, nullable=False, index=True)

    # ── CẤP 3: GIAI ĐOẠN XÃ HỘI (Social Evolution Stage) ────────────────
    current_stage    = Column(String(20), default="khai_sinh")  # EvolutionStage
    stage_progress   = Column(Integer, default=0)               # 0-100% within current stage
    stage_history    = Column(JSON, nullable=True)              # [{stage, completed_at, summary, episodes_span}]
    stage_definitions = Column(JSON, nullable=True)             # custom descriptions for each of 5 stages
    social_tensions   = Column(JSON, nullable=True)             # [{id, description, faction, intensity: 1-10}]

    # ── CẤP 1: TIẾN HÓA TỪNG TẬP (Episode-level evolution) ───────────────
    # Rule template for each episode: what to add/improve/remove
    episode_rules    = Column(JSON, nullable=True)              # {add_focus, improve_focus, remove_focus, note}
    episode_history  = Column(JSON, nullable=True)              # [{episode_num, added, improved, removed, result_note}]

    # ── CẤP 2: TIẾN HÓA NHÂN VẬT (Character Arc Tracking) ───────────────
    # Each character tracked individually
    character_arcs   = Column(JSON, nullable=True)
    # [{
    #   character_name, initial_state, catalyst,
    #   milestones: [{episode_num, event, state_change}],
    #   current_state, evolution_pct (0-100),
    #   is_complete: bool, final_state: str
    # }]

    # ── CẤP 4: TIẾN HÓA LUẬT LỆ (Law Evolution) ─────────────────────────
    universe_laws    = Column(JSON, nullable=True)
    # [{
    #   law_id, name, status: active|challenged|reformed|abolished,
    #   description, origin_stage,
    #   conflict_level: 1-10, who_benefits, who_suffers,
    #   challenge_reason: str, reform_result: str
    # }]

    # ── CẤP 5: TIẾN HÓA THẾ HỆ (Generational Evolution) ─────────────────
    current_generation  = Column(Integer, default=1)
    generation_dna      = Column(JSON, nullable=True)           # {keep: [], drop: [], add: [], transition_note: str}
    generation_history  = Column(JSON, nullable=True)           # [{gen_num, summary, dna_snapshot, completed_at}]
    generation_theme    = Column(String(200), nullable=True)    # e.g. "Từ Hỗn Loạn đến Trật Tự Mới"

    # ── KÝ ỨC TIẾN HÓA (Evolution Memory) ───────────────────────────────
    # Tiến hóa không có ký ức = đột biến ngẫu nhiên → mất bản sắc
    evolution_memory    = Column(JSON, nullable=True)
    # [{tag: str, content: str, episode_num: int, created_at: str, importance: high|medium|low}]

    # ── TÍN HIỆU TỰ ĐỘNG (Auto-detection Signals) ─────────────────────
    # Thresholds can be overridden per-universe
    signal_thresholds   = Column(JSON, nullable=True)           # override map, keys: "1"-"5"
    active_signals      = Column(JSON, nullable=True)           # currently triggered signals

    # ── META ──────────────────────────────────────────────────────────────
    confidence_score = Column(Integer, default=0)   # 0-100
    created_at       = Column(DateTime, default=datetime.datetime.utcnow)
    updated_at       = Column(DateTime, default=datetime.datetime.utcnow, onupdate=datetime.datetime.utcnow)
