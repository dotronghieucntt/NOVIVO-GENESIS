"""
NOVIVO GENESIS Universe Engine — Universe Router (Tầng 1: Tàng Kinh Các)

Manages:
  - ViralRules (Bộ Luật Máu)
  - Universes (Sổ Sinh Tử)
  - Characters / Locations / Items per Universe
"""

import re
from typing import Optional
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session

from core.deps import get_current_user, require_admin, require_menu
from database import get_db
from models.user import User
from models.universe import (
    RuleCategory, ViralRule,
    Universe, UniverseStatus, TargetPlatform,
    UniverseCharacter, CharacterRole,
    MacroArc, SeasonArc, ViralFormula, FormulaType,
)

router = APIRouter(prefix="/api/universe", tags=["universe"])


# ──────────────────────────────────────────────
# SCHEMAS
# ──────────────────────────────────────────────

class ViralRuleCreate(BaseModel):
    category:    RuleCategory
    title:       str
    description: str
    constraint:  Optional[dict] = None
    priority:    int = 1
    is_active:   bool = True


class ViralRuleUpdate(BaseModel):
    category:    Optional[RuleCategory] = None
    title:       Optional[str] = None
    description: Optional[str] = None
    constraint:  Optional[dict] = None
    priority:    Optional[int] = None
    is_active:   Optional[bool] = None


class UniverseCreate(BaseModel):
    name:               str
    description:        Optional[str] = None
    genre:              Optional[str] = None
    platform:           Optional[str] = None
    target_platform:    Optional[TargetPlatform] = None
    lore_summary:       Optional[str] = None
    voice_profile:      Optional[dict] = None
    visual_style:       Optional[dict] = None
    library_source:     Optional[str] = "external"  # "external"|"none"


class UniverseUpdate(BaseModel):
    name:               Optional[str] = None
    description:        Optional[str] = None
    genre:              Optional[str] = None
    platform:           Optional[str] = None
    target_platform:    Optional[TargetPlatform] = None
    status:             Optional[UniverseStatus] = None
    lore_summary:       Optional[str] = None
    voice_profile:      Optional[dict] = None
    visual_style:       Optional[dict] = None
    conflict_level:     Optional[int] = None
    library_source:     Optional[str] = None  # "external"|"none"


class CharacterCreate(BaseModel):
    role:        CharacterRole = CharacterRole.supporting
    name:        str
    description: Optional[str] = None
    first_ep:    Optional[int] = None
    last_status: Optional[str] = None
    is_alive:    bool = True
    metadata:    Optional[dict] = None


class CharacterUpdate(BaseModel):
    role:        Optional[CharacterRole] = None
    name:        Optional[str] = None
    description: Optional[str] = None
    last_status: Optional[str] = None
    is_alive:    Optional[bool] = None
    metadata:    Optional[dict] = None


# ──────────────────────────────────────────────
# HELPERS
# ──────────────────────────────────────────────

def _slugify(text: str) -> str:
    text = text.lower().strip()
    text = re.sub(r"[^\w\s-]", "", text)
    text = re.sub(r"[\s_-]+", "-", text)
    return text[:64]


def _rule_out(r: ViralRule) -> dict:
    return {
        "id": r.id, "category": r.category.value, "title": r.title,
        "description": r.description, "constraint": r.constraint,
        "priority": r.priority, "is_active": r.is_active,
        "created_at": r.created_at.isoformat() if r.created_at else None,
    }


def _universe_out(u: Universe) -> dict:
    return {
        "id": u.id, "name": u.name, "slug": u.slug,
        "description": u.description, "genre": u.genre, "platform": u.platform,
        "niche": u.genre,  # alias for dashboard display
        "target_platform": u.target_platform.value if u.target_platform else None,
        "status": u.status.value, "conflict_level": u.conflict_level,
        "episode_count": u.episode_count, "lore_summary": u.lore_summary,
        "voice_profile": u.voice_profile, "visual_style": u.visual_style,
        "library_source": u.library_source or "external",
        "macro_arc_stage": u.macro_arc.current_stage.value if u.macro_arc and u.macro_arc.current_stage else "khai_sinh",
        "created_at": u.created_at.isoformat() if u.created_at else None,
        "updated_at": u.updated_at.isoformat() if u.updated_at else None,
    }


def _char_out(c: UniverseCharacter) -> dict:
    return {
        "id": c.id, "universe_id": c.universe_id, "role": c.role.value,
        "name": c.name, "description": c.description, "first_ep": c.first_ep,
        "last_status": c.last_status, "is_alive": c.is_alive,
        "metadata": c.metadata_, "created_at": c.created_at.isoformat() if c.created_at else None,
    }


# ──────────────────────────────────────────────
# VIRAL RULES (BỘ LUẬT MÁU)
# ──────────────────────────────────────────────

@router.get("/rules")
def list_rules(
    category: Optional[str] = None,
    active_only: bool = False,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    q = db.query(ViralRule)
    if category:
        q = q.filter(ViralRule.category == category)
    if active_only:
        q = q.filter(ViralRule.is_active == True)  # noqa: E712
    rules = q.order_by(ViralRule.priority.desc()).all()
    return [_rule_out(r) for r in rules]


@router.post("/rules", status_code=201)
def create_rule(
    body: ViralRuleCreate,
    db: Session = Depends(get_db),
    user: User = Depends(require_admin),
):
    rule = ViralRule(**body.model_dump())
    db.add(rule)
    db.commit()
    db.refresh(rule)
    # Auto-index into Universe Memory
    try:
        from services.universe_memory_service import index_viral_rule
        index_viral_rule(rule)
    except Exception:
        pass
    try:
        from services.observability_service import log_change
        from models.universe import ChangeType
        log_change(db, module="rules", change_type=ChangeType.added,
                   entity_type="ViralRule", entity_id=rule.id,
                   entity_title=rule.title, reason="Thêm mới", author="admin")
    except Exception:
        pass
    return _rule_out(rule)


@router.patch("/rules/{rule_id}")
def update_rule(
    rule_id: int,
    body: ViralRuleUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    rule = db.query(ViralRule).filter(ViralRule.id == rule_id).first()
    if not rule:
        raise HTTPException(404, "Rule not found")
    updates = body.model_dump(exclude_none=True)
    old_vals = {k: getattr(rule, k, None) for k in updates}
    for k, v in updates.items():
        setattr(rule, k, v)
    rule.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(rule)
    # Auto-index updated rule
    try:
        from services.universe_memory_service import index_viral_rule
        index_viral_rule(rule)
    except Exception:
        pass
    try:
        from services.observability_service import log_change
        from models.universe import ChangeType
        log_change(db, module="rules", change_type=ChangeType.updated,
                   entity_type="ViralRule", entity_id=rule.id,
                   entity_title=rule.title, old_value=old_vals,
                   new_value=updates, reason="Cập nhật", author="admin")
    except Exception:
        pass
    return _rule_out(rule)


@router.delete("/rules/{rule_id}", status_code=204)
def delete_rule(
    rule_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    rule = db.query(ViralRule).filter(ViralRule.id == rule_id).first()
    if not rule:
        raise HTTPException(404, "Rule not found")
    title = rule.title
    db.delete(rule)
    db.commit()
    try:
        from services.observability_service import log_change
        from models.universe import ChangeType
        log_change(db, module="rules", change_type=ChangeType.removed,
                   entity_type="ViralRule", entity_id=rule_id,
                   entity_title=title, reason="Xóa", author="admin")
    except Exception:
        pass


# ──────────────────────────────────────────────
# UNIVERSES (SỔ SINH TỬ)
# ──────────────────────────────────────────────

@router.get("/universes")
def list_universes(
    status: Optional[str] = None,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    q = db.query(Universe)
    if status:
        q = q.filter(Universe.status == status)
    universes = q.order_by(Universe.created_at.desc()).all()
    return [_universe_out(u) for u in universes]


@router.get("/universes/{universe_id}")
def get_universe(
    universe_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    u = db.query(Universe).filter(Universe.id == universe_id).first()
    if not u:
        raise HTTPException(404, "Universe not found")
    result = _universe_out(u)
    result["characters"] = [_char_out(c) for c in u.characters]
    return result


@router.post("/universes", status_code=201)
def create_universe(
    body: UniverseCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_menu("/universe")),
):
    """Create a new universe. Requires authentication (no admin role needed)."""
    slug = _slugify(body.name)
    # Ensure slug uniqueness
    base_slug, suffix = slug, 1
    while db.query(Universe).filter(Universe.slug == slug).first():
        slug = f"{base_slug}-{suffix}"
        suffix += 1

    u = Universe(slug=slug, **body.model_dump())
    db.add(u)
    db.commit()
    db.refresh(u)
    return _universe_out(u)


@router.patch("/universes/{universe_id}")
def update_universe(
    universe_id: int,
    body: UniverseUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    u = db.query(Universe).filter(Universe.id == universe_id).first()
    if not u:
        raise HTTPException(404, "Universe not found")
    data = body.model_dump(exclude_none=True)
    if "conflict_level" in data:
        data["conflict_level"] = min(10, max(0, data["conflict_level"]))
    for k, v in data.items():
        setattr(u, k, v)
    u.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(u)
    return _universe_out(u)


@router.delete("/universes/{universe_id}", status_code=204)
def delete_universe(
    universe_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    u = db.query(Universe).filter(Universe.id == universe_id).first()
    if not u:
        raise HTTPException(404, "Universe not found")

    # Universe.characters/episodes/macro_arc/seasons/society cascade via ORM
    # relationships (see models/universe.py), but AudienceProfile, PowerMap,
    # EvolutionMap and UniverseCalendar live in their own model modules with
    # no cascade wired back to Universe — and SQLite FK enforcement is off in
    # this project (no PRAGMA foreign_keys=ON), so without this they'd be
    # silently left behind as orphaned rows pointing at a deleted universe_id.
    from models.audience_profile import AudienceProfile
    from models.power_map import PowerMap
    from models.evolution_map import EvolutionMap
    from models.calendar import UniverseCalendar, CalendarMilestone, WeeklyPlan, SpecialEvent
    db.query(AudienceProfile).filter(AudienceProfile.universe_id == universe_id).delete()
    db.query(PowerMap).filter(PowerMap.universe_id == universe_id).delete()
    db.query(EvolutionMap).filter(EvolutionMap.universe_id == universe_id).delete()
    cal = db.query(UniverseCalendar).filter(UniverseCalendar.universe_id == universe_id).first()
    if cal:
        db.query(CalendarMilestone).filter(CalendarMilestone.calendar_id == cal.id).delete()
        db.query(WeeklyPlan).filter(WeeklyPlan.calendar_id == cal.id).delete()
        db.query(SpecialEvent).filter(SpecialEvent.calendar_id == cal.id).delete()
        db.delete(cal)

    db.delete(u)
    db.commit()


# ──────────────────────────────────────────────
# CHARACTERS / LOCATIONS / ITEMS
# ──────────────────────────────────────────────

@router.get("/universes/{universe_id}/characters")
def list_characters(
    universe_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    chars = db.query(UniverseCharacter).filter(
        UniverseCharacter.universe_id == universe_id
    ).all()
    return [_char_out(c) for c in chars]


@router.post("/universes/{universe_id}/characters", status_code=201)
def add_character(
    universe_id: int,
    body: CharacterCreate,
    db: Session = Depends(get_db),
    _: User = Depends(require_menu("/universe")),
):
    u = db.query(Universe).filter(Universe.id == universe_id).first()
    if not u:
        raise HTTPException(404, "Universe not found")
    data = body.model_dump()
    meta = data.pop("metadata", None)
    c = UniverseCharacter(universe_id=universe_id, metadata_=meta, **data)
    db.add(c)
    db.commit()
    db.refresh(c)
    return _char_out(c)


@router.patch("/universes/{universe_id}/characters/{char_id}")
def update_character(
    universe_id: int,
    char_id: int,
    body: CharacterUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(require_menu("/universe")),
):
    c = db.query(UniverseCharacter).filter(
        UniverseCharacter.id == char_id,
        UniverseCharacter.universe_id == universe_id,
    ).first()
    if not c:
        raise HTTPException(404, "Character not found")
    data = body.model_dump(exclude_none=True)
    if "metadata" in data:
        c.metadata_ = data.pop("metadata")
    for k, v in data.items():
        setattr(c, k, v)
    db.commit()
    db.refresh(c)
    return _char_out(c)


@router.delete("/universes/{universe_id}/characters/{char_id}", status_code=204)
def delete_character(
    universe_id: int,
    char_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    c = db.query(UniverseCharacter).filter(
        UniverseCharacter.id == char_id,
        UniverseCharacter.universe_id == universe_id,
    ).first()
    if not c:
        raise HTTPException(404, "Character not found")
    db.delete(c)
    db.commit()


# ──────────────────────────────────────────────
# WORLD ARC — DÒNG THỜI GIAN
# ──────────────────────────────────────────────

from models.universe import MacroArc, SeasonArc, MacroStage
from services import arc_service


def _macro_arc_out(arc: MacroArc) -> dict:
    return {
        "id": arc.id,
        "universe_id": arc.universe_id,
        "current_stage": arc.current_stage.value,
        "stage_label": arc.stage_label,
        "stage_description": arc.stage_description,
        "stage_index": arc.stage_index,
        "stage_progress": round(arc.stage_progress, 3),
        "stage_started_ep": arc.stage_started_ep,
        "stage_notes": arc.stage_notes,
        "stage_history": arc.stage_history or [],
        "updated_at": arc.updated_at.isoformat() if arc.updated_at else None,
    }


def _season_out(s: SeasonArc) -> dict:
    return {
        "id": s.id,
        "universe_id": s.universe_id,
        "season_number": s.season_number,
        "title": s.title,
        "premise": s.premise,
        "boss_conflict": s.boss_conflict,
        "resolution": s.resolution,
        "start_episode": s.start_episode,
        "end_episode": s.end_episode,
        "target_episodes": s.target_episodes,
        "arc_progress": round(s.arc_progress, 3),
        "tone_start": s.tone_start,
        "tone_end": s.tone_end,
        "is_complete": s.is_complete,
        "created_at": s.created_at.isoformat() if s.created_at else None,
    }


# ── MacroArc ──────────────────────────────────

@router.get("/universes/{universe_id}/arc/macro")
def get_macro_arc(
    universe_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """Get (or auto-create) the Macro Arc for a universe."""
    universe = db.query(Universe).filter(Universe.id == universe_id).first()
    if not universe:
        raise HTTPException(404, "Universe not found")
    arc = arc_service.ensure_macro_arc(db, universe)
    return _macro_arc_out(arc)


class MacroArcUpdate(BaseModel):
    stage_notes: Optional[str] = None


@router.patch("/universes/{universe_id}/arc/macro")
def update_macro_arc(
    universe_id: int,
    body: MacroArcUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    """Update Founder's notes for the current Macro Arc stage."""
    universe = db.query(Universe).filter(Universe.id == universe_id).first()
    if not universe:
        raise HTTPException(404, "Universe not found")
    arc = arc_service.ensure_macro_arc(db, universe)
    if body.stage_notes is not None:
        arc.stage_notes = body.stage_notes
        arc.updated_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(arc)
    return _macro_arc_out(arc)


class AdvanceStageBody(BaseModel):
    force_stage: Optional[MacroStage] = None


@router.post("/universes/{universe_id}/arc/macro/advance")
def advance_macro_stage(
    universe_id: int,
    body: AdvanceStageBody,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    """
    Advance the Macro Arc to the next stage (or force a specific stage).
    Founder-only — the Agent never auto-advances.
    """
    try:
        arc = arc_service.advance_stage(db, universe_id, force_stage=body.force_stage)
    except ValueError as e:
        raise HTTPException(400, str(e))
    return _macro_arc_out(arc)


@router.get("/universes/{universe_id}/arc/state")
def get_arc_state(
    universe_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """
    Return the full arc state block (exactly what the Orchestrator sees).
    Useful for debugging / previewing the narrative context.
    """
    universe = db.query(Universe).filter(Universe.id == universe_id).first()
    if not universe:
        raise HTTPException(404, "Universe not found")
    next_ep = universe.episode_count + 1
    block = arc_service.get_arc_state_block(db, universe_id, next_ep)
    macro = arc_service.ensure_macro_arc(db, universe)
    season = arc_service.ensure_active_season(db, universe)
    sacrifice = arc_service.get_stage_sacrifice_warning(db, universe_id)
    return {
        "universe_id": universe_id,
        "next_episode": next_ep,
        "macro_arc": _macro_arc_out(macro),
        "active_season": _season_out(season),
        "prompt_block": block,
        "sacrifice": sacrifice,
    }


@router.get("/universes/{universe_id}/archetypes")
def get_archetypes(
    universe_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """
    Return all 7 Primal Archetypes with active/inactive status for the current
    universe context (stage + conflict_level + episode_count).
    Used by the Orchestrator frontend to show which archetypes will be deployed
    in the next episode before running the Agent.
    """
    universe = db.query(Universe).filter(Universe.id == universe_id).first()
    if not universe:
        raise HTTPException(404, "Universe not found")
    from services import archetype_service
    return archetype_service.get_archetypes_for_universe(db, universe_id)


@router.get("/universes/{universe_id}/emotions")
def get_emotion_map(
    universe_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """
    Return the Emotion Design Map for the current universe context.
    Includes: dominant emotions for current stage, video timeline (0-3s…45-60s),
    avoid-list, and 5 design questions for the Orchestrator frontend.
    """
    universe = db.query(Universe).filter(Universe.id == universe_id).first()
    if not universe:
        raise HTTPException(404, "Universe not found")
    from services import emotion_service
    return emotion_service.get_emotion_map(db, universe_id)


# ── SeasonArc ─────────────────────────────────

@router.get("/universes/{universe_id}/arc/seasons")
def list_seasons(
    universe_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    seasons = (
        db.query(SeasonArc)
        .filter(SeasonArc.universe_id == universe_id)
        .order_by(SeasonArc.season_number)
        .all()
    )
    return [_season_out(s) for s in seasons]


class SeasonCreate(BaseModel):
    title: str
    premise: str
    boss_conflict: str
    target_episodes: int = 40
    tone_start: Optional[str] = None
    tone_end: Optional[str] = None


@router.post("/universes/{universe_id}/arc/seasons", status_code=201)
def start_new_season(
    universe_id: int,
    body: SeasonCreate,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    """
    Start a new season. Closes the current active season and opens a new one.
    Founder-only.
    """
    try:
        season = arc_service.create_season(
            db, universe_id,
            title=body.title,
            premise=body.premise,
            boss_conflict=body.boss_conflict,
            target_episodes=body.target_episodes,
            tone_start=body.tone_start,
            tone_end=body.tone_end,
        )
    except ValueError as e:
        raise HTTPException(400, str(e))
    return _season_out(season)


class SeasonCompleteBody(BaseModel):
    resolution: str


@router.post("/universes/{universe_id}/arc/seasons/complete")
def complete_current_season(
    universe_id: int,
    body: SeasonCompleteBody,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    """Mark the active season as complete with a resolution narrative."""
    try:
        season = arc_service.complete_season(db, universe_id, resolution=body.resolution)
    except ValueError as e:
        raise HTTPException(400, str(e))
    return _season_out(season)


class SeasonUpdate(BaseModel):
    title: Optional[str] = None
    premise: Optional[str] = None
    boss_conflict: Optional[str] = None
    tone_start: Optional[str] = None
    tone_end: Optional[str] = None
    target_episodes: Optional[int] = None


@router.patch("/universes/{universe_id}/arc/seasons/{season_id}")
def update_season(
    universe_id: int,
    season_id: int,
    body: SeasonUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    """Edit a season's metadata (premise, boss conflict, tone, etc.)."""
    season = db.query(SeasonArc).filter(
        SeasonArc.id == season_id,
        SeasonArc.universe_id == universe_id,
    ).first()
    if not season:
        raise HTTPException(404, "Season not found")
    for k, v in body.model_dump(exclude_none=True).items():
        setattr(season, k, v)
    season.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(season)
    return _season_out(season)


# ──────────────────────────────────────────────
# XÃ HỘI VẠN VẬT — Society Endpoints
# ──────────────────────────────────────────────

from models.universe import UniverseSociety
from services import society_service


def _society_out(s: UniverseSociety) -> dict:
    return {
        "id": s.id,
        "universe_id": s.universe_id,
        "supreme_name": s.supreme_name,
        "supreme_description": s.supreme_description,
        "angel_tier_notes": s.angel_tier_notes,
        "protagonist_tier_notes": s.protagonist_tier_notes,
        "social_hierarchy": s.social_hierarchy or [],
        "laws_normal": s.laws_normal or [],
        "laws_supreme_taboo": s.laws_supreme_taboo,
        "enemy_external": s.enemy_external,
        "enemy_internal": s.enemy_internal,
        "enemy_invisible": s.enemy_invisible,
        "prophet_description": s.prophet_description,
        "updated_at": s.updated_at.isoformat() if s.updated_at else None,
    }


@router.get("/universes/{universe_id}/society")
def get_society(
    universe_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """Get (or auto-create) the social operating system for a universe."""
    universe = db.query(Universe).filter(Universe.id == universe_id).first()
    if not universe:
        raise HTTPException(404, "Universe not found")
    soc = society_service.ensure_society(db, universe)
    return _society_out(soc)


class SocietyUpsert(BaseModel):
    supreme_name:            Optional[str]  = None
    supreme_description:     Optional[str]  = None
    angel_tier_notes:        Optional[str]  = None
    protagonist_tier_notes:  Optional[str]  = None
    social_hierarchy:        Optional[list] = None
    laws_normal:             Optional[list] = None
    laws_supreme_taboo:      Optional[str]  = None
    enemy_external:          Optional[str]  = None
    enemy_internal:          Optional[str]  = None
    enemy_invisible:         Optional[str]  = None
    prophet_description:     Optional[str]  = None


@router.put("/universes/{universe_id}/society")
def upsert_society(
    universe_id: int,
    body: SocietyUpsert,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_menu("/universe")),
):
    """
    Create or update the social operating system for a universe.
    Only provided fields are updated (PATCH semantics despite PUT verb).
    This endpoint backs UniversePage's own Society tab (SocietyWizard) and the
    Step-2 society form in CreateUniverseModal — both gated by the "/universe"
    menu, so this must match (not the separate "/society" page's own menu).
    Requires authentication.
    """
    try:
        soc = society_service.upsert_society(
            db, universe_id, **body.model_dump(exclude_none=True)
        )
    except ValueError as e:
        raise HTTPException(404, str(e))
    return _society_out(soc)


@router.get("/universes/{universe_id}/society/preview")
def preview_society_block(
    universe_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """Return the raw society block text that the Orchestrator will receive."""
    universe = db.query(Universe).filter(Universe.id == universe_id).first()
    if not universe:
        raise HTTPException(404, "Universe not found")
    block = society_service.get_society_block(db, universe_id)
    return {"universe_id": universe_id, "prompt_block": block or "(Society not configured yet)"}


# ──────────────────────────────────────────────────────────────────────────────
# NHÂN BẢN VŨ TRỤ — Universe Cloning (Module: Clone)
# ──────────────────────────────────────────────────────────────────────────────

class CloneBody(BaseModel):
    new_name:        str
    new_description: Optional[str] = None
    new_genre:       Optional[str] = None
    new_platform:    Optional[str] = None


@router.post("/universes/{universe_id}/clone", status_code=201)
async def clone_universe(
    universe_id: int,
    body: CloneBody,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    """
    Nhân bản Universe thành công sang ngách mới.
    Copy: characters, arc template, society, rules, formulas, techniques.
    Reset: episodes, metrics, lore, conflict_level.
    """
    from services.clone_service import clone_universe as do_clone
    try:
        return do_clone(
            db,
            source_id=universe_id,
            new_name=body.new_name,
            new_description=body.new_description,
            new_genre=body.new_genre,
            new_platform=body.new_platform,
        )
    except ValueError as e:
        raise HTTPException(404, str(e))


@router.get("/universes/{universe_id}/clone/suggestions")
async def clone_suggestions(
    universe_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """AI đề xuất 3 ngách phù hợp có thể áp dụng công thức thành công của Universe này."""
    from services.clone_service import suggest_clone_targets
    try:
        return await suggest_clone_targets(db, universe_id)
    except ValueError as e:
        raise HTTPException(404, str(e))


# ──────────────────────────────────────────────
# QUICK-START — Bootstrap Universe đầy đủ trong 1 lần gọi
# ──────────────────────────────────────────────

class QuickStartRequest(BaseModel):
    """
    Tạo Universe mới + MacroArc + SeasonArc + ViralRules khởi đầu + ViralFormulas trong 1 lần.
    Đây là điểm khởi đầu nhanh nhất cho Giai Đoạn 1.
    """
    name: str
    description: Optional[str] = None
    niche: Optional[str] = None              # e.g. "dọn dẹp nhà cửa", "xây nhà", "trồng rau"
    platform: Optional[str] = "youtube_shorts"
    conflict_level: Optional[int] = 3       # 0-10, bắt đầu nhẹ
    season_title: Optional[str] = None       # Tên Mùa 1 (default: "Mùa Khai Mở")
    season_premise: Optional[str] = None     # Bối cảnh Mùa 1
    # Tùy chọn thêm quy tắc/công thức riêng?
    include_starter_content: bool = True     # Thêm 5 ViralRules + 3 ViralFormulas khởi đầu


@router.post("/universes/quick-start", status_code=201)
def quick_start_universe(
    body: QuickStartRequest,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    """
    GIAI ĐOẠN 1 — Bootstrap: Tạo 1 Universe đủ để chạy ngay.

    Tạo trong 1 lần gọi:
      1. Universe record
      2. MacroArc (giai đoạn Khai Sinh)
      3. SeasonArc Mùa 1
      4. 5 ViralRules khởi đầu (hook, retention, structure, engagement × 2)
      5. 3 ViralFormulas khởi đầu (hook-loop, drama-resolve, cliffhanger)

    Sau khi gọi endpoint này, hệ thống sẵn sàng để:
      → Orchestrator sinh kịch bản (POST /api/orchestrator/run/{universe_id})
      → Production pipeline dựng video (POST /api/production/pipeline/{episode_id})
    """
    from models.universe import MacroStage

    # ── 1. Tạo Universe ────────────────────────────────────────────────────────
    niche_note = f"Ngách: {body.niche}. " if body.niche else ""
    description = body.description or f"{niche_note}Universe được tạo tự động qua Quick-Start."

    slug = re.sub(r"[^a-z0-9]+", "-", body.name.lower()).strip("-")
    base_slug, suffix = slug, 1
    while db.query(Universe).filter(Universe.slug == slug).first():
        slug = f"{base_slug}-{suffix}"
        suffix += 1

    # Platform validation
    valid_platforms = {p.value for p in TargetPlatform}
    target_platform = body.platform if body.platform in valid_platforms else "youtube_shorts"

    universe = Universe(
        name=body.name,
        slug=slug,
        description=description,
        target_platform=target_platform,
        conflict_level=min(10, max(0, body.conflict_level or 3)),
        is_active=True,
    )
    db.add(universe)
    db.flush()   # get universe.id

    # ── 2. Tạo MacroArc (Khai Sinh) ──────────────────────────────────────────
    macro_arc = MacroArc(
        universe_id=universe.id,
        current_stage=MacroStage.khai_sinh,
        stage_progress=0.0,
        stage_started_ep=1,
        stage_notes=(
            f"Giai đoạn Khai Sinh — xây dựng thế giới và nhân vật. "
            f"{f'Ngách: {body.niche}.' if body.niche else ''}"
        ),
    )
    db.add(macro_arc)

    # ── 3. Tạo SeasonArc Mùa 1 ──────────────────────────────────────────────
    niche_display = body.niche or body.name
    season_arc = SeasonArc(
        universe_id=universe.id,
        season_number=1,
        title=body.season_title or f"Mùa 1 — Khai Mở",
        premise=body.season_premise or (
            f"Mùa đầu tiên của {body.name}. "
            f"Khán giả lần đầu tiếp cận với thế giới {niche_display}. "
            f"Mục tiêu: xây dựng nhân vật, thiết lập bối cảnh, tạo sự tò mò."
        ),
        boss_conflict=f"Thách thức lớn nhất của Mùa 1: giữ chân khán giả xuyên suốt 30-40 tập đầu.",
        start_episode=1,
        target_episodes=40,
        tone_start="khám phá, tò mò, bỡ ngỡ",
        tone_end="gắn kết, quen thuộc, hồi hộp",
    )
    db.add(season_arc)

    # ── 4. ViralRules khởi đầu (nếu requested) ──────────────────────────────
    rules_created = []
    if body.include_starter_content:
        starter_rules = [
            ViralRule(
                universe_id=None,   # Global rule — áp dụng cho mọi Universe
                category=RuleCategory.hook,
                title="Quy tắc Hook 3 Giây",
                description=(
                    "3 giây đầu PHẢI có hình ảnh động, âm thanh kích thích, hoặc câu hỏi gây tò mò. "
                    "Không được bắt đầu bằng cảnh tĩnh hoặc giới thiệu dài dòng. "
                    "Não người quyết định xem tiếp hay không trong 3 giây đầu tiên."
                ),
                priority=10,
                is_active=True,
            ),
            ViralRule(
                universe_id=None,
                category=RuleCategory.retention,
                title="Quy tắc Vòng Lặp Tò Mò",
                description=(
                    "Mỗi 15-20 giây phải có 1 điểm bí ẩn mới hoặc hé lộ một phần kết quả. "
                    "Não người KHÔNG thể rời mắt khỏi vòng lặp chưa được đóng. "
                    "Không bao giờ tiết lộ kết quả trước khi xây dựng đủ tension."
                ),
                priority=9,
                is_active=True,
            ),
            ViralRule(
                universe_id=None,
                category=RuleCategory.structure,
                title="Quy tắc Cấu Trúc Hook-Build-Payoff",
                description=(
                    "Mỗi tập phải có 3 giai đoạn rõ ràng: "
                    "(1) Hook: kéo vào trong 3 giây đầu. "
                    "(2) Build: tăng tension, hé lộ từng phần. "
                    "(3) Payoff: cho kết quả thỏa mãn + mở vòng lặp mới cho tập sau. "
                    "Không có payoff = không có tập sau."
                ),
                priority=8,
                is_active=True,
            ),
            ViralRule(
                universe_id=None,
                category=RuleCategory.engagement,
                title="Quy tắc CTA Cuối Video",
                description=(
                    "10 giây cuối PHẢI có CTA rõ ràng: follow để xem tập tiếp theo. "
                    "Không được kết thúc bằng cảnh tĩnh hoặc chỉ có logo. "
                    "CTA phải kết nối trực tiếp với tension chưa giải quyết trong tập."
                ),
                priority=7,
                is_active=True,
            ),
            ViralRule(
                universe_id=universe.id,   # Universe-specific
                category=RuleCategory.visual,
                title=f"Quy tắc Nhất Quán Thế Giới — {body.name}",
                description=(
                    f"Mọi tập trong Universe '{body.name}' phải duy trì nhất quán: "
                    f"màu sắc chủ đạo, góc quay đặc trưng, nhạc nền nhận dạng được. "
                    f"Khán giả phải nhận ra ngay khi thấy frame đầu tiên."
                ),
                priority=6,
                is_active=True,
            ),
        ]
        db.add_all(starter_rules)
        rules_created = [{"title": r.title, "category": r.category.value} for r in starter_rules]

    # ── 5. ViralFormulas khởi đầu ────────────────────────────────────────────
    formulas_created = []
    if body.include_starter_content:
        starter_formulas = [
            ViralFormula(
                name="Công thức Vòng Lặp Mở (Open Loop)",
                formula_type=FormulaType.hook,
                psychology_mechanism=(
                    "Não người ghét bỏ dở. Hé lộ 10-20% kết quả ở giây đầu, "
                    "rồi xây dựng hành trình đến kết quả đó. "
                    "Người xem không thể thoát vì não cần đóng vòng lặp."
                ),
                hook_structure="Hé lộ kết quả hấp dẫn + Câu hỏi mở (VD: 'Tôi sẽ cho bạn thấy tại sao...')",
                body_structure="Xây dựng hành trình từng bước, mỗi bước hé lộ thêm một chút",
                climax_structure="Reveal đầy đủ kết quả + khoảnh khắc 'wow'",
                tail_structure="Mở vòng lặp mới: 'Tập sau tôi sẽ...'",
                best_for=["dọn dẹp", "xây dựng", "biến đổi", "nấu ăn", "trồng trọt"],
                arc_stages=[],  # Tất cả giai đoạn
                is_active=True,
            ),
            ViralFormula(
                name="Công thức Drama → Giải Quyết",
                formula_type=FormulaType.twist,
                psychology_mechanism=(
                    "Tạo xung đột cảm xúc rõ ràng, sau đó giải quyết theo cách bất ngờ. "
                    "Kết hợp empathy (cảm thông) + surprise (bất ngờ) = chia sẻ mạnh."
                ),
                hook_structure="Giới thiệu vấn đề/thách thức ngay lập tức",
                body_structure="Leo thang drama, thêm trở ngại, tăng stakes",
                climax_structure="Bước ngoặt bất ngờ — giải pháp không ai ngờ đến",
                tail_structure="Bài học rút ra + tease thử thách tiếp theo",
                best_for=["drama", "cuộc sống thực", "cảm xúc", "vượt khó"],
                arc_stages=["troi_day", "bien_co", "phuc_sinh"],
                is_active=True,
            ),
            ViralFormula(
                name="Công thức Cliffhanger Series",
                formula_type=FormulaType.cliffhanger,
                psychology_mechanism=(
                    "Kết thúc mỗi tập ở điểm tension cao nhất — không bao giờ giải quyết trong tập đó. "
                    "Tạo ra sự bắt buộc phải xem tập tiếp theo. "
                    "Retention dài hạn tốt nhất."
                ),
                hook_structure="Tóm tắt nhanh tập trước + đặt câu hỏi mới",
                body_structure="Xây dựng đều, tăng tension dần đến đỉnh",
                climax_structure="Đỉnh cao nhất của tập — nhưng DỪNG ngay trước giải quyết",
                tail_structure="'Tập sau mày sẽ không tin nổi...' + hình ảnh tease",
                best_for=["series dài tập", "universe có cốt truyện", "nhân vật phức tạp"],
                arc_stages=["cuc_thinh", "bien_co"],
                is_active=True,
            ),
        ]
        db.add_all(starter_formulas)
        formulas_created = [{"name": f.name, "type": f.formula_type.value} for f in starter_formulas]

    db.commit()
    db.refresh(universe)

    # ── Readiness checklist ──────────────────────────────────────────────────
    readiness = {
        "universe":   True,
        "macro_arc":  True,
        "season_arc": True,
        "rules":      len(rules_created) > 0,
        "formulas":   len(formulas_created) > 0,
        "characters": False,   # Cần thêm nhân vật qua POST /api/universe/universes/{id}/characters
        "society":    False,   # Cần cấu hình qua PUT /api/universe/universes/{id}/society
    }
    ready_to_generate = readiness["universe"] and readiness["macro_arc"] and readiness["season_arc"]

    return {
        "ok": True,
        "universe_id":   universe.id,
        "universe_slug": universe.slug,
        "universe_name": universe.name,
        "created": {
            "universe":   {"id": universe.id, "name": universe.name, "slug": slug},
            "macro_arc":  {"stage": "khai_sinh", "progress": "0%"},
            "season_arc": {"season": 1, "title": season_arc.title},
            "rules":      rules_created,
            "formulas":   formulas_created,
        },
        "readiness":  readiness,
        "ready_to_generate": ready_to_generate,
        "next_steps": [
            f"[Tùy chọn] Thêm nhân vật: POST /api/universe/universes/{universe.id}/characters",
            f"[Tùy chọn] Cấu hình xã hội: PUT /api/universe/universes/{universe.id}/society",
            f"[Sẵn sàng] Sinh kịch bản: POST /api/orchestrator/run/{universe.id}",
        ],
        "note": "Universe đã đủ điều kiện để Orchestrator sinh kịch bản. Thêm nhân vật và society để kịch bản phong phú hơn.",
    }


# ──────────────────────────────────────────────
# TẠO NHANH BẰNG AI — AI draft toàn bộ form, user xem/sửa rồi mới tạo
# ──────────────────────────────────────────────

class GenerateDraftRequest(BaseModel):
    """
    User nhập 1 mô tả thoải mái → AI tự điền hết các tham số (form + society).
    Endpoint KHÔNG tạo Universe — chỉ trả draft để user xem/sửa, sau đó ấn tạo như bình thường.
    """
    description: str
    target_platform: Optional[str] = None   # "youtube_shorts"|"facebook_reels"|"tiktok"|"instagram"


@router.post("/universes/generate")
async def generate_universe_draft(
    body: GenerateDraftRequest,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    """AI sinh draft Universe (form Bước 1 + society Bước 2) từ mô tả ngắn của user."""
    import json as _json
    from services.gemini_service import generate_text

    desc = (body.description or "").strip()
    if not desc:
        raise HTTPException(400, "Vui lòng nhập mô tả ý tưởng vũ trụ")

    valid_platforms = {p.value for p in TargetPlatform}
    target_platform = body.target_platform if body.target_platform in valid_platforms else "youtube_shorts"

    prompt = f"""Bạn là chuyên gia xây dựng vũ trụ nội dung short-form (YouTube Shorts / TikTok / Reels).
Từ mô tả thoải mái của người dùng, hãy tự điền ĐẦY ĐỦ các trường để tạo 1 vũ trụ nội dung hấp dẫn.

MÔ TẢ NGƯỜI DÙNG:
\"\"\"{desc}\"\"\"

Nền tảng đích: {target_platform}

Quy ước về Xã Hội 7 tầng:
- Thượng Đế (tier 1): quyền lực tối cao ẩn mình, KHÔNG bao giờ trực tiếp ra lệnh.
- Thiên Thần (tier 2): tầng thừa hành trung thành, mỗi cá nhân có cá tính.
- Nhân Vật (tier 3): nhân vật chính có ý chí tự do, tạo xung đột.
- Điều Cấm Kỵ Tối Thượng: điều tuyệt đối cấm — vi phạm = drama lớn nhất.
- Tam Kẻ Thù: ngoài / trong / vô hình.

Trả về ĐÚNG 1 JSON object (KHÔNG markdown, KHÔNG giải thích thêm) với cấu trúc:
{{
  "form": {{
    "name": "Tên vũ trụ ngắn gọn, hút (3-6 từ)",
    "genre": "Thể loại, cách nhau bởi dấu phẩy",
    "description": "Mô tả cốt truyện 2-4 câu — về ai, ở đâu, xung đột chính",
    "platform": "Mô tả nền tảng (VD: Short-form drama 60-90s)",
    "target_platform": "{target_platform}",
    "library_source": "external"
  }},
  "society": {{
    "supreme_name": "Tên Thượng Đế",
    "supreme_description": "Cách vận hành quyền lực",
    "angel_tier_notes": "Tầng thiên thần — vai trò, cách phục vụ",
    "protagonist_tier_notes": "Nhân vật chính — động lực, mâu thuẫn nội tâm",
    "laws_supreme_taboo": "Điều cấm kỵ tối thượng",
    "enemy_external": "Kẻ thù bên ngoài",
    "enemy_internal": "Kẻ thù bên trong",
    "enemy_invisible": "Kẻ thù vô hình"
  }}
}}"""

    try:
        raw = await generate_text(prompt, temperature=0.85)
    except RuntimeError as e:
        raise HTTPException(502, f"Lỗi AI provider: {e}")
    except Exception as e:
        raise HTTPException(502, f"Lỗi gọi AI: {e}")
    raw = raw.strip()
    if raw.startswith("```"):
        raw = raw.split("```", 2)[1] if raw.count("```") >= 2 else raw
        if raw.startswith("json"):
            raw = raw[4:]
    try:
        draft = _json.loads(raw.strip())
    except Exception:
        raise HTTPException(502, "AI trả về định dạng không hợp lệ — thử lại với mô tả rõ hơn")

    form = draft.get("form") if isinstance(draft, dict) else None
    society = draft.get("society") if isinstance(draft, dict) else None
    if not isinstance(form, dict) or not isinstance(society, dict):
        raise HTTPException(502, "AI trả về thiếu dữ liệu — thử lại")

    form.setdefault("target_platform", target_platform)
    form.setdefault("library_source", "external")
    society.setdefault("supreme_name", "")
    society.setdefault("supreme_description", "")
    society.setdefault("angel_tier_notes", "")
    society.setdefault("protagonist_tier_notes", "")
    society.setdefault("laws_supreme_taboo", "")
    society.setdefault("enemy_external", "")
    society.setdefault("enemy_internal", "")
    society.setdefault("enemy_invisible", "")

    return {"form": form, "society": society}
