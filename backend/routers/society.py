"""
NOVIVO GENESIS — Xã Hội Vạn Vật Router (Module 4 — Society Layer)

REST API for reading and writing the 4th Orchestrator prompt layer:
  System Prompt = Quy Tắc
  User Message:
    [1] Dòng Thời Gian (arc)
    [2] Xã Hội Vạn Vật ← THIS MODULE
    [3] Thư Viện (RAG)
    [4] Nhân Vật + Hot Memory + Yêu cầu

Endpoints:
  GET  /api/society/{universe_id}                  → full state (society + characters)
  PUT  /api/society/{universe_id}                  → upsert society (all 7 tiers)
  GET  /api/society/{universe_id}/characters        → list characters
  POST /api/society/{universe_id}/characters        → add character
  PUT  /api/society/{universe_id}/characters/{id}   → update character
  DELETE /api/society/{universe_id}/characters/{id} → delete character
  GET  /api/society/{universe_id}/preview           → live Orchestrator block text
  POST /api/society/{universe_id}/generate-template → AI fills all 7 tiers from universe description
"""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from pydantic import BaseModel, Field
from typing import Optional, List, Any
import logging
import json

from core.deps import get_db, get_current_user
from core.ai_errors import ai_http_error
from models.user import User, UserRole
from utils.json_helpers import extract_json_object, safe_json_loads

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/society", tags=["society"])


def _is_founder(user: User) -> bool:
    return user.role == UserRole.admin or (user.company_tier or 4) <= 2


def _require_founder(current_user: User):
    if not _is_founder(current_user):
        raise HTTPException(status_code=403, detail="Founder only")


# ─── Pydantic schemas ─────────────────────────────────────────────────────────

class HierarchyTier(BaseModel):
    tier: int
    name: str
    description: Optional[str] = None
    count: Optional[str] = None  # e.g. "1", "~50", "thousands"


class UpsertSocietyBody(BaseModel):
    supreme_name:          Optional[str]              = None
    supreme_description:   Optional[str]              = None
    angel_tier_notes:      Optional[str]              = None
    protagonist_tier_notes: Optional[str]             = None
    social_hierarchy:      Optional[List[dict]]       = None  # list of HierarchyTier-like dicts
    laws_normal:           Optional[List[str]]        = None
    laws_supreme_taboo:    Optional[str]              = None
    enemy_external:        Optional[str]              = None
    enemy_internal:        Optional[str]              = None
    enemy_invisible:       Optional[str]              = None
    prophet_description:   Optional[str]              = None


class UpsertCharacterBody(BaseModel):
    name:        str
    role:        str = Field(..., description="protagonist|antagonist|supporting|angel|prophet|supreme|location|item")
    description: Optional[str] = None
    first_ep:    Optional[int] = None
    last_status: Optional[str] = None
    is_alive:    bool = True
    metadata:    Optional[dict] = None


# ─── Helpers ──────────────────────────────────────────────────────────────────

def _society_dict(soc) -> dict:
    return {
        "id":                    soc.id,
        "universe_id":           soc.universe_id,
        "supreme_name":          soc.supreme_name,
        "supreme_description":   soc.supreme_description,
        "angel_tier_notes":      soc.angel_tier_notes,
        "protagonist_tier_notes": soc.protagonist_tier_notes,
        "social_hierarchy":      soc.social_hierarchy or [],
        "laws_normal":           soc.laws_normal or [],
        "laws_supreme_taboo":    soc.laws_supreme_taboo,
        "enemy_external":        soc.enemy_external,
        "enemy_internal":        soc.enemy_internal,
        "enemy_invisible":       soc.enemy_invisible,
        "prophet_description":   soc.prophet_description,
        "created_at":            soc.created_at.isoformat() if soc.created_at else None,
        "updated_at":            soc.updated_at.isoformat() if soc.updated_at else None,
    }


def _char_dict(c) -> dict:
    return {
        "id":          c.id,
        "universe_id": c.universe_id,
        "role":        c.role.value if hasattr(c.role, "value") else c.role,
        "name":        c.name,
        "description": c.description,
        "first_ep":    c.first_ep,
        "last_status": c.last_status,
        "is_alive":    c.is_alive,
        "metadata":    c.metadata_,
        "created_at":  c.created_at.isoformat() if c.created_at else None,
    }


def _get_universe(db: Session, universe_id: int):
    from models.universe import Universe
    universe = db.query(Universe).filter(Universe.id == universe_id).first()
    if not universe:
        raise HTTPException(status_code=404, detail=f"Universe {universe_id} not found")
    return universe


# ─── Endpoints ────────────────────────────────────────────────────────────────

@router.get("/{universe_id}")
def get_society(
    universe_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get the full Xã Hội Vạn Vật state: society config + characters grouped by role."""
    from services import society_service
    from models.universe import Universe

    universe = _get_universe(db, universe_id)
    soc = society_service.ensure_society(db, universe)
    chars = society_service.list_characters(db, universe_id)

    # Group characters by role
    by_role: dict[str, list] = {}
    for c in chars:
        role_val = c.role.value if hasattr(c.role, "value") else str(c.role)
        if role_val not in by_role:
            by_role[role_val] = []
        by_role[role_val].append(_char_dict(c))

    return {
        "universe_id":   universe_id,
        "universe_name": universe.name,
        "episode_count": universe.episode_count,
        "society":       _society_dict(soc),
        "characters":    [_char_dict(c) for c in chars],
        "characters_by_role": by_role,
    }


@router.put("/{universe_id}")
def upsert_society(
    universe_id: int,
    body: UpsertSocietyBody,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Update any of the 7-tier society config for a universe (Founder only)."""
    _require_founder(current_user)
    from services import society_service
    _get_universe(db, universe_id)

    soc = society_service.upsert_society(
        db, universe_id,
        supreme_name          = body.supreme_name,
        supreme_description   = body.supreme_description,
        angel_tier_notes      = body.angel_tier_notes,
        protagonist_tier_notes = body.protagonist_tier_notes,
        social_hierarchy      = body.social_hierarchy,
        laws_normal           = body.laws_normal,
        laws_supreme_taboo    = body.laws_supreme_taboo,
        enemy_external        = body.enemy_external,
        enemy_internal        = body.enemy_internal,
        enemy_invisible       = body.enemy_invisible,
        prophet_description   = body.prophet_description,
    )
    return _society_dict(soc)


@router.get("/{universe_id}/characters")
def list_characters(
    universe_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List all characters in a universe."""
    _get_universe(db, universe_id)
    from services import society_service
    chars = society_service.list_characters(db, universe_id)
    return [_char_dict(c) for c in chars]


@router.post("/{universe_id}/characters", status_code=201)
def add_character(
    universe_id: int,
    body: UpsertCharacterBody,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Add a new character (angel / protagonist / prophet / antagonist / etc)."""
    _require_founder(current_user)
    _get_universe(db, universe_id)
    from services import society_service
    try:
        char = society_service.upsert_character(
            db, universe_id,
            name        = body.name,
            role        = body.role,
            description = body.description,
            first_ep    = body.first_ep,
            last_status = body.last_status,
            is_alive    = body.is_alive,
            metadata    = body.metadata,
        )
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e))
    return _char_dict(char)


@router.put("/{universe_id}/characters/{character_id}")
def update_character(
    universe_id: int,
    character_id: int,
    body: UpsertCharacterBody,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Update an existing character."""
    _require_founder(current_user)
    _get_universe(db, universe_id)
    from services import society_service
    try:
        char = society_service.upsert_character(
            db, universe_id,
            character_id = character_id,
            name        = body.name,
            role        = body.role,
            description = body.description,
            first_ep    = body.first_ep,
            last_status = body.last_status,
            is_alive    = body.is_alive,
            metadata    = body.metadata,
        )
    except ValueError as e:
        raise HTTPException(status_code=404 if "not found" in str(e) else 422, detail=str(e))
    return _char_dict(char)


@router.delete("/{universe_id}/characters/{character_id}", status_code=204)
def delete_character(
    universe_id: int,
    character_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Delete a character from the universe society."""
    _require_founder(current_user)
    _get_universe(db, universe_id)
    from services import society_service
    deleted = society_service.delete_character(db, character_id, universe_id)
    if not deleted:
        raise HTTPException(status_code=404, detail=f"Character {character_id} not found")


@router.get("/{universe_id}/preview")
def preview_society_block(
    universe_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Returns the exact Xã Hội Vạn Vật text block the Orchestrator will receive
    in its user message. Useful for Founders to verify what AI sees.
    """
    _get_universe(db, universe_id)
    from services import society_service
    block = society_service.get_society_block(db, universe_id)
    return {
        "universe_id": universe_id,
        "block": block,
        "length": len(block),
        "is_empty": not bool(block.strip()),
    }


# ─── AI Template Generator ────────────────────────────────────────────────────

_GENERATE_TEMPLATE_PROMPT = """
Bạn là chuyên gia thiết kế vũ trụ nội dung cho short video (YouTube Shorts / TikTok / Reels).

Vũ trụ cần thiết kế:
  Tên: {name}
  Thể loại: {genre}
  Mô tả: {description}

Hãy điền vào khuôn 7 tầng XÃ HỘI VẠN VẬT cho vũ trụ này.
Khuôn này là PHỔ QUÁT — áp dụng được cho bất kỳ loại vũ trụ nào (côn trùng, con người, đồ vật, thiên nhiên, robot...).
Chỉ thay nội dung bên trong cho phù hợp với vũ trụ này.

Trả về JSON THUẦN (không có code fence):
{{
  "supreme_name": "Tên/danh hiệu của quyền lực tối cao (1 câu ngắn)",
  "supreme_description": "Mô tả cách thức ẩn mình và tác động của Thượng Đế (2-3 câu)",
  "angel_tier_notes": "Mô tả tổng quát Tầng Thiên Thần — ai họ là, bao nhiêu người, đặc điểm chung (2-3 câu)",
  "protagonist_tier_notes": "Mô tả tổng quát Tầng Con Người — nhân vật chính, ý chí tự do, nguồn xung đột (2-3 câu)",
  "social_hierarchy": [
    {{"tier": 1, "name": "...", "description": "...", "count": "1"}},
    {{"tier": 2, "name": "...", "description": "...", "count": "~5"}},
    {{"tier": 3, "name": "...", "description": "...", "count": "~50"}},
    {{"tier": 4, "name": "...", "description": "...", "count": "~500"}},
    {{"tier": 5, "name": "...", "description": "...", "count": "hàng nghìn"}}
  ],
  "laws_normal": [
    "Luật 1 (ngắn gọn, rõ ràng)",
    "Luật 2",
    "Luật 3"
  ],
  "laws_supreme_taboo": "Điều cấm kỵ tối thượng — vi phạm = drama lớn nhất trong tập đó (1 câu, cụ thể)",
  "enemy_external": "Kẻ thù bên ngoài — ai/cái gì đe dọa từ bên ngoài lãnh thổ (1-2 câu)",
  "enemy_internal": "Kẻ thù bên trong — phái phản bội, mâu thuẫn nội bộ nguy hiểm nhất (1-2 câu)",
  "enemy_invisible": "Kẻ thù vô hình — thiên tai, bệnh dịch, thời gian, quy luật tự nhiên (1-2 câu)",
  "prophet_description": "Mô tả Tiên Tri — nhân vật lạ, luôn đúng, không ai tin, giữ tension dài hạn (2-3 câu)",
  "suggested_characters": [
    {{"name": "Tên nhân vật 1", "role": "supreme", "description": "Mô tả ngắn"}},
    {{"name": "Tên nhân vật 2", "role": "angel", "description": "Mô tả ngắn"}},
    {{"name": "Tên nhân vật 3", "role": "angel", "description": "Mô tả ngắn"}},
    {{"name": "Tên nhân vật 4", "role": "protagonist", "description": "Mô tả ngắn"}},
    {{"name": "Tên nhân vật 5", "role": "antagonist", "description": "Mô tả ngắn"}},
    {{"name": "Tên nhân vật 6", "role": "prophet", "description": "Mô tả ngắn"}}
  ]
}}

Yêu cầu chất lượng:
- Nội dung phải SÁNG TẠO và ĐẶC THÙ cho vũ trụ này — không chung chung
- Mỗi tầng phải tạo ra nguồn xung đột tiềm năng rõ ràng
- Điều cấm kỵ tối thượng phải đủ nghiêm trọng để tạo ra drama kịch tính
- Kẻ thù vô hình phải gắn với thế giới thực của vũ trụ đó
- Tiên Tri phải đủ bí ẩn để maintain mystery nhiều tập
"""


@router.post("/{universe_id}/generate-template")
async def generate_template(
    universe_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    AI-powered template generator: fills all 7 tiers of Xã Hội Vạn Vật
    from the universe's name, genre and description.

    Returns suggested values for ALL tiers + starter characters.
    Does NOT save automatically — frontend shows a preview and lets Founder confirm.
    """
    _require_founder(current_user)
    universe = _get_universe(db, universe_id)

    from services.gemini_service import generate_text
    import re as _re

    prompt = _GENERATE_TEMPLATE_PROMPT.format(
        name=universe.name,
        genre=universe.genre or "Chưa xác định",
        description=universe.description or "Chưa có mô tả",
    )

    try:
        raw = await generate_text(prompt, temperature=0.85)
    except Exception as e:
        raise ai_http_error(e, "sinh khuôn mẫu xã hội")

    data = extract_json_object(raw)
    if not data:
        raise HTTPException(status_code=422, detail="AI returned invalid JSON. Try again.")

    return {
        "universe_id":  universe_id,
        "universe_name": universe.name,
        "template":     data,
        "note": "Đây là GỢI Ý — xem lại và chỉnh sửa trước khi lưu. Nhấn 'Áp dụng' để đưa vào form cấu hình.",
    }


# ─── Apply Template (atomic: save society + bulk create characters) ────────────

class ApplySuggestedChar(BaseModel):
    name:        str
    role:        str = "supporting"
    description: Optional[str] = None


class ApplyTemplateBody(BaseModel):
    society:           dict
    characters:        Optional[List[ApplySuggestedChar]] = []
    create_characters: bool = True


@router.post("/{universe_id}/apply-template")
def apply_template(
    universe_id: int,
    body: ApplyTemplateBody,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Atomically applies an AI-generated template:
      1. Saves society config (all 7 tiers)
      2. Optionally bulk-creates all suggested starter characters

    Both steps are batched into a single DB transaction (commit=False on the
    inner writes, one db.commit() here) — if any character fails validation,
    everything is rolled back and nothing is persisted, including the society
    config change. This matches the "atomic" contract documented on the
    frontend (societyApi.applyTemplate).

    Returns: { society, characters_created, characters }
    """
    _require_founder(current_user)
    _get_universe(db, universe_id)
    from services import society_service

    # Build society kwargs from dict (only known fields)
    known = set(UpsertSocietyBody.model_fields.keys())
    soc_kwargs = {k: v for k, v in body.society.items() if k in known}

    try:
        soc = society_service.upsert_society(db, universe_id, commit=False, **soc_kwargs)

        created_chars = []
        if body.create_characters and body.characters:
            for c in body.characters:
                char = society_service.upsert_character(
                    db, universe_id,
                    name        = c.name,
                    role        = c.role,
                    description = c.description,
                    is_alive    = True,
                    commit      = False,
                )
                created_chars.append(char)

        db.commit()
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=422, detail=f"Áp dụng template thất bại — không có gì được lưu: {e}")

    db.refresh(soc)
    created = []
    for char in created_chars:
        db.refresh(char)
        created.append(_char_dict(char))

    return {
        "universe_id":       universe_id,
        "society":           _society_dict(soc),
        "characters_created": len(created),
        "characters":        created,
    }

