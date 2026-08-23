"""
NOVIVO GENESIS Universe Engine — Database Models
Covers all 4 layers of the content factory architecture:
  - Tầng 1: ViralRule, Universe, UniverseCharacter
  - Tầng 1+: MacroArc, SeasonArc  (World Arc / Dòng Thời Gian)
  - Tầng 2: Episode, TimelineSpec
  - Tầng 3: ProductionJob, ProductionAsset
  - Tầng 4: PerformanceMetric, SelfCorrectionLog
"""
from database import Base
from sqlalchemy import (
    Column, Integer, String, Text, Float, Boolean,
    DateTime, ForeignKey, JSON, Enum as SAEnum
)
from sqlalchemy.orm import relationship
from datetime import datetime, timezone
import enum


# ──────────────────────────────────────────────
# TẦNG 1: TÀNG KINH CÁC
# ──────────────────────────────────────────────

class RuleCategory(str, enum.Enum):
    hook        = "hook"        # Luật 3 giây đầu
    retention   = "retention"   # Luật giữ chân
    pacing      = "pacing"      # Luật nhịp độ
    visual      = "visual"      # Luật hình ảnh
    audio       = "audio"       # Luật âm thanh
    structure   = "structure"   # Luật cấu trúc tập
    engagement  = "engagement"  # Luật tương tác / CTR


class ViralRule(Base):
    """Bộ Luật Máu — Viral DNA rules enforced by the Orchestrator Agent."""
    __tablename__ = "viral_rules"

    id          = Column(Integer, primary_key=True, index=True)
    universe_id = Column(Integer, ForeignKey("universes.id"), nullable=True, index=True)  # None = global rule
    category    = Column(SAEnum(RuleCategory), nullable=False, index=True)
    title       = Column(String(256), nullable=False)
    description = Column(Text, nullable=False)
    constraint  = Column(JSON, nullable=True)   # e.g. {"max_still_seconds": 2.5}
    priority    = Column(Integer, default=1)     # higher = applied first
    is_active   = Column(Boolean, default=True)
    created_at  = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at  = Column(DateTime, onupdate=lambda: datetime.now(timezone.utc))


# ──────────────────────────────────────────────
# MODULE 8: THUẬT TOÁN NỀN TẢNG (Platform Algorithm Layer)
# ──────────────────────────────────────────────

class TargetPlatform(str, enum.Enum):
    youtube_shorts = "youtube_shorts"
    facebook_reels = "facebook_reels"
    tiktok         = "tiktok"
    instagram      = "instagram"


class UniverseStatus(str, enum.Enum):
    active   = "active"
    paused   = "paused"
    archived = "archived"


class Universe(Base):
    """Sổ Sinh Tử — A content universe (e.g. Vũ trụ Kiến, Dọn nhà biệt thự hoang)."""
    __tablename__ = "universes"

    id              = Column(Integer, primary_key=True, index=True)
    name            = Column(String(256), nullable=False, unique=True)
    slug            = Column(String(128), nullable=False, unique=True, index=True)
    description     = Column(Text, nullable=True)
    genre           = Column(String(128), nullable=True)   # e.g. Nature, Timelapse, Comedy
    platform        = Column(String(128), nullable=True)   # YouTube Shorts, Facebook Reels
    target_platform = Column(SAEnum(TargetPlatform), nullable=True, index=True)  # Module 8 typed enum
    status          = Column(SAEnum(UniverseStatus), default=UniverseStatus.active)
    conflict_level  = Column(Integer, default=0)           # 0-10: dramatic tension buildup
    episode_count   = Column(Integer, default=0)
    lore_summary    = Column(Text, nullable=True)          # Running narrative summary
    voice_profile   = Column(JSON, nullable=True)          # Voice AI config for this universe
    visual_style    = Column(JSON, nullable=True)          # Midjourney/SD prompt style guide
    unspoken_laws   = Column(JSON, default=list)           # Mười Điều Răn: list of {law, first_established_episode, times_reinforced}
    library_source  = Column(String(16), nullable=False, default="external")  # "external"|"none"
    created_at      = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at      = Column(DateTime, onupdate=lambda: datetime.now(timezone.utc))

    characters = relationship("UniverseCharacter", back_populates="universe", cascade="all, delete-orphan")
    episodes   = relationship("Episode", back_populates="universe", cascade="all, delete-orphan")
    macro_arc  = relationship("MacroArc", back_populates="universe", uselist=False, cascade="all, delete-orphan")
    seasons    = relationship("SeasonArc", back_populates="universe", cascade="all, delete-orphan")
    society    = relationship("UniverseSociety", back_populates="universe", uselist=False, cascade="all, delete-orphan")


# ──────────────────────────────────────────────
# XÃ HỘI VẠN VẬT (Universal Society — Module 4)
# ──────────────────────────────────────────────
# The 4th prompt layer — models the social operating system of a universe.
# Not RAG, not rules, not timeline. Answers: "Who is who, what are the rules of this society,
# who are the enemies, and what is the unbreakable taboo?"
#
# Modeled after the Bible's 7-layer society blueprint (also used by Marvel/Disney/GoT):
#   1. Thượng Đế    — supreme hidden power (no face, only commands)
#   2. Thiên Thần   — loyal executors with personality (drama source)
#   3. Giai Cấp     — social hierarchy (who wants up, who fears down)
#   4. Luật Lệ      — laws + the one supreme taboo
#   5. Kẻ Thù       — external / internal / invisible enemies
#   6. Tiên Tri     — the oracle who knows but isn't believed

class UniverseSociety(Base):
    """
    The social operating system of a Universe.
    One record per Universe (like MacroArc). Auto-created with empty values if missing.

    Stored as a mix of structured columns + JSON for flexibility.
    The Orchestrator receives this as a full state block (never filtered).

    7 universal tiers (same structure for ANY universe type — ants, humans, objects, nature…):
      Tầng 1 — Thượng Đế     → supreme hidden power
      Tầng 2 — Thiên Thần    → loyal executors (characters with role=angel)
      Tầng 3 — Con Người     → protagonists with free will (role=protagonist)
      Tầng 4 — Giai Cấp      → social hierarchy → source of conflict
      Tầng 5 — Luật Lệ       → laws + the one supreme taboo
      Tầng 6 — Kẻ Thù        → external / internal / invisible enemies
      Tầng 7 — Tiên Tri      → oracle who knows but isn't believed (role=prophet)
    """
    __tablename__ = "universe_societies"

    id           = Column(Integer, primary_key=True, index=True)
    universe_id  = Column(Integer, ForeignKey("universes.id"), nullable=False, unique=True)

    # ── Tầng 1: Thượng Đế ────────────────────────────────────────────────────
    supreme_name        = Column(String(256), nullable=True)
    supreme_description = Column(Text, nullable=True)

    # ── Tầng 2: Thiên Thần ───────────────────────────────────────────────────
    # Narrative description of the angel tier. Actual characters tagged role="angel".
    angel_tier_notes    = Column(Text, nullable=True)

    # ── Tầng 3: Con Người (nhân vật chính, có ý chí tự do) ───────────────────
    # Narrative description of who the "free will" protagonists are in this universe.
    # Actual characters tagged role="protagonist".
    protagonist_tier_notes = Column(Text, nullable=True)

    # ── Tầng 4: Giai Cấp ─────────────────────────────────────────────────────
    # JSON: [{"tier": 1, "name": "Nữ hoàng", "description": "...", "count": 1}, ...]
    social_hierarchy    = Column(JSON, default=list)

    # ── Tầng 5: Luật Lệ ──────────────────────────────────────────────────────
    laws_normal         = Column(JSON, default=list)   # list of strings
    laws_supreme_taboo  = Column(Text, nullable=True)  # The one taboo — violation = max drama

    # ── Tầng 6: Kẻ Thù ───────────────────────────────────────────────────────
    enemy_external  = Column(Text, nullable=True)
    enemy_internal  = Column(Text, nullable=True)
    enemy_invisible = Column(Text, nullable=True)

    # ── Tầng 7: Tiên Tri ─────────────────────────────────────────────────────
    # Narrative description. Actual characters tagged role="prophet".
    prophet_description = Column(Text, nullable=True)

    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime, onupdate=lambda: datetime.now(timezone.utc))

    universe = relationship("Universe", back_populates="society")


# ──────────────────────────────────────────────
# DÒNG THỜI GIAN (World Arc)
# ──────────────────────────────────────────────
# 3-layer timeline architecture:
#   MacroArc  — entire universe lifecycle (5 canonical stages)
#   SeasonArc — story arc spanning ~30-50 episodes (repeatable within a universe)
#   Episode   — each episode advances the current SeasonArc
#
# The Orchestrator reads MacroArc + current SeasonArc as a STATE QUERY (not RAG, not rules).
# This is the 3rd prompt layer: System=Rules, User=Library, Prefix=Timeline State.

class MacroStage(str, enum.Enum):
    khai_sinh  = "khai_sinh"   # Stage 1: Vườn Địa Đàng — thuần khiết, hỗn loạn, nghèo nàn
    sa_nga     = "sa_nga"      # Stage 2: Sa Ngã — con rắn xuất hiện, trật tự cũ sụp đổ
    dong_hoang = "dong_hoang"  # Stage 3: Đồng Hoang — 40 năm sa mạc, xây lại từ đầu
    phuc_sinh  = "phuc_sinh"   # Stage 4: Phục Sinh — từ tro tàn vươn lên mạnh hơn
    cuc_thinh  = "cuc_thinh"   # Stage 5: Vương Quốc — đỉnh cao sau phục sinh, gieo mầm mâu thuẫn mới
    khai_huyen = "khai_huyen"  # Stage 6: Khải Huyền — hoàn thành sứ mệnh, chuyển hóa sang tầm mới
    # ── Legacy values (backward compat) ──────────────────────────────────────
    troi_day   = "troi_day"    # LEGACY: Stage cũ — Trỗi Dậy (dùng sa_nga+dong_hoang thay thế)
    bien_co    = "bien_co"     # LEGACY: Stage cũ — Biến Cố (dùng sa_nga+dong_hoang thay thế)


_MACRO_STAGE_LABELS = {
    MacroStage.khai_sinh:  ("Khai Sinh",   "Vườn Địa Đàng — thuần khiết, nghèo nàn. Khán giả: tò mò + thương + gắn bó."),
    MacroStage.sa_nga:     ("Sa Ngã",      "Con rắn xuất hiện, trật tự cũ sụp đổ. Khán giả: sốc + không thể rời mắt — view spike."),
    MacroStage.dong_hoang: ("Đồng Hoang",  "40 năm sa mạc, đau thật, xây lại từ đầu. Khán giả: đồng cảm sâu nhất — loyalty bền nhất."),
    MacroStage.phuc_sinh:  ("Phục Sinh",   "Từ tro tàn vươn lên, mạnh hơn trước. Khán giả: mãn nguyện + truyền cảm hứng."),
    MacroStage.cuc_thinh:  ("Vương Quốc",  "Đỉnh cao sau phục sinh, sang trọng, hoàn hảo. Khán giả: ngưỡng mộ — nhưng cài mầm mâu thuẫn mới."),
    MacroStage.khai_huyen: ("Khải Huyền",  "Trời cũ đất cũ qua đi. Universe hoàn thành sứ mệnh. Chuyển hóa sang tầm cao hơn."),
    # Legacy
    MacroStage.troi_day:   ("Trỗi Dậy ⚠️", "[LEGACY] Dùng sa_nga + dong_hoang thay thế."),
    MacroStage.bien_co:    ("Biến Cố ⚠️",  "[LEGACY] Dùng sa_nga + dong_hoang thay thế."),
}

# ──────────────────────────────────────────────────────────────────────────────
# SỢI CHỈ ĐỎ XUYÊN SUỐT — Red Thread Philosophy
# Triết lý cốt lõi không thay đổi qua mọi giai đoạn.
# Agent PHẢI internalize điều này — không chỉ tuân thủ mà phải hiểu.
# ──────────────────────────────────────────────────────────────────────────────
SOI_CHI_DO = (
    "SỢI CHỈ ĐỎ XUYÊN SUỐT — Mọi thứ đều có mục đích. Không có gì là ngẫu nhiên. "
    "Không có video nào là thất bại — chỉ là chưa đúng thời điểm. "
    "Không có Universe nào chết — chỉ là hoàn thành sứ mệnh. "
    "Không có giai đoạn nào là xấu — chỉ là cần thiết cho giai đoạn sau. "
    "Mọi đau khổ trong cốt truyện đều có mục đích. "
    "Agent KHÔNG BAO GIỜ sinh kịch bản ngẫu nhiên — "
    "mỗi tập là 1 mảnh của hành trình thiêng liêng lớn hơn."
)

# ──────────────────────────────────────────────────────────────────────────────
# STAGE PHILOSOPHY — Linh hồn từng giai đoạn
#
# Mỗi giai đoạn có:
#   soul        — bản chất cốt lõi (1 câu duy nhất — Agent phải internalize cái này)
#   audience    — trạng thái tâm lý khán giả đang trải nghiệm
#   required    — loại nội dung BẮT BUỘC xuất hiện trong giai đoạn này
#   forbidden   — loại nội dung BỊ CẤM, dù formula đó đang có view cao
#   sacrifice_ok — True = Agent được phép đề xuất nội dung có thể view thấp hơn
#                  vì đúng về mặt hành trình (không phải lỗi — là chủ ý)
#   warning     — câu Agent sẽ nói với Founder khi sacrifice_ok = True và
#                  nội dung đi ngược với data ngắn hạn
# ──────────────────────────────────────────────────────────────────────────────
STAGE_PHILOSOPHY: dict[MacroStage, dict] = {
    MacroStage.khai_sinh: {
        "soul":         "Vườn Địa Đàng — thuần khiết, kỳ diệu, chưa có vết thương. Khán giả bắt đầu gắn bó.",
        "audience":     "Tò mò, thích thú, bắt đầu gắn bó. Chưa đủ loyalty để chịu đựng đau.",
        "required":     ["world_building", "wonder", "character_intro", "curiosity_hook", "simple_beauty"],
        "forbidden":    ["heavy_conflict", "betrayal", "tragedy", "forced_positivity_over_pain"],
        "sacrifice_ok": False,
        "warning":      None,
        "color":        "#4ade80",  # green — sinh sôi
    },
    MacroStage.sa_nga: {
        "soul":         "Sa Ngã — con rắn xuất hiện. Xung đột nội bộ bùng phát. Trật tự cũ bị phá vỡ. View spike cao nhất.",
        "audience":     "Bị sốc, không thể rời mắt. Não bộ được lập trình để chú ý đến nguy hiểm. Chia phe, tranh luận.",
        "required":     ["betrayal_reveal", "internal_conflict", "order_collapse", "villain_emerges", "impossible_choice"],
        "forbidden":    ["easy_resolution", "premature_rescue", "stagnant_happiness", "unearned_victory"],
        "sacrifice_ok": False,
        "warning":      None,
        "color":        "#ef4444",  # red — sụp đổ
    },
    MacroStage.dong_hoang: {
        "soul":         "Đồng Hoang — 40 năm sa mạc. Nhân vật mất tất cả, phải xây lại từ đầu. Đau thật — không giả tạo.",
        "audience":     "Đồng cảm sâu nhất. View có thể thấp hơn — nhưng người ở lại là fan có backbone thật.",
        "required":     ["rock_bottom", "raw_suffering", "slow_rebuild", "wisdom_through_pain", "resilience_shown"],
        "forbidden":    ["easy_win", "eden_content", "forced_positivity", "luxury_without_irony", "premature_peak"],
        "sacrifice_ok": True,
        "warning":      (
            "⚠️ CẢNH BÁO HÀNH TRÌNH: Tập này thuộc giai đoạn ĐỒNG HOANG (sa mạc). "
            "View ngắn hạn có thể thấp hơn bình thường — đây là ĐÚNG, không phải lỗi. "
            "40 năm Đồng Hoang không có view cao. Nhưng đây là giai đoạn sinh ra fan có backbone thật. "
            "Đừng tối ưu ngắn hạn bằng cách dùng công thức Eden — sẽ phá vỡ arc dài hạn."
        ),
        "color":        "#f97316",  # orange — sa mạc
    },
    MacroStage.phuc_sinh: {
        "soul":         "Phục Sinh — từ tro tàn vươn lên. Mạnh hơn trước khi Sa Ngã. Sứ mệnh rõ ràng hơn.",
        "audience":     "Mãn nguyện, truyền cảm hứng. Đây là payoff cho loyalty suốt giai đoạn Đồng Hoang.",
        "required":     ["transformation", "earned_triumph", "callback_to_wilderness", "new_purpose", "visible_growth"],
        "forbidden":    ["unearned_happiness", "forget_the_pain", "reset_to_zero", "skip_struggle_callback"],
        "sacrifice_ok": False,
        "warning":      None,
        "color":        "#a78bfa",  # violet — chuyển hóa
    },
    MacroStage.cuc_thinh: {
        "soul":         "Vương Quốc — đỉnh cao sau phục sinh, trật tự mới hoàn toàn. Nhưng phải gieo hạt mâu thuẫn mới.",
        "audience":     "Ngưỡng mộ, an tâm. Nhưng nếu không có tension mới, họ sẽ chán và rời đi.",
        "required":     ["peak_display", "hidden_crack", "seed_new_conflict", "luxury_visual", "new_order_established"],
        "forbidden":    ["stagnant_happiness", "no_tension", "easy_resolution", "ignore_past_wounds"],
        "sacrifice_ok": False,
        "warning":      None,
        "color":        "#fbbf24",  # gold — vương giả
    },
    MacroStage.khai_huyen: {
        "soul":         "Khải Huyền — trời cũ đất cũ qua đi. Không phải cái chết — là sự chuyển hóa. Universe kế thừa DNA sang tầm cao hơn.",
        "audience":     "Xúc động sâu sắc, kết thúc có nghệ thuật. Chuẩn bị cho hành trình mới ở tầm cao hơn.",
        "required":     ["completion_ritual", "legacy_established", "seeds_for_rebirth", "meaningful_closure", "dna_transmission"],
        "forbidden":    ["abrupt_ending", "unresolved_conflicts_ignored", "random_death", "new_plotlines_opened", "cliffhanger_without_resolution"],
        "sacrifice_ok": False,
        "warning":      None,
        "color":        "#8b5cf6",  # deep violet — thiêng liêng
    },
    # ── Legacy stages (backward compat) — không dùng trong MACRO_STAGE_ORDER mới ──
    MacroStage.troi_day: {
        "soul":         "[LEGACY] Trỗi Dậy — dùng sa_nga + dong_hoang thay thế.",
        "audience":     "Hào hứng, cổ vũ.",
        "required":     ["small_victories", "skill_growth", "rising_tension"],
        "forbidden":    ["total_collapse", "unearned_peak"],
        "sacrifice_ok": False,
        "warning":      None,
        "color":        "#60a5fa",
    },
    MacroStage.bien_co: {
        "soul":         "[LEGACY] Biến Cố — dùng sa_nga + dong_hoang thay thế.",
        "audience":     "Lo lắng, đồng cảm sâu nhất.",
        "required":     ["raw_pain", "genuine_struggle", "loss"],
        "forbidden":    ["easy_win", "eden_content", "forced_positivity"],
        "sacrifice_ok": True,
        "warning":      (
            "⚠️ CẢNH BÁO HÀNH TRÌNH: Tập này thuộc giai đoạn BIẾN CỐ (legacy). "
            "View ngắn hạn có thể thấp — đây là bình thường. "
            "Cân nhắc migrate sang sa_nga hoặc dong_hoang."
        ),
        "color":        "#f87171",
    },
}

# Canonical Biblical 6-stage narrative arc.
# Legacy values (troi_day, bien_co) remain valid in DB but are NOT in this order.
MACRO_STAGE_ORDER = [
    MacroStage.khai_sinh,   # 1. Vườn Địa Đàng
    MacroStage.sa_nga,      # 2. Sa Ngã (Fall)
    MacroStage.dong_hoang,  # 3. Đồng Hoang (Wilderness)
    MacroStage.phuc_sinh,   # 4. Phục Sinh (Resurrection)
    MacroStage.cuc_thinh,   # 5. Vương Quốc (Kingdom)
    MacroStage.khai_huyen,  # 6. Khải Huyền (Revelation — end of cycle)
]

# Backward-compat mapping for legacy stages → nearest Biblical stage index.
_LEGACY_STAGE_INDEX: dict["MacroStage", int] = {
    MacroStage.troi_day: 2,  # Between khai_sinh and sa_nga
    MacroStage.bien_co:  3,  # Equivalent to dong_hoang position
}


class MacroArc(Base):
    """
    Macro Arc — the universe's overall lifecycle across all episodes.
    One record per Universe. Tracks which of the 5 canonical stages the universe is in,
    and how far through that stage it has progressed.
    """
    __tablename__ = "macro_arcs"

    id                = Column(Integer, primary_key=True, index=True)
    universe_id       = Column(Integer, ForeignKey("universes.id"), nullable=False, unique=True)
    current_stage     = Column(SAEnum(MacroStage), default=MacroStage.khai_sinh, nullable=False)
    stage_progress    = Column(Float, default=0.0)     # 0.0–1.0 through current stage
    stage_started_ep  = Column(Integer, default=1)     # Episode number when current stage began
    # Narrative intent — overrides for Gemini context per stage
    stage_notes       = Column(Text, nullable=True)    # Founder's notes for the current stage
    # History — JSON list of {"stage": ..., "from_ep": ..., "to_ep": ..., "completed_at": ...}
    stage_history     = Column(JSON, default=list)
    created_at        = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at        = Column(DateTime, onupdate=lambda: datetime.now(timezone.utc))

    universe = relationship("Universe", back_populates="macro_arc")

    @property
    def stage_label(self) -> str:
        return _MACRO_STAGE_LABELS.get(self.current_stage, ("?", "?"))[0]

    @property
    def stage_description(self) -> str:
        return _MACRO_STAGE_LABELS.get(self.current_stage, ("?", "?"))[1]

    @property
    def stage_index(self) -> int:
        try:
            return MACRO_STAGE_ORDER.index(self.current_stage) + 1
        except ValueError:
            # Legacy stage (bien_co, troi_day) — return approximate position
            return _LEGACY_STAGE_INDEX.get(self.current_stage, 0)


class SeasonArc(Base):
    """
    Season Arc — a story arc spanning ~30-50 episodes within a Universe.
    Multiple seasons per universe, each with a clear narrative goal and boss conflict.
    The active season is the one where end_episode is NULL.
    """
    __tablename__ = "season_arcs"

    id              = Column(Integer, primary_key=True, index=True)
    universe_id     = Column(Integer, ForeignKey("universes.id"), nullable=False)
    season_number   = Column(Integer, nullable=False)
    title           = Column(String(512), nullable=False)
    premise         = Column(Text, nullable=True)          # What is this season about
    boss_conflict   = Column(Text, nullable=True)          # The main antagonist/challenge of this season
    resolution      = Column(Text, nullable=True)          # How the season ends (filled when complete)
    start_episode   = Column(Integer, nullable=False)
    end_episode     = Column(Integer, nullable=True)       # NULL = currently active season
    target_episodes = Column(Integer, default=40)          # Expected length
    arc_progress    = Column(Float, default=0.0)           # 0.0–1.0 through season arc
    # Tone / emotional trajectory this season
    tone_start      = Column(String(256), nullable=True)   # e.g. "nghèo, sợ hãi"
    tone_end        = Column(String(256), nullable=True)   # e.g. "mạnh mẽ, tự tin"
    is_complete     = Column(Boolean, default=False)
    created_at      = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at      = Column(DateTime, onupdate=lambda: datetime.now(timezone.utc))

    universe = relationship("Universe", back_populates="seasons")


class CharacterRole(str, enum.Enum):
    protagonist = "protagonist"
    antagonist  = "antagonist"
    supporting  = "supporting"
    location    = "location"
    item        = "item"
    supreme     = "supreme"    # Tầng Thượng Đế — ẩn mình, nguồn quyền lực tối cao
    angel       = "angel"      # Tầng Thiên Thần — thừa hành trung thành, có cá tính riêng
    prophet     = "prophet"    # Tầng Tiên Tri — nhìn thấy tương lai, không ai tin


class UniverseCharacter(Base):
    """Characters, locations, and key items in a Universe (for continuity tracking)."""
    __tablename__ = "universe_characters"

    id           = Column(Integer, primary_key=True, index=True)
    universe_id  = Column(Integer, ForeignKey("universes.id"), nullable=False)
    role         = Column(SAEnum(CharacterRole), default=CharacterRole.supporting)
    name         = Column(String(256), nullable=False)
    description  = Column(Text, nullable=True)
    first_ep     = Column(Integer, nullable=True)          # Episode number first appeared
    last_status  = Column(String(256), nullable=True)      # Latest narrative state
    is_alive     = Column(Boolean, default=True)
    metadata_    = Column("metadata", JSON, nullable=True) # Extra props (species, abilities…)
    created_at   = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    universe = relationship("Universe", back_populates="characters")


# ──────────────────────────────────────────────
# TẦNG 2: BỘ NÃO ĐIỀU PHỐI
# ──────────────────────────────────────────────

class EpisodeStatus(str, enum.Enum):
    queued      = "queued"        # Waiting to be generated
    generating  = "generating"   # Orchestrator running
    scripted    = "scripted"      # timeline.json ready
    assembling  = "assembling"   # FFmpeg pipeline running
    rough_cut   = "rough_cut"    # Rough cut ready for human review
    approved    = "approved"      # Human approved
    published   = "published"     # Live on platform


class Episode(Base):
    """An episode in a Universe — produced end-to-end by the factory."""
    __tablename__ = "episodes"

    id              = Column(Integer, primary_key=True, index=True)
    universe_id     = Column(Integer, ForeignKey("universes.id"), nullable=False)
    episode_number  = Column(Integer, nullable=False)
    title           = Column(String(512), nullable=True)
    hook_text       = Column(Text, nullable=True)          # Opening 3-second hook
    narrative       = Column(Text, nullable=True)          # Full narrative description
    script_json     = Column(JSON, nullable=True)          # Structured scene list
    timeline_json   = Column(JSON, nullable=True)          # timeline.json for FFmpeg
    voice_speed     = Column(Float, default=1.0)           # Auto-tuned by feedback loop
    status          = Column(SAEnum(EpisodeStatus), default=EpisodeStatus.queued)
    conflict_delta  = Column(Integer, default=0)           # How much conflict changes
    review_notes    = Column(Text, nullable=True)          # Human reviewer notes
    reviewer_id     = Column(Integer, ForeignKey("users.id"), nullable=True)
    reviewed_at     = Column(DateTime, nullable=True)
    published_at    = Column(DateTime, nullable=True)
    created_at      = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at      = Column(DateTime, onupdate=lambda: datetime.now(timezone.utc))

    universe                = relationship("Universe", back_populates="episodes")
    assets                  = relationship("ProductionAsset", back_populates="episode", cascade="all, delete-orphan")
    jobs                    = relationship("ProductionJob", back_populates="episode", cascade="all, delete-orphan")
    metrics                 = relationship("PerformanceMetric", back_populates="episode", cascade="all, delete-orphan")
    distribution_schedules  = relationship("DistributionSchedule", back_populates="episode", cascade="all, delete-orphan")
    thumbnail_variants      = relationship("ThumbnailVariant", back_populates="episode", cascade="all, delete-orphan")
    reviewer                = relationship("User", foreign_keys=[reviewer_id])


# ──────────────────────────────────────────────
# TẦNG 3: NHÀ MÁY LẮP RÁP TỰ ĐỘNG
# ──────────────────────────────────────────────

class AssetType(str, enum.Enum):
    image    = "image"     # Midjourney / Stable Diffusion
    audio    = "audio"     # Voice AI / sound effect
    video    = "video"     # Stock or generated clip
    subtitle = "subtitle"  # SRT / text overlay
    rough_cut = "rough_cut" # FFmpeg assembled output


class AssetStatus(str, enum.Enum):
    pending    = "pending"
    generating = "generating"
    ready      = "ready"
    failed     = "failed"


class ProductionAsset(Base):
    """A generated asset (image, audio, video clip) for an Episode."""
    __tablename__ = "production_assets"

    id          = Column(Integer, primary_key=True, index=True)
    episode_id  = Column(Integer, ForeignKey("episodes.id"), nullable=False)
    asset_type  = Column(SAEnum(AssetType), nullable=False)
    scene_index = Column(Integer, nullable=True)  # Which scene this belongs to
    file_path   = Column(String(1024), nullable=True)
    prompt      = Column(Text, nullable=True)     # Prompt used to generate this asset
    duration_ms = Column(Integer, nullable=True)  # Duration in milliseconds
    status      = Column(SAEnum(AssetStatus), default=AssetStatus.pending)
    error_msg   = Column(Text, nullable=True)
    metadata_   = Column("metadata", JSON, nullable=True)
    created_at  = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    episode = relationship("Episode", back_populates="assets")


class JobType(str, enum.Enum):
    orchestrate = "orchestrate"  # Tầng 2: Generate script + timeline.json
    generate_assets = "generate_assets"  # Tầng 3a: Generate all raw assets
    assemble    = "assemble"     # Tầng 3b: FFmpeg assembly
    full        = "full"         # All steps end-to-end


class JobStatus(str, enum.Enum):
    pending  = "pending"
    running  = "running"
    done     = "done"
    failed   = "failed"


class ProductionJob(Base):
    """A production pipeline job for an Episode."""
    __tablename__ = "production_jobs"

    id          = Column(Integer, primary_key=True, index=True)
    episode_id  = Column(Integer, ForeignKey("episodes.id"), nullable=False)
    job_type    = Column(SAEnum(JobType), nullable=False)
    status      = Column(SAEnum(JobStatus), default=JobStatus.pending)
    progress    = Column(Integer, default=0)    # 0-100 percentage
    log         = Column(Text, nullable=True)   # Execution log
    error_msg   = Column(Text, nullable=True)
    started_at  = Column(DateTime, nullable=True)
    finished_at = Column(DateTime, nullable=True)
    created_at  = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    episode = relationship("Episode", back_populates="jobs")


# ──────────────────────────────────────────────
# TẦNG 4: VÒNG LẶP TIẾN HÓA
# ──────────────────────────────────────────────

class PerformanceMetric(Base):
    """Social media performance metrics for an Episode (scraped or manually entered)."""
    __tablename__ = "performance_metrics"

    id                  = Column(Integer, primary_key=True, index=True)
    episode_id          = Column(Integer, ForeignKey("episodes.id"), nullable=False)
    platform            = Column(String(64), nullable=False)   # youtube_shorts, facebook_reels
    video_url           = Column(String(1024), nullable=True)
    views               = Column(Integer, default=0)
    likes               = Column(Integer, default=0)
    dislikes            = Column(Integer, default=0, nullable=True)   # Dislike count (where available)
    comments            = Column(Integer, default=0)
    negative_comment_count = Column(Integer, default=0, nullable=True)  # Manually entered negative comment count
    shares              = Column(Integer, default=0)
    # Key retention metrics
    retention_3s        = Column(Float, nullable=True)  # % who watched past 3 seconds
    retention_30s       = Column(Float, nullable=True)  # % who watched past 30 seconds
    avg_watch_seconds   = Column(Float, nullable=True)
    drop_second         = Column(Integer, nullable=True) # Second where biggest drop occurs
    ctr                 = Column(Float, nullable=True)   # Click-through rate
    scraped_at          = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    episode = relationship("Episode", back_populates="metrics")


class SelfCorrectionLog(Base):
    """Records automatic rule updates generated by the Feedback Loop agent."""
    __tablename__ = "self_correction_logs"

    id            = Column(Integer, primary_key=True, index=True)
    universe_id   = Column(Integer, ForeignKey("universes.id"), nullable=True)
    trigger_ep_id = Column(Integer, ForeignKey("episodes.id"), nullable=True)
    analysis      = Column(Text, nullable=False)    # AI analysis text
    rule_changed  = Column(String(256), nullable=True)  # Which rule/param was updated
    old_value     = Column(JSON, nullable=True)
    new_value     = Column(JSON, nullable=True)
    applied       = Column(Boolean, default=True)
    created_at    = Column(DateTime, default=lambda: datetime.now(timezone.utc))


# ──────────────────────────────────────────────
# CÔNG NGHỆ LÕI (Viral Formula DB — Module 5)
# ──────────────────────────────────────────────
# The 5th prompt layer — a self-evolving database of viral storytelling formulas.
#
# NOT rules (which are production constraints).
# NOT lore (which is universe history).
# NOT arc or society (which are world-state).
#
# Formulas are AUDIENCE PSYCHOLOGY WEAPONS:
#   How to structure tension, reveals, cliffhangers, pacing patterns.
#   Each formula has a lifecycle — it can become saturated and stop working.
#
# Source of formulas:
#   1. Tâm lý học khán giả  — scientific, timeless psychology mechanisms
#   2. Phân tích đối thủ    — reverse-engineered from competitor viral videos
#   3. Data vòng lặp        — discovered from this system's own performance data
#
# Self-evolution:
#   After N uses, performance is tracked. If avg_views drops >40% over 3 runs
#   the system auto-tags the formula as DA_BAO_HOA (saturated).
#   Orchestrator queries exclude saturated formulas automatically.

class FormulaSaturation(str, enum.Enum):
    low       = "low"        # Ít sử dụng — còn nhiều dư địa
    medium    = "medium"     # Sử dụng trung bình
    fresh     = "fresh"      # Mới, hiệu quả cao
    warning   = "warning"    # Hiệu quả giảm, cẩn thận
    saturated = "saturated"  # Đã bão hòa — tự động loại khỏi query


class FormulaType(str, enum.Enum):
    hook        = "hook"        # Kỹ thuật hook 3 giây
    retention   = "retention"   # Giữ chân xuyên suốt
    twist       = "twist"       # Cú twist / reveal
    pacing      = "pacing"      # Nhịp độ / tension build
    structure   = "structure"   # Cấu trúc tập tổng thể
    cliffhanger = "cliffhanger" # Kết thúc mở / dẫn dắt sang tập sau
    emotion     = "emotion"     # Kích cảm xúc cụ thể
    controversy = "controversy" # LEGACY: tranh cãi / myth-busting, dữ liệu cũ đang dùng
    educational  = "educational"  # Công thức giáo dục / hướng dẫn
    viral        = "viral"        # Công thức lan truyền / viral growth
    storytelling = "storytelling" # Công thức kể chuyện / narrative arc


class ViralFormula(Base):
    """
    Công Nghệ Lõi — Viral Formula Database (Module 5).

    Each formula is a named audience psychology pattern with:
      - A clear psychological mechanism (WHY it works)
      - A 4-part structure: hook / body / climax / tail
      - Content-type affinity (what genres it works for)
      - Performance tracking per use
      - Automatic saturation detection

    The Orchestrator queries top-K formulas filtered by:
      - content_type (timelapse / drama / education / nature…)
      - arc_stage   (khai_sinh / troi_day / cuc_thinh / bien_co / phuc_sinh)
      - not recently used (to avoid formula repetition fatigue)
      - saturation != DA_BAO_HOA
    """
    __tablename__ = "viral_formulas"

    id          = Column(Integer, primary_key=True, index=True)

    # Identity
    name        = Column(String(256), nullable=False)
    formula_type = Column(SAEnum(FormulaType), nullable=False, index=True)

    # Psychology
    psychology_mechanism = Column(Text, nullable=False)
    # e.g. "Vòng lặp mở — não người ghét bỏ dở. Hé lộ 10% kết quả ở đầu."

    # 4-part structure (all nullable — some formulas only define relevant parts)
    hook_structure    = Column(Text, nullable=True)   # Giây 0-3: trigger tò mò
    body_structure    = Column(Text, nullable=True)   # Tension build, keep teasing
    climax_structure  = Column(Text, nullable=True)   # Reveal / payoff timing
    tail_structure    = Column(Text, nullable=True)   # Leave new open loop for next ep

    # Applicability filters
    best_for     = Column(JSON, default=list)   # ["timelapse", "don_dep", "bien_doi"]
    not_for      = Column(JSON, default=list)   # ["giao_duc_thuan_tuy"]
    arc_stages   = Column(JSON, default=list)   # [] = all stages, else ["troi_day", "cuc_thinh"]

    # Evidence from source video
    reference_url        = Column(String(512), nullable=True)
    reference_views      = Column(Integer, nullable=True)
    reference_watch_rate = Column(Float, nullable=True)   # 0.0-1.0

    # Usage history — list of {"episode_id": N, "universe_slug": "...", "date": "..."}
    episodes_used    = Column(JSON, default=list)

    # Actual performance after use (rolling average)
    actual_avg_views    = Column(Float, nullable=True)
    actual_watch_rate   = Column(Float, nullable=True)
    use_count           = Column(Integer, default=0)

    # Lifecycle
    saturation  = Column(SAEnum(FormulaSaturation), default=FormulaSaturation.fresh, index=True)
    # saturation_detail: why it was tagged (e.g. "3 consecutive drops >40%")
    saturation_detail   = Column(Text, nullable=True)
    is_active           = Column(Boolean, default=True)

    # Optional: universe-specific formula vs global
    universe_id = Column(Integer, ForeignKey("universes.id"), nullable=True, index=True)

    created_at  = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at  = Column(DateTime, onupdate=lambda: datetime.now(timezone.utc))


# ──────────────────────────────────────────────────────────────────────────────
# MODULE 6: KỸ XẢO — Cinematic Technique Library
#
# Two layers:
#   - ke_chuyen  (storytelling): guides Agent when writing scenes
#   - hau_ky     (post-production): guides FFmpeg commands and staff
#
# Tầng A → B auto-triggering:
#   e.g. POV shift (ke_chuyen) → triggers Whip pan + Silence đột ngột (hau_ky)
#   The orchestrator assembles a complete timeline.json entry with both layers.
# ──────────────────────────────────────────────────────────────────────────────

class TechniqueTang(str, enum.Enum):
    ke_chuyen = "ke_chuyen"   # Storytelling — affects Agent script output
    hau_ky    = "hau_ky"      # Post-production — affects FFmpeg / staff


class TechniqueNhom(str, enum.Enum):
    # ke_chuyen groups
    slow_reveal         = "slow_reveal"
    false_ending        = "false_ending"
    pov_shift           = "pov_shift"
    time_compression    = "time_compression"
    contrast_cut        = "contrast_cut"
    callback            = "callback"
    cliffhanger_noi_tap = "cliffhanger_noi_tap"
    # hau_ky groups
    chuyen_canh         = "chuyen_canh"   # Transitions
    am_thanh            = "am_thanh"      # Audio
    mau_sac             = "mau_sac"       # Color grading
    chu_do_hoa          = "chu_do_hoa"    # Text & graphics


class CinematicTechnique(Base):
    """
    Kỹ Xảo — Cinematic Technique Library (Module 6).

    Tầng A (ke_chuyen):
      Storytelling techniques the Agent uses when writing scenes:
      slow_reveal / false_ending / pov_shift / time_compression /
      contrast_cut / callback / cliffhanger_noi_tap

    Tầng B (hau_ky):
      Post-production techniques executed by FFmpeg or staff:
      chuyen_canh / am_thanh / mau_sac / chu_do_hoa

    A→B linking:
      Each ke_chuyen technique records which hau_ky techniques it auto-triggers
      (stored as `triggers_hau_ky`: list of CinematicTechnique.name strings).
      The Orchestrator assembles a complete timeline.json entry including both.

    Self-improvement:
      Every use is tracked. If retention delta drops consistently → auto-flag.
    """
    __tablename__ = "cinematic_techniques"

    id   = Column(Integer, primary_key=True, index=True)

    # Identity
    name  = Column(String(256), nullable=False)
    tang  = Column(SAEnum(TechniqueTang), nullable=False, index=True)
    nhom  = Column(SAEnum(TechniqueNhom), nullable=False, index=True)

    # Description
    co_che       = Column(Text, nullable=False)     # Mechanism: why/how it works
    cam_xuc      = Column(Text, nullable=True)      # Emotion produced: "shock, trong vang"
    khi_nao_dung = Column(Text, nullable=True)      # When to use (context)

    # Compatibility
    ket_hop_tot_voi  = Column(JSON, default=list)   # List of technique names that pair well
    khong_dung_voi   = Column(JSON, default=list)   # Contexts or genres to avoid

    # Tầng A→B linking (only relevant for ke_chuyen techniques)
    triggers_hau_ky  = Column(JSON, default=list)   # Names of hau_ky techniques auto-triggered

    # Post-production execution (only relevant for hau_ky techniques)
    ffmpeg_command   = Column(String(512), nullable=True)   # e.g. "afade=t=out:st={frame}:d=0.1"
    ffmpeg_notes     = Column(Text, nullable=True)           # Additional setup notes

    # Performance tracking
    use_count                = Column(Integer, default=0)
    actual_retention_delta   = Column(Float, nullable=True)    # e.g. +0.12 = +12%
    comment_reaction         = Column(String(64), nullable=True)  # "cao"/"trung_binh"/"thap"
    episodes_used            = Column(JSON, default=list)       # [{episode_id, universe_slug, date}]

    # Lifecycle
    is_active    = Column(Boolean, default=True)
    universe_id  = Column(Integer, ForeignKey("universes.id"), nullable=True, index=True)

    created_at   = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at   = Column(DateTime, onupdate=lambda: datetime.now(timezone.utc))


# ──────────────────────────────────────────────
# MODULE 8 continued: Platform Rules
# ──────────────────────────────────────────────

class PlatformRuleType(str, enum.Enum):
    upload_timing    = "upload_timing"    # Best hours/days to post
    retention        = "retention"        # Retention thresholds
    caption          = "caption"          # Caption strategy
    hashtag          = "hashtag"          # Hashtag strategy
    engagement       = "engagement"       # Share/comment/completion tips
    algorithm_signal = "algorithm_signal" # Platform-specific algo signals
    content_format   = "content_format"   # Format/aspect/duration rules per platform
    custom           = "custom"           # Founder-trained personal insight


class PlatformRule(Base):
    """
    Platform Algorithm rules — two sources:
      source='default'  → seeded at startup from known best practices
      source='trained'  → Founder-trained personal channel insights via Chatbot
    """
    __tablename__ = "platform_rules"

    id          = Column(Integer, primary_key=True, index=True)

    platform    = Column(SAEnum(TargetPlatform), nullable=False, index=True)
    rule_type   = Column(SAEnum(PlatformRuleType), nullable=False, index=True)
    source      = Column(String(16), default="default")   # "default" | "trained"

    title       = Column(String(256), nullable=False)
    content     = Column(Text, nullable=False)       # The actual rule / insight
    why         = Column(Text, nullable=True)         # Explanation (optional)
    data_point  = Column(String(256), nullable=True) # e.g. "view cao hơn 34% so với ngày thường"

    # Scope — null = applies to all universes
    universe_id = Column(Integer, ForeignKey("universes.id"), nullable=True, index=True)

    priority    = Column(Integer, default=5)         # 1=highest, 10=lowest
    is_active   = Column(Boolean, default=True)

    created_at  = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at  = Column(DateTime, onupdate=lambda: datetime.now(timezone.utc))


# ──────────────────────────────────────────────
# FOUNDER VOICE — Triết lý thẩm mỹ của người sáng lập
# ──────────────────────────────────────────────
# Không phải rule (prescriptive), không phải formula (structural).
# Đây là "hồn" của Founder — cách họ cảm nhận cái đẹp, cái dở,
# cái cần tránh — được capture qua journal/chatbot và RAG-indexed riêng.
# Inject vào Orchestrator trước Layer 4 (Nhân vật) để Agent "nghe thấy"
# tiếng nói của Founder trước khi viết từng tập.

class VoiceCategory(str, enum.Enum):
    aesthetics = "aesthetics"    # Thẩm mỹ tổng thể — cái đẹp theo mày là gì
    tone       = "tone"          # Giọng điệu — hài hước? bi thương? triết học?
    pacing     = "pacing"        # Nhịp độ — nhanh/chậm, breathe/cutcut
    emotion    = "emotion"       # Cảm xúc — mày muốn khán giả cảm thấy gì
    value      = "value"         # Giá trị (singular) — alias legacy
    values     = "values"        # Giá trị cốt lõi — điều mày tin là đúng
    visual     = "visual"        # Thị giác — màu sắc, ánh sáng, góc máy
    storytelling = "storytelling" # Triết lý kể chuyện — structure, reveal, hook
    belief     = "belief"        # Niềm tin cốt lõi của Founder
    style      = "style"         # Phong cách sản xuất / trình bày tổng thể


class FounderVoiceEntry(Base):
    """
    A single captured piece of the Founder's aesthetic philosophy.
    Source: Founder describes an observation/feeling via chatbot → AI extracts reasoning.

    Key distinction from ViralRule:
      ViralRule   → "PHẢI làm X" (prescriptive law)
      FounderVoice → "Tao tin rằng Y vì Z" (aesthetic conviction)

    Injected into Orchestrator as Layer 3.5 — the "soul" between library and character.
    RAG-queried: top-K most relevant voice entries per episode context.
    """
    __tablename__ = "founder_voice_entries"

    id          = Column(Integer, primary_key=True, index=True)

    category    = Column(SAEnum(VoiceCategory), nullable=False, index=True)
    title       = Column(String(256), nullable=False)      # Short label
    content     = Column(Text, nullable=False)              # The observation/belief
    reasoning   = Column(Text, nullable=True)               # Why Founder feels this way
    example     = Column(Text, nullable=True)               # Concrete example (film/video/moment)
    anti_example= Column(Text, nullable=True)               # What breaks this principle

    # Scope: None = applies across all universes; set = genre/universe-specific
    universe_id = Column(Integer, ForeignKey("universes.id"), nullable=True, index=True)
    applies_to_genre = Column(String(128), nullable=True)   # e.g. "Nature", "Comedy"

    # Salience — how strongly injected (1=whisper, 10=shout)
    weight      = Column(Integer, default=5)
    is_active   = Column(Boolean, default=True)

    # ChromaDB vector ID for semantic retrieval
    chroma_id   = Column(String(128), nullable=True, unique=True, index=True)

    created_at  = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at  = Column(DateTime, onupdate=lambda: datetime.now(timezone.utc))


# ──────────────────────────────────────────────
# FAILURE LIBRARY — Học từ thất bại có hệ thống
# ──────────────────────────────────────────────
# Khi một video chết: ghi lại chính xác tại sao, thuộc loại thất bại nào,
# và ép Agent đọc trước khi sinh kịch bản tương tự.
# Không có cái này → Agent lặp lại lỗi cũ mãi mãi.

class FailureType(str, enum.Enum):
    hook_failed       = "hook_failed"        # 3 giây đầu không giữ được
    retention_drop    = "retention_drop"     # Drop off mạnh ở giữa
    no_share          = "no_share"           # Không ai share — thiếu value/emotion
    wrong_timing      = "wrong_timing"       # Đúng nội dung sai giờ/ngày
    audience_mismatch = "audience_mismatch"  # Nội dung không match audience hiện tại
    formula_saturated = "formula_saturated"  # Công thức đã bão hòa
    technical_issue   = "technical_issue"    # Audio/visual chất lượng kém
    narrative_broken  = "narrative_broken"   # Kịch bản logic lỗi hoặc nhàm
    platform_penalty  = "platform_penalty"   # Bị platform down-rank
    custom            = "custom"             # Lý do khác


class FailureEntry(Base):
    """
    A structured post-mortem on a failed video/episode.
    Linked to an Episode (optional). RAG-indexed and injected into Orchestrator
    as a "TRÁNH" (AVOID) block — Agent reads what NOT to do before writing.
    """
    __tablename__ = "failure_entries"

    id              = Column(Integer, primary_key=True, index=True)
    episode_id      = Column(Integer, ForeignKey("episodes.id"), nullable=True, index=True)
    universe_id     = Column(Integer, ForeignKey("universes.id"), nullable=True, index=True)

    failure_type    = Column(SAEnum(FailureType), nullable=False, index=True)
    title           = Column(String(256), nullable=False)        # e.g. "Hook yếu — 80% drop @3s"
    what_happened   = Column(Text, nullable=False)               # Mô tả chính xác cái gì xảy ra
    root_cause      = Column(Text, nullable=True)                # Tại sao — phân tích gốc rễ
    lesson          = Column(Text, nullable=False)               # Bài học — Agent phải đọc cái này
    never_again     = Column(Text, nullable=True)                # Cụm từ/pattern tuyệt đối không lặp

    # Metrics context
    retention_rate  = Column(Float, nullable=True)               # e.g. 0.23 = 23%
    view_count      = Column(Integer, nullable=True)
    share_count     = Column(Integer, nullable=True)

    # Scope
    genre           = Column(String(128), nullable=True)         # Which genre this failure applies to
    platform        = Column(String(64), nullable=True)          # Which platform

    is_active       = Column(Boolean, default=True)
    chroma_id       = Column(String(128), nullable=True, unique=True, index=True)

    created_at      = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at      = Column(DateTime, onupdate=lambda: datetime.now(timezone.utc))


# ─── Observability Layer ───────────────────────────────────────────────────────

class ChangeType(str, enum.Enum):
    """How the change was made."""
    added             = "added"
    updated           = "updated"
    removed           = "removed"
    founder_override  = "founder_override"
    deprecated        = "deprecated"
    reactivated       = "reactivated"


class SystemChangeLog(Base):
    """
    Immutable audit log — every meaningful change to the system's knowledge base.
    Used by the Observability Layer to generate Evolution reports and DNA Diffs.
    """
    __tablename__ = "system_change_log"

    id           = Column(Integer, primary_key=True, index=True)
    module       = Column(String(64),  nullable=False, index=True)
    entity_type  = Column(String(64),  nullable=True)
    entity_id    = Column(Integer,     nullable=True)
    entity_title = Column(String(512), nullable=True)

    change_type  = Column(SAEnum(ChangeType), nullable=False, index=True)
    old_value    = Column(Text, nullable=True)
    new_value    = Column(Text, nullable=True)
    reason       = Column(Text, nullable=True)
    author       = Column(String(128), nullable=True)

    created_at   = Column(DateTime, default=lambda: datetime.now(timezone.utc), index=True)


# ─── Canvas Intelligence ───────────────────────────────────────────────────────
# "Bức tranh ghép" — every Universe is an unfinished painting.
# Every day, video, staff confirmation, and passage of time adds a piece.
# The Agent reads the canvas gap before writing each episode:
#   "What dimension is missing today? Paint that."

class PieceSource(str, enum.Enum):
    video_performance  = "video_performance"   # Mảnh 1: từ kết quả video (view/retention)
    staff_confirmation = "staff_confirmation"  # Mảnh 2: nhân viên xác nhận chi tiết
    time_passage       = "time_passage"        # Mảnh 3: ngày trôi qua, ghi nhận
    founder_note       = "founder_note"        # Mảnh 4: Founder chủ động ghi chú
    system_analysis    = "system_analysis"     # Mảnh 5: AI phân tích tự động


class PieceColor(str, enum.Enum):
    bright  = "bright"   # ████ — tín hiệu tốt
    dim     = "dim"      # ░░░░ — tín hiệu xấu / cảnh báo
    neutral = "neutral"  # ▒▒▒▒ — ghi nhận, không phán xét


# Canvas dimensions — the 10 emotional/narrative axes of a universe
# Each starts at 0.0 and fills toward 1.0.
# "Complete" = all above threshold.
CANVAS_DIMENSIONS = [
    {"key": "cam_xuc_buon",  "label": "Nỗi buồn / Mất mát",     "emoji": "😢", "target": 0.6},
    {"key": "cam_xuc_vui",   "label": "Chiến thắng / Niềm vui",  "emoji": "🎉", "target": 0.6},
    {"key": "cam_xuc_cang",  "label": "Căng thẳng / Lo âu",     "emoji": "😰", "target": 0.7},
    {"key": "cam_xuc_hai",   "label": "Hài hước / Nhẹ nhàng",    "emoji": "😄", "target": 0.4},
    {"key": "xung_dot",      "label": "Xung đột / Drama",        "emoji": "⚔️", "target": 0.8},
    {"key": "bi_an",         "label": "Bí ẩn / Tiết lộ",         "emoji": "🔍", "target": 0.7},
    {"key": "tang_truong",   "label": "Tăng trưởng / Biến đổi",  "emoji": "🌱", "target": 0.6},
    {"key": "lien_ket",      "label": "Kết nối / Đồng cảm",      "emoji": "🤝", "target": 0.5},
    {"key": "thi_giac",      "label": "Đa dạng thị giác",        "emoji": "🎨", "target": 0.5},
    {"key": "nhip_do",       "label": "Đa dạng nhịp độ",         "emoji": "⚡", "target": 0.5},
]
CANVAS_DIM_KEYS = [d["key"] for d in CANVAS_DIMENSIONS]


def _default_canvas() -> dict:
    """Initial canvas state — all zeros."""
    return {k: 0.0 for k in CANVAS_DIM_KEYS}


class UniverseCanvas(Base):
    """
    The "painting" for a Universe — tracks fill level across 10 narrative dimensions.
    One record per Universe. Updated each time a CanvasPiece is added.
    The canvas state is injected into the Orchestrator as a gap-analysis block.
    """
    __tablename__ = "universe_canvases"

    id              = Column(Integer, primary_key=True, index=True)
    universe_id     = Column(Integer, ForeignKey("universes.id"), nullable=False, unique=True)

    # Core state — {dimension_key: fill_level (0.0-1.0)}
    dimensions      = Column(JSON, default=_default_canvas)
    # Cumulative stats
    day_count       = Column(Integer, default=0)      # Days universe has been running
    piece_count     = Column(Integer, default=0)      # Total pieces added
    total_completion= Column(Float, default=0.0)      # Overall % (0.0-1.0)
    # Narrative summary auto-updated by service
    summary         = Column(Text, nullable=True)     # "Ngày 47 — Universe đang thiếu hài hước"

    created_at  = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at  = Column(DateTime, onupdate=lambda: datetime.now(timezone.utc))

    universe = relationship("Universe", foreign_keys=[universe_id])


# ──────────────────────────────────────────────
# MODULE PHÂN PHỐI — Distribution Scheduler
# ──────────────────────────────────────────────

class DistributionStatus(str, enum.Enum):
    scheduled = "scheduled"   # Lên lịch, chưa đăng
    posted    = "posted"      # Đã đăng thành công
    failed    = "failed"      # Lỗi khi đăng
    cancelled = "cancelled"   # Huỷ


class DistributionSchedule(Base):
    """
    Lịch phân phối video lên từng platform.
    Mỗi Episode có thể có nhiều lịch (1 per platform, hoặc A/B test giờ đăng).
    Gắn với PlatformRule (Module 8) để tự động đề xuất giờ vàng và caption tối ưu.
    """
    __tablename__ = "distribution_schedules"

    id               = Column(Integer, primary_key=True, index=True)
    episode_id       = Column(Integer, ForeignKey("episodes.id"), nullable=False, index=True)
    platform         = Column(String(64), nullable=False, index=True)   # youtube_shorts / facebook_reels / tiktok
    scheduled_at     = Column(DateTime, nullable=False)
    title            = Column(String(512), nullable=True)               # Tiêu đề post
    caption          = Column(Text, nullable=True)                      # Caption AI-generated
    hashtags         = Column(JSON, default=list)                       # ["#hashtag1", ...]
    thumbnail_variant = Column(String(4), nullable=True)               # "A" / "B"
    status           = Column(SAEnum(DistributionStatus), default=DistributionStatus.scheduled)
    posted_at        = Column(DateTime, nullable=True)
    post_url         = Column(String(1024), nullable=True)              # URL sau khi đăng
    notes            = Column(Text, nullable=True)
    created_by       = Column(Integer, ForeignKey("users.id"), nullable=True)
    created_at       = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at       = Column(DateTime, onupdate=lambda: datetime.now(timezone.utc))

    episode    = relationship("Episode", back_populates="distribution_schedules")
    creator    = relationship("User", foreign_keys=[created_by])


# ──────────────────────────────────────────────
# MODULE THUMBNAIL & TIÊU ĐỀ — Click Trigger
# ──────────────────────────────────────────────

class ThumbnailVariant(Base):
    """
    A/B test thumbnail concepts + tiêu đề tâm lý cho mỗi Episode.
    AI sinh 2 phương án dựa trên công thức hook tâm lý:
      - Curiosity gap (khoảng trống tò mò)
      - Fear/FOMO (sợ bỏ lỡ)
      - Transformation (trước → sau)
      - Social proof (bao nhiêu người đã xem)
    CTR được cập nhật sau khi đăng — feedback loop tự học.
    """
    __tablename__ = "thumbnail_variants"

    id                  = Column(Integer, primary_key=True, index=True)
    episode_id          = Column(Integer, ForeignKey("episodes.id"), nullable=False, index=True)
    variant             = Column(String(4), nullable=False)              # "A" / "B"
    title               = Column(String(512), nullable=False)            # Tiêu đề đề xuất
    thumbnail_concept   = Column(Text, nullable=False)                   # Mô tả ý tưởng thumbnail
    psychology_trigger  = Column(String(64), nullable=True)              # curiosity / fear / transformation / social_proof
    color_palette       = Column(String(128), nullable=True)             # Đề xuất màu: "Đỏ + Đen tương phản cao"
    text_overlay        = Column(String(256), nullable=True)             # Chữ overlay trên thumbnail
    why_it_works        = Column(Text, nullable=True)                    # Lý giải tâm lý
    selected            = Column(Boolean, default=False)                 # Được chọn để đăng
    ctr                 = Column(Float, nullable=True)                   # Click-through rate thực tế
    created_at          = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at          = Column(DateTime, onupdate=lambda: datetime.now(timezone.utc))

    episode = relationship("Episode", back_populates="thumbnail_variants")


class CanvasPiece(Base):
    """
    A single piece added to the canvas.
    Every video, confirmation, or day of time passage is a piece.
    These build the historical record of what the universe has "lived through".
    """
    __tablename__ = "canvas_pieces"

    id              = Column(Integer, primary_key=True, index=True)
    universe_id     = Column(Integer, ForeignKey("universes.id"), nullable=False, index=True)
    episode_id      = Column(Integer, ForeignKey("episodes.id"), nullable=True, index=True)

    source          = Column(SAEnum(PieceSource), nullable=False, index=True)
    color           = Column(SAEnum(PieceColor), default=PieceColor.neutral)
    dimension_key   = Column(String(64), nullable=False)    # Which canvas dimension this affects
    value_delta     = Column(Float, default=0.0)            # How much fill level changed (+/-)
    reason          = Column(Text, nullable=True)           # Human-readable explanation
    data_snapshot   = Column(JSON, nullable=True)           # Raw data (metrics, confirmation, etc.)

    created_at  = Column(DateTime, default=lambda: datetime.now(timezone.utc), index=True)


class CommentSentiment(str, enum.Enum):
    positive = "positive"
    neutral  = "neutral"
    negative = "negative"


class StaffConfirmation(Base):
    """
    Staff post-publication confirmation — each field is a data point.
    Filled by staff after publishing an episode. Triggers canvas pieces automatically.
    "Nhân viên tưởng chỉ bấm nút — nhưng mỗi lần bấm là 1 data point quý giá."
    """
    __tablename__ = "staff_confirmations"

    id              = Column(Integer, primary_key=True, index=True)
    episode_id      = Column(Integer, ForeignKey("episodes.id"), nullable=False, unique=True, index=True)
    confirmed_by    = Column(Integer, ForeignKey("users.id"), nullable=True)

    # Publication details
    posted_on_time      = Column(Boolean, nullable=True)
    actual_post_time    = Column(DateTime, nullable=True)
    thumbnail_chosen    = Column(String(64), nullable=True)   # "A" / "B" / "custom"
    thumbnail_notes     = Column(Text, nullable=True)         # Why A was chosen over B

    # Early signals (2-hour window)
    view_2h             = Column(Integer, nullable=True)
    view_target_2h      = Column(Integer, nullable=True)      # Expected (set by AI)
    view_velocity       = Column(String(32), nullable=True)   # "above" / "below" / "on_track"

    # Audience reaction
    comment_sentiment   = Column(SAEnum(CommentSentiment), nullable=True)
    comment_notes       = Column(Text, nullable=True)         # Specific noteworthy comments
    questions_about     = Column(Text, nullable=True)         # What are viewers asking?

    # Issues / Learning
    issues_encountered  = Column(Text, nullable=True)
    what_worked         = Column(Text, nullable=True)

    created_at  = Column(DateTime, default=lambda: datetime.now(timezone.utc))
