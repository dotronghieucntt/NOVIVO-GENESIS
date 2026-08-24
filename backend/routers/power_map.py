"""
Module 19 — Power Map Router (Chính Trị / Quyền Lực / Giai Cấp)

Endpoints:
  GET  /api/power/{universe_id}             — full map (hierarchy + conflict + philosophy)
  GET  /api/power/{universe_id}/profile     — raw map for edit form
  PUT  /api/power/{universe_id}             — upsert map
  GET  /api/power/{universe_id}/philosophy  — Tầng 3 guide (beliefs → content angles)
  GET  /api/power/reference                 — static reference tables
  POST /api/power/{universe_id}/generate    — AI-generate power laws / beliefs from free-form text
"""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel, Field
from typing import Optional, List, Any

from database import get_db
from core.ai_errors import ai_http_error
from core.deps import get_current_user, require_tier
from services import power_map_service as pm_svc

router = APIRouter(prefix="/api/power", tags=["Power Map"])


# ─── Request schemas ──────────────────────────────────────────────────────────

class PowerHierarchyItem(BaseModel):
    label:       Optional[str] = None
    entity_name: Optional[str] = None
    description: Optional[str] = None
    example:     Optional[str] = None

class ClassDefinitionItem(BaseModel):
    level:       Optional[int]  = None
    name:        Optional[str]  = None
    description: Optional[str]  = None
    symbol:      Optional[str]  = None
    examples:    Optional[List[str]] = None

class FounderBeliefItem(BaseModel):
    belief:              Optional[str] = None
    universe_expression: Optional[str] = None
    content_angle:       Optional[str] = None

class PowerMapUpsertRequest(BaseModel):
    # Tầng 1A — Power hierarchy
    power_absolute:   Optional[Any] = None
    power_indirect:   Optional[Any] = None
    power_executive:  Optional[Any] = None
    power_commons:    Optional[Any] = None
    # Tầng 1B — Class system
    class_count:       Optional[int]        = Field(None, ge=2, le=10)
    class_mobility:    Optional[str]        = None   # easy / hard / impossible
    class_symbols:     Optional[Any]        = None
    class_definitions: Optional[List[Any]]  = None
    # Tầng 1C — Conflict
    conflict_type:      Optional[str] = None  # vertical / horizontal / internal / multi
    conflict_faction_a: Optional[str] = None
    conflict_faction_b: Optional[str] = None
    conflict_balance:   Optional[str] = None
    conflict_stakes:    Optional[str] = None
    conflict_trigger:   Optional[str] = None
    power_laws:         Optional[List[str]] = None
    # Tầng 2 — Company
    company_tiers:  Optional[List[Any]] = None
    company_laws:   Optional[List[Any]] = None
    # Tầng 3 — Philosophy
    founder_beliefs:    Optional[List[Any]] = None
    philosophy_summary: Optional[str]       = None
    philosophy_brand:   Optional[str]       = None

class GenerateRequest(BaseModel):
    text:   str = Field(..., min_length=10, description="Free-form Founder description")
    aspect: Optional[str] = "all"  # "conflict" | "philosophy" | "laws" | "all"


# ─── Endpoints ────────────────────────────────────────────────────────────────

@router.get("/reference")
def get_reference_tables(_user = Depends(get_current_user)):
    """Static reference tables: conflict dynamics, default company tiers/laws."""
    return {
        "conflict_dynamics":     pm_svc.CONFLICT_DYNAMICS,
        "arc_conflict_guide":    pm_svc.ARC_CONFLICT_GUIDE,
        "default_company_tiers": pm_svc.DEFAULT_COMPANY_TIERS,
        "default_company_laws":  pm_svc.DEFAULT_COMPANY_LAWS,
        "conflict_types": [
            {"value": "vertical",   "label": "Xung đột dọc",   "description": "Giai cấp thấp vs cao"},
            {"value": "horizontal", "label": "Xung đột ngang",  "description": "2 thế lực ngang sức"},
            {"value": "internal",   "label": "Xung đột nội tâm","description": "Quyền lực vs Lương tâm"},
            {"value": "multi",      "label": "Đa tuyến",         "description": "Nhiều loại đồng thời"},
        ],
        "mobility_options": [
            {"value": "easy",        "label": "Dễ di chuyển"},
            {"value": "hard",        "label": "Cực kỳ khó"},
            {"value": "impossible",  "label": "Bất khả thi"},
        ],
    }


@router.get("/{universe_id}")
def get_full_map(
    universe_id: int,
    db: Session = Depends(get_db),
    current_user = Depends(get_current_user),
):
    """Full power map with implications for the frontend dashboard."""
    return pm_svc.get_full_map(db, universe_id)


@router.get("/{universe_id}/profile")
def get_raw_profile(
    universe_id: int,
    db: Session = Depends(get_db),
    current_user = Depends(get_current_user),
):
    """Raw power map data for the edit form."""
    pm = pm_svc.get_map(db, universe_id)
    if not pm:
        return {"universe_id": universe_id, "has_map": False, "map": None}
    return {"universe_id": universe_id, "has_map": True, "map": pm_svc._map_to_dict(pm)}


@router.put("/{universe_id}")
def upsert_map(
    universe_id: int,
    body: PowerMapUpsertRequest,
    db: Session = Depends(get_db),
    current_user = Depends(get_current_user),
):
    """Create or update the power map for a universe."""
    data = {k: v for k, v in body.model_dump().items() if v is not None}
    result = pm_svc.upsert_map(db, universe_id, data)
    # LUẬT 1 — ghi trail
    try:
        from services import trail_service
        from models.trail import ActionType
        trail_service.record(
            db=db, actor_id=current_user.id, action_type=ActionType.module_edit,
            detail={"module": "power_map", "universe_id": universe_id, "fields": list(data.keys())},
            summary=f"🗺️ {current_user.full_name or current_user.username} — Cập nhật Power Map Universe #{universe_id}",
            universe_id=universe_id,
        )
    except Exception:
        pass
    return {"success": True, "map": result}


@router.get("/{universe_id}/philosophy")
def get_philosophy_guide(
    universe_id: int,
    db: Session = Depends(get_db),
    current_user = Depends(get_current_user),
):
    """Tầng 3 — how Founder beliefs translate into content angles and writing rules."""
    return pm_svc.get_philosophy_guide(db, universe_id)


@router.post("/{universe_id}/generate")
async def generate_from_text(
    universe_id: int,
    body: GenerateRequest,
    db: Session = Depends(get_db),
    current_user = Depends(get_current_user),
):
    """
    AI-assisted generation of power map fields from free-form Founder description.
    Parses conflict structure, class system, power laws, and philosophy beliefs.
    """
    from services.gemini_service import generate_text
    from utils.json_helpers import extract_json_object

    aspect_instructions = {
        "conflict": (
            "Trích xuất: loại xung đột (vertical/horizontal/internal/multi), "
            "mô tả Phe A và Phe B, cân bằng quyền lực hiện tại (ví dụ: 60-40), "
            "điều gì đang bị đe dọa (stakes), và cái gì châm ngòi xung đột."
        ),
        "philosophy": (
            "Trích xuất: 3-5 niềm tin cốt lõi của Founder (beliefs), "
            "cách mỗi belief được thể hiện trong Vũ trụ (universe_expression), "
            "và góc độ nội dung cụ thể để thể hiện belief đó (content_angle). "
            "Cũng trích xuất philosophy_summary (1-2 câu) và philosophy_brand "
            "(câu slogan ngắn như Disney's 'dreams come true')."
        ),
        "laws": (
            "Trích xuất 3-5 luật quyền lực trong Vũ trụ — những nguyên tắc vận hành "
            "của xã hội trong Universe này. Ví dụ: 'Kẻ nắm thông tin nắm quyền lực'."
        ),
        "all": (
            "Trích xuất TẤT CẢ: 4 tầng quyền lực (Tuyệt đối/Gián tiếp/Thực thi/Đại chúng — mỗi tầng có entity_name + label + description), "
            "loại xung đột, phe phái, cân bằng, stakes, trigger, "
            "hệ thống giai cấp (số lượng, ký hiệu thị giác class_symbols, định nghĩa từng tầng), "
            "luật quyền lực, và triết lý Founder (beliefs + universe_expression + content_angle + summary + brand)."
        ),
    }

    aspect = body.aspect if body.aspect in aspect_instructions else "all"
    instruction_detail = aspect_instructions[aspect]

    prompt = f"""Phân tích mô tả sau về cấu trúc quyền lực / chính trị của một Vũ trụ nội dung:

---
{body.text}
---

{instruction_detail}

Trả về JSON theo schema phù hợp. TUYỆT ĐỐI chỉ xuất JSON, không có gì khác.

Schema cho "all":
{{
  "power_absolute": {{"entity_name": "tên thực thể nắm quyền TUYỆT ĐỐI (vô hình, không ai thấy mặt, vd: Hội đồng bóng tối)", "label": "nhãn tiếng Anh ngắn", "description": "mô tả quyền lực"}},
  "power_indirect": {{"entity_name": "tên hội đồng/tổ chức nắm quyền GIÁN TIẾP (bị ràng buộc bởi luật)", "label": "...", "description": "..."}},
  "power_executive": {{"entity_name": "tên tầng THỰC THI quyền lực hữu hình hàng ngày", "label": "...", "description": "..."}},
  "power_commons": {{"entity_name": "tên nhóm ĐẠI CHÚNG (số đông, không có quyền cá nhân)", "label": "...", "description": "..."}},
  "conflict_type": "vertical|horizontal|internal|multi",
  "conflict_faction_a": "string",
  "conflict_faction_b": "string",
  "conflict_balance": "string, ví dụ: 60-40 nghiêng về phe A",
  "conflict_stakes": "string",
  "conflict_trigger": "string",
  "class_count": number,
  "class_mobility": "easy|hard|impossible",
  "class_symbols": {{"description": "mô tả ký hiệu thị giác phân biệt giai cấp: màu sắc, vật phẩm, trang phục, ngôn ngữ đặc trưng mỗi tầng"}},
  "class_definitions": [
    {{"level": 1, "name": "string", "description": "string", "symbol": "emoji hoặc ký hiệu ngắn"}}
  ],
  "power_laws": ["string", "string", "string"],
  "founder_beliefs": [
    {{
      "belief": "string",
      "universe_expression": "string",
      "content_angle": "string"
    }}
  ],
  "philosophy_summary": "string",
  "philosophy_brand": "string"
}}"""

    try:
        raw = await generate_text(prompt, temperature=0.4)
    except Exception as e:
        raise ai_http_error(e, "sinh bản đồ quyền lực")

    parsed = extract_json_object(raw)
    if not parsed:
        raise HTTPException(status_code=422, detail="AI không trả về JSON hợp lệ — thử lại.")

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
            detail="AI không trích xuất được thông tin từ mô tả — hãy mô tả chi tiết hơn về tầng quyền lực, phe phái, giai cấp hoặc triết lý.",
        )

    # Upsert the parsed data
    result = pm_svc.upsert_map(db, universe_id, parsed)
    return {"success": True, "parsed": parsed, "map": result}


# ─── TẦNG 2: LUẬT 2+3+4 — Company governance endpoints ──────────────────────

@router.get("/company/leaderboard")
def get_leaderboard(
    days: int = 30,
    db: Session = Depends(get_db),
    _user = Depends(get_current_user),
):
    """
    LUẬT 2 — QUYỀN LỰC THEO KẾT QUẢ:
    Xếp hạng nhân sự theo kết quả thực tế (win_rate từ outcome trail).
    Không phải thâm niên. Không phải quan hệ. Chỉ theo data.
    """
    from services import trail_service
    return {
        "period_days":    days,
        "leaderboard":    trail_service.get_results_leaderboard(db, days=days),
        "tier_requirements": trail_service.TIER_REQUIREMENTS,
        "law":  "Quyền lực theo kết quả — ai tạo ra kết quả tốt hơn được hệ thống tự động công nhận",
    }


@router.get("/company/tier-check/{user_id}")
def check_tier_advancement(
    user_id: int,
    db: Session = Depends(get_db),
    _user = Depends(get_current_user),
):
    """
    LUẬT 4 — LEO THANG THEO LỘ TRÌNH:
    Kiểm tra xem user có đủ điều kiện lên tầng cao hơn không.
    Không phải do Founder thích — chỉ theo tiêu chuẩn hệ thống đặt ra.
    """
    from services import trail_service
    return trail_service.check_tier_advancement(db, user_id)


@router.post("/company/promote/{user_id}")
def promote_user(
    user_id: int,
    db: Session = Depends(get_db),
    # Founder/admin only. This endpoint lowers `company_tier`, which is exactly what
    # require_tier() gates on, so with a plain login check any staff member could
    # call it on themselves and climb to Tier 1 — unlocking every tier-gated
    # feature in the app. The UI never calls it, so the hole was invisible.
    current_user = Depends(require_tier(1)),
):
    """
    LUẬT 4 — Thực hiện lên tầng sau khi pass check.
    Ghi trail. Founder confirm — hệ thống đã xác nhận đủ điều kiện.
    """
    from services import trail_service
    return trail_service.promote_user(db, user_id, promoted_by_id=current_user.id)


@router.get("/{universe_id}/giao-thoa")
def get_giao_thoa_synthesis(
    universe_id: int,
    db: Session = Depends(get_db),
    _user = Depends(get_current_user),
):
    """
    TẦNG 3 — GIAO THOA:
    Hiển thị sự nhất quán giữa triết lý công ty và triết lý Vũ trụ.

    Founder tin gì trong vận hành → phải được phản chiếu trong cốt truyện Vũ trụ.
    Đây là DNA không thể copy.
    """
    pm = pm_svc.get_map(db, universe_id)

    company_laws = pm_svc.DEFAULT_COMPANY_LAWS  # 4 luật cứng của hệ thống NOVIVO GENESIS

    # Universe power laws
    universe_laws = pm.power_laws if pm and pm.power_laws else []
    universe_beliefs = pm.founder_beliefs if pm and pm.founder_beliefs else []

    # Show mapping: company law → corresponding universe expression
    mapping = []
    for company_law in company_laws:
        # Find matching universe_expression from beliefs that resonates with this law
        matching_belief = None
        for belief in universe_beliefs:
            if isinstance(belief, dict):
                expr = (belief.get("universe_expression") or "").lower()
                cname = company_law["name"].lower()
                # Fuzzy match: look for related keywords
                if any(kw in expr for kw in cname.split()[:2]):
                    matching_belief = belief
                    break
        mapping.append({
            "company_law":        company_law,
            "universe_reflection": matching_belief,
            "is_aligned":         matching_belief is not None,
            "gap_note": (
                None if matching_belief else
                f"Chưa có universe expression phản chiếu luật '{company_law['name']}' — "
                f"thêm một belief vào Power Map để lấp gap này."
            ),
        })

    aligned = sum(1 for m in mapping if m["is_aligned"])
    giao_thoa_score = round(aligned / len(mapping) * 100) if mapping else 0

    return {
        "universe_id":      universe_id,
        "giao_thoa_score":  giao_thoa_score,
        "philosophy_brand": pm.philosophy_brand if pm else None,
        "philosophy_summary": pm.philosophy_summary if pm else None,
        "mapping":          mapping,
        "universe_power_laws": universe_laws,
        "conclusion": (
            "🔥 Triết lý nhất quán hoàn toàn — DNA không thể copy."
            if giao_thoa_score == 100 else
            f"⚠️ {100 - giao_thoa_score}% luật công ty chưa được phản chiếu vào Vũ trụ. "
            f"Thêm founder_beliefs vào Power Map để tăng giao thoa."
        ),
    }

