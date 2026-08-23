"""
Module 20 — Evolution Map Router (Cơ Cấu Tiến Hóa)

Endpoints:
  GET  /api/evolution/reference                  — static tables (stages, signals)
  GET  /api/evolution/{universe_id}              — full map with stage info
  GET  /api/evolution/{universe_id}/profile      — raw dict for edit form
  PUT  /api/evolution/{universe_id}              — upsert
  GET  /api/evolution/{universe_id}/guide        — writing guide (current stage strategy) + cross-module
  POST /api/evolution/{universe_id}/signal       — inject analytics signal → detect triggers
  POST /api/evolution/{universe_id}/auto-detect  — auto-detect signals from DB analytics
  POST /api/evolution/{universe_id}/advance      — advance social stage
  POST /api/evolution/{universe_id}/next-generation — Cấp 5: Gen N → Gen N+1
  POST /api/evolution/{universe_id}/memory       — add single evolution memory item
  POST /api/evolution/{universe_id}/generate     — AI-parse free-form text → structured fields
"""

import json
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional

from core.deps import get_db, get_current_user
from services import evolution_map_service as svc
from services.gemini_service import generate_text
from utils.json_helpers import extract_json_object

router = APIRouter(prefix="/api/evolution", tags=["evolution-map"])


# ─── Schemas ──────────────────────────────────────────────────────────────────

class EvolutionUpsertBody(BaseModel):
    current_stage:      Optional[str]  = None
    stage_progress:     Optional[int]  = None
    stage_history:      Optional[list] = None
    stage_definitions:  Optional[dict] = None
    social_tensions:    Optional[list] = None
    episode_rules:      Optional[dict] = None
    episode_history:    Optional[list] = None
    character_arcs:     Optional[list] = None
    universe_laws:      Optional[list] = None
    current_generation: Optional[int]  = None
    generation_dna:     Optional[dict] = None
    generation_history: Optional[list] = None
    generation_theme:   Optional[str]  = None
    evolution_memory:   Optional[list] = None
    signal_thresholds:  Optional[dict] = None


class SignalBody(BaseModel):
    view_drop_pct:         Optional[float] = None
    consecutive_below_avg: Optional[int]   = None
    monthly_decline:       Optional[bool]  = None
    engagement_drop_pct:   Optional[float] = None
    all_stages_complete:   Optional[bool]  = None


class GenerateBody(BaseModel):
    text:   str
    aspect: Optional[str] = "all"   # all | social | characters | laws | generation


class MemoryBody(BaseModel):
    tag:         str
    content:     str
    episode_num: Optional[int] = None
    importance:  Optional[str] = "medium"   # high | medium | low


# ─── Endpoints ────────────────────────────────────────────────────────────────

@router.get("/reference")
def get_reference(_user = Depends(get_current_user)):
    """Static reference tables for the frontend."""
    return {
        "stages":      svc.SOCIAL_STAGES,
        "stage_order": svc.STAGE_ORDER,
        "signals":     svc.SIGNAL_THRESHOLDS,
    }


@router.get("/{universe_id}")
def get_full_map(universe_id: int, db: Session = Depends(get_db), _user = Depends(get_current_user)):
    return svc.get_full_map(db, universe_id)


@router.get("/{universe_id}/profile")
def get_profile(universe_id: int, db: Session = Depends(get_db), _user = Depends(get_current_user)):
    em = svc.get_map(db, universe_id)
    if em is None:
        return {"has_map": False, "universe_id": universe_id}
    return {"has_map": True, **svc._map_to_dict(em)}


@router.put("/{universe_id}")
def upsert(
    universe_id: int,
    body: EvolutionUpsertBody,
    db: Session = Depends(get_db),
    current_user = Depends(get_current_user),
):
    data = {k: v for k, v in body.model_dump().items() if v is not None}
    result = svc.upsert_map(db, universe_id, data)
    # LUẬT 1 — ghi trail
    try:
        from services import trail_service
        from models.trail import ActionType
        trail_service.record(
            db=db, actor_id=current_user.id, action_type=ActionType.module_edit,
            detail={"module": "evolution_map", "universe_id": universe_id, "fields": list(data.keys())},
            summary=f"🧬 {current_user.full_name or current_user.username} — Cập nhật Evolution Map Universe #{universe_id}",
            universe_id=universe_id,
        )
    except Exception:
        pass
    return result


@router.get("/{universe_id}/guide")
def get_guide(universe_id: int, db: Session = Depends(get_db), _user = Depends(get_current_user)):
    return svc.get_evolution_guide(db, universe_id)


@router.post("/{universe_id}/signal")
def inject_signal(
    universe_id: int,
    body: SignalBody,
    db: Session = Depends(get_db),
    _user = Depends(get_current_user),
):
    analytics = {k: v for k, v in body.model_dump().items() if v is not None}
    triggered = svc.detect_signals(db, universe_id, analytics)
    return {"triggered": triggered, "count": len(triggered)}


@router.post("/{universe_id}/auto-detect")
def auto_detect_signals(
    universe_id: int,
    db: Session = Depends(get_db),
    _user = Depends(get_current_user),
):
    """
    Tự động phát hiện tín hiệu tiến hóa từ analytics thực tế.
    Không cần nhập tay — hệ thống tự kéo PerformanceMetric và tính toán.
    """
    result = svc.auto_detect_from_analytics(db, universe_id)
    return result


@router.post("/{universe_id}/advance")
def advance_stage(
    universe_id: int,
    db: Session = Depends(get_db),
    current_user = Depends(get_current_user),
):
    result = svc.advance_stage(db, universe_id)
    if result.get("status") == "no_map":
        raise HTTPException(status_code=404, detail="Evolution map chưa được tạo cho Universe này.")
    # Trail recording
    try:
        from services import trail_service
        from models.trail import ActionType
        trail_service.record(
            db=db, actor_id=current_user.id, action_type=ActionType.module_edit,
            universe_id=universe_id,
            detail={"module": "evolution_map", "action": "advance_stage",
                    "previous": result.get("previous"), "new": result.get("new")},
            summary=(
                f"📈 {current_user.full_name or current_user.username} — "
                f"Tiến hóa xã hội: {result.get('previous', '?')} → {result.get('new', '?')}"
            ),
        )
    except Exception:
        pass
    return result


@router.post("/{universe_id}/next-generation")
def next_generation(
    universe_id: int,
    db: Session = Depends(get_db),
    current_user = Depends(get_current_user),
):
    """
    Cấp 5 — Tiến hóa thế hệ: Gen N → Gen N+1.
    Kế thừa DNA, loại bỏ cái bão hòa, thêm tầng sâu mới.
    Chỉ gọi khi Universe đã hoàn thành đủ chu kỳ (Khải Huyền).
    """
    result = svc.trigger_next_generation(db, universe_id, actor_id=current_user.id)
    if result.get("status") == "no_map":
        raise HTTPException(status_code=404, detail="Evolution map chưa được tạo cho Universe này.")
    return result


@router.post("/{universe_id}/memory")
def add_memory(
    universe_id: int,
    body: MemoryBody,
    db: Session = Depends(get_db),
    _user = Depends(get_current_user),
):
    """
    Thêm 1 ký ức tiến hóa vào Evolution Memory.
    Tiến hóa có ký ức = phát triển có chủ đích — không phải đột biến ngẫu nhiên.
    """
    result = svc.add_evolution_memory(
        db, universe_id,
        tag=body.tag, content=body.content,
        episode_num=body.episode_num, importance=body.importance or "medium",
    )
    if result.get("status") == "no_map":
        raise HTTPException(status_code=404, detail="Evolution map chưa được tạo cho Universe này.")
    return result


@router.post("/{universe_id}/generate")
async def generate(
    universe_id: int,
    body: GenerateBody,
    db: Session = Depends(get_db),
    _user = Depends(get_current_user),
):
    """AI-parse free-form text into structured evolution map fields."""
    aspect_instructions = {
        "all":        "Phân tích TOÀN BỘ: giai đoạn xã hội + social tensions, nhân vật arcs, luật lệ, thế hệ + DNA evolution, và ký ức tiến hóa (evolution memory).",
        "social":     "Chỉ phân tích GIAI ĐOẠN XÃ HỘI và social tensions.",
        "characters": "Chỉ phân tích CHARACTER ARCS: nhân vật, trạng thái, catalyst, evolution %.",
        "laws":       "Chỉ phân tích LUẬT LỆ: tên luật, trạng thái, ai hưởng lợi, ai bị hại.",
        "generation": "Chỉ phân tích THẾ HỆ và DNA evolution: giữ lại gì, bỏ gì, thêm gì.",
    }
    aspect_hint = aspect_instructions.get(body.aspect or "all", aspect_instructions["all"])

    system = (
        "Mày là chuyên gia phân tích cấu trúc Universe cho storytelling. "
        "Nhiệm vụ: đọc mô tả tự nhiên và trích xuất structured data cho Evolution Framework. "
        "Chỉ xuất JSON hợp lệ — không markdown, không giải thích."
    )

    prompt = f"""Phân tích mô tả sau và trích xuất thông tin Evolution Framework cho Universe.
{aspect_hint}

MÔ TẢ:
{body.text}

Xuất JSON với các trường sau (chỉ điền những gì có trong mô tả, bỏ trống các trường không có thông tin):
{{
  "current_stage": "khai_sinh|sa_nga|dong_hoang|cuc_thinh|phuc_sinh|khai_huyen",
  "stage_progress": 0-100,
  "social_tensions": [
    {{"id": 1, "description": "mô tả căng thẳng", "faction": "ai gây ra", "intensity": 1-10}}
  ],
  "episode_rules": {{
    "add_focus": "thứ cần thêm mới tập này",
    "improve_focus": "thứ cần cải thiện",
    "remove_focus": "thứ cần bỏ đi"
  }},
  "character_arcs": [
    {{
      "character_name": "tên",
      "initial_state": "trạng thái ban đầu",
      "catalyst": "điều gì thay đổi nhân vật",
      "current_state": "trạng thái hiện tại",
      "evolution_pct": 0-100,
      "milestones": [{{"episode_num": 0, "event": "sự kiện", "state_change": "thay đổi gì"}}],
      "is_complete": false
    }}
  ],
  "universe_laws": [
    {{
      "law_id": 1,
      "name": "tên luật",
      "status": "active|challenged|reformed|abolished",
      "description": "nội dung",
      "origin_stage": "khai_sinh|sa_nga|dong_hoang|cuc_thinh|phuc_sinh|khai_huyen",
      "conflict_level": 1-10,
      "who_benefits": "ai hưởng lợi",
      "who_suffers": "ai bị hại",
      "challenge_reason": "tại sao bị thách thức"
    }}
  ],
  "current_generation": 1,
  "generation_theme": "chủ đề thế hệ",
  "generation_dna": {{
    "keep": ["lore/nhân vật giữ lại"],
    "drop": ["thứ bão hòa cần bỏ"],
    "add":  ["tầng sâu mới cần thêm"],
    "transition_note": "mô tả quá trình chuyển giao"
  }},
  "evolution_memory": [
    {{"tag": "nhãn ngắn (vd: lore_change, character_growth, world_shift)", "content": "nội dung ký ức — sự kiện/bài học/khúc mắc quan trọng đánh dấu bước tiến hóa của Universe", "episode_num": 0, "importance": "high|medium|low"}}
  ]
}}"""

    try:
        raw = await generate_text(prompt, system_instruction=system, temperature=0.3)
    except RuntimeError as e:
        raise HTTPException(status_code=502, detail=f"Lỗi AI provider: {e}")
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Lỗi gọi AI: {e}")

    parsed = extract_json_object(raw)
    if not parsed:
        raise HTTPException(status_code=422, detail="AI không trả về JSON hợp lệ — thử lại với mô tả chi tiết hơn.")

    # Guard: nếu AI không trích xuất được gì (thường do mô tả quá mơ hồ/ngắn) → không ghi đè data cũ bằng rỗng.
    def _has_meaningful(d):
        for v in (d or {}).values():
            if isinstance(v, (list, dict)):
                if v and (any(v.values()) if isinstance(v, dict) else True):
                    return True
            elif isinstance(v, str):
                if v.strip():
                    return True
            elif isinstance(v, (int, float)) and v:
                return True
        return False
    if not _has_meaningful(parsed):
        raise HTTPException(
            status_code=422,
            detail="AI không trích xuất được thông tin từ mô tả — hãy mô tả chi tiết hơn về giai đoạn xã hội, nhân vật, luật lệ hoặc thế hệ.",
        )

    result = svc.upsert_map(db, universe_id, parsed)
    return {"generated": parsed, "saved": result}
