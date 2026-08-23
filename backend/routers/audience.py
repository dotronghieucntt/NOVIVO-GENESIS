"""
Module 18 — Audience Demographics Router

Endpoints:
  GET  /api/audience/{universe_id}               — full audience map (profile + implications)
  GET  /api/audience/{universe_id}/profile       — raw 4-tier profile
  PUT  /api/audience/{universe_id}               — upsert profile (founder manually edits)
  POST /api/audience/{universe_id}/train         — founder trains via free-form text
  POST /api/audience/{universe_id}/auto-update   — sync from PerformanceMetric + CommunitySignal
  GET  /api/audience/tables                      — static reference tables (emotion/technique/platform)
"""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel, Field
from typing import Optional, List, Any

from database import get_db
from core.deps import get_current_user
from services import audience_service as aud_svc
from utils.json_helpers import extract_json_object

router = APIRouter(prefix="/api/audience", tags=["Audience Demographics"])


# ─── Request schemas ──────────────────────────────────────────────────────────

class AudienceUpsertRequest(BaseModel):
    # Tier 1
    age_range_min:   Optional[int]       = None
    age_range_max:   Optional[int]       = None
    gender:          Optional[str]       = None
    target_country_code: Optional[str]   = None
    target_country_name: Optional[str]   = None
    target_market:       Optional[str]   = None
    primary_language:    Optional[str]   = None
    local_references:    Optional[Any]   = None
    local_slang:         Optional[Any]   = None
    cultural_taboos:     Optional[Any]   = None
    localization_notes:  Optional[str]   = None
    locations:       Optional[List[str]] = None
    income_level:    Optional[str]       = None
    occupations:     Optional[List[str]] = None
    education:       Optional[str]       = None
    devices:         Optional[List[str]] = None
    peak_hours:      Optional[List[str]] = None
    platforms:       Optional[List[str]] = None
    # Tier 2
    biggest_fears:   Optional[Any]       = None
    deepest_desires: Optional[Any]       = None
    self_image:      Optional[str]       = None
    desired_image:   Optional[str]       = None
    shame_triggers:  Optional[Any]       = None
    pride_triggers:  Optional[Any]       = None
    watch_motivation:Optional[str]       = None
    # Tier 3
    watch_context:       Optional[Any]   = None
    watch_environment:   Optional[Any]   = None
    share_triggers:      Optional[Any]   = None
    comment_triggers:    Optional[Any]   = None
    post_watch_action:   Optional[str]   = None
    avg_watch_session:   Optional[str]   = None
    binge_pattern:       Optional[str]   = None
    # Tier 4
    subcultures:      Optional[Any]      = None
    cultural_refs:    Optional[Any]      = None
    meme_language:    Optional[Any]      = None
    hated_things:     Optional[Any]      = None
    idols:            Optional[Any]      = None
    aspiration:       Optional[str]      = None
    # Meta
    founder_summary:  Optional[str]      = None


class TrainRequest(BaseModel):
    text: str = Field(..., min_length=10, max_length=5000,
                      description="Founder's free-form description of their audience")


# ─── Endpoints ────────────────────────────────────────────────────────────────

@router.get("/tables")
def get_reference_tables(_user = Depends(get_current_user)):
    """Static reference tables: how demographics affect emotion / technique / platform."""
    return {
        "emotion_by_demo":   aud_svc.EMOTION_BY_DEMO,
        "technique_by_demo": aud_svc.TECHNIQUE_BY_DEMO,
        "platform_by_demo":  aud_svc.PLATFORM_BY_DEMO,
        "event_filter":      aud_svc.EVENT_FILTER_BY_DEMO,
        "market_presets":    aud_svc.MARKET_PRESETS,
    }


@router.get("/{universe_id}")
def get_audience_map(
    universe_id: int,
    db:    Session = Depends(get_db),
    _user          = Depends(get_current_user),
):
    """Full audience map: 4-tier profile + cross-module implications."""
    return aud_svc.get_audience_map(db, universe_id)


@router.get("/{universe_id}/profile")
def get_raw_profile(
    universe_id: int,
    db:    Session = Depends(get_db),
    _user          = Depends(get_current_user),
):
    """Raw 4-tier profile for editing form."""
    profile = aud_svc.get_profile(db, universe_id)
    if not profile:
        return {"universe_id": universe_id, "exists": False}
    from services.audience_service import _profile_to_dict
    return {"universe_id": universe_id, "exists": True, **_profile_to_dict(profile)}


@router.put("/{universe_id}")
def upsert_profile(
    universe_id: int,
    body:  AudienceUpsertRequest,
    db:    Session = Depends(get_db),
    _user          = Depends(get_current_user),
):
    """Create or update the 4-tier audience profile for a universe."""
    data = body.model_dump(exclude_unset=True)
    result = aud_svc.upsert_profile(db, universe_id, data)
    # LUẬT 1 — ghi trail
    try:
        from services import trail_service
        from models.trail import ActionType
        trail_service.record(
            db=db, actor_id=_user.id, action_type=ActionType.module_edit,
            detail={"module": "audience", "universe_id": universe_id, "fields": list(data.keys())},
            summary=f"👥 {_user.full_name or _user.username} — Cập nhật Audience Profile Universe #{universe_id}",
            universe_id=universe_id,
        )
    except Exception:
        pass
    return result


@router.post("/{universe_id}/train")
async def train_from_text(
    universe_id: int,
    body:  TrainRequest,
    db:    Session = Depends(get_db),
    current_user   = Depends(get_current_user),
):
    """
    Founder trains the audience profile via free-form text description.
    Uses Gemini to parse and extract structured 4-tier data.
    """
    parsed = await _parse_founder_text(body.text, universe_id)
    if not parsed:
        raise HTTPException(
            status_code=422,
            detail="AI không trích xuất được thông tin từ mô tả — hãy mô tả chi tiết hơn.",
        )
    result = aud_svc.upsert_profile(db, universe_id, {
        **parsed,
        "founder_summary": body.text,
    })
    # LUẬT 1 — ghi trail
    try:
        from services import trail_service
        from models.trail import ActionType
        trail_service.record(
            db=db, actor_id=current_user.id, action_type=ActionType.audience_trained,
            detail={"universe_id": universe_id, "text_length": len(body.text), "parsed_fields": list(parsed.keys())},
            summary=f"👥 {current_user.full_name or current_user.username} — Train Audience Profile Universe #{universe_id}",
            universe_id=universe_id,
        )
    except Exception:
        pass
    return {
        "parsed_fields": list(parsed.keys()),
        "confidence": result.get("confidence_score"),
        "profile": result,
    }


@router.post("/{universe_id}/auto-update")
def auto_update_from_analytics(
    universe_id: int,
    db:    Session = Depends(get_db),
    _user          = Depends(get_current_user),
):
    """
    Nguồn 2 — tự động phân tích data thực tế:
    PerformanceMetric (retention, watch_time, drop_second) +
    CommunitySignal (sentiment, archetype, topic_tags) →
    cập nhật auto_insights + behavioral fields.
    """
    return aud_svc.auto_update_from_analytics(db, universe_id)


async def _parse_founder_text(text: str, universe_id: int) -> dict:
    """
    Parse free-form founder description into a FULL 4-tier profile.
    AI phải điền TẤT CẢ trường: rõ trong mô tả → dùng nguyên; không rõ → suy luận
    hợp lý theo ngữ cảnh, để founder có bản nháp đầy đủ để xem & chỉnh sửa.
    """
    from services.gemini_service import generate_text
    import logging

    prompt = f"""Bạn là chuyên gia phân tích nhân khẩu học khán giả. Founder mô tả khán giả Universe của họ:

"{text}"

Nhiệm vụ: chuyển thành JSON hồ sơ 4 TẦNG. Điền TẤT CẢ các trường theo nguyên tắc:
- Trường được NÓI RÕ trong mô tả → dùng chính xác giá trị đó.
- Trường KHÔNG được nhắc → SUY LUẬN một giá trị HỢP LÝ dựa trên ngữ cảnh (tuổi, giới, nghề, nền tảng, hoàn cảnh xem...). VD: "nữ 25-40 văn phòng xem TikTok tối muộn" → devices ["Điện thoại"], watch_environment ["Giường"], meme_language ["Trend TikTok", "Slang Gen Z"], peak_hours ["21:00-23:00"]...
- CHỈ để null khi thực sự không có manh mối nào để suy luận.
- Mọi giá trị TIẾNG VIỆT, cụ thể, ngắn gọn. List = mảng string; string = 1 câu cụ thể.
- Nếu founder nói rõ quốc gia/thị trường thì điền target_country/market. Nếu chỉ có manh mối rất rõ như "khán giả Việt Nam" thì suy ra VN/vi; nếu mơ hồ thì để null, không bịa slang/taboo nhạy cảm.

{{
  "age_range_min": int,
  "age_range_max": int,
  "gender": "Nam" | "Nữ" | "Hỗn hợp",
  "target_country_code": "VN" | "US" | "GB" | "JP" | "KR" | "TH" | "ID" | "PH" | "GLOBAL" | null,
  "target_country_name": "Việt Nam" | "United States" | "Japan" | null,
  "target_market": "Vietnam Gen Z" | "US Vietnamese diaspora" | "SEA English-speaking" | null,
  "primary_language": "vi" | "en-US" | "ja" | "ko" | null,
  "local_references": ["reference địa phương nên dùng"],
  "local_slang": ["slang/meme/cụm từ địa phương nếu được nói rõ hoặc rất chắc"],
  "cultural_taboos": ["chủ đề/cách nói cần tránh nếu có manh mối rõ"],
  "localization_notes": "ghi chú ngắn về giọng văn thị trường mục tiêu",
  "locations": ["TP.HCM", "Hà Nội"],
  "income_level": "Thấp" | "Trung bình" | "Khá" | "Cao",
  "occupations": ["..."],
  "education": "Đại học" | "Cao đẳng" | "Phổ thông" | "...",
  "devices": ["Điện thoại", "Máy tính", "Tablet"],
  "peak_hours": ["21:00-23:00"],
  "platforms": ["TikTok", "YouTube", "Facebook", "Instagram", "YouTube Shorts"],
  "biggest_fears": ["..."],
  "deepest_desires": ["..."],
  "self_image": "họ thấy bản thân là ai — 1 câu",
  "desired_image": "họ muốn được thấy là ai — 1 câu",
  "shame_triggers": ["điều làm họ xấu hổ"],
  "pride_triggers": ["điều làm họ tự hào"],
  "watch_motivation": "tại sao họ xem — 1 câu",
  "watch_context": ["một mình", "nghỉ giải lao"],
  "watch_environment": ["Giường", "Toilet", "Xe bus"],
  "share_triggers": ["khi nào họ share"],
  "comment_triggers": ["khi nào họ bình luận"],
  "post_watch_action": "làm gì sau khi xem — 1 câu",
  "avg_watch_session": "10-20 phút",
  "binge_pattern": "xem liên tục bao lâu — 1 câu",
  "subcultures": ["nhóm văn hóa họ thuộc về"],
  "cultural_refs": ["biểu tượng, trend, idol họ theo"],
  "meme_language": ["cách họ dùng meme/slang"],
  "hated_things": ["điều họ ghét"],
  "idols": ["ai là thần tượng"],
  "aspiration": "họ muốn trở thành ai — 1 câu"
}}

Chỉ xuất JSON thuần túy, không giải thích."""

    try:
        data = extract_json_object(await generate_text(prompt, temperature=0.4), {})
        cleaned = {}
        for k, v in data.items():
            if v is None:
                continue
            if isinstance(v, (list, str)) and len(v) == 0:
                continue
            cleaned[k] = v
        return cleaned
    except Exception as exc:
        logging.getLogger(__name__).warning(f"[AudienceParse] Failed to parse: {exc}")
        return {}
