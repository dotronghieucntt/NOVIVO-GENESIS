"""
NOVIVO GENESIS Universe Engine — Arc Service (Dòng Thời Gian)

This is the 3rd prompt layer — neither Rules nor Library:

  System Prompt  = Quy Tắc (hard constraints, all rules)
  User Message   = Thư Viện (RAG library: lore, style, metrics)
  [PREFIX BLOCK] = Dòng Thời Gian (state: where are we in the story)

The Arc Service answers ONE question for the Orchestrator:
  "Vũ trụ này đang ở đâu trong hành trình — và tập này phải phản ánh gì?"

Key guarantees:
  - If no MacroArc exists, one is auto-created at stage 1 (khai_sinh)
  - If no SeasonArc exists, Season 1 is auto-created
  - Arc state is a STATE QUERY, not RAG — entire block always injected, never filtered
  - Orchestrator MUST respect arc constraints (stage forbids certain tones/events)
"""

import logging
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy.orm import Session

from models.universe import (
    Universe, MacroArc, SeasonArc, MacroStage, UniverseStatus,
    MACRO_STAGE_ORDER, _MACRO_STAGE_LABELS, STAGE_PHILOSOPHY,
    SOI_CHI_DO, _LEGACY_STAGE_INDEX,
)

logger = logging.getLogger(__name__)


# ──────────────────────────────────────────────
# STAGE PROGRESSION RULES
# ──────────────────────────────────────────────
# How many episodes roughly constitute each stage (soft target, not a hard cap).
_STAGE_TARGET_EPISODES = {
    MacroStage.khai_sinh:  30,
    MacroStage.sa_nga:     20,   # Short — explosive crisis, high tension
    MacroStage.dong_hoang: 40,   # Long — deep suffering and slow rebuild
    MacroStage.phuc_sinh:  30,
    MacroStage.cuc_thinh:  40,
    MacroStage.khai_huyen: 15,   # Short — closing ceremony, graceful completion
    # Legacy
    MacroStage.troi_day:   50,
    MacroStage.bien_co:    30,
}

# What the Orchestrator MUST and MUST NOT do at each stage.
_STAGE_DIRECTIVES = {
    MacroStage.khai_sinh: {
        "must":     "Thể hiện sự hoang sơ, nghèo nàn, thiếu thốn. Nhân vật còn yếu, hỗn loạn.",
        "must_not": "KHÔNG được cho nhân vật giàu có, sang trọng hoặc đã đạt đỉnh cao.",
        "emotion":  "Gợi cảm xúc: tò mò + thương + lo lắng cho nhân vật.",
    },
    MacroStage.sa_nga: {
        "must":     "Kích nổ xung đột lớn nhất từ trước đến nay. Tiết lộ kẻ phản bội / đối thủ thật sự. Trật tự cũ sụp đổ.",
        "must_not": "KHÔNG được giải quyết xung đột trong giai đoạn này. KHÔNG được cho nhân vật chiến thắng dễ dàng.",
        "emotion":  "Gợi cảm xúc: sốc + phản bội + không thể tin + không thể rời mắt.",
    },
    MacroStage.dong_hoang: {
        "must":     "Thể hiện sự đau khổ thật sự, quá trình xây lại từ đầu với trí tuệ từ Sa Ngã.",
        "must_not": "KHÔNG được giải quyết dễ dàng. KHÔNG được cho nhân vật chiến thắng lớn trước khi giai đoạn kết thúc.",
        "emotion":  "Gợi cảm xúc: đồng cảm sâu + thấu hiểu + loyalty bền + muốn nhân vật vượt qua.",
    },
    MacroStage.phuc_sinh: {
        "must":     "Nhân vật vượt qua, lên tầm mới hoàn toàn. Transformation bằng hình ảnh cụ thể — không chỉ nói.",
        "must_not": "KHÔNG được để nhân vật trở lại y chang trước — phải ở tầm cao HƠN sau đau khổ.",
        "emotion":  "Gợi cảm xúc: mãn nguyện + xúc động + truyền cảm hứng + muốn xem tiếp.",
    },
    MacroStage.cuc_thinh: {
        "must":     "Thể hiện Vương Quốc: giàu có, sang trọng, trật tự mới hoàn hảo. Cài mầm mâu thuẫn mới (80% giai đoạn).",
        "must_not": "KHÔNG được để nhân vật yếu đuối. KHÔNG đứng yên không có tension mới.",
        "emotion":  "Gợi cảm xúc: ngưỡng mộ + an tâm + bắt đầu có cảm giác sắp có chuyện.",
    },
    MacroStage.khai_huyen: {
        "must":     "Đóng tất cả story arc quan trọng. Xác lập di sản. Gieo hạt DNA cho Universe kế tiếp.",
        "must_not": "KHÔNG mở plotline mới. KHÔNG để kết thúc mơ hồ không rõ nghĩa.",
        "emotion":  "Gợi cảm xúc: xúc động + hoàn mãn + biết ơn + háo hức với hành trình mới.",
    },
    # Legacy
    MacroStage.troi_day: {
        "must":     "Thể hiện sự phát triển rõ ràng. Mỗi tập phải có 1 bước tiến nhỏ nhưng cụ thể.",
        "must_not": "KHÔNG được để nhân vật thụt lùi về trạng thái khai sinh. KHÔNG được cho nhân vật đạt đỉnh quá sớm.",
        "emotion":  "Gợi cảm xúc: hào hứng + cổ vũ + kỳ vọng.",
    },
    MacroStage.bien_co: {
        "must":     "Gây khủng hoảng, mất mát, thử thách nghiêm trọng. Nhân vật ở điểm thấp nhất.",
        "must_not": "KHÔNG được giải quyết dễ dàng. KHÔNG được cho nhân vật chiến thắng hoàn toàn.",
        "emotion":  "Gợi cảm xúc: lo lắng + nghiện xem + không thể bỏ theo dõi.",
    },
}


# ──────────────────────────────────────────────
# ENSURE ARC EXISTS
# ──────────────────────────────────────────────

def ensure_macro_arc(db: Session, universe: Universe) -> MacroArc:
    """Get or auto-create the MacroArc for a universe."""
    arc = db.query(MacroArc).filter(MacroArc.universe_id == universe.id).first()
    if arc is None:
        arc = MacroArc(
            universe_id=universe.id,
            current_stage=MacroStage.khai_sinh,
            stage_progress=0.0,
            stage_started_ep=1,
            stage_history=[],
        )
        db.add(arc)
        db.commit()
        db.refresh(arc)
        logger.info(f"[Arc] Auto-created MacroArc for universe {universe.id} at stage khai_sinh")
    return arc


def ensure_active_season(db: Session, universe: Universe) -> SeasonArc:
    """Get the active season (end_episode is NULL), or create Season 1."""
    season = (
        db.query(SeasonArc)
        .filter(SeasonArc.universe_id == universe.id, SeasonArc.is_complete == False)  # noqa: E712
        .order_by(SeasonArc.season_number.desc())
        .first()
    )
    if season is None:
        season = SeasonArc(
            universe_id=universe.id,
            season_number=1,
            title=f"Season 1 — {universe.name}",
            premise=f"Hành trình khởi đầu của {universe.name}.",
            boss_conflict="Chưa xác định — sẽ hình thành qua các tập đầu.",
            start_episode=1,
            target_episodes=40,
            arc_progress=0.0,
            tone_start="hoang sơ, nghèo nàn",
            tone_end="chưa xác định",
        )
        db.add(season)
        db.commit()
        db.refresh(season)
        logger.info(f"[Arc] Auto-created Season 1 for universe {universe.id}")
    return season


# ──────────────────────────────────────────────
# STATE QUERY — CORE FUNCTION
# ──────────────────────────────────────────────

def get_arc_state_block(db: Session, universe_id: int, next_ep_num: int) -> str:
    """
    Returns the DÒNG THỜI GIAN block to be prepended to the Orchestrator user message.

    This is NOT RAG — the entire block is always returned, never filtered.
    It tells the Orchestrator exactly WHERE the universe is in its story journey,
    and WHAT the episode must/must not do to stay on the narrative arc.

    The Orchestrator MUST treat this as a hard narrative constraint.
    """
    universe = db.query(Universe).filter(Universe.id == universe_id).first()
    if not universe:
        return ""

    macro = ensure_macro_arc(db, universe)
    season = ensure_active_season(db, universe)

    # Update stage_progress based on episode count
    _refresh_stage_progress(db, macro, universe.episode_count)

    # Determine if we're nearing a stage transition
    progress_pct = int(macro.stage_progress * 100)
    approaching_transition = macro.stage_progress >= 0.85

    directives = _STAGE_DIRECTIVES.get(macro.current_stage, {})
    must     = directives.get("must", "")
    must_not = directives.get("must_not", "")
    emotion  = directives.get("emotion", "")

    # Season progress
    eps_in_season = next_ep_num - season.start_episode
    season_progress_pct = min(100, int(eps_in_season / max(1, season.target_episodes) * 100))
    season_approaching_end = season_progress_pct >= 80

    lines = [
        "╔══════════════════════════════════════════════════════════════╗",
        "║           DÒNG THỜI GIAN — STATE QUERY (KHÔNG PHẢI RAG)     ║",
        "║  Đây là vị trí hiện tại của vũ trụ trong hành trình. BẮT   ║",
        "║  BUỘC tuân theo — vi phạm = kịch bản sai dòng thời gian.   ║",
        "╚══════════════════════════════════════════════════════════════╝",
        "",
        "▶ SỢI CHỈ ĐỎ XUYÊN SUỐT (AGENT PHẢI INTERNALIZE):",
        f"  {SOI_CHI_DO}",
        "",
        f"▶ MACRO ARC — Giai đoạn {macro.stage_index}/{len(MACRO_STAGE_ORDER)}: {macro.stage_label}",
        f"  Tiến độ: {progress_pct}% (bắt đầu từ Tập {macro.stage_started_ep})",
        f"  Mô tả: {macro.stage_description}",
    ]

    if approaching_transition:
        next_stage_idx = macro.stage_index  # current is 1-indexed, so this points to next
        if next_stage_idx < len(MACRO_STAGE_ORDER):
            next_stage = MACRO_STAGE_ORDER[next_stage_idx]
            next_label = _MACRO_STAGE_LABELS[next_stage][0]
            if next_stage == MacroStage.khai_huyen:
                lines.append(
                    f"  ⚠️  CẢNH BÁO: Đang tiến đến KHẢI HUYỀN — giai đoạn cuối chu kỳ. "
                    "Hãy bắt đầu đóng các story arc và xây dựng di sản."
                )
            else:
                lines.append(f"  ⚠️  CẢNH BÁO: Đang tiến đến giai đoạn tiếp theo — '{next_label}'. Hãy bắt đầu chuẩn bị chuyển giao cảm xúc.")

    if macro.stage_notes:
        lines.append(f"  📌 Ghi chú Founder: {macro.stage_notes}")

    lines += [
        "",
        f"▶ SEASON ARC — Season {season.season_number}: {season.title}",
        f"  Premise: {season.premise or 'Chưa xác định'}",
        f"  Boss conflict: {season.boss_conflict or 'Chưa xác định'}",
        f"  Tiến độ mùa: {season_progress_pct}% (Tập {season.start_episode} → Tập {next_ep_num - 1})",
        f"  Cảm xúc đầu mùa: {season.tone_start or '?'} → Cuối mùa: {season.tone_end or '?'}",
    ]

    if season_approaching_end:
        lines.append(f"  ⚠️  CẢNH BÁO: Gần cuối Season {season.season_number}. Bắt đầu build-up để kết thúc boss conflict.")

    lines += [
        "",
        "▶ EPISODE ARC — Tập này phải làm gì:",
        f"  ✅ BẮT BUỘC: {must}",
        f"  ❌ CẤM: {must_not}",
        f"  💡 Cảm xúc mục tiêu: {emotion}",
        "",
    ]

    # ── LINH HỒN GIAI ĐOẠN — Stage Philosophy block ──────────────────────────
    phil = STAGE_PHILOSOPHY.get(macro.current_stage)
    if phil:
        forbidden_str = ", ".join(phil["forbidden"])
        required_str  = ", ".join(phil["required"])
        lines += [
            "▶ LINH HỒN GIAI ĐOẠN:",
            f"  Bản chất: {phil['soul']}",
            f"  Khán giả đang ở đâu: {phil['audience']}",
            f"  Nội dung BẮT BUỘC có: {required_str}",
            f"  Nội dung BỊ CẤM TUYỆT ĐỐI: {forbidden_str}",
        ]
        if phil["sacrifice_ok"] and phil["warning"]:
            lines += [
                "",
                phil["warning"],
                "  → Đây là thông tin cho FOUNDER, không phải lý do để thay đổi kịch bản.",
                "  → Agent vẫn PHẢI sinh kịch bản đúng giai đoạn, không được dùng công thức Eden.",
            ]
        lines.append("")

    lines += [
        "NHẮC LẠI: Agent KHÔNG ĐƯỢC sinh kịch bản trái với giai đoạn hiện tại.",
        "══════════════════════════════════════════════════════════════════",
    ]

    return "\n".join(lines)


def get_narrative_constraint_block(db: Session, universe_id: int) -> str:
    """
    Returns a NARRATIVE PHILOSOPHY block to be injected into the SYSTEM PROMPT.

    Unlike get_arc_state_block() (which goes in user message as state context),
    this block goes in the system prompt as a HARD CONSTRAINT — same layer as Viral Rules.

    It tells the Agent:
    - What content patterns are forbidden at this stage (not just "don't do X" — but WHY)
    - Whether sacrificing short-term view for long-term arc integrity is valid
    - The philosophical "soul" it must internalize, not just execute

    The key power: when data (formula score) says "use Eden content" but the stage
    says "forbidden" — this block is what makes the Agent choose narrative over metrics.
    """
    universe = db.query(Universe).filter(Universe.id == universe_id).first()
    if not universe:
        return ""

    macro = db.query(MacroArc).filter(MacroArc.universe_id == universe_id).first()
    if not macro:
        return ""

    phil = STAGE_PHILOSOPHY.get(macro.current_stage)
    if not phil:
        return ""

    label     = _MACRO_STAGE_LABELS.get(macro.current_stage, ("?", "?"))[0]
    forbidden = ", ".join(phil["forbidden"])
    required  = ", ".join(phil["required"])

    lines = [
        "══════════════════════════════════════════════════════════════════",
        "LINH HỒN HÀNH TRÌNH — NARRATIVE PHILOSOPHY (SYSTEM CONSTRAINT)",
        "══════════════════════════════════════════════════════════════════",
        "",
        f"Vũ trụ này đang ở giai đoạn: {label}",
        f"Linh hồn giai đoạn: {phil['soul']}",
        "",
        "QUY TẮC NARRATIVE — BẮT BUỘC TUYỆT ĐỐI:",
        f"  ✅ Phải có: {required}",
        f"  🚫 Cấm tuyệt đối: {forbidden}",
        "",
        "LÝ DO — AGENT PHẢI HIỂU, KHÔNG CHỈ TUÂN THỦ:",
        (
            "  Mỗi giai đoạn có nhiệm vụ riêng trong hành trình của Universe. "
            "Dùng sai công thức ở sai giai đoạn — dù công thức đó đang viral — "
            "sẽ phá vỡ arc dài hạn và mất niềm tin của core audience. "
            "Kinh Thánh không tối ưu engagement. 40 năm Đồng Hoang không có view cao. "
            "Nhưng đó là giai đoạn cần thiết để sinh ra một dân tộc có backbone thật."
        ),
        "",
        "SỢI CHỈ ĐỎ XUYÊN SUỐT:",
        f"  {SOI_CHI_DO}",
        "",
    ]

    if phil["sacrifice_ok"]:
        stage_tag = label.upper().replace(" ", "_")
        lines += [
            "⚠️  GIAI ĐOẠN NÀY CHO PHÉP HY SINH VIEW NGẮN HẠN:",
            "  sacrifice_ok = True",
            "  Agent ĐƯỢC PHÉP — và PHẢI — sinh kịch bản đúng giai đoạn dù nó",
            "  có thể có view thấp hơn công thức Eden. Đây là chủ ý, không phải lỗi.",
            f"  Hãy thêm vào narrative_summary: '[{stage_tag}_STAGE] Tập này thuộc",
            f"  giai đoạn {label} — view ngắn hạn có thể thấp, đây là bình thường.'",
            "",
        ]

    lines += [
        "QUAN TRỌNG: Nếu Công Nghệ Lõi đề xuất một công thức có trong danh sách FORBIDDEN ở trên,",
        "hãy KHÔNG áp dụng công thức đó — kể cả khi nó có score cao. Chọn công thức phù hợp",
        "với giai đoạn này. Narrative integrity > short-term metrics.",
        "══════════════════════════════════════════════════════════════════",
    ]

    return "\n".join(lines)


def get_stage_sacrifice_warning(db: Session, universe_id: int) -> dict:
    """
    Returns sacrifice_ok flag + warning message for the current stage.
    Used by the frontend to show a warning to Founder before/after generation.
    """
    universe = db.query(Universe).filter(Universe.id == universe_id).first()
    macro    = db.query(MacroArc).filter(MacroArc.universe_id == universe_id).first() if universe else None
    if not macro:
        return {"sacrifice_ok": False, "warning": None, "stage": None}

    phil  = STAGE_PHILOSOPHY.get(macro.current_stage, {})
    label = _MACRO_STAGE_LABELS.get(macro.current_stage, ("?",))[0]
    return {
        "sacrifice_ok": phil.get("sacrifice_ok", False),
        "warning":      phil.get("warning"),
        "stage":        macro.current_stage.value,
        "stage_label":  label,
        "soul":         phil.get("soul"),
        "color":        phil.get("color", "#ffffff"),
    }


def _refresh_stage_progress(db: Session, macro: MacroArc, total_eps: int) -> None:
    """Recalculate stage_progress from episode counts (idempotent, auto-advances stages)."""
    eps_in_stage = max(0, total_eps - macro.stage_started_ep + 1)
    target = _STAGE_TARGET_EPISODES.get(macro.current_stage, 40)
    new_progress = min(1.0, eps_in_stage / target)

    if macro.stage_progress != new_progress:
        macro.stage_progress = new_progress
        # Auto-advance: if a stage is complete AND the Founder hasn't manually advanced yet,
        # we do NOT auto-advance — Founder must call advance_stage() explicitly.
        # We only update the progress value here.
        db.commit()


# ──────────────────────────────────────────────
# MUTATIONS (Founder-only)
# ──────────────────────────────────────────────

def advance_stage(db: Session, universe_id: int, force_stage: Optional[MacroStage] = None) -> MacroArc:
    """
    Advance the MacroArc to the next stage (or force a specific stage).
    Only Founders should call this — the Agent never auto-advances.
    """
    universe = db.query(Universe).filter(Universe.id == universe_id).first()
    if not universe:
        raise ValueError(f"Universe {universe_id} not found")

    macro = ensure_macro_arc(db, universe)

    old_stage = macro.current_stage
    history = macro.stage_history or []
    history.append({
        "stage": old_stage.value,
        "from_ep": macro.stage_started_ep,
        "to_ep": universe.episode_count,
        "completed_at": datetime.now(timezone.utc).isoformat(),
    })

    if force_stage:
        new_stage = force_stage
    else:
        # Handle legacy stages not in canonical order
        if macro.current_stage not in MACRO_STAGE_ORDER:
            # bien_co → advance to dong_hoang; troi_day → advance to sa_nga
            _legacy_next = {
                MacroStage.bien_co:  MacroStage.phuc_sinh,
                MacroStage.troi_day: MacroStage.sa_nga,
            }
            next_stage = _legacy_next.get(macro.current_stage)
            if next_stage is None:
                raise ValueError(f"Stage '{macro.current_stage.value}' is unknown. Use force_stage to migrate.")
            new_stage = next_stage
        else:
            idx = MACRO_STAGE_ORDER.index(macro.current_stage)
            if idx >= len(MACRO_STAGE_ORDER) - 1:
                raise ValueError(
                    "Vũ trụ đã hoàn thành hành trình Khải Huyền. "
                    "Gọi POST /api/arc/{universe_id}/rebirth để khai sinh Vũ trụ mới kế thừa DNA."
                )
            new_stage = MACRO_STAGE_ORDER[idx + 1]

    macro.current_stage    = new_stage
    macro.stage_progress   = 0.0
    macro.stage_started_ep = universe.episode_count + 1
    macro.stage_history    = history
    macro.updated_at       = datetime.now(timezone.utc)
    db.commit()
    db.refresh(macro)
    logger.info(f"[Arc] Universe {universe_id}: advanced from {old_stage.value} → {new_stage.value} at ep {universe.episode_count}")
    return macro


def create_season(
    db: Session,
    universe_id: int,
    title: str,
    premise: str,
    boss_conflict: str,
    target_episodes: int = 40,
    tone_start: Optional[str] = None,
    tone_end: Optional[str] = None,
) -> SeasonArc:
    """
    Start a new season for a universe. Marks the previous active season as complete.
    """
    universe = db.query(Universe).filter(Universe.id == universe_id).first()
    if not universe:
        raise ValueError(f"Universe {universe_id} not found")

    # Close previous active season
    prev = (
        db.query(SeasonArc)
        .filter(SeasonArc.universe_id == universe_id, SeasonArc.is_complete == False)  # noqa: E712
        .first()
    )
    if prev:
        prev.end_episode = universe.episode_count
        prev.arc_progress = 1.0
        prev.is_complete = True
        prev.updated_at = datetime.now(timezone.utc)

    last_season_num = (
        db.query(SeasonArc.season_number)
        .filter(SeasonArc.universe_id == universe_id)
        .order_by(SeasonArc.season_number.desc())
        .scalar() or 0
    )

    season = SeasonArc(
        universe_id=universe_id,
        season_number=last_season_num + 1,
        title=title,
        premise=premise,
        boss_conflict=boss_conflict,
        start_episode=universe.episode_count + 1,
        target_episodes=target_episodes,
        arc_progress=0.0,
        tone_start=tone_start,
        tone_end=tone_end,
    )
    db.add(season)
    db.commit()
    db.refresh(season)
    return season


def complete_season(db: Session, universe_id: int, resolution: str) -> SeasonArc:
    """Mark the active season as complete with a resolution text."""
    universe = db.query(Universe).filter(Universe.id == universe_id).first()
    if not universe:
        raise ValueError(f"Universe {universe_id} not found")
    season = (
        db.query(SeasonArc)
        .filter(SeasonArc.universe_id == universe_id, SeasonArc.is_complete == False)  # noqa: E712
        .first()
    )
    if not season:
        raise ValueError("No active season found for this universe")
    season.end_episode  = universe.episode_count
    season.arc_progress = 1.0
    season.is_complete  = True
    season.resolution   = resolution
    season.updated_at   = datetime.now(timezone.utc)
    db.commit()
    db.refresh(season)
    return season


def update_season_arc_progress(db: Session, universe_id: int) -> None:
    """Recalculate arc_progress for the active season (called after each episode)."""
    season = (
        db.query(SeasonArc)
        .filter(SeasonArc.universe_id == universe_id, SeasonArc.is_complete == False)  # noqa: E712
        .first()
    )
    if not season:
        return
    universe = db.query(Universe).filter(Universe.id == universe_id).first()
    if not universe:
        return
    eps_in_season = max(0, universe.episode_count - season.start_episode + 1)
    season.arc_progress = min(1.0, eps_in_season / max(1, season.target_episodes))
    season.updated_at = datetime.now(timezone.utc)
    db.commit()


# ──────────────────────────────────────────────
# KHẢI HUYỀN — Universe Rebirth (end of cycle → DNA inheritance)
# ──────────────────────────────────────────────

def initiate_universe_rebirth(
    db: Session,
    source_universe_id: int,
    new_name: str,
    new_description: Optional[str] = None,
    new_genre: Optional[str] = None,
    new_platform: Optional[str] = None,
) -> dict:
    """
    Khai Sinh lại: Universe đã hoàn thành Khải Huyền → lưu trữ và sinh Universe mới kế thừa DNA.

    Điều kiện:
      - Universe phải đang ở giai đoạn khai_huyen
      - Universe phải ở active status (chưa archived)

    Quá trình:
      1. Archive source universe (status = archived)
      2. Clone DNA sang Universe mới (name/genre/platform có thể thay đổi)
      3. Universe mới bắt đầu từ stage khai_sinh
      4. Lưu thông tin nguồn gốc vào lore_summary của Universe mới

    Trả về: {"archived_universe": {...}, "new_universe": {...}}
    """
    from services.clone_service import clone_universe

    universe = db.query(Universe).filter(Universe.id == source_universe_id).first()
    if not universe:
        raise ValueError(f"Universe {source_universe_id} not found")

    if universe.status == UniverseStatus.archived:
        raise ValueError("Universe đã được archived trước đó.")

    macro = db.query(MacroArc).filter(MacroArc.universe_id == source_universe_id).first()
    if not macro or macro.current_stage != MacroStage.khai_huyen:
        current = macro.current_stage.value if macro else "unknown"
        raise ValueError(
            f"Universe phải ở giai đoạn 'khai_huyen' để thực hiện Rebirth. "
            f"Hiện tại: '{current}'. Advance đến Khải Huyền trước."
        )

    # Record Khải Huyền completion in history
    history = macro.stage_history or []
    history.append({
        "stage": MacroStage.khai_huyen.value,
        "from_ep": macro.stage_started_ep,
        "to_ep": universe.episode_count,
        "completed_at": datetime.now(timezone.utc).isoformat(),
        "event": "KHAI_HUYEN_COMPLETE — Universe hoàn thành sứ mệnh",
    })
    macro.stage_history = history
    macro.stage_progress = 1.0

    # Archive source universe
    universe.status = UniverseStatus.archived
    db.commit()

    # Clone DNA into new Universe
    rebirth_description = (
        new_description
        or f"Tái sinh từ '{universe.name}' — kế thừa DNA sau {universe.episode_count} tập."
    )
    new_uni = clone_universe(
        db=db,
        source_id=source_universe_id,
        new_name=new_name,
        new_description=rebirth_description,
        new_genre=new_genre,
        new_platform=new_platform,
    )

    # Stamp lineage into new universe's lore_summary
    new_db_universe = db.query(Universe).filter(Universe.id == new_uni["id"]).first()
    if new_db_universe:
        lineage_note = (
            f"[KHẢI HUYỀN LINEAGE] Universe này được khai sinh từ '{universe.name}' "
            f"(ID {source_universe_id}) sau khi hoàn thành {universe.episode_count} tập. "
            f"DNA, nhân vật, xã hội và quy tắc được kế thừa. Hành trình mới bắt đầu."
        )
        new_db_universe.lore_summary = lineage_note
        db.commit()

    logger.info(
        f"[KhảiHuyền] Universe {source_universe_id} ('{universe.name}') archived "
        f"→ reborn as {new_uni['id']} ('{new_name}')"
    )

    return {
        "archived_universe": {
            "id":            source_universe_id,
            "name":          universe.name,
            "episode_count": universe.episode_count,
            "status":        "archived",
        },
        "new_universe": new_uni,
    }

