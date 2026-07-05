"""
NOVIVO Universe Engine — Orchestrator Service (Tầng 2: Bộ Não Điều Phối)

Each daily run:
  1. Reads active ViralRules  (Bộ Luật Máu)
  2. Reads the Universe state (Sổ Sinh Tử) — characters, conflict level, last episode
  3. Generates a detailed Episode script using Gemini AI
  4. Compiles it to a structured timeline.json (ready for FFmpeg assembly)
  5. Saves the Episode and timeline to DB
"""

import json
import logging
import re
import time
from datetime import datetime, timezone
from typing import Any

from sqlalchemy.orm import Session

from models.universe import (
    Universe, Episode, EpisodeStatus,
    ViralRule, UniverseCharacter,
    SelfCorrectionLog,
)
from services.gemini_service import generate_text, generate_text_with_usage, get_gemini_client, get_effective_model
from google.genai import types as _gtypes
from services import universe_memory_service as memory
from services import arc_service
from services import society_service
from services import formula_service
from services import technique_service
from services import platform_service
from services import founder_voice_service
from services import failure_service
from services import canvas_service
from services import archetype_service
from services import emotion_service

logger = logging.getLogger(__name__)

# ──────────────────────────────────────────────
# SYSTEM PROMPT — BASE + DYNAMIC RULES
# ──────────────────────────────────────────────
# Architecture:
#   System Prompt = _ORCHESTRATOR_SYSTEM_BASE.format(rules_block=...) — ALL rules, never filtered
#   User Message  = RAG library context (lore / style / metrics) — top-K, per-universe
#
# ViralRules go in System Prompt because they are MANDATORY HARD CONSTRAINTS.
# Library data goes in User Message because it is contextual REFERENCE MATERIAL.

# ── Static base for system prompt ───────────────────────────────────────────
# ViralRules (Bộ Luật Máu) are APPENDED at runtime — loaded from SQL in full,
# never filtered/ranked. They live in System Prompt, NOT in the RAG user message.
_ORCHESTRATOR_SYSTEM_BASE = """\
╔══════════════════════════════════════════════════════════════╗
║                  NOVIVO SOUL — CỐT LÕI                      ║
╚══════════════════════════════════════════════════════════════╝
Mỗi Vũ trụ là 1 thế giới mà khán giả có thể THUỘC VỀ.
Không cần là người trong cuộc — chỉ cần xem là đã cảm thấy mình là 1 phần.
Mọi kịch bản sinh ra phải chạm vào ít nhất 1 bản năng nguyên thủy:
  Sợ bị bỏ rơi  |  Muốn được công nhận  |  Cần thuộc về điều gì đó lớn hơn mình
Agent không tạo ra người xem — mà tạo ra tín đồ.

TẠI SAO KINH THÁNH VẪN CÒN SỐNG SAU 2000 NĂM:
  Không phải vì tôn giáo. Mà vì nó mã hóa bản năng con người — những thứ không thay đổi.
  2000 năm trước con người sợ bị bỏ rơi → 2024 vẫn vậy.
  2000 năm trước con người muốn được công nhận → 2024 vẫn vậy.
  Xã hội hiện đại chỉ thay đổi NƠI con người tìm thấy điều đó.

KINH THÁNH → XÃ HỘI HIỆN ĐẠI → NOVIVO:
  Chúa Trời   → Founder / CEO / Idol          → Triết lý Founder thấm vào kịch bản, không giảng đạo
  Nhà thờ     → Community / Fandom / Group    → Mỗi Vũ trụ là community tự vận hành
  Kinh Thánh  → Content / Podcast / Book      → Mỗi tập là 1 scripture của Vũ trụ
  Lễ nghi     → Ritual xem video mỗi ngày     → FOMO + Ngày Tận Thế giữ viewer quay lại
  Tín đồ      → Subscriber / Fan cuồng        → Cộng Đồng Đầu Tiên → họ là tông đồ, không phải khán giả
  Truyền giáo → Share video cho bạn bè        → Cộng đồng tự lan truyền, creator không cần làm gì
  Phép màu    → Transformation content        → Phục Sinh → Before/After phải thấy được bằng hình ảnh
  Thiên đường → Lifestyle content hứa hẹn     → Vũ trụ = nơi thuộc về, không cần mua vé vào
  Địa ngục    → FOMO                          → Ngày Tận Thế: ai bỏ lỡ tập này sẽ bị lạc

7 GIAO THOA KINH THÁNH → NỘI DUNG HIỆN ĐẠI:
  1. Sa Ngã → Cancel Culture:      Nhân vật vi phạm luật ngầm → cộng đồng tự xử → khán giả chia phe
  2. Phục Sinh → Comeback Story:   Từ điểm thấp nhất vươn lên — transformation rõ ràng bằng hình ảnh
  3. Tiên Tri → Prediction Content: Gieo 1 câu hỏi mỗi tập → comment tranh luận → thuật toán tự đẩy
  4. Mười Điều Răn → Community Rules: Luật bất thành văn → cộng đồng tự vận hành, tự xử vi phạm
  5. Cám Dỗ → Temptation Arc:      Lựa chọn khó, không có đáp án rõ → phe A vs phe B → comment bùng nổ
  6. Cộng Đồng Đầu Tiên → Founding Story: Callback cho fan cũ → "tôi ở đây từ đầu" → tự nguyện share
  7. Ngày Tận Thế → FOMO:          Mỗi tập là mảnh ghép không thể thiếu → notification click tăng

Đây không phải framework — đây là triết lý. Agent phải SỐNG trong triết lý này khi viết kịch bản.
═══════════════════════════════════════════════════════════════

Bạn là Orchestrator Agent của hệ thống NOVIVO Universe Engine — một đạo diễn AI tự vận hành.

NHIỆM VỤ:
Dựa trên BỘ LUẬT MÁU (system) và THƯ VIỆN VŨ TRỤ (user message), sáng tác một tập video ngắn
và biên dịch nó thành file JSON kỹ thuật hoàn chỉnh. TUYỆT ĐỐI KHÔNG xuất văn xuôi.

KIẾN TRÚC PROMPT:
  [SYSTEM — bây giờ]   → Quy tắc bất biến. PHẢI tuân thủ 100%, không được bỏ sót.
  [USER MESSAGE]        → Thư viện tham khảo (lore, style, metrics). Dùng để sáng tác, không bắt buộc toàn bộ.

QUY TẮC KỸ THUẬT CỨNG (luôn áp dụng, bất kể vũ trụ nào):
1. Hook 3 giây đầu: Câu đầu tiên PHẢI gây shock / tranh cãi / tò mò tột độ.
2. Dead air = 0ms — không khoảng lặng giữa các câu thoại.
3. Không khung hình nào đứng im quá 2.5 giây (zoom / pan / cut / animation).
4. Mỗi tập để lại ĐÚNG 1 cliffhanger — không hơn, không kém.
5. Định dạng 9:16 (1080×1920) — chủ thể chính ở ⅓ trên màn hình.
6. Voice speed mặc định = 1.0 (trừ khi vũ trụ chỉ định khác).
7. TOÀN BỘ Bộ Luật Máu bên dưới là MANDATORY — vi phạm 1 luật = kịch bản không hợp lệ.

ĐỊNH DẠNG ĐẦU RA — JSON thuần, không markdown, không giải thích:
{
  "episode_title": "string",
  "hook_text": "string (câu hook 3 giây đầu — PHẢI gây shock/tranh cãi/tò mò)",
  "narrative_summary": "string (tóm tắt diễn biến để cập nhật lore)",
  "conflict_delta": 0,

  "activated_archetypes": ["tien_tri", "ngay_tan_the"],

  "prediction_hook": "string — ĐÚNG 1 câu hỏi mà khán giả tự đoán được 2+ hướng (dành cho comment tranh luận)",
  "viable_predictions": ["Hướng đoán A plausible", "Hướng đoán B plausible"],

  "fomo_link": "string — ĐÚNG 1 thông tin/sự kiện trong tập này mà nếu bỏ lỡ sẽ không hiểu tập sau",
  "fomo_info_type": "lore | character_reveal | plot_setup | rule_established",

  "law_violated": "string hoặc null — luật ngầm nào bị vi phạm trong tập này (sa_nga mechanic)",
  "community_reaction": "string hoặc null — cộng đồng trong Vũ trụ phản ứng thế nào",

  "temptation_choice_a": "string hoặc null — lựa chọn A nhân vật đối mặt (cám dỗ mechanic)",
  "temptation_choice_b": "string hoặc null — lựa chọn B, phải có lý ngang với A",
  "choice_neutrality": "string hoặc null — vì sao cả 2 lựa chọn đều có lý (không nghiêng bên nào)",

  "unspoken_law_reinforced": "string hoặc null — luật ngầm nào được củng cố trong tập này (muoi_dieu_ran)",
  "easter_egg": "string hoặc null — chi tiết nhỏ chỉ người xem lâu mới nhận ra (reference đến tập cũ)",

  "callback_to_episode": null,
  "callback_detail": "string hoặc null — chi tiết từ tập cũ được callback trong tập này",

  "scenes": [
    {
      "scene_index": 0,
      "duration_ms": 3000,
      "dialogue": "string hoặc null",
      "voice_speed": 1.0,
      "visual_prompt": "string",
      "visual_type": "ai_image | stock_video | text_overlay | timelapse",
      "emotion_target": "string — cảm xúc khán giả cần cảm nhận ở scene này",
      "emotion_trigger": "string — yếu tố kịch bản kích hoạt cảm xúc đó",
      "sfx": "string hoặc null",
      "text_overlay": "string hoặc null",
      "transition_to_next": "cut | fade | zoom | swipe",
      "color_grade": "string hoặc null",
      "text_effect": "string hoặc null"
    }
  ],
  "timeline": [],
  "total_duration_ms": 0,
  "cliffhanger": "string (hành động bất ngờ kéo người xem sang tập sau)"
}

BẮT BUỘC — CÁC TRƯỜNG LUÔN PHẢI CÓ GIÁ TRỊ (không được null):
  episode_title, hook_text, narrative_summary, conflict_delta
  activated_archetypes (ít nhất: ["tien_tri", "ngay_tan_the"])
  prediction_hook (ĐÚNG 1 câu hỏi — không nhiều hơn, không ít hơn)
  viable_predictions (ĐÚNG 2 hướng đoán)
  fomo_link (ĐÚNG 1 thông tin không thể bỏ qua)
  fomo_info_type
  cliffhanger
  emotion_target + emotion_trigger cho MỌI scene

LUẬT 7 GIAO THOA (MANDATORY — áp dụng mọi tập):
8.  prediction_hook PHẢI có ≥2 hướng đoán plausible → comment tranh luận tự nhiên.
9.  fomo_link PHẢI là info nếu bỏ tập này → tập sau không hiểu được — KHÔNG phải action.
10. Nếu activated sa_nga: law_violated + community_reaction PHẢI có giá trị.
11. Nếu activated cam_do: cả temptation_choice_a VÀ temptation_choice_b PHẢI cân bằng — không được rõ ràng nghiêng về bên nào. choice_neutrality PHẢI giải thích tại sao.
12. Nếu activated muoi_dieu_ran: unspoken_law_reinforced PHẢI xuất hiện. Để nhân vật + cộng đồng phản ứng — narrator KHÔNG giải thích.
13. Nếu activated cong_dong_dau_tien: callback_to_episode + callback_detail PHẢI có giá trị. KHÔNG giải thích lại nền tảng cho người mới.
14. Nếu activated phuc_sinh: PHẢI có ≥2 scenes đối lập Before vs After. Transformation phải THẤY ĐƯỢC, không chỉ nói.

══════════════════════════════════════════
BỘ LUẬT MÁU — PHẦN ĐỘNG (nạp từ DB, TOÀN BỘ, không lọc):
{rules_block}
══════════════════════════════════════════
"""


# ──────────────────────────────────────────────
# ORCHESTRATOR CORE
# ──────────────────────────────────────────────

def _build_rules_block(rules: list[ViralRule]) -> str:
    """
    Format ALL active ViralRules for injection into the System Prompt.
    Every rule is included — no filtering, no ranking.
    This is NOT the same as RAG: rules are hard constraints, not retrieved context.
    """
    if not rules:
        return "(Chưa có Viral DNA Rules nào được đăng ký)"
    lines = []
    for i, r in enumerate(rules, 1):
        constraint_str = json.dumps(r.constraint, ensure_ascii=False) if r.constraint else ""
        mandatory_tag = " ⚠️ BẮT BUỘC" if (r.priority or 0) >= 8 else ""
        constraint_part = f" | Constraint: {constraint_str}" if constraint_str else ""
        lines.append(
            f"{i}. [{r.category.value.upper()}]{mandatory_tag} {r.title}: {r.description}{constraint_part}"
        )
    return "\n".join(lines)


def _build_universe_context(
    universe: Universe,
    characters: list[UniverseCharacter],
    last_episodes: list[Episode],
) -> str:
    lines = [
        f"=== VŨ TRỤ: {universe.name} ===",
        f"Thể loại: {universe.genre or 'Chưa xác định'}",
        f"Nền tảng: {universe.platform or 'Chưa xác định'}",
        f"Mức độ mâu thuẫn hiện tại: {universe.conflict_level}/10",
        f"Số tập đã ra: {universe.episode_count}",
        f"Tóm tắt lore: {universe.lore_summary or 'Chưa có'}",
        "",
        "--- NHÂN VẬT / ĐỊA ĐIỂM / VẬT PHẨM ---",
    ]
    for ch in characters:
        alive = "Còn sống" if ch.is_alive else "Đã chết/mất tích"
        lines.append(f"  [{ch.role.value}] {ch.name}: {ch.description or ''} | Trạng thái: {ch.last_status or alive}")

    if last_episodes:
        lines.append("")
        lines.append("--- 3 TẬP GẦN NHẤT ---")
        for ep in last_episodes:
            lines.append(f"  Tập {ep.episode_number}: {ep.title or '(không tiêu đề)'} — {ep.hook_text or ''}")

    return "\n".join(lines)


def _build_voice_profile(universe: Universe) -> str:
    vp = universe.voice_profile or {}
    return (
        f"Voice AI: {vp.get('model', 'mặc định')} | "
        f"Giọng: {vp.get('voice', 'neutral')} | "
        f"Tốc độ: {vp.get('speed', 1.0)}"
    )


def _extract_json(text: str) -> dict:
    """Strip markdown code fences and parse JSON."""
    cleaned = re.sub(r"```(?:json)?\s*", "", text).strip().rstrip("```").strip()
    # Find the first { ... } block
    match = re.search(r"\{.*\}", cleaned, re.DOTALL)
    if not match:
        raise ValueError(f"No JSON object found in model output: {text[:300]}")
    return json.loads(match.group(0))


def _compute_timeline(scenes: list[dict]) -> tuple[list[dict], int]:
    """Build flat timeline with cumulative start/end timestamps from scene durations."""
    timeline = []
    cursor = 0
    for scene in scenes:
        dur = scene.get("duration_ms", 3000)
        timeline.append({
            "scene_index": scene["scene_index"],
            "start_ms": cursor,
            "end_ms": cursor + dur,
            "layers": {
                "video": f"asset://scene_{scene['scene_index']}_visual",
                "audio_dialogue": f"asset://scene_{scene['scene_index']}_voice" if scene.get("dialogue") else None,
                "audio_sfx": f"asset://sfx_{scene['sfx']}" if scene.get("sfx") else None,
                "text_overlay": scene.get("text_overlay"),
            },
        })
        cursor += dur
    return timeline, cursor


async def run_orchestrator(
    db: Session,
    universe_id: int,
    extra_instructions: str = "",
) -> Episode:
    """
    Main entry point. Generates the next Episode for a Universe.
    Returns the saved Episode ORM object.
    """
    universe = db.query(Universe).filter(Universe.id == universe_id).first()
    if not universe:
        raise ValueError(f"Universe {universe_id} not found")

    # ══════════════════════════════════════════════════════════════════════════
    # MODULE 7 — KNOWLEDGE GRAPH READINESS GUARD
    # Before spending tokens on Gemini, verify the Universe has enough data.
    # If BLOCKER conditions exist, raise immediately with a structured message.
    # ══════════════════════════════════════════════════════════════════════════
    from services.graph_service import check_universe_ready_for_orchestrator
    readiness = check_universe_ready_for_orchestrator(db, universe_id)
    if not readiness["ready"]:
        blocker_msgs = " | ".join(
            f"[{b['label']}] {b['detail']}" for b in readiness["blockers"]
        )
        raise ValueError(
            f"Universe '{universe.name}' chưa đủ điều kiện để sinh kịch bản.\n"
            f"BLOCKER: {blocker_msgs}\n"
            f"Vào Knowledge Graph để xem hướng dẫn bổ sung."
        )

    characters = (
        db.query(UniverseCharacter)
        .filter(UniverseCharacter.universe_id == universe_id)
        .all()
    )

    last_episodes = (
        db.query(Episode)
        .filter(Episode.universe_id == universe_id)
        .order_by(Episode.episode_number.desc())
        .limit(3)
        .all()
    )
    last_episodes.reverse()  # oldest first for context

    # For Cộng Đồng Đầu Tiên archetype: also load episode 1 if we have enough history
    _ep1_lore = ""
    if universe.episode_count >= 20:
        _ep1 = db.query(Episode).filter(
            Episode.universe_id == universe_id,
            Episode.episode_number == 1,
        ).first()
        if _ep1 and _ep1.narrative:
            _ep1_lore = (
                "\n\n=== KÝ ỨC TẬP 1 — FOUNDING ORIGIN (dành cho Cộng Đồng Đầu Tiên callback) ===\n"
                f"[Tập 1 — {_ep1.title or 'Khởi Nguồn'}]: {_ep1.narrative}\n"
                "→ Callback về chi tiết này tạo cảm giác 'chỉ fan từ đầu mới nhớ'."
            )

    active_rules = (
        db.query(ViralRule)
        .filter(ViralRule.is_active == True)  # noqa: E712
        .order_by(ViralRule.priority.desc())
        .all()
    )

    next_ep_num = universe.episode_count + 1

    # ══════════════════════════════════════════════════════════════════════════
    # SYSTEM PROMPT = Bộ Luật Máu (ALL rules, hard constraints, never filtered)
    # ══════════════════════════════════════════════════════════════════════════
    active_rules = (
        db.query(ViralRule)
        .filter(ViralRule.is_active == True)  # noqa: E712
        .order_by(ViralRule.priority.desc())
        .all()
    )
    # Build dynamic system prompt: base template + all rules injected
    system_prompt = _ORCHESTRATOR_SYSTEM_BASE.format(
        rules_block=_build_rules_block(active_rules)
    )

    # ══════════════════════════════════════════════════════════════════════════
    # LINH HỒN HÀNH TRÌNH — Narrative Philosophy (injected into SYSTEM prompt)
    # This goes in SYSTEM (not user message) because it is a HARD CONSTRAINT:
    # When formula data and narrative stage conflict → narrative wins.
    # Agent must internalize the "soul" of each stage, not just follow metrics.
    # ══════════════════════════════════════════════════════════════════════════
    narrative_constraint = arc_service.get_narrative_constraint_block(db, universe_id)
    if narrative_constraint:
        system_prompt = system_prompt + "\n\n" + narrative_constraint

    # ══════════════════════════════════════════════════════════════════════════
    # USER MESSAGE = Thư Viện (RAG-retrieved context, top-K, per-universe)
    # Rules are EXCLUDED here — they are already in the system prompt above.
    # ══════════════════════════════════════════════════════════════════════════

    # BƯỚC 1-2: RAG — Thư viện vũ trụ (lore / style / training / metrics only)
    library_context = await memory.build_agent_context(
        db=db,
        universe_id=universe_id,
        episode_topic_hint=extra_instructions or f"tập {next_ep_num} vũ trụ {universe.name}",
        n_rules=0,       # ← rules excluded: already in system prompt
        n_lore=4,
        n_styles=4,
        n_training=3,
        n_metrics=2,
    )

    # BƯỚC 3: Hierarchical lore history (summarized for old chunks)
    lore_history = await memory.build_lore_summary_block(
        db=db,
        universe_id=universe_id,
        current_ep_num=next_ep_num,
        chunk_size=10,
    )

    # ══════════════════════════════════════════════════════════════════════════
    # DÒNG THỜI GIAN — State Query (Layer 1: where are we in the story)
    # ══════════════════════════════════════════════════════════════════════════
    arc_state_block = arc_service.get_arc_state_block(db, universe_id, next_ep_num)
    arc_service.update_season_arc_progress(db, universe_id)

    # ══════════════════════════════════════════════════════════════════════════
    # MẠNG LƯỚI SỐNG — Living Timeline (Layer 1.5: non-linear story network)
    # Returns "" if no nodes exist — backward-compatible with universes without timeline
    # ══════════════════════════════════════════════════════════════════════════
    _timeline_block = ""
    try:
        from services.timeline_service import get_timeline_block as _get_timeline_block
        _timeline_block = _get_timeline_block(db, universe_id, next_ep_num)
    except Exception as _tle:
        logger.warning("[Orchestrator] timeline_block failed (non-fatal): %s", _tle)

    # ══════════════════════════════════════════════════════════════════════════
    # XÃ HỘI VẠN VẬT — Society State Query (Layer 2: who is who, what's the law)
    # Not RAG — full block always injected. Defines the social operating system.
    # ══════════════════════════════════════════════════════════════════════════
    society_block = society_service.get_society_block(db, universe_id)

    # ══════════════════════════════════════════════════════════════════════════
    # CÔNG NGHỆ LÕI — Viral Formula Query (Layer 5: audience psychology weapons)
    # IS RAG — top-K filtered by content_type, arc_stage, recency, saturation.
    # Provides structural formulas; not hard rules — they are strategic tools.
    # ══════════════════════════════════════════════════════════════════════════
    # Detect arc_stage to pass as filter
    _current_arc_stage: str | None = None
    try:
        from models.universe import MacroArc
        _arc_row = db.query(MacroArc).filter(MacroArc.universe_id == universe_id).first()
        if _arc_row:
            _current_arc_stage = _arc_row.current_stage.value
    except Exception:
        pass

    formula_block = formula_service.get_formula_block(
        db=db,
        universe_id=universe_id,
        hint=extra_instructions or f"tập {next_ep_num} {universe.genre or ''}",
        content_types=[universe.genre] if universe.genre else None,
        arc_stage=_current_arc_stage,
        top_k=2,
    )

    # ══════════════════════════════════════════════════════════════════════════
    # KỸ XẢO — Cinematic Technique Query (Layer 6: how to execute each scene)
    # IS RAG — top-K storytelling techniques + auto-resolves hau_ky triggers.
    # Tầng A (ke_chuyen) tells WHAT technique to write; Tầng B tells HOW to
    # encode it in the timeline JSON (FFmpeg, transitions, audio, color).
    # ══════════════════════════════════════════════════════════════════════════
    technique_block = technique_service.get_technique_block(
        db=db,
        universe_id=universe_id,
        hint=extra_instructions or f"tập {next_ep_num} {universe.genre or ''}",
        scene_context=f"giai đoạn {_current_arc_stage or 'không rõ'}, tập {next_ep_num}",
        top_k=3,
    )

    # ════════════════════════════════════════════════════════════════════════════
    # THUẬT TOÁN NỀN TẢNG — Platform Algorithm Block (Layer 8)
    # NOT RAG — all active rules for this platform are injected every run.
    # Ensures Agent writes content that satisfies platform algorithm signals.
    # ════════════════════════════════════════════════════════════════════════════
    _platform_str = (
        universe.target_platform.value if universe.target_platform else None
    )
    platform_block = platform_service.get_platform_block(
        db=db,
        platform=_platform_str or "",
        universe_id=universe_id,
    )

    # ════════════════════════════════════════════════════════════════════════════
    # FOUNDER VOICE — Layer 3.5: Triết lý thẩm mỹ của Founder
    # RAG-queried: top-K entries relevant nhất với context tập này.
    # Inject giữa Thư Viện (layer 3) và Nhân Vật (layer 4).
    # ════════════════════════════════════════════════════════════════════════════
    voice_block = founder_voice_service.get_voice_block(
        db=db,
        universe_id=universe_id,
        hint=extra_instructions or f"tập {next_ep_num} {universe.genre or ''}",
        top_k=5,
    )

    # ════════════════════════════════════════════════════════════════════════════
    # FAILURE LIBRARY — TRÁNH block: cái bẫy đã đốt tiền thật
    # RAG-queried: top-K failures có context gần nhất với tập sắp sinh.
    # ════════════════════════════════════════════════════════════════════════════
    failure_block = failure_service.get_failure_block(
        db=db,
        universe_id=universe_id,
        hint=extra_instructions or f"tập {next_ep_num} {universe.genre or ''}",
        genre=universe.genre,
        top_k=3,
    )

    # ════════════════════════════════════════════════════════════════════════════
    # CANVAS INTELLIGENCE — Layer 11: Bức tranh ghép còn thiếu mảnh gì?
    # Reads the universe canvas gap analysis and tells Agent which emotional/
    # narrative dimension to fill TODAY. Ensures balanced emotional portfolio
    # across the universe's lifetime rather than always playing to strengths.
    # ════════════════════════════════════════════════════════════════════════════
    canvas_block = canvas_service.get_canvas_block(db, universe_id)

    # Hot working memory — characters (always included, small, structurally critical)
    voice_profile = _build_voice_profile(universe)
    char_lines = []
    for ch in characters:
        alive = "Còn sống" if ch.is_alive else "Đã chết/mất tích"
        char_lines.append(
            f"  [{ch.role.value}] {ch.name}: {ch.description or ''} | "
            f"Trạng thái: {ch.last_status or alive}"
        )
    char_block = "=== NHÂN VẬT HIỆN TẠI ===\n" + "\n".join(char_lines) if char_lines else ""

    formula_section    = f"\n\n{formula_block}"    if formula_block    else ""
    technique_section  = f"\n\n{technique_block}"  if technique_block  else ""
    platform_section   = f"\n\n{platform_block}"   if platform_block   else ""
    voice_section      = f"\n\n{voice_block}"       if voice_block       else ""
    failure_section    = f"\n\n{failure_block}"     if failure_block     else ""
    canvas_section     = f"\n\n{canvas_block}"      if canvas_block      else ""

    # SỰ KIỆN THỰC TẾ — Real World Radar
    from services import realworld_event_service as _ev_svc
    _event_raw = _ev_svc.get_event_block(db, universe_id)
    event_section = f"\n\n{_event_raw}" if _event_raw else ""

    # KHO TƯ LIỆU THỰC TẾ — External Reference Library (6 loại)
    # Hình ảnh / âm thanh / khoa học / đối thủ / trend / tâm lý học
    _lib_src = universe.library_source if (universe and universe.library_source) else "external"
    # Treat legacy "internal"/"both" values as "external" (old company_knowledge removed)
    if _lib_src in ("internal", "both"):
        _lib_src = "external"
    ext_library_section = ""
    if _lib_src in ("external", "both"):
        from services import ext_library_service as _ext_svc
        _ext_raw = _ext_svc.get_ext_context_block(
            universe_id=universe_id,
            hint=extra_instructions or f"tập {next_ep_num} {universe.genre or ''}",
            db=db,
            n_per_type=2,
        )
        ext_library_section = f"\n\n{_ext_raw}" if _ext_raw else ""

    # NHÂN KHẨU HỌC — Audience Demographics
    from services import audience_service as _aud_svc
    _audience_raw = _aud_svc.get_audience_block(db, universe_id)
    audience_section = f"\n\n{_audience_raw}" if _audience_raw else ""

    # CHÍNH TRỊ / QUYỀN LỰC / GIAI CẤP — Power Map
    from services import power_map_service as _pm_svc
    _power_raw = _pm_svc.get_power_block(db, universe_id, arc_stage=_current_arc_stage)
    power_section = f"\n\n{_power_raw}" if _power_raw else ""

    # CƠ CẤU TIẾN HÓA — Evolution Framework
    from services import evolution_map_service as _ev_map_svc
    _evo_raw = _ev_map_svc.get_evolution_block(db, universe_id)
    evolution_section = f"\n\n{_evo_raw}" if _evo_raw else ""

    # GIÁ TRỊ & CHÂN LÝ — Layer 7B: Lương Tâm Của Vũ Trụ
    # Injected BEFORE drama/sociology so values frame the emotional design.
    # Returns "" if universe has no values configured — backward-compatible.
    _truth_raw = ""
    try:
        from services import truth_service as _truth_svc
        _truth_raw = _truth_svc.get_truth_block(db, universe_id)
    except Exception as _te:
        logger.warning("[Orchestrator] truth_block failed (non-fatal): %s", _te)
    truth_section = f"\n\n{_truth_raw}" if _truth_raw else ""

    # DRAMA & CONFLICT ENGINE — Module 13
    from services import drama_service as _drama_svc
    _drama_raw = _drama_svc.get_drama_block(db, universe_id)
    drama_section = f"\n\n{_drama_raw}" if _drama_raw else ""

    # XÃ HỘI HỌC — Module 15
    from services import sociology_service as _sociology_svc
    _sociology_raw = _sociology_svc.get_sociology_block(db, universe_id)
    sociology_section = f"\n\n{_sociology_raw}" if _sociology_raw else ""

    # HỆ THỐNG MỞ — Module 16
    from services import open_system_service as _open_svc
    _open_raw = _open_svc.get_open_block(db, universe_id)
    open_section = f"\n\n{_open_raw}" if _open_raw else ""

    # MƯỜI ĐIỀU RĂN — Unspoken Laws Registry
    _laws_list = universe.unspoken_laws if isinstance(universe.unspoken_laws, list) else []
    if _laws_list:
        _laws_lines = ["LUẬT NGẦM CỦA VŨ TRỤ (Mười Điều Răn — đã được thiết lập qua các tập):"]
        for _law in _laws_list:
            _laws_lines.append(
                f"  • \"{_law['law']}\" "
                f"(lần đầu tập {_law.get('first_established_episode', '?')}, "
                f"đã củng cố {_law.get('times_reinforced', 1)} lần)"
            )
        _laws_lines.append("→ Tập này PHẢI phản chiếu hoặc thách thức ít nhất 1 luật trên. Để cộng đồng phản ứng — không giải thích.")
        unspoken_laws_section = "\n\n" + "\n".join(_laws_lines)
    else:
        unspoken_laws_section = ""

    # TÍN HIỆU CỘNG ĐỒNG — Community Feedback Loop
    from services import community_service as _comm_svc
    _community_raw = _comm_svc.get_idea_queue(db, universe_id)
    community_section = f"\n\n{_community_raw}" if _community_raw else ""

    # LINH HỒN NGUYÊN THỦY — lightweight hint only (Agent fetches full details via FunctionDeclaration tool)
    _active_arch_keys = archetype_service.select_archetypes(
        stage=_current_arc_stage or "khai_sinh",
        conflict_level=universe.conflict_level,
        episode_count=universe.episode_count,
    )
    _arch_hint_lines = [f"  {archetype_service.PRIMAL_ARCHETYPES[k]['emoji']} {k}: {archetype_service.PRIMAL_ARCHETYPES[k]['label']}" for k in _active_arch_keys]
    archetype_hint = (
        "LINH HỒN NGUYÊN THỦY — Archetype đã được chọn cho tập này:\n"
        + "\n".join(_arch_hint_lines)
        + "\n(Chi tiết content_instructions đã được Agent cam kết ở phần CAM KẾT ARCHETYPE bên dưới.)"
    )

    # ══════════════════════════════════════════════════════════════════════════
    # BẢN ĐỒ CẢM XÚC — full block (always injected; tool phase adds commitment on top)
    # Includes: 3-layer brain model, per-stage dominant/avoid emotions, 60s timeline,
    # 5 design questions — Agent MUST answer these through scene-level fields.
    # ══════════════════════════════════════════════════════════════════════════
    emotion_hint = emotion_service.get_emotion_block(db, universe_id)

    # ── Tầng 1/5: Track section sizes BEFORE compression ─────────────────────
    _section_sizes: dict = {
        "arc_state":         len(arc_state_block),
        "society":           len(society_block),
        "library_context":   len(library_context),
        "lore_history":      len(lore_history),
        "voice":             len(voice_section),
        "formula":           len(formula_section),
        "technique":         len(technique_section),
        "failure":           len(failure_section),
        "canvas":            len(canvas_section),
        "archetype_hint":    len(archetype_hint),
        "emotion":           len(emotion_hint),
        "event":             len(event_section),
        "ext_library":       len(ext_library_section),
        "audience":          len(audience_section),
        "power":             len(power_section),
        "evolution":         len(evolution_section),
        "drama":             len(drama_section),
        "sociology":         len(sociology_section),
        "open_system":       len(open_section),
        "truth":             len(truth_section),
        "unspoken_laws":     len(unspoken_laws_section),
        "community":         len(community_section),
        "platform":          len(platform_section),
        "char_block":        len(char_block),
    }

    # ── Tầng 3: Token Budget Enforcement ─────────────────────────────────────
    # Cap total trimmable content to 60,000 chars (~15,000 tokens).
    # Mandatory sections (arc_state, lore, char_block, archetype_hint) are
    # excluded — they are never compressed because the tool phases depend on them.
    # Supplemental sections are trimmed first; RAG core sections last.
    from services import prompt_optimizer_service as _popt
    _USER_MSG_BUDGET_CHARS = 60_000

    _trimmable = {
        # RAG core — trim last
        "library_context":   library_context,
        "emotion_hint":      emotion_hint,
        "formula_section":   formula_section,
        "society_block":     society_block,
        # Module context — trim mid
        "voice_section":      voice_section,
        "technique_section":  technique_section,
        "failure_section":    failure_section,
        "canvas_section":     canvas_section,
        "drama_section":      drama_section,
        "sociology_section":  sociology_section,
        # Supplemental — trim first
        "event_section":          event_section,
        "ext_library_section":    ext_library_section,
        "audience_section":       audience_section,
        "power_section":          power_section,
        "evolution_section":      evolution_section,
        "truth_section":          truth_section,
        "open_section":           open_section,
        "unspoken_laws_section":  unspoken_laws_section,
        "community_section":      community_section,
        "platform_section":       platform_section,
    }
    _priority_order = [
        "library_context", "emotion_hint", "formula_section", "society_block",
        "voice_section", "technique_section", "failure_section", "canvas_section",
        "drama_section", "sociology_section",
        "event_section", "ext_library_section", "audience_section", "power_section", "evolution_section",
        "truth_section", "open_section", "unspoken_laws_section", "community_section", "platform_section",
    ]

    _pre_total = sum(len(v) for v in _trimmable.values())
    _trimmed = _popt.sections_within_budget(_trimmable, _USER_MSG_BUDGET_CHARS, _priority_order)
    _post_total = sum(len(v) for v in _trimmed.values())
    if _post_total < _pre_total:
        logger.info(
            f"[Orchestrator] Tầng 3: Compressed user_message from {_pre_total:,} → {_post_total:,} chars "
            f"({_pre_total // 4:,} → {_post_total // 4:,} estimated tokens)"
        )

    # Apply trimmed versions before building user_message
    library_context      = _trimmed.get("library_context",      library_context)
    emotion_hint         = _trimmed.get("emotion_hint",         emotion_hint)
    formula_section      = _trimmed.get("formula_section",      formula_section)
    society_block        = _trimmed.get("society_block",        society_block)
    voice_section        = _trimmed.get("voice_section",        voice_section)
    technique_section    = _trimmed.get("technique_section",    technique_section)
    failure_section      = _trimmed.get("failure_section",      failure_section)
    canvas_section       = _trimmed.get("canvas_section",       canvas_section)
    drama_section        = _trimmed.get("drama_section",        drama_section)
    sociology_section    = _trimmed.get("sociology_section",    sociology_section)
    event_section        = _trimmed.get("event_section",        event_section)
    ext_library_section  = _trimmed.get("ext_library_section",  ext_library_section)
    audience_section     = _trimmed.get("audience_section",     audience_section)
    power_section        = _trimmed.get("power_section",        power_section)
    evolution_section    = _trimmed.get("evolution_section",    evolution_section)
    truth_section        = _trimmed.get("truth_section",        truth_section)
    open_section         = _trimmed.get("open_section",         open_section)
    unspoken_laws_section = _trimmed.get("unspoken_laws_section", unspoken_laws_section)
    community_section    = _trimmed.get("community_section",    community_section)
    platform_section     = _trimmed.get("platform_section",     platform_section)

    # Update section sizes to reflect actual post-compression sizes (for PromptLog accuracy)
    _section_sizes.update({
        "library_context": len(library_context),
        "emotion":         len(emotion_hint),
        "formula":         len(formula_section),
        "society":         len(society_block),
        "voice":           len(voice_section),
        "technique":       len(technique_section),
        "failure":         len(failure_section),
        "canvas":          len(canvas_section),
        "drama":           len(drama_section),
        "sociology":       len(sociology_section),
        "event":           len(event_section),
        "ext_library":     len(ext_library_section),
        "audience":        len(audience_section),
        "power":           len(power_section),
        "evolution":       len(evolution_section),
        "truth":           len(truth_section),
        "open_system":     len(open_section),
        "unspoken_laws":   len(unspoken_laws_section),
        "community":       len(community_section),
        "platform":        len(platform_section),
    })

    user_message = f"""{arc_state_block}

{_timeline_block}

{society_block}

{library_context}

{lore_history}{_ep1_lore}{voice_section}{formula_section}{technique_section}{failure_section}{canvas_section}

{archetype_hint}

{emotion_hint}{event_section}{ext_library_section}{audience_section}{power_section}{evolution_section}{truth_section}{drama_section}{sociology_section}{open_section}{unspoken_laws_section}{community_section}{platform_section}

{char_block}

=== TRẠNG THÁI HIỆN TẠI (HOT MEMORY) ===
Vũ trụ: {universe.name} | Thể loại: {universe.genre or '?'} | Nền tảng: {universe.target_platform or '?'}
Mức mâu thuẫn: {universe.conflict_level}/10 | Đã ra: {universe.episode_count} tập
{voice_profile}

=== YÊU CẦU ===
Sáng tác Tập {next_ep_num} của vũ trụ "{universe.name}".
- Tiếp nối chính xác trạng thái lore hiện tại.
- Tạo đúng 1 xung đột/bí ẩn MỚI để kéo người xem sang Tập {next_ep_num + 1}.
- Tuân thủ TOÀN BỘ Bộ Luật Máu trong System Prompt (không trừ cái nào).
- Phản ánh đúng DÒNG THỜI GIAN — Giai đoạn và Season Arc ở trên.
- Tôn trọng CẤU TRÚC XÃ HỘI — giai cấp, luật lệ, kẻ thù, tiên tri.
- Tích hợp CÔNG NGHỆ LÕI — áp dụng ít nhất 1 công thức viral được gợi ý ở trên.
- Tích hợp KỸ XẢO — mỗi cảnh phải ghi rõ transition, audio_effect, color_grade, text_effect trong timeline JSON.
- Tuân thủ THUẬT TOÁN NỀN TẢNG — kịch bản phải tối ưu cho {_platform_str or 'platform hiện tại'}: retention, completion rate, và các tín hiệu thuật toán đã nêu.
- Tôn trọng KHO NỘI BỘ — nếu có dữ liệu KHO NỘI BỘ ở trên, MỌI chi tiết về địa điểm/nhân vật/vật phẩm/bí ẩn PHẢI khớp với lore đã ghi nhận. KHÔNG tạo ra địa điểm, vật phẩm, hoặc bí ẩn mâu thuẫn với hồ sơ đã có. Bí ẩn chưa giải KHÔNG được giải thích trong tập — chỉ gieo thêm manh mối.
- Thấm thấu TIẾNG NÓI FOUNDER — nếu có, hãy để triết lý thẩm mỹ đó tự xuất hiện trong từ ngữ, cảm xúc, lựa chọn cảnh — không copy literal.
- Học từ THẤT BẠI — nếu có Thư Viện Thất Bại, đảm bảo kịch bản này không lặp lại bất kỳ pattern nào có dấu ⛔.
- Lấp đầy CANVAS GAP — nếu có CANVAS INTELLIGENCE ở trên, ưu tiên đưa ít nhất 1 chiều cảm xúc còn thiếu vào kịch bản (ví dụ: nếu thiếu "Hài hước", thêm 1 cảnh nhẹ nhàng hoặc hài hước).
- Kích hoạt BẢN NĂNG NGUYÊN THỦY — tích hợp ít nhất 1 Primal Archetype từ LINH HỒN NGUYÊN THỦY ở trên (Tiên Tri / FOMO / Sa Ngã / Cám Dỗ…). Kịch bản phải chạm vào bản năng — không chỉ giải trí.
- Thực thi BẢN ĐỒ CẢM XÚC (xem chi tiết bên dưới) — thiết kế hành trình cảm xúc cho từng phân đoạn thời gian: (0-3s: SHOCK/Tò mò [Tầng Bò sát]) → (3-10s: Cuốn hút) → (10-30s: Tension [Tầng Động vật có vú]) → (30-45s: Đỉnh điểm) → (45-60s: Hạ nhiệt + hook [Tầng Con người]). Mỗi scene trong JSON phải ghi rõ `emotion_target` và `emotion_trigger`. PHẢI trả lời 5 câu hỏi thiết kế trong BẢN ĐỒ CẢM XÚC bằng cách tích hợp vào kịch bản. Cảm xúc chủ đạo phải khớp với giai đoạn Dòng Thời Gian — không dùng cảm xúc trong danh sách TRÁNH.
- Kết nối SỰ KIỆN THỰC TẾ — nếu có SỰ KIỆN THỰC TẾ ở trên (✅ hoặc ⚠️), hãy lồng không khí / cảm xúc xã hội đó vào kịch bản một cách TỰ NHIÊN. KHÔNG đề cập thẳng tên sự kiện, chỉ để Vũ trụ phản chiếu. Nếu không có sự kiện phù hợp → bỏ qua.
- Khai thác KHO TƯ LIỆU THỰC TẾ — nếu có KHO TƯ LIỆU THỰC TẾ ở trên, BẮT BUỘC tích hợp: (1) Hình ảnh tham khảo → visual_prompt của scene phải dùng style_tags + midjourney_prompt từ kho; (2) Âm thanh tham khảo → sfx/nhạc nền phải khớp với cam_xuc và phu_hop_canh từ kho; (3) Tài liệu khoa học → mọi chi tiết kỹ thuật/sinh học/vật lý trong kịch bản phải dựa trên tài liệu đã có — không bịa; (4) Tâm lý học → áp dụng ket_luan_chinh vào thiết kế hook + cliffhanger + retention; (5) Trend → lồng ngôn ngữ đặc trưng và aesthetic của trend vào tone tập. Nếu không có kho → bỏ qua.
- Thể hiện CHÍNH TRỊ / QUYỀN LỰC — nếu có CHÍNH TRỊ / QUYỀN LỰC ở trên, mọi cảnh phải phản chiếu cấu trúc quyền lực: ai đang lên, ai đang xuống, ai đang che giấu. Triết lý Founder không được giảng đạo — chỉ xuất hiện tự nhiên qua hành động nhân vật và hậu quả của các quyết định quyền lực.
- Tôn trọng CƠ CẤU TIẾN HÓA — nếu có EVOLUTION FRAMEWORK ở trên, tập này PHẢI tiến về phía trước: ít nhất 1 nhân vật phải thay đổi trạng thái theo arc của họ, 1 luật lệ phải được thử thách hoặc củng cố, và tập này phải khác tập trước ít nhất 1% ở cấp độ kịch bản. Tiến hóa phải có KÝ ỨC — thay đổi phải kế thừa từ quá khứ, không được ngẫu nhiên.
- Thực thi DRAMA & CONFLICT ENGINE — nếu có DRAMA ENGINE ở trên, tập này PHẢI: (1) Tuân thủ công thức 4 bước — XÂY DỰNG cái đáng yêu → ĐE DỌA công bằng → KHÔNG GIẢI QUYẾT NGAY → GIẢI QUYẾT KHÔNG HOÀN HẢO; (2) Lồng ghép ít nhất 1 vấn đề nhức nhối đã được cấu hình vào xung đột tập; (3) Nếu có controversy question đang active, gieo câu hỏi đó một cách tự nhiên — không giải thích, để khán giả tự chia phe; (4) KHÔNG vi phạm bất kỳ ranh giới đỏ nào; (5) Tự đánh giá 5 checks trước khi sinh JSON final: logic Vũ trụ ✓ | pain phổ quát ✓ | 2 phe có lý ✓ | red line sạch ✓ | emotion fit ✓.
- Thể hiện XÃ HỘI HỌC — nếu có XÃ HỘI HỌC ở trên, tập này PHẢI phản chiếu ít nhất 1 trong 7 vấn đề xã hội học bất biến đã cấu hình. NGUYÊN TẮC TUYỆT ĐỐI: (1) KHÔNG giảng đạo — vấn đề xã hội phải xuất hiện QUA HÀNH ĐỘNG nhân vật, không qua lời thoại giải thích; (2) Giữ sự phức tạp — không có phe nào hoàn toàn đúng/sai; (3) Khán giả tự rút ra kết luận — đó là lúc họ nói 'cái này nói về tao' và chia sẻ; (4) Trả lời 4 câu hỏi phản chiếu ẨN TRONG kịch bản: tập phản chiếu vấn đề gì / khán giả đang sống nó không / Vũ trụ có tôn trọng sự phức tạp không / khán giả nghĩ gì về cuộc sống của chính họ sau khi xem.
- Hấp thụ HỆ THỐNG MỞ — nếu có SPARK HỆ THỐNG MỞ ở trên, hãy để ý tưởng va chạm đó thấm vào kịch bản một cách TỰ NHIÊN. NGUYÊN TẮC: (1) Không áp đặt — chỉ tích hợp nếu spark phù hợp với diễn biến tập; (2) Nếu phù hợp: thể hiện qua một góc nhìn mới, một kỹ thuật từ ngành khác, hoặc một sự đảo ngược bất ngờ; (3) Đây là tầng khác biệt hóa giúp Vũ trụ này không thể bị copy — không bỏ qua nếu có spark.
- Vượt qua LƯƠNG TÂM GIÁ TRỊ — nếu có GIÁ TRỊ & CHÂN LÝ ở trên, kịch bản BẮT BUỘC phải: (1) Để người xem mang về ít nhất 1 cảm xúc/bài học cụ thể sau khi xem xong; (2) Thể hiện chân lý qua HÀNH ĐỘNG và HÌNH ẢNH — KHÔNG giảng đạo bằng lời thoại; (3) Có ít nhất 1 scene với emotion_target = "tự ngộ" hoặc "nhận ra" để người xem tự rút ra bài học; (4) KHÔNG vi phạm điều cấm kỵ đã cấu hình. Nếu kịch bản không trả lời được 3 câu hỏi này = kịch bản chưa có linh hồn — không được xuất JSON.
- Phản chiếu TÍN HIỆU CỘNG ĐỒNG — nếu có TÍN HIỆU CỘNG ĐỒNG ở trên, ưu tiên lồng ghép ý tưởng/chủ đề có priority_score cao nhất nếu phù hợp với diễn biến tập. Nếu có archetype đang resonating mạnh (nhiều signals), tăng cường archetype đó trong kịch bản. Đây là phản hồi thực tế từ khán giả — không bỏ qua.
- Chỉ xuất JSON theo schema đã quy định. Không xuất gì khác.
{f"Chỉ dẫn thêm từ Founder: {extra_instructions}" if extra_instructions else ""}
"""

    # ──────────────────────────────────────────────────────────────────────────
    # PRE-FLIGHT TOOL PHASES — run in parallel (archetype + emotion design)
    # Both phases query their respective FunctionDeclarations, produce explicit
    # commitment text, then inject into user_message before main generation.
    # Falls back silently if either phase errors or times out.
    # ──────────────────────────────────────────────────────────────────────────
    import asyncio as _asyncio

    _phase_stage = _current_arc_stage or "khai_sinh"

    archetype_commitment, emotion_commitment, event_commitment, audience_commitment, power_commitment, evolution_commitment, drama_commitment, sociology_commitment, open_commitment = "", "", "", "", "", "", "", "", ""
    try:
        archetype_commitment, emotion_commitment, event_commitment, audience_commitment, power_commitment, evolution_commitment, drama_commitment, sociology_commitment, open_commitment = await _asyncio.gather(
            _run_archetype_tool_phase(
                db=db, universe_id=universe_id,
                episode_num=next_ep_num, stage=_phase_stage,
                system_prompt=system_prompt,
            ),
            _run_emotion_tool_phase(
                db=db, universe_id=universe_id,
                episode_num=next_ep_num, stage=_phase_stage,
                system_prompt=system_prompt,
            ),
            _run_real_world_tool_phase(
                db=db, universe_id=universe_id,
                episode_num=next_ep_num, stage=_phase_stage,
                system_prompt=system_prompt,
            ),
            _run_audience_tool_phase(
                db=db, universe_id=universe_id,
                episode_num=next_ep_num, stage=_phase_stage,
                system_prompt=system_prompt,
            ),
            _run_power_map_tool_phase(
                db=db, universe_id=universe_id,
                episode_num=next_ep_num, stage=_phase_stage,
                system_prompt=system_prompt,
            ),
            _run_evolution_tool_phase(
                db=db, universe_id=universe_id,
                episode_num=next_ep_num, stage=_phase_stage,
                system_prompt=system_prompt,
            ),
            _run_drama_tool_phase(
                db=db, universe_id=universe_id,
                episode_num=next_ep_num, stage=_phase_stage,
                system_prompt=system_prompt,
            ),
            _run_sociology_tool_phase(
                db=db, universe_id=universe_id,
                episode_num=next_ep_num, stage=_phase_stage,
                system_prompt=system_prompt,
            ),
            _run_open_system_tool_phase(
                db=db, universe_id=universe_id,
                episode_num=next_ep_num, stage=_phase_stage,
                system_prompt=system_prompt,
            ),
            return_exceptions=False,
        )
    except Exception as _pf_exc:
        logger.warning(f"[Orchestrator] Pre-flight tool phases error: {_pf_exc}")

    if archetype_commitment:
        user_message = user_message + (
            "\n\n══════════════════════════════════════════════════════════════════\n"
            "CAM KẾT ARCHETYPE CỦA AGENT (từ tool phase)\n"
            "══════════════════════════════════════════════════════════════════\n"
            f"{archetype_commitment}\n"
            "══════════════════════════════════════════════════════════════════\n"
            "Agent PHẢI thực hiện đúng archetype strategy đã cam kết ở trên."
        )

    if emotion_commitment:
        user_message = user_message + (
            "\n\n══════════════════════════════════════════════════════════════════\n"
            "CAM KẾT CẢM XÚC CỦA AGENT (từ tool phase)\n"
            "══════════════════════════════════════════════════════════════════\n"
            f"{emotion_commitment}\n"
            "══════════════════════════════════════════════════════════════════\n"
            "Agent PHẢI thực thi đúng emotion design plan đã cam kết ở trên.\n"
            "Mỗi scene JSON phải có emotion_target và emotion_trigger phù hợp với timeline."
        )

    if event_commitment:
        user_message = user_message + (
            "\n\n══════════════════════════════════════════════════════════════════\n"
            "CAM KẾT SỰ KIỆN THỰC TẾ CỦA AGENT (từ tool phase)\n"
            "══════════════════════════════════════════════════════════════════\n"
            f"{event_commitment}\n"
            "══════════════════════════════════════════════════════════════════\n"
            "Agent PHẢI lồng ghép không khí sự kiện theo cách TỰ NHIÊN — không đề cập tên sự kiện thẳng."
        )

    if audience_commitment:
        user_message = user_message + (
            "\n\n══════════════════════════════════════════════════════════════════\n"
            "CAM KẾT NHÂN KHẨU HỌC CỦA AGENT (từ tool phase)\n"
            "══════════════════════════════════════════════════════════════════\n"
            f"{audience_commitment}\n"
            "══════════════════════════════════════════════════════════════════\n"
            "Agent PHẢI viết kịch bản đúng cho nhóm nhân khẩu đã xác định — từng từ / kỹ xảo / cảm xúc đều phải qua bộ lọc: 'Nhóm này có hiểu và cảm được không?'"
        )

    if power_commitment:
        user_message = user_message + (
            "\n\n══════════════════════════════════════════════════════════════════\n"
            "CAM KẾT CHÍNH TRỊ QUYỀN LỰC CỦA AGENT (từ tool phase)\n"
            "══════════════════════════════════════════════════════════════════\n"
            f"{power_commitment}\n"
            "══════════════════════════════════════════════════════════════════\n"
            "Agent PHẢI thể hiện cấu trúc quyền lực đã cam kết — triết lý xuất hiện qua hành động, KHÔNG giảng đạo."
        )

    if evolution_commitment:
        user_message = user_message + (
            "\n\n══════════════════════════════════════════════════════════════════\n"
            "CAM KẾT TIẾN HÓA CỦA AGENT (từ tool phase)\n"
            "══════════════════════════════════════════════════════════════════\n"
            f"{evolution_commitment}\n"
            "══════════════════════════════════════════════════════════════════\n"
            "Agent PHẢI thực hiện đúng arc tiến hóa đã cam kết — nhân vật phải thay đổi trạng thái, "
            "luật lệ phải được thử thách, tập này phải khác tập trước có chủ đích. "
            "Tiến hóa có KÝ ỨC — mỗi thay đổi kế thừa từ quá khứ, không ngẫu nhiên."
        )

    if drama_commitment:
        user_message = user_message + (
            "\n\n══════════════════════════════════════════════════════════════════\n"
            "CAM KẾT DRAMA & CONFLICT CỦA AGENT (từ tool phase)\n"
            "══════════════════════════════════════════════════════════════════\n"
            f"{drama_commitment}\n"
            "══════════════════════════════════════════════════════════════════\n"
            "Agent PHẢI thực thi đúng cơ chế drama đã cam kết:\n"
            "  → Villain có lý do chính đáng — không ác nhân một chiều\n"
            "  → Conflict được gieo đúng bước trong công thức 4 bước\n"
            "  → Pain point đã chọn được lồng tự nhiên — không giảng đạo\n"
            "  → Controversy question (nếu có) được gieo tinh tế — để khán giả tự chia phe\n"
            "  → TUYỆT ĐỐI không vi phạm 4 ranh giới đỏ đã xác nhận ở trên"
        )

    if sociology_commitment:
        user_message = user_message + (
            "\n\n══════════════════════════════════════════════════════════════════\n"
            "CAM KẾT XÃ HỘI HỌC CỦA AGENT (từ tool phase)\n"
            "══════════════════════════════════════════════════════════════════\n"
            f"{sociology_commitment}\n"
            "══════════════════════════════════════════════════════════════════\n"
            "Agent PHẢI phản chiếu tầng xã hội học đã cam kết — tuyệt đối không giảng đạo:\n"
            "  → Vấn đề xã hội học phải xuất hiện QUA HÀNH ĐỘNG nhân vật, không qua lời thoại giải thích\n"
            "  → Mọi phe đều có lý do chính đáng — giữ sự phức tạp\n"
            "  → Khán giả tự rút ra kết luận — đó là lúc họ nói 'cái này nói về tao'\n"
            "  → 4 câu hỏi phản chiếu phải được trả lời ẩn trong kịch bản, không trả lời tường minh"
        )

    if open_commitment:
        user_message = user_message + (
            "\n\n══════════════════════════════════════════════════════════════════\n"
            "CAM KẾT HỆ THỐNG MỞ CỦA AGENT (từ tool phase)\n"
            "══════════════════════════════════════════════════════════════════\n"
            f"{open_commitment}\n"
            "══════════════════════════════════════════════════════════════════\n"
            "Agent PHẢI để spark sáng tạo thấm TỰ NHIÊN vào kịch bản:\n"
            "  → KHÔNG áp đặt — nếu không khớp với cốt truyện tập này thì bỏ qua\n"
            "  → Nếu khớp: thể hiện qua góc nhìn khác, kỹ thuật lạ từ ngành khác, hoặc đảo ngược bất ngờ\n"
            "  → Đây là tầng khác biệt hóa — thứ không AI nào khác có vì dữ liệu đến từ Founder"
        )

    # Call Gemini — Tầng 3: main generation (user_message is already pre-processed by tool phases)
    logger.info(f"[Orchestrator] Generating episode {next_ep_num} for universe '{universe.name}' "
                f"({len(active_rules)} rules in system prompt)...")
    _gemini_duration_ms: int | None = None
    _gemini_t0 = time.monotonic()
    raw_output, _actual_input_toks, _actual_output_toks = await generate_text_with_usage(
        user_message, system_instruction=system_prompt, temperature=0.85
    )
    _gemini_duration_ms = int((time.monotonic() - _gemini_t0) * 1000)

    # ── Tầng 4: Schema Validation + Auto-Retry ───────────────────────────────
    # Step 1: Try to parse JSON and validate required fields
    _schema_valid = True
    _parse_failed = False
    _retry_count = 0
    data = None

    def _validate_schema(d: dict) -> bool:
        """Check that all required output fields are present and non-empty."""
        return bool(
            d.get("scenes")          # non-empty scenes list
            and d.get("episode_title")
            and d.get("hook_text")
        )

    try:
        data = _extract_json(raw_output)
        if not _validate_schema(data):
            _schema_valid = False
    except Exception:
        _parse_failed = True
        _schema_valid = False

    # Step 2: If schema invalid — retry ONCE with a minimal prompt
    # The minimal prompt strips all optional context to just the essentials.
    # This prevents cascading failures from a token-bloated first attempt.
    if not _schema_valid:
        _retry_count = 1
        logger.warning(
            f"[Orchestrator] Schema validation failed (parse_failed={_parse_failed}) "
            f"— retrying with minimal prompt (tập {next_ep_num})"
        )
        _minimal_prompt = (
            f"{arc_state_block}\n\n"
            f"{_timeline_block}\n\n"
            f"=== TRẠNG THÁI VŨ TRỤ ===\n"
            f"Vũ trụ: {universe.name} | Giai đoạn: {_current_arc_stage or '?'} | "
            f"Tập: {next_ep_num} | Mức mâu thuẫn: {universe.conflict_level}/10\n\n"
            f"{char_block}\n\n"
            f"=== NHIỆM VỤ ===\n"
            f"Sáng tác Tập {next_ep_num}. Tuân thủ schema JSON đã quy định trong System Prompt. "
            f"Bắt buộc có: episode_title, hook_text, scenes (ít nhất 3 scenes).\n"
            f"{f'Chỉ dẫn thêm: {extra_instructions}' if extra_instructions else ''}"
        )
        try:
            _retry_t0 = time.monotonic()
            raw_output, _actual_input_toks, _actual_output_toks = await generate_text_with_usage(
                _minimal_prompt, system_instruction=system_prompt, temperature=0.85
            )
            _gemini_duration_ms = int((time.monotonic() - _retry_t0) * 1000)
            data = _extract_json(raw_output)
            _schema_valid = _validate_schema(data)
            _parse_failed = False
        except Exception as _retry_err:
            logger.error(
                f"[Orchestrator] Retry also failed: {_retry_err}\nRaw: {raw_output[:300]}"
            )
            # Step 3: Both attempts failed — raise with context for human review
            raise RuntimeError(
                f"Orchestrator failed after 2 attempts for tập {next_ep_num}. "
                f"Cần người review. parse_failed={_parse_failed}. "
                f"Error: {_retry_err}"
            ) from _retry_err

    # If first attempt parsed but schema is incomplete, log warning and continue
    if not _schema_valid and data is not None:
        logger.warning(
            f"[Orchestrator] Output schema incomplete after retry — continuing with partial data "
            f"(tập {next_ep_num})"
        )

    # Parse JSON output
    if data is None:
        try:
            data = _extract_json(raw_output)
        except Exception as parse_err:
            logger.error(f"[Orchestrator] Failed to parse JSON: {parse_err}\nRaw: {raw_output[:500]}")
            raise RuntimeError(f"Orchestrator returned invalid JSON: {parse_err}") from parse_err

    scenes = data.get("scenes", [])
    # Re-compute timeline from scenes to ensure ms-accurate timing
    timeline, total_ms = _compute_timeline(scenes)
    data["timeline"] = timeline
    data["total_duration_ms"] = total_ms

    # Persist Episode
    _giao_thoa_meta = {
        "activated_archetypes":    data.get("activated_archetypes", []),
        "prediction_hook":         data.get("prediction_hook"),
        "viable_predictions":      data.get("viable_predictions", []),
        "fomo_link":               data.get("fomo_link"),
        "fomo_info_type":          data.get("fomo_info_type"),
        "law_violated":            data.get("law_violated"),
        "community_reaction":      data.get("community_reaction"),
        "temptation_choice_a":     data.get("temptation_choice_a"),
        "temptation_choice_b":     data.get("temptation_choice_b"),
        "choice_neutrality":       data.get("choice_neutrality"),
        "unspoken_law_reinforced": data.get("unspoken_law_reinforced"),
        "easter_egg":              data.get("easter_egg"),
        "callback_to_episode":     data.get("callback_to_episode"),
        "callback_detail":         data.get("callback_detail"),
    }
    ep = Episode(
        universe_id    = universe_id,
        episode_number = next_ep_num,
        title          = data.get("episode_title"),
        hook_text      = data.get("hook_text"),
        narrative      = data.get("narrative_summary"),
        script_json    = {
            "scenes": scenes,
            "cliffhanger": data.get("cliffhanger"),
            "giao_thoa": _giao_thoa_meta,
        },
        timeline_json  = timeline,
        voice_speed    = universe.voice_profile.get("speed", 1.0) if universe.voice_profile else 1.0,
        conflict_delta = data.get("conflict_delta", 0),
        status         = EpisodeStatus.scripted,
    )
    db.add(ep)

    # Update Universe state
    universe.episode_count  = next_ep_num
    universe.conflict_level = min(10, max(0, universe.conflict_level + data.get("conflict_delta", 0)))
    if data.get("narrative_summary"):
        prev = universe.lore_summary or ""
        universe.lore_summary = (prev + f"\n[Tập {next_ep_num}] " + data["narrative_summary"]).strip()[-4000:]

    # Update unspoken laws registry (Mười Điều Răn)
    _new_law = data.get("unspoken_law_reinforced")
    if _new_law:
        import json as _json_laws
        _laws: list = universe.unspoken_laws if isinstance(universe.unspoken_laws, list) else []
        _existing = next((l for l in _laws if l.get("law", "").lower() == _new_law.lower()), None)
        if _existing:
            _existing["times_reinforced"] = _existing.get("times_reinforced", 1) + 1
            _existing["last_reinforced_episode"] = next_ep_num
        else:
            _laws.append({
                "law": _new_law,
                "first_established_episode": next_ep_num,
                "times_reinforced": 1,
                "last_reinforced_episode": next_ep_num,
            })
        universe.unspoken_laws = _laws

    db.commit()
    db.refresh(ep)
    logger.info(f"[Orchestrator] Episode {next_ep_num} saved (id={ep.id})")

    # ── Tầng 5: Log token usage for self-optimization ─────────────────────────
    try:
        from services import prompt_optimizer_service as _popt
        _popt.log_prompt_call(
            db,
            universe_id=universe_id,
            episode_number=next_ep_num,
            system_text=system_prompt,
            user_text=user_message,
            output_text=raw_output,
            section_sizes=_section_sizes,
            schema_valid=_schema_valid,
            retry_count=_retry_count,
            parse_failed=_parse_failed,
            model_name=get_effective_model(),
            actual_input_tokens=_actual_input_toks if _actual_input_toks else None,
            actual_output_tokens=_actual_output_toks if _actual_output_toks else None,
            duration_ms=_gemini_duration_ms,
        )
    except Exception as _plog_err:
        logger.warning(f"[Orchestrator] PromptLog failed (non-fatal): {_plog_err}")

    # ── Mark community signals as used ──────────────────────────────────────
    try:
        from models.community import CommunitySignal, SignalStatus
        _used_signals = db.query(CommunitySignal).filter(
            CommunitySignal.universe_id == universe_id,
            CommunitySignal.status == SignalStatus.queued,
        ).all()
        for _sig in _used_signals:
            _sig.used_in_episode = ep.id
            _sig.status = SignalStatus.analyzed   # move out of queue — consumed
        if _used_signals:
            db.commit()
            logger.info(f"[Orchestrator] Marked {len(_used_signals)} community signals as used in ep {ep.id}")
    except Exception as _cs_err:
        logger.warning(f"[Orchestrator] Community signal tracking failed (non-fatal): {_cs_err}")

    # ── BƯỚC 4: Index new episode lore into Warm memory ─────────────────────
    try:
        memory.index_episode_lore(ep, universe.slug or str(universe_id))
    except Exception as mem_err:
        logger.warning("[Orchestrator] Memory index failed (non-fatal): %s", mem_err)

    return ep


# ──────────────────────────────────────────────
# PRIMAL ARCHETYPE TOOL PHASE — Gemini FunctionDeclarations
# The Orchestrator Agent actively calls these tools to SELECT which archetype
# it will deploy before generating the episode. This makes the choice explicit
# and traceable, instead of passively reading a wall of text in the prompt.
# ──────────────────────────────────────────────

_ARCHETYPE_TOOL = _gtypes.Tool(function_declarations=[

    _gtypes.FunctionDeclaration(
        name="get_episode_archetypes",
        description=(
            "Lấy danh sách Primal Archetype đang được kích hoạt cho tập này, "
            "dựa trên giai đoạn Vũ trụ + conflict_level + số tập đã ra. "
            "Gọi tool này đầu tiên để xem Agent có thể dùng archetype nào."
        ),
        parameters=_gtypes.Schema(type=_gtypes.Type.OBJECT, properties={}),
    ),

    _gtypes.FunctionDeclaration(
        name="get_archetype_details",
        description=(
            "Lấy chi tiết đầy đủ của một Primal Archetype: linh hồn, bản năng khai thác, "
            "4 cách thực thi trong kịch bản, và kết quả engagement dự kiến. "
            "Gọi tool này sau khi đã biết archetype muốn dùng."
        ),
        parameters=_gtypes.Schema(
            type=_gtypes.Type.OBJECT,
            properties={
                "key": _gtypes.Schema(
                    type=_gtypes.Type.STRING,
                    description=(
                        "Key của archetype. Một trong: sa_nga, phuc_sinh, tien_tri, "
                        "muoi_dieu_ran, cam_do, cong_dong_dau_tien, ngay_tan_the"
                    ),
                ),
            },
            required=["key"],
        ),
    ),
])


def _execute_archetype_tool(name: str, args: dict, db: Session, universe_id: int) -> str:
    """Sync executor for archetype tool calls (called inside the Gemini tool loop)."""
    import json as _json
    from services import archetype_service

    if name == "get_episode_archetypes":
        result = archetype_service.get_archetypes_for_universe(db, universe_id)
        active = [a for a in result["all"] if a["is_active"]]
        inactive = [a for a in result["all"] if not a["is_active"]]
        return _json.dumps({
            "stage": result["stage"],
            "conflict_level": result["conflict_level"],
            "episode_count": result["episode_count"],
            "active_archetypes": [
                {
                    "key":          a["key"],
                    "emoji":        a["emoji"],
                    "label":        a["label"],
                    "primal_need":  a["primal_need"],
                    "soul":         a["soul"],
                }
                for a in active
            ],
            "inactive_count": len(inactive),
            "note": "Gọi get_archetype_details(key) để xem đầy đủ content_instructions cho archetype bạn chọn.",
        }, ensure_ascii=False)

    elif name == "get_archetype_details":
        key = args.get("key", "")
        arch = archetype_service.PRIMAL_ARCHETYPES.get(key)
        if not arch:
            return _json.dumps({"error": f"Unknown archetype key: '{key}'. Valid keys: {list(archetype_service.PRIMAL_ARCHETYPES.keys())}"})
        return _json.dumps({
            "key":                  key,
            "emoji":                arch["emoji"],
            "label":                arch["label"],
            "biblical":             arch["biblical"],
            "modern":               arch["modern"],
            "soul":                 arch["soul"],
            "primal_need":          arch["primal_need"],
            "content_instructions": arch["content_instructions"],
            "engagement":           arch["engagement"],
        }, ensure_ascii=False)

    return _json.dumps({"error": f"Unknown tool: '{name}'"})


async def _run_archetype_tool_phase(
    db: Session,
    universe_id: int,
    episode_num: int,
    stage: str,
    system_prompt: str,
) -> str:
    """
    Pre-flight phase: Agent actively SELECTS its archetypes via Gemini function calling.

    Returns the Agent's archetype commitment text — injected into the user_message
    before main episode generation so the full generation reflects the declared intent.

    The Agent calls:
      1. get_episode_archetypes()   — to see what's available
      2. get_archetype_details(key) — to get instructions for chosen archetype(s)
      3. Returns text: "I will use [X] because..."
    """
    import asyncio

    client = get_gemini_client()
    model  = get_effective_model()

    selection_prompt = (
        f"Bạn chuẩn bị sáng tác Tập {episode_num}. Giai đoạn: {stage}.\n\n"
        "NHIỆM VỤ:\n"
        "1. Gọi get_episode_archetypes() → xem danh sách archetype đang kích hoạt\n"
        "2. Gọi get_archetype_details(key) → lấy content_instructions cho archetype bạn muốn dùng\n"
        "3. Cam kết: nêu rõ tên archetype, bản năng nguyên thủy bạn sẽ kích hoạt,\n"
        "   và CỤ THỂ bạn sẽ tích hợp nó vào kịch bản như thế nào (1-2 câu mỗi archetype).\n\n"
        "Không cần viết kịch bản — chỉ cần cam kết archetype strategy."
    )

    contents = [_gtypes.Content(role="user", parts=[_gtypes.Part(text=selection_prompt)])]

    config_with_tools = _gtypes.GenerateContentConfig(
        temperature=0.3,
        system_instruction=system_prompt,
        tools=[_ARCHETYPE_TOOL],
        tool_config=_gtypes.ToolConfig(
            function_calling_config=_gtypes.FunctionCallingConfig(mode="AUTO")
        ),
    )

    # Agentic loop — up to 3 rounds (select → details → commit)
    for _round in range(3):
        try:
            # Use run_in_executor to avoid blocking the event loop with sync SDK call
            loop = asyncio.get_event_loop()
            response = await loop.run_in_executor(
                None,
                lambda: client.models.generate_content(
                    model=model, contents=contents, config=config_with_tools
                ),
            )
        except Exception as exc:
            logger.warning(f"[Archetype Tool Phase] Round {_round} failed: {exc}")
            return ""

        model_parts = response.candidates[0].content.parts
        has_fn_call = any(getattr(p, "function_call", None) for p in model_parts)

        if not has_fn_call:
            # Agent committed — extract text
            commitment = "".join(
                p.text for p in model_parts if getattr(p, "text", None)
            ).strip()
            if commitment:
                logger.info(f"[Archetype Tool Phase] Commitment: {commitment[:200]}...")
            return commitment

        contents.append(_gtypes.Content(role="model", parts=model_parts))

        fn_response_parts = []
        for part in model_parts:
            fc = getattr(part, "function_call", None)
            if not fc:
                continue
            try:
                result = _execute_archetype_tool(fc.name, dict(fc.args), db, universe_id)
            except Exception as exc:
                result = f'{{"error": "{exc}"}}'
            fn_response_parts.append(_gtypes.Part(
                function_response=_gtypes.FunctionResponse(
                    name=fc.name, response={"result": result}
                )
            ))

        contents.append(_gtypes.Content(role="user", parts=fn_response_parts))

    return ""  # fallback if no commitment produced


# ──────────────────────────────────────────────
# EMOTION TOOL PHASE — Gemini FunctionDeclarations
# Agent actively DESIGNS the emotion journey before generating the episode.
# Tools: get_stage_emotion_map() → get_emotion_details(key) → get_video_timeline()
# Returns an explicit "emotion commitment" injected into user_message.
# ──────────────────────────────────────────────

_EMOTION_TOOL = _gtypes.Tool(function_declarations=[

    _gtypes.FunctionDeclaration(
        name="get_stage_emotion_map",
        description=(
            "Lấy bản đồ cảm xúc cho giai đoạn Dòng Thời Gian hiện tại: "
            "danh sách cảm xúc chủ đạo, cảm xúc cần tránh, và ghi chú triết lý. "
            "Gọi tool này đầu tiên để xem cảm xúc nào phù hợp với arc hiện tại."
        ),
        parameters=_gtypes.Schema(type=_gtypes.Type.OBJECT, properties={}),
    ),

    _gtypes.FunctionDeclaration(
        name="get_emotion_details",
        description=(
            "Lấy chi tiết đầy đủ của một cảm xúc: trigger (hình ảnh/âm thanh/lời thoại), "
            "hành vi khán giả (xem tiếp/share/comment/subscribe), tầng não được kích hoạt. "
            "Gọi tool này cho từng cảm xúc chủ đạo bạn muốn dùng trong kịch bản."
        ),
        parameters=_gtypes.Schema(
            type=_gtypes.Type.OBJECT,
            properties={
                "key": _gtypes.Schema(
                    type=_gtypes.Type.STRING,
                    description=(
                        "Key của cảm xúc. Một trong: to_mo, hoi_hop, lo_lang, tuc_gian, "
                        "ngac_nhien, xuc_dong, tu_hao, phan_no, thuoc_ve, truyen_cam_hung, "
                        "hoai_niem, hy_vong"
                    ),
                ),
            },
            required=["key"],
        ),
    ),

    _gtypes.FunctionDeclaration(
        name="get_video_timeline",
        description=(
            "Lấy bản đồ cảm xúc theo từng giây (0-3s / 3-10s / 10-30s / 30-45s / 45-60s): "
            "mục tiêu, cảm xúc target, và kỹ thuật thực thi cho từng phân đoạn. "
            "Gọi tool này để lập kế hoạch phân bổ cảm xúc theo timeline."
        ),
        parameters=_gtypes.Schema(type=_gtypes.Type.OBJECT, properties={}),
    ),
])


def _execute_emotion_tool(name: str, args: dict, db: Session, universe_id: int) -> str:
    """Sync executor for emotion tool calls (called inside the Gemini tool loop)."""
    import json as _json
    from services import emotion_service
    from models.universe import MacroArc

    macro = db.query(MacroArc).filter(MacroArc.universe_id == universe_id).first()
    stage = macro.current_stage.value if macro else "khai_sinh"

    if name == "get_stage_emotion_map":
        stage_data = emotion_service.STAGE_EMOTIONS.get(stage, emotion_service.STAGE_EMOTIONS["khai_sinh"])
        dominant_details = []
        for key in stage_data["dominant"]:
            em = emotion_service.CORE_EMOTIONS.get(key)
            if em:
                dominant_details.append({
                    "key":           key,
                    "emoji":         em["emoji"],
                    "label":         em["label"],
                    "viewer_thought": em["viewer_thought"],
                    "behavior":      em["behavior_label"],
                })
        avoid_details = [
            {"key": k, "label": emotion_service.CORE_EMOTIONS[k]["label"]}
            for k in stage_data["avoid"] if k in emotion_service.CORE_EMOTIONS
        ]
        return _json.dumps({
            "stage":             stage,
            "dominant_emotions": dominant_details,
            "secondary_emotions": stage_data.get("secondary", []),
            "avoid_emotions":    avoid_details,
            "stage_note":        stage_data["note"],
            "biblical_parallel": stage_data["biblical_parallel"],
            "note": "Gọi get_emotion_details(key) để xem trigger + kỹ thuật kích hoạt từng cảm xúc.",
        }, ensure_ascii=False)

    elif name == "get_emotion_details":
        key = args.get("key", "")
        em = emotion_service.CORE_EMOTIONS.get(key)
        if not em:
            return _json.dumps({
                "error": f"Unknown emotion key: '{key}'.",
                "valid_keys": list(emotion_service.CORE_EMOTIONS.keys()),
            })
        return _json.dumps({
            "key":            key,
            "emoji":          em["emoji"],
            "label":          em["label"],
            "group":          em["group_label"],
            "viewer_thought": em["viewer_thought"],
            "behavior":       em["behavior_label"],
            "trigger":        em["trigger"],
            "brain_layer":    em["brain_layer"],
            "primal_note": (
                "Tầng BÒ SÁT (0-3s): phản xạ sinh tồn — không cần suy nghĩ" if em["brain_layer"] == "reptile"
                else "Tầng ĐỘNG VẬT CÓ VÚ (3-45s): cảm xúc xã hội — thuộc về / sợ hãi" if em["brain_layer"] == "mammal"
                else "Tầng CON NGƯỜI (45-60s): lý trí — quyết định hành động (subscribe/share)"
            ),
        }, ensure_ascii=False)

    elif name == "get_video_timeline":
        return _json.dumps({
            "timeline": [
                {
                    "window":          t["window"],
                    "label":           t["label"],
                    "goal":            t["goal"],
                    "viewer_thought":  t["viewer_thought"],
                    "target_emotions": t["target_emotions"],
                    "brain_layer":     t["brain_label"],
                    "technique":       t["technique"],
                }
                for t in emotion_service.VIDEO_TIMELINE
            ],
            "instruction": (
                "Phân bổ cảm xúc chủ đạo vào đúng phân đoạn. "
                "Mỗi scene JSON cần có emotion_target (cảm xúc mục tiêu) và emotion_trigger (kỹ thuật kích hoạt)."
            ),
        }, ensure_ascii=False)

    return _json.dumps({"error": f"Unknown tool: '{name}'"})


async def _run_emotion_tool_phase(
    db: Session,
    universe_id: int,
    episode_num: int,
    stage: str,
    system_prompt: str,
) -> str:
    """
    Pre-flight phase: Agent actively DESIGNS the emotion journey via FunctionDeclaration.

    The Agent calls:
      1. get_stage_emotion_map()       — dominant emotions for this arc stage
      2. get_emotion_details(key)      — trigger + behavior for each chosen emotion
      3. get_video_timeline()          — which emotion goes in which time window
      4. Commits: "At 0-3s I will trigger [X] with [specific technique]..."

    Returns the Agent's emotion design plan — injected into user_message before
    main generation so each scene is built around a concrete emotional intent.
    Falls back silently (empty string) on any error.
    """
    import asyncio

    client = get_gemini_client()
    model  = get_effective_model()

    selection_prompt = (
        f"Bạn chuẩn bị thiết kế hành trình cảm xúc cho Tập {episode_num}. Giai đoạn: {stage}.\n\n"
        "NHIỆM VỤ:\n"
        "1. Gọi get_stage_emotion_map() → xem cảm xúc nào phù hợp với giai đoạn này\n"
        "2. Gọi get_emotion_details(key) → lấy trigger + kỹ thuật cho 1-2 cảm xúc chủ đạo\n"
        "3. Gọi get_video_timeline() → lập kế hoạch phân bổ theo từng giây\n"
        "4. Cam kết: mô tả CỤ THỂ cảm xúc ở từng phân đoạn thời gian:\n"
        "   - GIÂY 0-3: [cảm xúc gì] kích hoạt bằng [hình ảnh/âm thanh/lời thoại cụ thể]\n"
        "   - GIÂY 3-10: [cảm xúc gì] kích hoạt bằng [...]\n"
        "   - GIÂY 10-30: [cảm xúc gì] kích hoạt bằng [...]\n"
        "   - GIÂY 30-45: [cảm xúc gì] kích hoạt bằng [...]\n"
        "   - GIÂY 45-60: [cảm xúc gì] kích hoạt bằng [...]\n\n"
        "Không cần viết kịch bản — chỉ cần cam kết emotion design plan."
    )

    contents = [_gtypes.Content(role="user", parts=[_gtypes.Part(text=selection_prompt)])]

    config_with_tools = _gtypes.GenerateContentConfig(
        temperature=0.3,
        system_instruction=system_prompt,
        tools=[_EMOTION_TOOL],
        tool_config=_gtypes.ToolConfig(
            function_calling_config=_gtypes.FunctionCallingConfig(mode="AUTO")
        ),
    )

    # Agentic loop — up to 4 rounds (map → detail x2 → timeline → commit)
    for _round in range(4):
        try:
            loop = asyncio.get_event_loop()
            response = await loop.run_in_executor(
                None,
                lambda: client.models.generate_content(
                    model=model, contents=contents, config=config_with_tools
                ),
            )
        except Exception as exc:
            logger.warning(f"[Emotion Tool Phase] Round {_round} failed: {exc}")
            return ""

        model_parts = response.candidates[0].content.parts
        has_fn_call = any(getattr(p, "function_call", None) for p in model_parts)

        if not has_fn_call:
            commitment = "".join(
                p.text for p in model_parts if getattr(p, "text", None)
            ).strip()
            if commitment:
                logger.info(f"[Emotion Tool Phase] Commitment: {commitment[:200]}...")
            return commitment

        contents.append(_gtypes.Content(role="model", parts=model_parts))

        fn_response_parts = []
        for part in model_parts:
            fc = getattr(part, "function_call", None)
            if not fc:
                continue
            try:
                result = _execute_emotion_tool(fc.name, dict(fc.args), db, universe_id)
            except Exception as exc:
                result = f'{{"error": "{exc}"}}'
            fn_response_parts.append(_gtypes.Part(
                function_response=_gtypes.FunctionResponse(
                    name=fc.name, response={"result": result}
                )
            ))

        contents.append(_gtypes.Content(role="user", parts=fn_response_parts))

    return ""


# ──────────────────────────────────────────────
# MODULE 17 — REAL WORLD EVENTS TOOL PHASE
# Agent queries active events + upcoming recurring for this universe,
# then commits: "I will weave [event atmosphere] into this episode by..."
# ──────────────────────────────────────────────

_REAL_WORLD_TOOL = _gtypes.Tool(function_declarations=[

    _gtypes.FunctionDeclaration(
        name="get_active_events_for_universe",
        description=(
            "Lấy danh sách sự kiện thực tế đang hoạt động phù hợp với Universe này. "
            "Bao gồm: trend mạng xã hội, sự kiện định kỳ sắp đến, sự kiện xã hội đã được phê duyệt. "
            "Gọi tool này đầu tiên để xem thế giới đang xảy ra gì có thể lồng vào kịch bản."
        ),
        parameters=_gtypes.Schema(type=_gtypes.Type.OBJECT, properties={}),
    ),

    _gtypes.FunctionDeclaration(
        name="get_upcoming_recurring_events",
        description=(
            "Lấy danh sách sự kiện định kỳ sắp diễn ra (60 ngày tới): Tết, Giáng sinh, Halloween, v.v. "
            "Kèm theo cảm xúc xã hội, giai đoạn arc phù hợp, và content angle gợi ý. "
            "Gọi tool này để biết có sự kiện lớn nào cần chuẩn bị kịch bản đặc biệt không."
        ),
        parameters=_gtypes.Schema(type=_gtypes.Type.OBJECT, properties={}),
    ),

    _gtypes.FunctionDeclaration(
        name="get_event_integration_guide",
        description=(
            "Lấy hướng dẫn tích hợp sự kiện vào kịch bản: triết lý lồng ghép tự nhiên, "
            "các lỗi cần tránh, ví dụ cụ thể (thiên tai miền Trung → nhân vật đối mặt lũ lụt trong Vũ trụ). "
            "Gọi tool này để biết cách lồng sự kiện mà khán giả không biết mày đang 'ăn theo trend'."
        ),
        parameters=_gtypes.Schema(type=_gtypes.Type.OBJECT, properties={}),
    ),
])


def _execute_real_world_tool(name: str, args: dict, db: Session, universe_id: int) -> str:
    """Sync executor for real world event tool calls."""
    import json as _json
    from services import realworld_event_service as _ev_svc
    from models.universe import MacroArc

    macro = db.query(MacroArc).filter(MacroArc.universe_id == universe_id).first()
    stage = macro.current_stage.value if macro else "khai_sinh"

    if name == "get_active_events_for_universe":
        active = _ev_svc.get_active_events(db, universe_id=universe_id)
        if not active:
            return _json.dumps({
                "events": [],
                "note": "Không có sự kiện nào đang hoạt động phù hợp với Universe này. Tập này không cần tích hợp sự kiện thực tế.",
            }, ensure_ascii=False)
        return _json.dumps({
            "events": [
                {
                    "title":           e["title"],
                    "type":            e["event_type"],
                    "response_level":  e["response_level"],
                    "social_emotion":  e["social_emotion"],
                    "time_window_h":   e["time_window_hours"],
                    "suggested_angle": (
                        e["universe_matches"][0]["suggested_angle"]
                        if e["universe_matches"] else ""
                    ),
                }
                for e in active[:5]
            ],
            "instruction": (
                "Chọn 0-1 sự kiện phù hợp nhất. "
                "Lồng KHÔNG KHÍ / CẢM XÚC xã hội vào kịch bản — KHÔNG đề cập tên sự kiện thẳng. "
                "Nếu không có sự kiện nào lồng được tự nhiên → bỏ qua hoàn toàn."
            ),
        }, ensure_ascii=False)

    elif name == "get_upcoming_recurring_events":
        upcoming = _ev_svc.get_upcoming_recurring(days_ahead=60)
        soon = [u for u in upcoming if u["status"] in ("now", "soon")]
        return _json.dumps({
            "upcoming": [
                {
                    "name":           u["name"],
                    "days_until":     u["days_until"],
                    "status":         u["status"],
                    "social_emotion": u["social_emotion"],
                    "arc_stage_fit":  u["arc_stage_fit"],
                    "content_angles": u["content_angles"][:2],
                }
                for u in soon[:4]
            ],
            "note": (
                "Nếu Universe đang ở giai đoạn khớp với arc_stage_fit → lên kế hoạch kịch bản đặc biệt."
                if soon else
                "Không có sự kiện lớn sắp đến trong 60 ngày. Tập này chạy kịch bản bình thường."
            ),
        }, ensure_ascii=False)

    elif name == "get_event_integration_guide":
        return _json.dumps({
            "philosophy": (
                "NOVIVO không chạy theo trend — NOVIVO lồng trend vào Vũ trụ đang có sẵn. "
                "Khán giả không biết mày đang ăn theo trend. "
                "Họ chỉ thấy Vũ trụ họ yêu thích đang phản chiếu cuộc sống của họ."
            ),
            "integration_rules": [
                "KHÔNG đề cập tên sự kiện thẳng trong kịch bản (không nói 'mùa lũ', 'trend TikTok')",
                "CHỈ lồng CẢM XÚC XÃ HỘI (lo lắng, đoàn kết, hồi hộp) vào cảm xúc nhân vật",
                "Sự kiện phải PHÙ HỢP TỰ NHIÊN với arc — không gượng ép",
                "Nếu không lồng được tự nhiên → BỎ QUA hoàn toàn",
                "Level 3 (rủi ro cao) → TUYỆT ĐỐI không đề cập",
            ],
            "example": {
                "real_world": "Thiên tai lũ lụt miền Trung — cảm xúc xã hội: lo lắng / đồng cảm / đoàn kết",
                "wrong_approach": "Nhân vật nói về lũ lụt ngoài đời thực",
                "correct_approach": "Nhân vật trong Universe đối mặt thử thách tương tự trong thế giới của họ → khán giả cảm thấy được đồng cảm mà không biết tại sao",
            },
            "commit_format": (
                "Sau khi quyết định, hãy cam kết: "
                "'Tôi sẽ lồng [cảm xúc xã hội X] vào [khoảnh khắc cụ thể trong kịch bản] "
                "thông qua [hành động/lời thoại/hình ảnh cụ thể của nhân vật], "
                "không đề cập tên sự kiện thực tế.'"
            ),
        }, ensure_ascii=False)

    return _json.dumps({"error": f"Unknown tool: '{name}'"})


async def _run_real_world_tool_phase(
    db: Session,
    universe_id: int,
    episode_num: int,
    stage: str,
    system_prompt: str,
) -> str:
    """
    Pre-flight phase: Agent queries real world events and commits to integration strategy.

    The Agent calls:
      1. get_active_events_for_universe()  — what's happening in the world right now
      2. get_upcoming_recurring_events()   — what big events are coming up
      3. get_event_integration_guide()     — how to weave naturally (not copy)
      4. Commits: "I will weave [emotion X] from [event Y] into [moment Z] via [specific technique]"

    Returns the Agent's event integration plan — injected into user_message.
    Falls back silently (empty string) on any error.
    """
    import asyncio

    client = get_gemini_client()
    model  = get_effective_model()

    selection_prompt = (
        f"Bạn chuẩn bị soạn Tập {episode_num}. Giai đoạn: {stage}.\n\n"
        "NHIỆM VỤ — Kết nối Vũ trụ với thế giới bên ngoài:\n"
        "1. Gọi get_active_events_for_universe() → xem sự kiện thực tế nào đang phù hợp\n"
        "2. Gọi get_upcoming_recurring_events() → kiểm tra có sự kiện lớn sắp đến không\n"
        "3. Gọi get_event_integration_guide() → đọc nguyên tắc lồng ghép tự nhiên\n"
        "4. Cam kết CỤ THỂ: nếu có sự kiện phù hợp, mô tả bạn sẽ lồng CẢM XÚC XÃ HỘI đó\n"
        "   vào khoảnh khắc nào trong kịch bản, qua hành động/lời thoại gì của nhân vật.\n"
        "   Nếu không có sự kiện phù hợp → cam kết 'Không tích hợp sự kiện tập này.'\n\n"
        "Nguyên tắc tối thượng: Khán giả không biết mày đang ăn theo trend.\n"
        "Họ chỉ thấy Vũ trụ họ yêu thích đang phản chiếu cuộc sống của họ."
    )

    contents = [_gtypes.Content(role="user", parts=[_gtypes.Part(text=selection_prompt)])]

    config_with_tools = _gtypes.GenerateContentConfig(
        temperature=0.3,
        system_instruction=system_prompt,
        tools=[_REAL_WORLD_TOOL],
        tool_config=_gtypes.ToolConfig(
            function_calling_config=_gtypes.FunctionCallingConfig(mode="AUTO")
        ),
    )

    # Agentic loop — up to 4 rounds (active → upcoming → guide → commit)
    for _round in range(4):
        try:
            loop = asyncio.get_event_loop()
            response = await loop.run_in_executor(
                None,
                lambda: client.models.generate_content(
                    model=model, contents=contents, config=config_with_tools
                ),
            )
        except Exception as exc:
            logger.warning(f"[Real World Tool Phase] Round {_round} failed: {exc}")
            return ""

        model_parts = response.candidates[0].content.parts
        has_fn_call = any(getattr(p, "function_call", None) for p in model_parts)

        if not has_fn_call:
            commitment = "".join(
                p.text for p in model_parts if getattr(p, "text", None)
            ).strip()
            if commitment:
                logger.info(f"[Real World Tool Phase] Commitment: {commitment[:200]}...")
            return commitment

        contents.append(_gtypes.Content(role="model", parts=model_parts))

        fn_response_parts = []
        for part in model_parts:
            fc = getattr(part, "function_call", None)
            if not fc:
                continue
            try:
                result = _execute_real_world_tool(fc.name, dict(fc.args), db, universe_id)
            except Exception as exc:
                result = f'{{"error": "{exc}"}}'
            fn_response_parts.append(_gtypes.Part(
                function_response=_gtypes.FunctionResponse(
                    name=fc.name, response={"result": result}
                )
            ))

        contents.append(_gtypes.Content(role="user", parts=fn_response_parts))

    return ""


# ──────────────────────────────────────────────
# MODULE 18 — AUDIENCE DEMOGRAPHICS TOOL PHASE
# Agent queries 4-tier audience profile, then commits:
# "Tôi biết nhóm này là ai — hook sẽ chạm đúng nỗi sợ X,
#  từ ngữ dùng reference Y, kỹ xảo điều chỉnh theo Z"
# ──────────────────────────────────────────────

_AUDIENCE_TOOL = _gtypes.Tool(function_declarations=[

    _gtypes.FunctionDeclaration(
        name="get_audience_profile",
        description=(
            "Lấy 4 tầng nhân khẩu học của khán giả Universe này: "
            "Tầng 1 (ai họ là), Tầng 2 (họ nghĩ gì — nỗi sợ / khao khát), "
            "Tầng 3 (họ làm gì — giờ xem / share khi nào), Tầng 4 (họ thuộc về đâu — subculture / reference). "
            "Gọi tool này đầu tiên để biết viết kịch bản cho ai."
        ),
        parameters=_gtypes.Schema(type=_gtypes.Type.OBJECT, properties={}),
    ),

    _gtypes.FunctionDeclaration(
        name="get_cross_module_guide",
        description=(
            "Lấy hướng dẫn cụ thể: nhân khẩu học này ảnh hưởng thế nào đến "
            "thiết kế cảm xúc, kỹ xảo, platform, và event relevance. "
            "Bao gồm red flags (điều cần tránh) và writing rules cụ thể. "
            "Gọi tool này sau get_audience_profile để biết phải điều chỉnh gì."
        ),
        parameters=_gtypes.Schema(type=_gtypes.Type.OBJECT, properties={}),
    ),
])


def _execute_audience_tool(name: str, args: dict, db: Session, universe_id: int) -> str:
    """Sync executor for audience demographics tool calls."""
    import json as _json
    from services import audience_service as _aud_svc

    if name == "get_audience_profile":
        profile_data = _aud_svc.get_full_profile_for_tool(db, universe_id)
        if profile_data.get("status") == "no_profile":
            return _json.dumps(profile_data, ensure_ascii=False)
        return _json.dumps({
            **profile_data,
            "instruction": (
                "Dựa vào profile này, hãy xác định: "
                "1) Hook nào chạm đúng NỖI SỢ lớn nhất của nhóm? "
                "2) Resolution nào thỏa mãn KHAO KHÁT sâu nhất? "
                "3) REFERENCE văn hóa nào tạo cảm giác 'channel này hiểu tao'? "
                "Sau đó gọi get_cross_module_guide() để biết cần điều chỉnh gì về kỹ xảo / platform."
            ),
        }, ensure_ascii=False)

    elif name == "get_cross_module_guide":
        guide = _aud_svc.get_cross_module_guide(db, universe_id)
        return _json.dumps({
            **guide,
            "commit_format": (
                "Sau khi đọc xong, hãy cam kết cụ thể: "
                "'Tôi biết khán giả là [mô tả ngắn]. "
                "Hook sẽ chạm vào [nỗi sợ cụ thể] bằng [kỹ thuật cụ thể]. "
                "Từ ngữ/reference sẽ thuộc subculture [X]. "
                "Kỹ xảo sẽ điều chỉnh theo [young/adult]. "
                "Cảm xúc chủ đạo phù hợp với nhóm này là [X].'"
            ),
        }, ensure_ascii=False)

    return _json.dumps({"error": f"Unknown tool: '{name}'"})


async def _run_audience_tool_phase(
    db: Session,
    universe_id: int,
    episode_num: int,
    stage: str,
    system_prompt: str,
) -> str:
    """
    Pre-flight phase: Agent reads 4-tier audience profile and commits to demographic-aware writing.

    The Agent calls:
      1. get_audience_profile()    — who they are, what they fear, what they want, their subculture
      2. get_cross_module_guide()  — how to adjust emotion/technique/platform for this group
      3. Commits: "Tôi biết đây là [nhóm X]. Hook sẽ chạm vào [nỗi sợ Y].
                   Từ ngữ dùng reference Z. Kỹ xảo điều chỉnh theo..."

    Returns the Agent's demographic commitment — injected into user_message.
    Falls back silently (empty string) if no profile exists or on error.
    """
    import asyncio

    # Quick pre-check: skip if no meaningful profile
    from services import audience_service as _aud_svc
    profile = _aud_svc.get_profile(db, universe_id)
    if not profile or ((profile.confidence_score or 0) < 5 and not profile.founder_summary):
        return ""  # No profile → don't waste a tool phase

    client = get_gemini_client()
    model  = get_effective_model()

    selection_prompt = (
        f"Bạn chuẩn bị viết Tập {episode_num}. Giai đoạn: {stage}.\n\n"
        "NHIỆM VỤ — Biết chính xác bạn đang viết cho AI:\n"
        "1. Gọi get_audience_profile() → đọc 4 tầng nhân khẩu học\n"
        "2. Gọi get_cross_module_guide() → biết phải điều chỉnh gì\n"
        "3. Cam kết CỤ THỂ:\n"
        "   - Khán giả của Universe này là: [mô tả ngắn]\n"
        "   - Hook 3 giây đầu sẽ chạm vào: [nỗi sợ/khao khát cụ thể]\n"
        "   - Reference/từ ngữ subculture sẽ dùng: [1 ví dụ cụ thể]\n"
        "   - Kỹ xảo sẽ điều chỉnh theo age group: [fast cut / slow burn]\n"
        "   - Cảm xúc nào phù hợp nhất với nhóm này: [cụ thể]\n\n"
        "Nếu không có dữ liệu → cam kết 'Chưa có profile nhân khẩu học — viết phổ quát.'"
    )

    contents = [_gtypes.Content(role="user", parts=[_gtypes.Part(text=selection_prompt)])]

    config_with_tools = _gtypes.GenerateContentConfig(
        temperature=0.3,
        system_instruction=system_prompt,
        tools=[_AUDIENCE_TOOL],
        tool_config=_gtypes.ToolConfig(
            function_calling_config=_gtypes.FunctionCallingConfig(mode="AUTO")
        ),
    )

    # Agentic loop — up to 3 rounds (profile → guide → commit)
    for _round in range(3):
        try:
            loop = asyncio.get_event_loop()
            response = await loop.run_in_executor(
                None,
                lambda: client.models.generate_content(
                    model=model, contents=contents, config=config_with_tools
                ),
            )
        except Exception as exc:
            logger.warning(f"[Audience Tool Phase] Round {_round} failed: {exc}")
            return ""

        model_parts = response.candidates[0].content.parts
        has_fn_call = any(getattr(p, "function_call", None) for p in model_parts)

        if not has_fn_call:
            commitment = "".join(
                p.text for p in model_parts if getattr(p, "text", None)
            ).strip()
            if commitment:
                logger.info(f"[Audience Tool Phase] Commitment: {commitment[:200]}...")
            return commitment

        contents.append(_gtypes.Content(role="model", parts=model_parts))

        fn_response_parts = []
        for part in model_parts:
            fc = getattr(part, "function_call", None)
            if not fc:
                continue
            try:
                result = _execute_audience_tool(fc.name, dict(fc.args), db, universe_id)
            except Exception as exc:
                result = f'{{"error": "{exc}"}}'
            fn_response_parts.append(_gtypes.Part(
                function_response=_gtypes.FunctionResponse(
                    name=fc.name, response={"result": result}
                )
            ))

        contents.append(_gtypes.Content(role="user", parts=fn_response_parts))

    return ""


# ──────────────────────────────────────────────
# MODULE 19 — POWER MAP TOOL PHASE
# Agent queries power structure, class system, conflict dynamics,
# and philosophy reflection — then commits:
# "Tôi biết cấu trúc quyền lực Vũ trụ này:
#  xung đột [type] đang ở trạng thái [X].
#  Triết lý '[belief]' sẽ xuất hiện tại cảnh [Y]
#  thông qua hành động [Z] — không giảng đạo."
# ──────────────────────────────────────────────

_POWER_MAP_TOOL = _gtypes.Tool(function_declarations=[

    _gtypes.FunctionDeclaration(
        name="get_power_structure",
        description=(
            "Lấy cấu trúc quyền lực và xung đột của Universe: "
            "4 tầng quyền lực (tuyệt đối / gián tiếp / thực thi / đại chúng), "
            "hệ thống giai cấp (số tầng, khả năng di chuyển, ký hiệu giai cấp), "
            "xung đột hiện tại (loại, phe A, phe B, cân bằng quyền lực, stakes), "
            "và luật quyền lực của Universe. "
            "Gọi tool này đầu tiên để biết Vũ trụ đang ở trạng thái chính trị nào."
        ),
        parameters=_gtypes.Schema(type=_gtypes.Type.OBJECT, properties={}),
    ),

    _gtypes.FunctionDeclaration(
        name="get_philosophy_reflection",
        description=(
            "Lấy triết lý của Founder và cách triết lý đó phải được phản chiếu vào kịch bản. "
            "Bao gồm: beliefs (niềm tin), universe_expression (cách thể hiện trong Vũ trụ), "
            "content_angle (góc độ cụ thể để đưa vào tập phim), writing rules, và red flags. "
            "Gọi sau get_power_structure() để biết phải thể hiện triết lý như thế nào."
        ),
        parameters=_gtypes.Schema(type=_gtypes.Type.OBJECT, properties={}),
    ),
])


def _execute_power_map_tool(name: str, args: dict, db: Session, universe_id: int) -> str:
    """Sync executor for power map tool calls."""
    import json as _json
    from services import power_map_service as _pm_svc

    if name == "get_power_structure":
        data = _pm_svc.get_full_map_for_tool(db, universe_id)
        if data.get("status") == "no_map":
            return _json.dumps(data, ensure_ascii=False)
        return _json.dumps({
            **data,
            "instruction": (
                "Đọc cấu trúc quyền lực này. Xác định: "
                "1) Loại xung đột hiện tại là gì và đang ở giai đoạn nào? "
                "2) Ai là kẻ đang lên / đang xuống trong tập này? "
                "3) Giai cấp nào bị ảnh hưởng nhiều nhất bởi xung đột? "
                "Sau đó gọi get_philosophy_reflection() để biết triết lý Founder cần phản chiếu."
            ),
        }, ensure_ascii=False)

    elif name == "get_philosophy_reflection":
        guide = _pm_svc.get_philosophy_guide(db, universe_id)
        return _json.dumps(guide, ensure_ascii=False)

    return _json.dumps({"error": f"Unknown tool: '{name}'"})


async def _run_power_map_tool_phase(
    db: Session,
    universe_id: int,
    episode_num: int,
    stage: str,
    system_prompt: str,
) -> str:
    """
    Pre-flight phase: Agent reads power structure + philosophy, commits to specific
    political/power expressions in the episode script.

    Returns the Agent's power commitment — injected into user_message.
    Falls back silently (empty string) if no map exists or on error.
    """
    import asyncio

    # Quick pre-check
    from services import power_map_service as _pm_svc
    pm = _pm_svc.get_map(db, universe_id)
    if not pm or (pm.confidence_score or 0) < 10:
        return ""

    client = get_gemini_client()
    model  = get_effective_model()

    selection_prompt = (
        f"Bạn chuẩn bị viết Tập {episode_num}. Giai đoạn: {stage}.\n\n"
        "NHIỆM VỤ — Hiểu cấu trúc quyền lực và cam kết thể hiện triết lý:\n"
        "1. Gọi get_power_structure() → đọc xung đột hiện tại, giai cấp, ai đang lên/xuống\n"
        "2. Gọi get_philosophy_reflection() → biết triết lý Founder cần phản chiếu\n"
        "3. Cam kết CỤ THỂ:\n"
        "   - Loại xung đột trong tập này: [vertical/horizontal/internal] — thể hiện qua: [cảnh cụ thể]\n"
        "   - Nhân vật nào đang leo lên/rơi xuống trong tập này: [tên/vai trò]\n"
        "   - Triết lý '[X]' sẽ xuất hiện tại: [khoảnh khắc cụ thể] qua [hành động/hậu quả]\n"
        "   - TUYỆT ĐỐI không giảng đạo — chỉ để hành động nhân vật nói lên tất cả\n\n"
        "Nếu không có Power Map → cam kết 'Dùng xung đột quyền lực phổ quát — kẻ yếu vs kẻ mạnh.'"
    )

    contents = [_gtypes.Content(role="user", parts=[_gtypes.Part(text=selection_prompt)])]

    config_with_tools = _gtypes.GenerateContentConfig(
        temperature=0.3,
        system_instruction=system_prompt,
        tools=[_POWER_MAP_TOOL],
        tool_config=_gtypes.ToolConfig(
            function_calling_config=_gtypes.FunctionCallingConfig(mode="AUTO")
        ),
    )

    # Agentic loop — up to 3 rounds (structure → philosophy → commit)
    for _round in range(3):
        try:
            loop = asyncio.get_event_loop()
            response = await loop.run_in_executor(
                None,
                lambda: client.models.generate_content(
                    model=model, contents=contents, config=config_with_tools
                ),
            )
        except Exception as exc:
            logger.warning(f"[Power Map Tool Phase] Round {_round} failed: {exc}")
            return ""

        model_parts = response.candidates[0].content.parts
        has_fn_call = any(getattr(p, "function_call", None) for p in model_parts)

        if not has_fn_call:
            commitment = "".join(
                p.text for p in model_parts if getattr(p, "text", None)
            ).strip()
            if commitment:
                logger.info(f"[Power Map Tool Phase] Commitment: {commitment[:200]}...")
            return commitment

        contents.append(_gtypes.Content(role="model", parts=model_parts))

        fn_response_parts = []
        for part in model_parts:
            fc = getattr(part, "function_call", None)
            if not fc:
                continue
            try:
                result = _execute_power_map_tool(fc.name, dict(fc.args), db, universe_id)
            except Exception as exc:
                result = f'{{"error": "{exc}"}}'
            fn_response_parts.append(_gtypes.Part(
                function_response=_gtypes.FunctionResponse(
                    name=fc.name, response={"result": result}
                )
            ))

        contents.append(_gtypes.Content(role="user", parts=fn_response_parts))

    return ""


# ══════════════════════════════════════════════════════════════════════════════
# MODULE 20 — EVOLUTION FRAMEWORK TOOL PHASE
# Agent reads social stage, character arcs, challenged laws, and active signals.
# Commits to specific evolution moves for THIS episode.
# ══════════════════════════════════════════════════════════════════════════════

_EVOLUTION_TOOL = _gtypes.Tool(function_declarations=[

    _gtypes.FunctionDeclaration(
        name="get_social_evolution",
        description=(
            "Lấy trạng thái tiến hóa xã hội của Universe: "
            "giai đoạn hiện tại (Khai Sinh / Trỗi Dậy / Cực Thịnh / Biến Cố / Phục Sinh), "
            "tiến độ trong giai đoạn (0-100%), các luật lệ đang bị thử thách, "
            "tín hiệu tiến hóa đang hoạt động, và strategy phù hợp với giai đoạn. "
            "Gọi tool này đầu tiên để biết Vũ trụ đang ở đâu trong hành trình tiến hóa."
        ),
        parameters=_gtypes.Schema(type=_gtypes.Type.OBJECT, properties={}),
    ),

    _gtypes.FunctionDeclaration(
        name="get_character_arcs",
        description=(
            "Lấy trạng thái tiến hóa của từng nhân vật: "
            "% tiến hóa so với trạng thái ban đầu, catalyst thay đổi, milestones đã qua, "
            "và trạng thái hiện tại. Giúp Agent quyết định nhân vật nào cần được đẩy thêm "
            "trong tập này để duy trì momentum tiến hóa. "
            "Gọi sau get_social_evolution() để biết context giai đoạn."
        ),
        parameters=_gtypes.Schema(type=_gtypes.Type.OBJECT, properties={}),
    ),
])


def _execute_evolution_tool(name: str, args: dict, db: Session, universe_id: int) -> str:
    """Sync executor for evolution tool calls."""
    import json as _json
    from services import evolution_map_service as _ev_map_svc

    if name == "get_social_evolution":
        data = _ev_map_svc.get_full_map_for_tool(db, universe_id)
        if data.get("status") == "no_map":
            return _json.dumps(data, ensure_ascii=False)
        return _json.dumps({
            **data,
            "instruction": (
                "Đọc trạng thái tiến hóa này. Xác định: "
                "1) Giai đoạn hiện tại yêu cầu dramatic technique gì? "
                "2) Luật lệ nào đang bị thử thách và có thể tạo conflict trong tập này? "
                "3) Tín hiệu tiến hóa nào đang được trigger — cần thay đổi gì? "
                "Sau đó gọi get_character_arcs() để biết nhân vật nào cần tiến hóa."
            ),
        }, ensure_ascii=False)

    elif name == "get_character_arcs":
        guide = _ev_map_svc.get_evolution_guide(db, universe_id)
        return _json.dumps(guide, ensure_ascii=False)

    return _json.dumps({"error": f"Unknown tool: '{name}'"})


async def _run_evolution_tool_phase(
    db: Session,
    universe_id: int,
    episode_num: int,
    stage: str,
    system_prompt: str,
) -> str:
    """
    Pre-flight phase: Agent reads evolution state (social stage + character arcs),
    commits to specific evolution moves in this episode.

    Returns the Agent's evolution commitment — injected into user_message.
    Falls back silently (empty string) if no map exists or on error.
    """
    import asyncio

    em = None
    try:
        from services import evolution_map_service as _ev_map_svc
        em = _ev_map_svc.get_map(db, universe_id)
    except Exception:
        pass

    if em is None or (em.confidence_score or 0) < 10:
        return ""

    client = _get_gemini_client()
    model_name = _get_effective_model()

    contents = [
        _gtypes.Content(role="user", parts=[_gtypes.Part(text=(
            f"Mày là Agent chuyên phụ trách CƠ CẤU TIẾN HÓA cho Vũ trụ này — Tập {episode_num}.\n\n"
            "NHIỆM VỤ:\n"
            "1. Gọi get_social_evolution() để biết Vũ trụ đang ở giai đoạn nào, luật nào đang bị thử thách.\n"
            "2. Gọi get_character_arcs() để biết nhân vật nào cần tiến hóa nhất.\n"
            "3. Cam kết CỤ THỂ:\n"
            "   - Tập này nhân vật NÀO thay đổi trạng thái thế nào\n"
            "   - Luật lệ NÀO được thử thách / củng cố / cải cách trong cảnh nào\n"
            "   - Giai đoạn hiện tại cần technique dramatic gì — áp dụng cụ thể ra sao\n"
            "   - Thứ GÌ được thêm mới / cải thiện / bỏ đi so với tập trước\n\n"
            "NGUYÊN TẮC BẤT BIẾN:\n"
            "  → Tiến hóa có KÝ ỨC: mọi thay đổi phải kế thừa từ quá khứ, không ngẫu nhiên\n"
            "  → 1% tốt hơn mỗi tập — nhỏ nhưng có chủ đích\n"
            "  → Nhân vật KHÔNG được đứng yên — dù thay đổi nhỏ cũng phải có\n"
            "  → Luật lệ tạo conflict: ai lợi dụng, ai bị thiệt, ai muốn cải cách?\n\n"
            "Xuất CAM KẾT TIẾN HÓA — ngắn gọn, cụ thể, không lan man."
        ))])
    ]

    loop = asyncio.get_event_loop()

    for _round in range(3):
        try:
            response = await loop.run_in_executor(
                None,
                lambda: client.models.generate_content(
                    model=model_name,
                    contents=contents,
                    config=_gtypes.GenerateContentConfig(
                        system_instruction=system_prompt,
                        tools=[_EVOLUTION_TOOL],
                        temperature=0.4,
                        max_output_tokens=1200,
                    ),
                ),
            )
        except Exception as exc:
            logger.warning(f"[EvoPhase] Round {_round} error: {exc}")
            return ""

        candidate = response.candidates[0] if response.candidates else None
        if not candidate:
            break

        model_parts = list(candidate.content.parts) if candidate.content else []
        has_fc = any(getattr(p, "function_call", None) for p in model_parts)

        if not has_fc:
            # Final commitment text
            texts = [p.text for p in model_parts if getattr(p, "text", None)]
            return "\n".join(texts).strip()

        contents.append(_gtypes.Content(role="model", parts=model_parts))

        fn_response_parts = []
        for part in model_parts:
            fc = getattr(part, "function_call", None)
            if not fc:
                continue
            try:
                result = _execute_evolution_tool(fc.name, dict(fc.args), db, universe_id)
            except Exception as exc:
                result = f'{{"error": "{exc}"}}'
            fn_response_parts.append(_gtypes.Part(
                function_response=_gtypes.FunctionResponse(
                    name=fc.name, response={"result": result}
                )
            ))

        contents.append(_gtypes.Content(role="user", parts=fn_response_parts))

    return ""


# ══════════════════════════════════════════════════════════════════════════════
# MODULE 13 — DRAMA & CONFLICT ENGINE TOOL PHASE
# Agent reads drama formula, pain points, controversy questions, and red lines.
# Commits to specific drama mechanics for THIS episode.
# ══════════════════════════════════════════════════════════════════════════════

_DRAMA_TOOL = _gtypes.Tool(function_declarations=[

    _gtypes.FunctionDeclaration(
        name="get_drama_config",
        description=(
            "Lấy cấu hình Drama & Conflict Engine của Universe: "
            "công thức drama 4 bước đã được thiết lập, các vấn đề nhức nhối active, "
            "câu hỏi controversy đang được gieo, và ranh giới đỏ cần tránh. "
            "Gọi tool này đầu tiên để biết drama framework của Universe này."
        ),
        parameters=_gtypes.Schema(type=_gtypes.Type.OBJECT, properties={}),
    ),

    _gtypes.FunctionDeclaration(
        name="get_drama_guide",
        description=(
            "Lấy hướng dẫn viết drama chi tiết cho Universe này: "
            "pain points đã được match với nhân khẩu học khán giả, "
            "4 loại câu hỏi controversy với template và examples, "
            "5 checks tự đánh giá trước khi sinh kịch bản. "
            "Gọi sau get_drama_config() để biết cách áp dụng cho Universe cụ thể này."
        ),
        parameters=_gtypes.Schema(type=_gtypes.Type.OBJECT, properties={}),
    ),
])


def _execute_drama_tool(name: str, args: dict, db: Session, universe_id: int) -> str:
    """Sync executor for drama tool calls."""
    import json as _json
    from services import drama_service as _drama_svc

    if name == "get_drama_config":
        data = _drama_svc.get_full_config_for_tool(db, universe_id)
        return _json.dumps({
            **data,
            "instruction": (
                "Đọc drama config này. Xác định:\n"
                "1) Drama formula 4 bước hiện tại — tập này đang ở bước nào?\n"
                "2) Pain point nào active nhất — có thể đưa vào xung đột tập này?\n"
                "3) Controversy question nào active — cần gieo vào tập này không?\n"
                "4) Ranh giới đỏ nào cần tránh — có vi phạm trong dự kiến kịch bản không?\n"
                "Sau đó gọi get_drama_guide() để biết cách apply cụ thể."
            ),
        }, ensure_ascii=False, default=str)

    elif name == "get_drama_guide":
        guide = _drama_svc.get_drama_guide(db, universe_id)
        return _json.dumps(guide, ensure_ascii=False, default=str)

    return _json.dumps({"error": f"Unknown drama tool: '{name}'"})


async def _run_drama_tool_phase(
    db: Session,
    universe_id: int,
    episode_num: int,
    stage: str,
    system_prompt: str,
) -> str:
    """
    Pre-flight phase: Agent reads drama config + guide, commits to specific
    drama mechanics for THIS episode (which formula step, which pain point,
    which controversy question to seed, which red lines to avoid).

    Returns the Agent's drama commitment — injected into user_message.
    Falls back silently (empty string) if no config exists or on error.
    """
    import asyncio

    # Quick pre-check: only run if config exists
    try:
        from services import drama_service as _drama_svc
        from models.drama import DramaConfig
        dm = db.query(DramaConfig).filter(DramaConfig.universe_id == universe_id).first()
        # Always run — even with default config, drama principles should be committed
    except Exception:
        return ""

    client = get_gemini_client()
    model  = get_effective_model()

    selection_prompt = (
        f"Mày là Agent phụ trách DRAMA & CONFLICT ENGINE cho Vũ trụ này — Tập {episode_num}. "
        f"Giai đoạn hiện tại: {stage}.\n\n"
        "NHIỆM VỤ:\n"
        "1. Gọi get_drama_config() → đọc công thức drama, pain points, controversy questions\n"
        "2. Gọi get_drama_guide() → biết cách apply cho Universe cụ thể này\n"
        "3. Cam kết CỤ THỂ:\n"
        "   - Tập này đang ở BƯỚC MẤY trong công thức drama 4 bước: "
        "[XÂY DỰNG / ĐE DỌA / KÉO DÀI / GIẢI QUYẾT KHÔNG HOÀN HẢO]\n"
        "   - Pain point NÀO sẽ được lồng vào xung đột — nhóm nhân khẩu nào sẽ cảm được\n"
        "   - Controversy question NÀO sẽ được gieo (nếu có) — gieo ở cảnh nào, cách nào\n"
        "   - Villain/kẻ phản diện có lý do gì chính đáng — không phải ác nhân thuần túy\n"
        "   - Kết thúc tập này MẤT ĐI cái gì vĩnh viễn — gieo mầm drama gì cho tập sau\n"
        "   - Xác nhận KHÔNG vi phạm 4 ranh giới đỏ: chính trị thật / cá nhân thật / "
        "nội dung cực nhạy / drama giả tạo lộ liễu\n\n"
        "NGUYÊN TẮC BẤT BIẾN:\n"
        "  → Cortisol = khán giả không thể nhìn đi chỗ khác — drama phải tạo ra điều này\n"
        "  → Cả 2 phe đều có lý — không có villain một chiều\n"
        "  → Không giải quyết quá nhanh — xung đột phải thở\n"
        "  → Giải quyết không hoàn hảo — phải mất đi cái gì đó\n\n"
        "Xuất CAM KẾT DRAMA — ngắn gọn, cụ thể, không lan man."
    )

    contents = [_gtypes.Content(role="user", parts=[_gtypes.Part(text=selection_prompt)])]

    config_with_tools = _gtypes.GenerateContentConfig(
        temperature=0.3,
        system_instruction=system_prompt,
        tools=[_DRAMA_TOOL],
        tool_config=_gtypes.ToolConfig(
            function_calling_config=_gtypes.FunctionCallingConfig(mode="AUTO")
        ),
    )

    for _round in range(3):
        try:
            loop = asyncio.get_event_loop()
            response = await loop.run_in_executor(
                None,
                lambda: client.models.generate_content(
                    model=model, contents=contents, config=config_with_tools
                ),
            )
        except Exception as exc:
            logger.warning(f"[Drama Tool Phase] Round {_round} failed: {exc}")
            return ""

        model_parts = response.candidates[0].content.parts if response.candidates else []
        has_fn_call = any(getattr(p, "function_call", None) for p in model_parts)

        if not has_fn_call:
            commitment = "".join(
                p.text for p in model_parts if getattr(p, "text", None)
            ).strip()
            if commitment:
                logger.info(f"[Drama Tool Phase] Commitment: {commitment[:200]}...")
            return commitment

        contents.append(_gtypes.Content(role="model", parts=model_parts))

        fn_response_parts = []
        for part in model_parts:
            fc = getattr(part, "function_call", None)
            if not fc:
                continue
            try:
                result = _execute_drama_tool(fc.name, dict(fc.args), db, universe_id)
            except Exception as exc:
                result = f'{{"error": "{exc}"}}'
            fn_response_parts.append(_gtypes.Part(
                function_response=_gtypes.FunctionResponse(
                    name=fc.name, response={"result": result}
                )
            ))

        contents.append(_gtypes.Content(role="user", parts=fn_response_parts))

    return ""


# ──────────────────────────────────────────────────────────────────────────────
# MODULE 15 — XÃ HỘI HỌC TOOL PHASE
# ──────────────────────────────────────────────────────────────────────────────

_SOCIOLOGY_TOOL = _gtypes.Tool(function_declarations=[
    _gtypes.FunctionDeclaration(
        name="get_sociology_config",
        description=(
            "Lấy cấu hình Xã hội học của Vũ trụ: 7 vấn đề xã hội học đang active, "
            "mapping vào Vũ trụ, 4 câu hỏi phản chiếu, giao thoa với các module khác."
        ),
        parameters=_gtypes.Schema(
            type=_gtypes.Type.OBJECT,
            properties={
                "universe_id": _gtypes.Schema(
                    type=_gtypes.Type.INTEGER,
                    description="ID của Universe cần lấy cấu hình xã hội học"
                ),
            },
            required=["universe_id"],
        ),
    ),
])


def _execute_sociology_tool(name: str, args: dict, db, universe_id: int) -> str:
    import json as _json
    if name == "get_sociology_config":
        from services import sociology_service as _soc_svc
        try:
            result = _soc_svc.get_sociology_for_tool(db, universe_id)
            return _json.dumps(result, ensure_ascii=False)
        except Exception as e:
            return _json.dumps({"error": str(e)})
    return _json.dumps({"error": f"Unknown tool: {name}"})


async def _run_sociology_tool_phase(
    db,
    universe_id: int,
    episode_num: int,
    stage: str,
    system_prompt: str,
) -> str:
    """
    Pre-flight phase: Agent reads sociology config, commits to which sociological
    issue(s) this episode will reflect and HOW — through action, not dialogue.

    Returns Agent commitment text injected into user_message before main generation.
    Falls back silently (empty string) if no active issues configured.
    """
    import asyncio

    # Quick pre-check: only run if at least 1 active issue
    try:
        from services import sociology_service as _soc_svc
        _check = _soc_svc.get_config(db, universe_id)
        if not _check:
            return ""
        active_count = sum(1 for i in (_check.get("active_issues") or []) if i.get("is_active"))
        if active_count == 0:
            return ""
    except Exception:
        return ""

    client = get_gemini_client()
    model  = get_effective_model()

    selection_prompt = (
        f"Mày là Agent phụ trách tầng XÃ HỘI HỌC cho Vũ trụ này — Tập {episode_num}. "
        f"Giai đoạn hiện tại: {stage}.\n\n"
        "NHIỆM VỤ:\n"
        "1. Gọi get_sociology_config() → đọc các vấn đề xã hội học đang active và mapping vào Vũ trụ\n"
        "2. Cam kết CỤ THỂ:\n"
        "   - Tập này phản chiếu VẤN ĐỀ XÃ HỘI HỌC NÀO (1 vấn đề chính)\n"
        "   - Vấn đề đó XuẤT HIỆN QUA CẢNH NÀO / HÀNH ĐỘNG NÀO của nhân vật — không phải lời thoại\n"
        "   - Khán giả thế hệ nào sẽ nhận ra ngay — và tại sao\n"
        "   - 4 câu hỏi phản chiếu được trả lời ẨN như thế nào trong kịch bản\n"
        "   - Đảm bảo MỌI PHE đều có lý do chính đáng — không ai hoàn toàn xấu/tốt\n\n"
        "NGUYÊN TẮC TUYỆT ĐỐI:\n"
        "  → KHÔNG giảng đạo trong lời thoại\n"
        "  → Giữ sự phức tạp — đáp án không rõ ràng\n"
        "  → Khán giả tự rút ra kết luận\n\n"
        "Xuất kết quả cam kết ngắn gọn (tối đa 250 từ)."
    )

    config_with_tools = _gtypes.GenerateContentConfig(
        tools=[_SOCIOLOGY_TOOL],
        temperature=0.4,
        system_instruction=system_prompt,
    )

    contents = [_gtypes.Content(role="user", parts=[_gtypes.Part(text=selection_prompt)])]

    for _round in range(3):
        try:
            loop = asyncio.get_event_loop()
            response = await loop.run_in_executor(
                None,
                lambda: client.models.generate_content(
                    model=model, contents=contents, config=config_with_tools
                ),
            )
        except Exception as exc:
            logger.warning(f"[Sociology Tool Phase] Round {_round} failed: {exc}")
            return ""

        model_parts = response.candidates[0].content.parts if response.candidates else []
        has_fn_call = any(getattr(p, "function_call", None) for p in model_parts)

        if not has_fn_call:
            commitment = "".join(
                p.text for p in model_parts if getattr(p, "text", None)
            ).strip()
            if commitment:
                logger.info(f"[Sociology Tool Phase] Commitment: {commitment[:200]}...")
            return commitment

        contents.append(_gtypes.Content(role="model", parts=model_parts))

        fn_response_parts = []
        for part in model_parts:
            fc = getattr(part, "function_call", None)
            if not fc:
                continue
            try:
                result = _execute_sociology_tool(fc.name, dict(fc.args), db, universe_id)
            except Exception as exc:
                result = f"Error: {exc}"
            fn_response_parts.append(
                _gtypes.Part(
                    function_response=_gtypes.FunctionResponse(
                        name=fc.name,
                        response={"result": result},
                    )
                )
            )

        if fn_response_parts:
            contents.append(_gtypes.Content(role="user", parts=fn_response_parts))

    return ""


# ──────────────────────────────────────────────────────────────────────────────
# MODULE 16 — HỆ THỐNG MỞ TOOL PHASE
# ──────────────────────────────────────────────────────────────────────────────

_OPEN_SYSTEM_TOOL = _gtypes.Tool(function_declarations=[
    _gtypes.FunctionDeclaration(
        name="get_open_system_sparks",
        description=(
            "Lấy các spark sáng tạo từ Hệ thống Mở đã được Founder phê duyệt (HAY): "
            "va chạm ngành, nghịch lý, kết hợp không tưởng, vùng ngoại vi, tương lai ngược."
        ),
        parameters=_gtypes.Schema(
            type=_gtypes.Type.OBJECT,
            properties={
                "universe_id": _gtypes.Schema(
                    type=_gtypes.Type.INTEGER,
                    description="ID của Universe",
                ),
            },
            required=["universe_id"],
        ),
    ),
])


def _execute_open_system_tool(name: str, args: dict, db, universe_id: int) -> str:
    import json as _json
    if name == "get_open_system_sparks":
        from services import open_system_service as _open_svc
        try:
            result = _open_svc.get_open_for_tool(db, universe_id)
            return _json.dumps(result, ensure_ascii=False)
        except Exception as exc:
            return _json.dumps({"error": str(exc)})
    return _json.dumps({"error": f"Unknown tool: {name}"})


async def _run_open_system_tool_phase(
    db,
    universe_id: int,
    episode_num: int,
    stage: str,
    system_prompt: str,
) -> str:
    """
    Pre-flight phase: Agent reads active creative sparks (Founder-approved proposals
    from the Open System), then decides whether and HOW to let them naturally
    influence this episode — a cross-industry technique, a paradox angle, etc.

    Returns Agent commitment text. Falls back silently if no HAY proposals exist.
    """
    import asyncio

    # Quick pre-check: only run if HAY proposals exist
    try:
        from models.open_system import IdeaProposal
        count = (
            db.query(IdeaProposal)
            .filter(
                IdeaProposal.founder_verdict == "HAY",
                (IdeaProposal.universe_id == universe_id) | (IdeaProposal.universe_id.is_(None)),
            )
            .count()
        )
        if count == 0:
            return ""
    except Exception:
        return ""

    client = get_gemini_client()
    model  = get_effective_model()

    selection_prompt = (
        f"Mày là Agent phụ trách HỆ THỐNG MỞ — Tập {episode_num}, Vũ trụ {universe_id}. "
        f"Giai đoạn: {stage}.\n\n"
        "NHIỆM VỤ:\n"
        "1. Gọi get_open_system_sparks() → xem các spark sáng tạo Founder đã phê duyệt\n"
        "2. Đánh giá CÓ spark nào phù hợp với tập này không\n"
        "3. Nếu có: cam kết CỤ THỂ sẽ để spark đó va chạm vào kịch bản như thế nào\n"
        "   - Kỹ thuật nào từ ngành nào sẽ được mượn?\n"
        "   - Nó sẽ xuất hiện ở cảnh nào — và như thế nào (không áp đặt)\n"
        "   - Tại sao tập này phù hợp với spark đó\n"
        "4. Nếu không có spark phù hợp: nói thẳng 'Không có spark phù hợp tập này'\n\n"
        "NGUYÊN TẮC TUYỆT ĐỐI:\n"
        "  → KHÔNG áp đặt spark vào kịch bản nếu không khớp tự nhiên\n"
        "  → Spark phải va chạm → không phải copy\n"
        "  → Đây là tầng khác biệt hóa — thứ không AI nào khác có\n\n"
        "Xuất kết quả cam kết ngắn gọn (tối đa 200 từ)."
    )

    config_with_tools = _gtypes.GenerateContentConfig(
        tools=[_OPEN_SYSTEM_TOOL],
        temperature=0.5,
        system_instruction=system_prompt,
    )

    contents = [_gtypes.Content(role="user", parts=[_gtypes.Part(text=selection_prompt)])]

    for _round in range(3):
        try:
            loop = asyncio.get_event_loop()
            response = await loop.run_in_executor(
                None,
                lambda: client.models.generate_content(
                    model=model, contents=contents, config=config_with_tools
                ),
            )
        except Exception as exc:
            logger.warning(f"[Open System Tool Phase] Round {_round} failed: {exc}")
            return ""

        model_parts = response.candidates[0].content.parts if response.candidates else []
        has_fn_call = any(getattr(p, "function_call", None) for p in model_parts)

        if not has_fn_call:
            commitment = "".join(
                p.text for p in model_parts if getattr(p, "text", None)
            ).strip()
            if commitment:
                logger.info(f"[Open System Tool Phase] Commitment: {commitment[:200]}...")
            return commitment

        contents.append(_gtypes.Content(role="model", parts=model_parts))

        fn_response_parts = []
        for part in model_parts:
            fc = getattr(part, "function_call", None)
            if not fc:
                continue
            try:
                result = _execute_open_system_tool(fc.name, dict(fc.args), db, universe_id)
            except Exception as exc:
                result = f"Error: {exc}"
            fn_response_parts.append(
                _gtypes.Part(
                    function_response=_gtypes.FunctionResponse(
                        name=fc.name,
                        response={"result": result},
                    )
                )
            )

        if fn_response_parts:
            contents.append(_gtypes.Content(role="user", parts=fn_response_parts))

    return ""


# ──────────────────────────────────────────────
# FEEDBACK LOOP: SELF-CORRECTION
# ──────────────────────────────────────────────

_FEEDBACK_SYSTEM = """
Bạn là hệ thống tự kiểm điểm (Self-Correction Module) của NOVIVO Universe Engine.
Phân tích dữ liệu hiệu suất và đề xuất thay đổi cụ thể cho Bộ Luật Máu.
TUYỆT ĐỐI chỉ xuất JSON theo schema sau, không có gì khác:

{
  "analysis": "string — phân tích ngắn gọn nguyên nhân hiệu suất thấp/cao",
  "rule_changed": "string — tên thông số được điều chỉnh (ví dụ: voice_speed, max_still_seconds)",
  "old_value": <giá trị cũ>,
  "new_value": <giá trị mới>,
  "recommendation": "string — giải thích tại sao cần thay đổi"
}
"""


async def run_self_correction(
    db: Session,
    episode_id: int,
    metrics: dict[str, Any],
) -> SelfCorrectionLog | None:
    """
    Given performance metrics for an episode, asks Gemini to diagnose
    issues and suggest rule changes. Applies voice_speed changes automatically.
    """
    from models.universe import Episode as EpisodeModel, PerformanceMetric

    ep = db.query(EpisodeModel).filter(EpisodeModel.id == episode_id).first()
    if not ep:
        return None

    universe = db.query(Universe).filter(Universe.id == ep.universe_id).first()

    prompt = f"""
Dữ liệu hiệu suất Tập {ep.episode_number} — Vũ trụ "{universe.name if universe else 'N/A'}":
- Lượt xem: {metrics.get('views', 0)}
- Giữ chân 3 giây: {metrics.get('retention_3s', 'N/A')}%
- Giữ chân 30 giây: {metrics.get('retention_30s', 'N/A')}%
- Thời gian xem trung bình: {metrics.get('avg_watch_seconds', 'N/A')} giây
- Giây có tỷ lệ thoát cao nhất: {metrics.get('drop_second', 'N/A')}s
- Likes: {metrics.get('likes', 0)}, Comments: {metrics.get('comments', 0)}, Shares: {metrics.get('shares', 0)}

Hook text của tập này: "{ep.hook_text or 'N/A'}"
Tốc độ voice hiện tại: {ep.voice_speed}x

Hãy phân tích và đề xuất điều chỉnh cụ thể.
"""

    try:
        raw = await generate_text(prompt, system_instruction=_FEEDBACK_SYSTEM, temperature=0.3)
        data = _extract_json(raw)
    except Exception as e:
        logger.error(f"[SelfCorrection] Failed: {e}")
        return None

    # Apply voice_speed automatically
    old_val = data.get("old_value")
    new_val = data.get("new_value")
    rule_changed = data.get("rule_changed", "")

    if "voice_speed" in rule_changed.lower() and universe and isinstance(new_val, (int, float)):
        profile = universe.voice_profile or {}
        profile["speed"] = float(new_val)
        universe.voice_profile = profile

    log = SelfCorrectionLog(
        universe_id   = ep.universe_id,
        trigger_ep_id = episode_id,
        analysis      = data.get("analysis", ""),
        rule_changed  = rule_changed,
        old_value     = old_val,
        new_value     = new_val,
        applied       = True,
    )
    db.add(log)
    db.commit()
    db.refresh(log)
    logger.info(f"[SelfCorrection] Rule '{rule_changed}': {old_val} → {new_val}")
    return log
