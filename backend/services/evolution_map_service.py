"""
Module 20 — Evolution Map Service (Cơ Cấu Tiến Hóa)

Manages 5 levels of Universe evolution:
  L1: Episode-level micro-evolution (add/improve/remove each episode)
  L2: Character arc tracking (% evolved, milestones, completion)
  L3: Social stage progression (5 stages: Khai Sinh → Phục Sinh)
  L4: Law lifecycle (active → challenged → reformed → abolished)
  L5: Generational transition (Gen1 → Gen2 with DNA inheritance)

Auto-detection signals:
  Level 1 (15% view drop)  → episode_tweak
  Level 2 (3× below avg)  → script_restructure
  Level 3 (monthly decline)→ social_evolution
  Level 4 (50%+ eng drop) → major_event
  Level 5 (all stages done)→ next_generation

Evolution must have MEMORY — purposeful change, not random mutation.
"""

import json
import datetime
from sqlalchemy.orm import Session
from models.evolution_map import EvolutionMap, EvolutionStage


# ─── Static Reference Tables ─────────────────────────────────────────────────

STAGE_ORDER = ["khai_sinh", "sa_nga", "dong_hoang", "cuc_thinh", "phuc_sinh", "khai_huyen"]

# Legacy stage names still accepted — mapped to new equivalents
STAGE_LEGACY_MAP = {
    "troi_day": "sa_nga",   # Trỗi Dậy → Sa Ngã (phân hóa bắt đầu)
    "bien_co":  "dong_hoang",  # Biến Cố → Đồng Hoang (hỗn loạn, xây lại từ đầu)
}

SOCIAL_STAGES = {
    # ── 6-STAGE BIBLICAL ARC (chính) ──────────────────────────────────────
    "khai_sinh": {
        "label":            "Giai đoạn Khai Sinh",
        "emoji":            "🌱",
        "description":      "Xã hội nguyên thủy / bình đẳng / hỗn loạn — Vườn Địa Đàng",
        "characteristics":  [
            "Không có giai cấp rõ ràng",
            "Luật lệ chưa được hệ thống hóa",
            "Sức mạnh thể chất / bộ lạc quyết định quyền lực",
            "Tất cả còn là khả năng — không có gì bị đóng băng",
        ],
        "dramatic_potential": "Hỗn loạn thuần túy — bất kỳ ai cũng có thể lên hay xuống",
        "evolution_trigger":  "Ai đó bắt đầu tích lũy quyền lực / tài nguyên vượt trội",
        "audience_emotion":   "Tò mò, ngạc nhiên, cảm giác 'thế giới vô hạn'",
        "content_strategy":   "Giới thiệu thế giới, thiết lập quy tắc cơ bản, tạo attachment với nhân vật",
        "signal_to_advance":  "Ai đó nổi lên vượt trội / tích lũy đủ quyền lực để phân hóa",
    },
    "sa_nga": {
        "label":            "Giai đoạn Sa Ngã",
        "emoji":            "🐍",
        "description":      "Trật tự cũ sụp đổ / phân hóa giai cấp bắt đầu / quyền lực tập trung — Đuổi khỏi Vườn Địa Đàng",
        "characteristics":  [
            "Giai cấp bắt đầu hình thành rõ nét",
            "Luật lệ đầu tiên được ban hành (còn đơn giản, phản ánh kẻ mạnh)",
            "Quyền lực tập trung vào tay một số ít",
            "Kẻ yếu bắt đầu cảm thấy bất công nhưng chưa đủ mạnh để phản kháng",
        ],
        "dramatic_potential": "Kẻ mạnh lên / kẻ yếu nhận ra số phận / mầm bất bình nảy sinh",
        "evolution_trigger":  "Giai cấp đủ cứng / bất bình đẳng đủ lớn để tạo phản kháng có tổ chức",
        "audience_emotion":   "Phấn khích, hi vọng, lo sợ — bắt đầu pick phe",
        "content_strategy":   "Xây dựng underdog arc, giới thiệu kẻ thù giai cấp, tăng tension",
        "signal_to_advance":  "Giai cấp đủ rigid / bất bình đẳng đạt đỉnh — cần giai đoạn đồng hoang",
    },
    "dong_hoang": {
        "label":            "Giai đoạn Đồng Hoang",
        "emoji":            "🏜️",
        "description":      "40 năm sa mạc / xây lại từ đầu / hỗn loạn — tước đoạt và thanh lọc",
        "characteristics":  [
            "Trật tự cũ không còn hoạt động, nhưng trật tự mới chưa hình thành",
            "Giai cấp bị đảo lộn — kẻ dưới lên / kẻ trên xuống",
            "Luật lệ cũ không còn hiệu lực — khoảng trống quyền lực",
            "Hỗn loạn sáng tạo: cơ hội cho ai đủ mạnh để nắm lấy",
        ],
        "dramatic_potential": "Maximum chaos — mọi thứ có thể xảy ra, không ai an toàn, nhưng đây là cơ hội",
        "evolution_trigger":  "Trật tự mới bắt đầu hình thành từ tro tàn — có người đứng lên lãnh đạo",
        "audience_emotion":   "Sốc, mất phương hướng, sau đó hi vọng mãnh liệt",
        "content_strategy":   "Major plot twist, nhân vật mất tất cả, xuất hiện hero từ bóng tối",
        "signal_to_advance":  "Trật tự mới đủ stable để bắt đầu hình thành — cực thịnh phía trước",
    },
    "cuc_thinh": {
        "label":            "Giai đoạn Cực Thịnh",
        "emoji":            "🏛",
        "description":      "Vương Quốc đỉnh cao / giai cấp cứng nhắc / bất bình đẳng cực đại / mầm cách mạng mới",
        "characteristics":  [
            "Giai cấp hoàn toàn cứng nhắc — không ai có thể di chuyển",
            "Luật lệ phức tạp, mâu thuẫn, bị kẻ có quyền lợi dụng",
            "Bất bình đẳng ở mức cực đại — gánh nặng của quyền lực",
            "Mầm cách mạng mới đã hình thành — lịch sử chuẩn bị lặp lại ở tầm cao hơn",
        ],
        "dramatic_potential": "Đỉnh căng thẳng — explosion sắp xảy ra, nhưng ai cũng đang giả vờ bình thường",
        "evolution_trigger":  "Catalyst đủ mạnh để châm ngòi cách mạng / biến cố mới",
        "audience_emotion":   "Tức giận, bất bình, cảm giác 'phải có gì đó thay đổi — lại rồi'",
        "content_strategy":   "Build-up đến biến cố, reveal bí mật về hệ thống, nhân vật chọn phe",
        "signal_to_advance":  "Catalyst biến cố xuất hiện / conflict đủ lớn để phá vỡ trật tự",
    },
    "phuc_sinh": {
        "label":            "Giai đoạn Phục Sinh",
        "emoji":            "🌅",
        "description":      "Trật tự mới hình thành / khác hoàn toàn cũ / mang DNA cả hành trình — Từ tro tàn vươn lên",
        "characteristics":  [
            "Trật tự mới hoàn toàn khác trật tự cũ — nhưng mang ký ức của 4 giai đoạn trước",
            "Nhân vật sống sót đã được rèn giũa qua toàn bộ hành trình",
            "Luật lệ mới phản ánh bài học lịch sử — không phải copy cũ",
            "Khán giả cảm thấy 'thế giới đã được sinh ra lại — cao hơn điểm xuất phát'",
        ],
        "dramatic_potential": "Catharsis sâu sắc + re-watch tăng vọt — 'phải xem lại từ đầu để hiểu'",
        "evolution_trigger":  "Chu kỳ hoàn tất — nhân vật đã đạt transformation, sứ mệnh gần xong",
        "audience_emotion":   "Mãn nguyện sâu sắc, muốn re-watch, cảm giác đặc quyền khi được chứng kiến",
        "content_strategy":   "Call-back tất cả các arc, nhân vật đạt transformation hoàn chỉnh, setup Khải Huyền",
        "signal_to_advance":  "Phục Sinh hoàn chỉnh — bước cuối: Khải Huyền / chuyển thế hệ",
    },
    "khai_huyen": {
        "label":            "Giai đoạn Khải Huyền",
        "emoji":            "✨",
        "description":      "Hoàn thành sứ mệnh / chuyển hóa sang tầm mới / DNA của cả hành trình được kết tinh",
        "characteristics":  [
            "Tất cả 3 xung đột (cá nhân / xã hội / vũ trụ) đồng thời đạt đỉnh và được giải quyết",
            "Nhân vật đã vượt qua mọi thứ — không còn là người cũ",
            "Trật tự vũ trụ được tái xác lập ở tầm cao hơn khai sinh",
            "DNA của toàn bộ hành trình được kết tinh — sẵn sàng cho thế hệ tiếp theo",
        ],
        "dramatic_potential": "Điểm đỉnh của toàn bộ series — tất cả các thread hội tụ, khán giả không thể bỏ lỡ",
        "evolution_trigger":  "Sứ mệnh hoàn thành → kích hoạt thế hệ mới (Gen+1) hoặc kết thúc series",
        "audience_emotion":   "Xúc động tột độ, muốn chia sẻ ngay, cảm giác 'đây là thứ tao chưa từng xem'",
        "content_strategy":   "Final revelation, tất cả arc được đóng lại hoặc nâng lên, Easter egg cho thế hệ mới",
        "signal_to_advance":  "Khải Huyền hoàn chỉnh → kích hoạt Cấp 5 (thế hệ mới) tự động",
    },
    # ── LEGACY (backward compat — vẫn được chấp nhận trong DB) ──────────────
    "troi_day": {
        "label":            "Giai đoạn Trỗi Dậy (legacy → sa_nga)",
        "emoji":            "📈",
        "description":      "Phân hóa giai cấp bắt đầu / luật lệ hình thành / quyền lực tập trung",
        "characteristics":  ["Giai cấp bắt đầu hình thành", "Luật lệ sơ khai", "Mầm bất bình"],
        "dramatic_potential": "Kẻ mạnh lên / kẻ yếu nhận ra số phận",
        "evolution_trigger":  "Phân hóa đủ lớn — chuyển sang sa_nga",
        "audience_emotion":   "Phấn khích, hi vọng, lo sợ",
        "content_strategy":   "Underdog arc, giới thiệu kẻ thù giai cấp",
        "signal_to_advance":  "Bất bình đẳng đạt đỉnh",
    },
    "bien_co": {
        "label":            "Giai đoạn Biến Cố (legacy → dong_hoang)",
        "emoji":            "💥",
        "description":      "Trật tự cũ sụp đổ / giai cấp bị đảo lộn",
        "characteristics":  ["Trật tự cũ sụp đổ", "Giai cấp đảo ngược", "Hỗn loạn sáng tạo"],
        "dramatic_potential": "Maximum chaos",
        "evolution_trigger":  "Trật tự mới bắt đầu hình thành",
        "audience_emotion":   "Sốc, mất phương hướng, sau đó hi vọng",
        "content_strategy":   "Major plot twist, hero mới nổi lên",
        "signal_to_advance":  "Trật tự mới đủ stable",
    },
}

SIGNAL_THRESHOLDS = {
    1: {
        "label":     "Tín hiệu Tập đơn",
        "metric":    "view_drop_pct",
        "threshold": 15,
        "action":    "episode_tweak",
        "desc":      "View giảm 15% so với trung bình → tập tiếp theo cần thay đổi nhỏ",
        "urgency":   "low",
        "recommendation": "Thêm 1 hook mới / thay đổi visual style / bỏ element bão hòa",
    },
    2: {
        "label":     "Tín hiệu Chuỗi tập",
        "metric":    "consecutive_below_avg",
        "threshold": 3,
        "action":    "script_restructure",
        "desc":      "3 tập liên tiếp dưới trung bình → cần thay đổi ở cấp độ kịch bản",
        "urgency":   "medium",
        "recommendation": "Thay đổi cấu trúc kịch bản, introduce nhân vật mới, escalate conflict",
    },
    3: {
        "label":     "Tín hiệu Cả Universe",
        "metric":    "monthly_decline",
        "threshold": 1,
        "action":    "social_evolution",
        "desc":      "View giảm đều 1 tháng → cần tiến hóa cấu trúc xã hội Vũ trụ",
        "urgency":   "high",
        "recommendation": "Advance stage trong social evolution, thêm social tensions mới, reform laws",
    },
    4: {
        "label":     "Tín hiệu Khủng hoảng",
        "metric":    "engagement_drop_pct",
        "threshold": 50,
        "action":    "major_event",
        "desc":      "Engagement giảm 50%+ → cần Biến Cố lớn để reset tò mò của khán giả",
        "urgency":   "critical",
        "recommendation": "Biến Cố stage, major character death/transformation, giai cấp đảo lộn",
    },
    5: {
        "label":     "Tín hiệu Chu kỳ kết thúc",
        "metric":    "all_stages_complete",
        "threshold": 1,
        "action":    "next_generation",
        "desc":      "Universe đã đi qua đủ 5 giai đoạn → chuẩn bị chuyển sang thế hệ mới",
        "urgency":   "strategic",
        "recommendation": "Chuẩn bị Generation DNA: keep lore cốt lõi, drop bão hòa, add depth mới",
    },
}


def _as_dict(value) -> dict:
    return value if isinstance(value, dict) else {}


def _as_list(value) -> list:
    if value is None:
        return []
    if isinstance(value, list):
        return value
    if isinstance(value, tuple):
        return list(value)
    if isinstance(value, dict):
        return [value]
    return [value]


def _label_from_key(key) -> str:
    return str(key or "").replace("_", " ").strip().title()


def _normalize_social_tensions(value) -> list[dict]:
    tensions = []
    for idx, item in enumerate(_as_list(value), start=1):
        if isinstance(item, dict):
            tensions.append({"id": item.get("id", idx), **item})
        elif item not in (None, ""):
            tensions.append({"id": idx, "description": str(item), "faction": "", "intensity": 5})
    return tensions


def _normalize_character_arcs(value) -> list[dict]:
    source = value.items() if isinstance(value, dict) else enumerate(_as_list(value))
    arcs = []
    for key, item in source:
        if isinstance(item, dict):
            arc = dict(item)
            arc.setdefault("character_name", _label_from_key(key))
        elif item not in (None, ""):
            arc = {
                "character_name": _label_from_key(key) if not isinstance(key, int) else str(item),
                "initial_state": "",
                "catalyst": "",
                "current_state": str(item),
                "evolution_pct": 0,
                "milestones": [],
                "is_complete": False,
            }
        else:
            continue
        arc["milestones"] = [m for m in _as_list(arc.get("milestones")) if isinstance(m, dict)]
        arc["evolution_pct"] = arc.get("evolution_pct") or 0
        arc["is_complete"] = bool(arc.get("is_complete", False))
        arcs.append(arc)
    return arcs


def _normalize_universe_laws(value) -> list[dict]:
    source = value.items() if isinstance(value, dict) else enumerate(_as_list(value))
    laws = []
    for idx, item in source:
        if isinstance(item, dict):
            law = dict(item)
            law.setdefault("law_id", idx if isinstance(idx, int) else len(laws) + 1)
            law.setdefault("name", _label_from_key(idx))
        elif item not in (None, ""):
            law = {
                "law_id": idx + 1 if isinstance(idx, int) else len(laws) + 1,
                "name": str(item),
                "status": "active",
                "description": str(item),
                "origin_stage": "khai_sinh",
                "conflict_level": 0,
                "who_benefits": "",
                "who_suffers": "",
                "challenge_reason": "",
            }
        else:
            continue
        law["status"] = law.get("status") or "active"
        law["conflict_level"] = law.get("conflict_level") or 0
        laws.append(law)
    return laws


def _normalize_memory(value) -> list[dict]:
    if isinstance(value, dict):
        memory = []
        for tag, items in value.items():
            for item in _as_list(items):
                if isinstance(item, dict):
                    memory.append({"tag": tag, **item})
                elif item not in (None, ""):
                    memory.append({"tag": tag, "content": str(item), "importance": "medium"})
        return memory
    return [m for m in _as_list(value) if isinstance(m, dict)]


def _normalize_stage_history(value) -> list[dict]:
    history = []
    for item in _as_list(value):
        if isinstance(item, dict):
            history.append(item)
        elif item not in (None, ""):
            history.append({"stage": str(item), "summary": str(item)})
    return history


def _normalize_signals(value) -> list[dict]:
    signals = []
    for item in _as_list(value):
        if isinstance(item, dict):
            signals.append(item)
        elif item not in (None, ""):
            signals.append({"desc": str(item)})
    return signals


def _normalize_map_field(key: str, value):
    if key == "social_tensions":
        return _normalize_social_tensions(value)
    if key == "character_arcs":
        return _normalize_character_arcs(value)
    if key == "universe_laws":
        return _normalize_universe_laws(value)
    if key in {"stage_history", "episode_history", "generation_history"}:
        return _normalize_stage_history(value)
    if key == "evolution_memory":
        return _normalize_memory(value)
    if key == "active_signals":
        return _normalize_signals(value)
    if key in {"stage_definitions", "episode_rules", "generation_dna", "signal_thresholds"}:
        return _as_dict(value)
    return value


# ─── CRUD ────────────────────────────────────────────────────────────────────

def get_map(db: Session, universe_id: int) -> EvolutionMap | None:
    return db.query(EvolutionMap).filter(EvolutionMap.universe_id == universe_id).first()


def upsert_map(db: Session, universe_id: int, data: dict) -> dict:
    em = get_map(db, universe_id)
    if em is None:
        em = EvolutionMap(universe_id=universe_id)
        db.add(em)

    allowed = {
        "current_stage", "stage_progress", "stage_history", "stage_definitions",
        "social_tensions", "episode_rules", "episode_history",
        "character_arcs", "universe_laws",
        "current_generation", "generation_dna", "generation_history", "generation_theme",
        "evolution_memory", "signal_thresholds", "active_signals",
    }
    for k, v in data.items():
        if k in allowed:
            setattr(em, k, _normalize_map_field(k, v))

    em.confidence_score = _compute_confidence(em)
    em.updated_at = datetime.datetime.utcnow()
    db.commit()
    db.refresh(em)
    return _map_to_dict(em)


# ─── Confidence Scoring ───────────────────────────────────────────────────────

def _compute_confidence(em: EvolutionMap) -> int:
    """
    Scoring:
      Social stage defined     — 15 pts
      Stage progress > 0       —  5 pts
      Character arcs (≥1)      — 20 pts  (+5 if ≥3)
      Universe laws (≥1)       — 15 pts  (+5 if ≥3)
      Episode rules set        — 10 pts
      Episode history (≥3)     — 10 pts
      Generation DNA           — 10 pts
      Evolution memory (≥3)    — 10 pts
      Total                    = 100 pts
    """
    score = 0
    if em.current_stage and em.current_stage != "khai_sinh":
        score += 15
    elif em.current_stage == "khai_sinh":
        score += 5
    if (em.stage_progress or 0) > 0:
        score += 5
    arcs = em.character_arcs or []
    if arcs:
        score += 20
        if len(arcs) >= 3:
            score += 5
    laws = em.universe_laws or []
    if laws:
        score += 15
        if len(laws) >= 3:
            score += 5
    if em.episode_rules:
        score += 10
    if em.episode_history and len(em.episode_history) >= 3:
        score += 10
    if em.generation_dna:
        score += 10
    if em.evolution_memory and len(em.evolution_memory) >= 3:
        score += 10
    return min(score, 100)


# ─── Signal Detection ─────────────────────────────────────────────────────────

def detect_signals(
    db: Session,
    universe_id: int,
    analytics: dict,
) -> list[dict]:
    """
    Detect which evolution signals are triggered based on analytics data.

    analytics keys:
      view_drop_pct         float  — % drop vs rolling average
      consecutive_below_avg int    — number of consecutive below-avg episodes
      monthly_decline       bool   — whether views have been declining for 1 month
      engagement_drop_pct   float  — % engagement drop
      all_stages_complete   bool   — whether all 5 stages have been completed

    Returns list of triggered signal dicts.
    """
    em = get_map(db, universe_id)
    thresholds = (em.signal_thresholds or {}) if em else {}

    triggered = []
    for level, cfg in SIGNAL_THRESHOLDS.items():
        override = thresholds.get(str(level), {})
        threshold = override.get("threshold", cfg["threshold"])
        metric = cfg["metric"]

        val = analytics.get(metric)
        if val is None:
            continue

        hit = False
        if isinstance(threshold, bool) or isinstance(val, bool):
            hit = bool(val) == bool(threshold) and bool(val)
        else:
            hit = float(val) >= float(threshold)

        if hit:
            triggered.append({
                "level": level,
                **cfg,
                "threshold_used": threshold,
                "metric_value": val,
            })

    # Persist active signals
    if em:
        em.active_signals = triggered
        em.updated_at = datetime.datetime.utcnow()
        db.commit()

    return triggered


def advance_stage(db: Session, universe_id: int) -> dict:
    """Advance the Universe to the next social stage. Records history."""
    em = get_map(db, universe_id)
    if em is None:
        return {"status": "no_map"}

    # Normalize legacy stage name
    current = STAGE_LEGACY_MAP.get(em.current_stage, em.current_stage)
    if current not in STAGE_ORDER:
        current = STAGE_ORDER[0]

    current_idx = STAGE_ORDER.index(current)
    if current_idx >= len(STAGE_ORDER) - 1:
        return {
            "status": "already_at_final_stage",
            "current": current,
            "message": "Đã đến Khải Huyền. Dùng /next-generation để chuyển thế hệ mới.",
        }

    history = list(em.stage_history or [])
    history.append({
        "stage":        current,
        "completed_at": datetime.datetime.utcnow().isoformat(),
        "progress_at_transition": em.stage_progress or 100,
    })

    new_stage = STAGE_ORDER[current_idx + 1]
    em.current_stage  = new_stage
    em.stage_progress = 0
    em.stage_history  = history
    em.updated_at     = datetime.datetime.utcnow()
    db.commit()
    db.refresh(em)

    # Auto-record evolution memory
    _append_memory(
        em, db,
        tag=f"stage_advanced_{new_stage}",
        content=f"Xã hội tiến từ {SOCIAL_STAGES.get(current, {}).get('label', current)} → {SOCIAL_STAGES.get(new_stage, {}).get('label', new_stage)}",
        importance="high",
    )

    # Auto-trigger Cấp 5 if we just reached khai_huyen
    if new_stage == "khai_huyen":
        em.active_signals = (em.active_signals or []) + [{
            "level": 5,
            "action": "next_generation",
            "desc": "Universe đã đi qua đủ 6 giai đoạn — sẵn sàng chuyển thế hệ mới",
            "urgency": "strategic",
        }]
        db.commit()

    return {"status": "advanced", "previous": current, "new": new_stage,
            "stage_info": SOCIAL_STAGES.get(new_stage, {})}


def trigger_next_generation(db: Session, universe_id: int, actor_id: int = None) -> dict:
    """
    Cấp 5 — Tiến hóa thế hệ: Gen N → Gen N+1.
    Kế thừa DNA, loại bỏ cái bão hòa, thêm tầng sâu mới.
    """
    em = get_map(db, universe_id)
    if em is None:
        return {"status": "no_map"}

    current_gen   = em.current_generation or 1
    current_stage = STAGE_LEGACY_MAP.get(em.current_stage, em.current_stage)

    # Snapshot current generation into history
    gen_history = list(em.generation_history or [])
    gen_history.append({
        "gen_num":     current_gen,
        "summary":     em.generation_theme or f"Thế hệ {current_gen}",
        "dna_snapshot": em.generation_dna or {},
        "final_stage":  current_stage,
        "stages_completed": [h.get("stage") for h in (em.stage_history or [])],
        "completed_at": datetime.datetime.utcnow().isoformat(),
    })

    new_gen = current_gen + 1

    # Reset for new generation
    em.current_generation = new_gen
    em.generation_history = gen_history
    em.stage_history      = []          # Fresh stage history for new gen
    em.current_stage      = "khai_sinh" # New gen always starts at Khai Sinh
    em.stage_progress     = 0
    em.generation_theme   = f"Thế hệ {new_gen} — {em.generation_theme or 'Hành trình mới'}"

    # Add evolution memory about the transition
    _append_memory(
        em, db,
        tag=f"generation_transition_{current_gen}_to_{new_gen}",
        content=(
            f"Thế hệ {current_gen} hoàn thành. DNA được kế thừa vào Thế hệ {new_gen}. "
            f"Khán giả đang tìm cách xem lại từ đầu để hiểu hành trình."
        ),
        importance="high",
    )

    # Update active signals — remove level 5 trigger
    signals = [s for s in (em.active_signals or []) if s.get("level") != 5]
    em.active_signals = signals
    em.updated_at = datetime.datetime.utcnow()
    db.commit()
    db.refresh(em)

    # Trail recording
    if actor_id:
        try:
            from services import trail_service
            from models.trail import ActionType
            trail_service.record(
                db=db, actor_id=actor_id, action_type=ActionType.module_edit,
                universe_id=universe_id,
                detail={"module": "evolution_map", "action": "next_generation",
                        "from_gen": current_gen, "to_gen": new_gen},
                summary=f"✨ Universe #{universe_id} tiến hóa từ Thế hệ {current_gen} → Thế hệ {new_gen}",
            )
        except Exception:
            pass

    return {
        "status":      "generation_advanced",
        "from_gen":    current_gen,
        "to_gen":      new_gen,
        "new_stage":   "khai_sinh",
        "dna_inherited": em.generation_dna or {},
        "message":     f"✅ Thế hệ {new_gen} bắt đầu. Khai Sinh lại từ đầu — nhưng với DNA của {current_gen} thế hệ trước.",
    }


def add_evolution_memory(
    db: Session,
    universe_id: int,
    tag: str,
    content: str,
    episode_num: int = None,
    importance: str = "medium",
) -> dict:
    """Add a single evolution memory item. Appends to existing memory list."""
    em = get_map(db, universe_id)
    if em is None:
        return {"status": "no_map"}
    _append_memory(em, db, tag=tag, content=content, episode_num=episode_num, importance=importance)
    return {"status": "added", "tag": tag, "importance": importance}


def _append_memory(em: EvolutionMap, db: Session, tag: str, content: str,
                   episode_num: int = None, importance: str = "medium"):
    """Internal helper — append to evolution_memory and commit."""
    memory = list(em.evolution_memory or [])
    memory.append({
        "tag":         tag,
        "content":     content,
        "episode_num": episode_num,
        "created_at":  datetime.datetime.utcnow().isoformat(),
        "importance":  importance,
    })
    em.evolution_memory = memory
    em.updated_at = datetime.datetime.utcnow()
    db.commit()


def record_episode_evolution(
    db: Session,
    universe_id: int,
    episode_num: int,
    episode_id: int = None,
) -> None:
    """
    Called by Orchestrator after each script generation.
    Logs the episode into episode_history so Cấp 1 evolution is trackable.
    Does NOT block generation — wrapped in try/except at call site.
    """
    em = get_map(db, universe_id)
    if em is None:
        return

    ep_history = list(em.episode_history or [])
    # Check if already recorded
    if any(e.get("episode_num") == episode_num for e in ep_history):
        return

    ep_rules = em.episode_rules or {}
    ep_history.append({
        "episode_num":    episode_num,
        "episode_id":     episode_id,
        "recorded_at":    datetime.datetime.utcnow().isoformat(),
        "stage":          em.current_stage,
        "evolution_rule": ep_rules,  # What the system intended to add/improve/remove
        "result_note":    "",        # Founder can fill in post-performance
    })

    em.episode_history = ep_history
    em.confidence_score = _compute_confidence(em)
    em.updated_at = datetime.datetime.utcnow()
    db.commit()


# ─── Auto-detect Signals from DB ─────────────────────────────────────────────

def auto_detect_from_analytics(db: Session, universe_id: int) -> dict:
    """
    Pulls real PerformanceMetric data for a Universe's episodes and
    auto-computes signal inputs, then calls detect_signals().

    No manual input needed — fully automatic.
    Returns triggered signals + computed metrics.
    """
    from models.universe import PerformanceMetric, Episode
    from sqlalchemy import func as sqlfunc
    import datetime as dt

    # Get all episodes for this universe, ordered by number
    episodes = (
        db.query(Episode)
        .filter(Episode.universe_id == universe_id)
        .order_by(Episode.episode_number)
        .all()
    )
    if not episodes:
        return {"status": "no_episodes", "triggered": []}

    # Get all metrics for this universe's episodes
    ep_ids = [e.id for e in episodes]
    metrics = (
        db.query(PerformanceMetric)
        .filter(PerformanceMetric.episode_id.in_(ep_ids))
        .all()
    )
    if not metrics:
        return {"status": "no_metrics", "triggered": []}

    # Per-episode latest views and engagement
    ep_metrics: dict[int, dict] = {}
    for m in metrics:
        existing = ep_metrics.get(m.episode_id)
        if not existing or (m.scraped_at and existing.get("scraped_at") and m.scraped_at > existing["scraped_at"]):
            ep_metrics[m.episode_id] = {
                "views":       m.views or 0,
                "engagement":  (m.likes or 0) + (m.comments or 0) + (m.shares or 0),
                "scraped_at":  m.scraped_at,
            }

    view_list = [ep_metrics[e.id]["views"] for e in episodes if e.id in ep_metrics]
    eng_list  = [ep_metrics[e.id]["engagement"] for e in episodes if e.id in ep_metrics]

    if not view_list:
        return {"status": "no_metrics", "triggered": []}

    avg_views = sum(view_list) / len(view_list)

    # Signal 1 — View drop % (last ep vs rolling avg)
    last_views = view_list[-1]
    view_drop_pct = round((avg_views - last_views) / avg_views * 100, 1) if avg_views else 0

    # Signal 2 — Consecutive below average
    consecutive = 0
    for v in reversed(view_list):
        if v < avg_views:
            consecutive += 1
        else:
            break

    # Signal 3 — Monthly decline: last 30 days vs previous 30 days
    now = dt.datetime.utcnow()
    cutoff_30  = now - dt.timedelta(days=30)
    cutoff_60  = now - dt.timedelta(days=60)

    views_last_30 = sum(
        ep_metrics[e.id]["views"] for e in episodes
        if e.id in ep_metrics and e.published_at and
        cutoff_30 <= e.published_at.replace(tzinfo=None) <= now
    )
    views_prev_30 = sum(
        ep_metrics[e.id]["views"] for e in episodes
        if e.id in ep_metrics and e.published_at and
        cutoff_60 <= e.published_at.replace(tzinfo=None) < cutoff_30
    )
    monthly_decline = bool(views_last_30 > 0 and views_prev_30 > 0 and views_last_30 < views_prev_30)

    # Signal 4 — Engagement drop
    avg_eng = sum(eng_list) / len(eng_list) if eng_list else 0
    last_eng = eng_list[-1] if eng_list else 0
    eng_drop_pct = round((avg_eng - last_eng) / avg_eng * 100, 1) if avg_eng else 0

    # Signal 5 — All stages complete
    em = get_map(db, universe_id)
    current_stage = STAGE_LEGACY_MAP.get(em.current_stage, em.current_stage) if em else "khai_sinh"
    stage_hist_stages = {h.get("stage") for h in (em.stage_history or [])} if em else set()
    # All non-legacy stages in STAGE_ORDER have been in history or current = khai_huyen
    all_stages_complete = current_stage == "khai_huyen"

    analytics = {
        "view_drop_pct":         max(view_drop_pct, 0),
        "consecutive_below_avg": consecutive,
        "monthly_decline":       monthly_decline,
        "engagement_drop_pct":   max(eng_drop_pct, 0),
        "all_stages_complete":   all_stages_complete,
    }

    triggered = detect_signals(db, universe_id, analytics)

    return {
        "status":   "ok",
        "computed": {
            "avg_views":          round(avg_views, 0),
            "last_ep_views":      last_views,
            "view_drop_pct":      view_drop_pct,
            "consecutive_below":  consecutive,
            "monthly_decline":    monthly_decline,
            "engagement_drop_pct": eng_drop_pct,
            "all_stages_complete": all_stages_complete,
            "total_episodes":     len(view_list),
        },
        "triggered": triggered,
        "trigger_count": len(triggered),
    }


# ─── Orchestrator Injection ──────────────────────────────────────────────────

def get_evolution_block(db: Session, universe_id: int) -> str:
    """
    Returns a concise evolution state block for injection into the
    orchestrator system/user message.

    Focus: current stage, character arc progression, challenged laws.
    The full detail is available via the Agent tool phase.
    """
    em = get_map(db, universe_id)
    if em is None or em.confidence_score < 10:
        return ""

    stage_info = SOCIAL_STAGES.get(em.current_stage or "khai_sinh", {})
    lines = [
        "══════════════════════════════════════════",
        "CƠ CẤU TIẾN HÓA — Evolution Framework",
        "══════════════════════════════════════════",
        f"Thế hệ: {em.current_generation or 1} | Giai đoạn: {stage_info.get('emoji','')} {stage_info.get('label', em.current_stage)} ({em.stage_progress or 0}%)",
        f"Mô tả: {stage_info.get('description', '')}",
        f"Cảm xúc khán giả: {stage_info.get('audience_emotion', '')}",
    ]

    # Character arcs summary
    arcs = _normalize_character_arcs(em.character_arcs)
    if arcs:
        lines.append("\nNHÂN VẬT ĐANG TIẾN HÓA:")
        for arc in arcs[:5]:
            pct = arc.get("evolution_pct", 0)
            complete = " ✅" if arc.get("is_complete") else ""
            lines.append(
                f"  • {arc.get('character_name', '?')}: {arc.get('current_state', '?')} "
                f"[{pct}% tiến hóa]{complete}"
            )

    # Challenged / at-risk laws
    laws = _normalize_universe_laws(em.universe_laws)
    challenged = [l for l in laws if l.get("status") in ("challenged", "reformed")]
    if challenged:
        lines.append("\nLUẬT ĐANG BỊ THÁCH THỨC:")
        for l in challenged[:3]:
            lines.append(f"  ⚖️ '{l.get('name', '?')}' — {l.get('challenge_reason', '?')}")

    # Active signals
    signals = _normalize_signals(em.active_signals)
    if signals:
        lines.append("\nTÍN HIỆU TIẾN HÓA ĐANG HOẠT ĐỘNG:")
        for s in signals:
            lines.append(f"  🔔 Cấp {s.get('level')}: {s.get('desc', '')} → {s.get('action', '')}")

    lines.append("══════════════════════════════════════════")
    return "\n".join(lines)


# ─── Full Map Responses ───────────────────────────────────────────────────────

def get_full_map(db: Session, universe_id: int) -> dict:
    em = get_map(db, universe_id)
    if em is None:
        return {
            "has_map": False,
            "universe_id": universe_id,
            "confidence": 0,
            "reference": {
                "stages": SOCIAL_STAGES,
                "stage_order": STAGE_ORDER,
                "signals": SIGNAL_THRESHOLDS,
            },
        }
    d = _map_to_dict(em)
    d["has_map"] = True
    d["reference"] = {
        "stages": SOCIAL_STAGES,
        "stage_order": STAGE_ORDER,
        "signals": SIGNAL_THRESHOLDS,
    }
    d["current_stage_info"] = SOCIAL_STAGES.get(em.current_stage or "khai_sinh", {})
    return d


def get_full_map_for_tool(db: Session, universe_id: int) -> dict:
    """Compact dict for Agent tool calls — includes writing implications."""
    em = get_map(db, universe_id)
    if em is None:
        return {"status": "no_map", "message": "Chưa có dữ liệu tiến hóa cho Universe này."}

    stage_info = SOCIAL_STAGES.get(em.current_stage or "khai_sinh", {})
    arcs = _normalize_character_arcs(em.character_arcs)
    laws = _normalize_universe_laws(em.universe_laws)

    return {
        "status": "ok",
        "generation": em.current_generation or 1,
        "current_stage": em.current_stage,
        "stage_label": stage_info.get("label", ""),
        "stage_description": stage_info.get("description", ""),
        "stage_progress": em.stage_progress or 0,
        "audience_emotion": stage_info.get("audience_emotion", ""),
        "content_strategy": stage_info.get("content_strategy", ""),
        "dramatic_potential": stage_info.get("dramatic_potential", ""),
        "evolution_trigger": stage_info.get("signal_to_advance", ""),
        "character_arcs": [
            {
                "name": a.get("character_name", "?"),
                "evolution_pct": a.get("evolution_pct", 0),
                "current_state": a.get("current_state", "?"),
                "next_milestone": (a.get("milestones") or [{}])[-1].get("event", "") if a.get("milestones") else "",
                "is_complete": a.get("is_complete", False),
            }
            for a in arcs
        ],
        "challenged_laws": [
            {
                "name": l.get("name"),
                "status": l.get("status"),
                "challenge_reason": l.get("challenge_reason"),
                "conflict_level": l.get("conflict_level", 0),
            }
            for l in laws if l.get("status") in ("challenged", "reformed")
        ],
        "active_signals": em.active_signals or [],
        "episode_rules": em.episode_rules or {},
        "generation_dna": em.generation_dna or {},
    }


def get_evolution_guide(db: Session, universe_id: int) -> dict:
    """
    Returns writing guide for current evolution state:
      - What to write this episode (L1 rules)
      - Which characters to evolve
      - Which laws to challenge/reference
      - Stage-appropriate dramatic techniques
      - Cross-module: Failure lessons / Audience pressure / Power Map driver
    """
    em = get_map(db, universe_id)
    if em is None:
        return {"status": "no_map"}

    current_stage_key = STAGE_LEGACY_MAP.get(em.current_stage, em.current_stage) or "khai_sinh"
    stage_info = SOCIAL_STAGES.get(current_stage_key, SOCIAL_STAGES.get(em.current_stage or "khai_sinh", {}))
    arcs = _normalize_character_arcs(em.character_arcs)
    laws = _normalize_universe_laws(em.universe_laws)

    # Characters needing evolution (< 100%, ordered by pct ascending)
    evolving = sorted(
        [a for a in arcs if not a.get("is_complete", False)],
        key=lambda a: a.get("evolution_pct", 0),
    )

    # Laws with highest conflict
    hot_laws = sorted(
        [l for l in laws if l.get("status") in ("active", "challenged")],
        key=lambda l: l.get("conflict_level", 0),
        reverse=True,
    )[:3]

    # Writing rules derived from stage
    writing_rules = [
        f"Giai đoạn {stage_info.get('label', '')}: {stage_info.get('dramatic_potential', '')}",
        f"Cảm xúc mục tiêu của khán giả: {stage_info.get('audience_emotion', '')}",
        f"Strategy: {stage_info.get('content_strategy', '')}",
    ]
    ep_rules = em.episode_rules or {}
    if ep_rules:
        if ep_rules.get("add_focus"):
            writing_rules.append(f"Tập này thêm mới: {ep_rules['add_focus']}")
        if ep_rules.get("improve_focus"):
            writing_rules.append(f"Tập này cải thiện: {ep_rules['improve_focus']}")
        if ep_rules.get("remove_focus"):
            writing_rules.append(f"Tập này bỏ đi: {ep_rules['remove_focus']}")

    # ── CROSS-MODULE: Failure Library → bài học định hướng tiến hóa ─────────
    failure_lessons = []
    try:
        from services import failure_service
        stage_hint = stage_info.get("label", "tiến hóa vũ trụ")
        recent_failures = failure_service.query_failures(
            db, hint=f"tiến hóa {stage_hint}", universe_id=universe_id, top_k=3
        )
        for f in recent_failures:
            failure_lessons.append({
                "lesson":        f.what_happened or "",
                "avoid":         f.prevention or f.what_to_improve or "",
                "failure_type":  f.failure_type.value if f.failure_type else "",
            })
    except Exception:
        pass

    # ── CROSS-MODULE: Audience Demographics → môi trường quyết định tiến hóa nào sống
    audience_pressure = None
    try:
        from services import audience_service
        ap = audience_service.get_profile(db, universe_id)
        if ap:
            age_desc = f"{ap.age_range_min or '?'}-{ap.age_range_max or '?'}"
            audience_pressure = {
                "age_range":  age_desc,
                "platforms":  ap.platforms or [],
                "evolution_hint": (
                    f"Nhân khẩu học {age_desc} trên {', '.join(ap.platforms or [])} "
                    f"→ Tiến hóa phải phù hợp với môi trường này. "
                    + (f"Founder tóm tắt: {ap.founder_summary}" if ap.founder_summary else "Chưa có founder_summary.")
                ),
            }
    except Exception:
        pass

    # ── CROSS-MODULE: Power Map → động lực thúc đẩy tiến hóa xã hội ────────
    power_driver = None
    try:
        from services import power_map_service
        pm = power_map_service.get_map(db, universe_id)
        if pm:
            conflict_type = pm.conflict_type
            power_driver = {
                "conflict_type": conflict_type,
                "conflict_stakes": pm.conflict_stakes,
                "evolution_driver": (
                    f"Xung đột {conflict_type or 'hiện tại'} đang thúc đẩy giai đoạn {stage_info.get('label', '')}. "
                    f"Stakeholders: {pm.conflict_faction_a or '?'} vs {pm.conflict_faction_b or '?'}"
                    if pm.conflict_faction_a else
                    f"Power map chưa đủ chi tiết — thêm conflict_faction_a/b để guide tiến hóa"
                ),
            }
    except Exception:
        pass

    return {
        "status": "ok",
        "writing_rules": writing_rules,
        "characters_to_evolve": [
            {
                "name":          a.get("character_name"),
                "current_state": a.get("current_state"),
                "evolution_pct": a.get("evolution_pct", 0),
                "catalyst":      a.get("catalyst"),
            }
            for a in evolving[:3]
        ],
        "hot_laws": [
            {
                "name":             l.get("name"),
                "conflict_level":   l.get("conflict_level"),
                "challenge_reason": l.get("challenge_reason"),
                "who_suffers":      l.get("who_suffers"),
            }
            for l in hot_laws
        ],
        "stage_info":       stage_info,
        "active_signals":   em.active_signals or [],
        "episode_rules":    ep_rules,
        # Cross-module connections
        "cross_module": {
            "failure_library": {
                "lessons":      failure_lessons,
                "purpose":      "Bài học từ Failure Library → Tiến hóa đúng hướng, không lặp lại lỗi",
            },
            "audience_demographics": {
                "data":         audience_pressure,
                "purpose":      "Nhân khẩu học → Môi trường quyết định tiến hóa nào sống, tiến hóa nào chết",
            },
            "power_map": {
                "data":         power_driver,
                "purpose":      "Chính trị Quyền lực → Động lực thúc đẩy tiến hóa xã hội Vũ trụ",
            },
        },
        "darwin_summary": {
            "variation":   ep_rules.get("add_focus", "Mỗi tập cần 1 thứ mới"),
            "selection":   audience_pressure.get("evolution_hint", "Khán giả chọn lọc — cái phù hợp tồn tại") if audience_pressure else "Khán giả chọn lọc — cái phù hợp tồn tại",
            "inheritance": f"Giữ lại DNA: {em.generation_dna.get('keep', []) if em.generation_dna else 'Chưa có DNA thế hệ — cần setup'}",
        },
    }



# ─── Internal ────────────────────────────────────────────────────────────────

def _map_to_dict(em: EvolutionMap) -> dict:
    return {
        "id":                 em.id,
        "universe_id":        em.universe_id,
        "current_stage":      em.current_stage,
        "stage_progress":     em.stage_progress,
        "stage_history":      _normalize_stage_history(em.stage_history),
        "stage_definitions":  _as_dict(em.stage_definitions),
        "social_tensions":    _normalize_social_tensions(em.social_tensions),
        "episode_rules":      _as_dict(em.episode_rules),
        "episode_history":    _normalize_stage_history(em.episode_history),
        "character_arcs":     _normalize_character_arcs(em.character_arcs),
        "universe_laws":      _normalize_universe_laws(em.universe_laws),
        "current_generation": em.current_generation or 1,
        "generation_dna":     _as_dict(em.generation_dna),
        "generation_history": _normalize_stage_history(em.generation_history),
        "generation_theme":   em.generation_theme or "",
        "evolution_memory":   _normalize_memory(em.evolution_memory),
        "signal_thresholds":  _as_dict(em.signal_thresholds),
        "active_signals":     _normalize_signals(em.active_signals),
        "confidence_score":   em.confidence_score,
        "created_at":         em.created_at.isoformat() if em.created_at else None,
        "updated_at":         em.updated_at.isoformat() if em.updated_at else None,
    }
