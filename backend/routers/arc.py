"""
Dòng Thời Gian Router — Arc Service API

The 3rd prompt layer for the Orchestrator (after Rules + Library):
  System Prompt = Quy Tắc (hard constraints)
  User Message  = Thư Viện (RAG context)
  State Query   = Dòng Thời Gian (where are we in the story)

Endpoints:
  GET  /arc/{universe_id}                  — full arc state (macro + active season + philosophy)
  PUT  /arc/{universe_id}/macro/notes      — update Founder's stage notes
  POST /arc/{universe_id}/advance-stage    — advance MacroArc to next stage (Founder only)
  GET  /arc/{universe_id}/seasons          — list all seasons for a universe
  POST /arc/{universe_id}/seasons          — start a new season (closes active one)
  POST /arc/{universe_id}/seasons/complete — mark active season as complete
  GET  /arc/{universe_id}/sacrifice-warning — current stage sacrifice warning
"""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional

from core.deps import get_db, get_current_user
from models.user import User, UserRole
from services import arc_service
from models.universe import MacroStage, MACRO_STAGE_ORDER, _MACRO_STAGE_LABELS, STAGE_PHILOSOPHY

router = APIRouter(prefix="/api/arc", tags=["arc"])

def _require_founder(user: User):
    if user.role != UserRole.admin and (user.company_tier or 4) > 2:
        raise HTTPException(status_code=403, detail="Chỉ Founder / Manager mới được thao tác Dòng Thời Gian.")


# ─── Schemas ──────────────────────────────────────────────────────────────────

class NotesBody(BaseModel):
    stage_notes: Optional[str] = None


class AdvanceStageBody(BaseModel):
    force_stage: Optional[str] = None   # MacroStage value; None = advance to next


class CreateSeasonBody(BaseModel):
    title: str
    premise: str
    boss_conflict: str
    target_episodes: int = 40
    tone_start: Optional[str] = None
    tone_end: Optional[str] = None


class RebirthBody(BaseModel):
    new_name: str
    new_description: Optional[str] = None
    new_genre: Optional[str] = None
    new_platform: Optional[str] = None


class CompleteSeasonBody(BaseModel):
    resolution: str


class UpdateSeasonBody(BaseModel):
    title:           Optional[str] = None
    premise:         Optional[str] = None
    boss_conflict:   Optional[str] = None
    target_episodes: Optional[int] = None
    tone_start:      Optional[str] = None
    tone_end:        Optional[str] = None


# ─── Helpers ──────────────────────────────────────────────────────────────────

def _season_dict(s) -> dict:
    return {
        "id":              s.id,
        "universe_id":     s.universe_id,
        "season_number":   s.season_number,
        "title":           s.title,
        "premise":         s.premise,
        "boss_conflict":   s.boss_conflict,
        "resolution":      s.resolution,
        "start_episode":   s.start_episode,
        "end_episode":     s.end_episode,
        "target_episodes": s.target_episodes,
        "arc_progress":    round(s.arc_progress or 0, 3),
        "tone_start":      s.tone_start,
        "tone_end":        s.tone_end,
        "is_complete":     s.is_complete,
        "created_at":      s.created_at.isoformat() if s.created_at else None,
    }


def _macro_dict(macro, universe_ep_count: int) -> dict:
    phil = STAGE_PHILOSOPHY.get(macro.current_stage, {})
    stage_idx = macro.stage_index
    history = macro.stage_history or []

    # Build full stage list for timeline visualization
    stages = []
    for i, st in enumerate(MACRO_STAGE_ORDER):
        label, desc = _MACRO_STAGE_LABELS.get(st, ("?", "?"))
        ph = STAGE_PHILOSOPHY.get(st, {})
        is_current = st == macro.current_stage
        is_past    = i < stage_idx - 1
        is_future  = i > stage_idx - 1

        # Find history entry for past stages
        hist_entry = next((h for h in history if h.get("stage") == st.value), None)

        stages.append({
            "index":       i + 1,
            "key":         st.value,
            "label":       label,
            "description": desc,
            "soul":        ph.get("soul"),
            "audience":    ph.get("audience"),
            "color":       ph.get("color", "#888"),
            "is_current":  is_current,
            "is_past":     is_past,
            "is_future":   is_future,
            "sacrifice_ok": ph.get("sacrifice_ok", False),
            "required":    ph.get("required", []),
            "forbidden":   ph.get("forbidden", []),
            # History data for past stages
            "from_ep":     hist_entry["from_ep"] if hist_entry else (macro.stage_started_ep if is_current else None),
            "to_ep":       hist_entry["to_ep"]   if hist_entry else (universe_ep_count if is_current else None),
            "completed_at": hist_entry.get("completed_at") if hist_entry else None,
        })

    return {
        "id":             macro.id,
        "universe_id":    macro.universe_id,
        "current_stage":  macro.current_stage.value,
        "stage_label":    macro.stage_label,
        "stage_index":    stage_idx,
        "stage_progress": round(macro.stage_progress or 0, 3),
        "stage_started_ep": macro.stage_started_ep,
        "stage_notes":    macro.stage_notes,
        "stages":         stages,
        "current_philosophy": {
            "soul":         phil.get("soul"),
            "audience":     phil.get("audience"),
            "required":     phil.get("required", []),
            "forbidden":    phil.get("forbidden", []),
            "sacrifice_ok": phil.get("sacrifice_ok", False),
            "warning":      phil.get("warning"),
            "color":        phil.get("color", "#888"),
        },
    }


# ─── Endpoints ────────────────────────────────────────────────────────────────

@router.get("/{universe_id}")
def get_arc_state(
    universe_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Full arc state: macro timeline + active season."""
    from models.universe import Universe, SeasonArc
    universe = db.query(Universe).filter(Universe.id == universe_id).first()
    if not universe:
        raise HTTPException(status_code=404, detail="Universe not found")

    macro  = arc_service.ensure_macro_arc(db, universe)
    season = arc_service.ensure_active_season(db, universe)

    # Refresh progress
    arc_service._refresh_stage_progress(db, macro, universe.episode_count)
    db.refresh(macro)

    # All seasons
    all_seasons = (
        db.query(SeasonArc)
        .filter(SeasonArc.universe_id == universe_id)
        .order_by(SeasonArc.season_number.asc())
        .all()
    )

    return {
        "universe_id":    universe_id,
        "universe_name":  universe.name,
        "episode_count":  universe.episode_count,
        "macro_arc":      _macro_dict(macro, universe.episode_count),
        "active_season":  _season_dict(season),
        "all_seasons":    [_season_dict(s) for s in all_seasons],
        "stage_block_preview": arc_service.get_arc_state_block(db, universe_id, universe.episode_count + 1)[:600],
    }


@router.put("/{universe_id}/macro/notes")
def update_macro_notes(
    universe_id: int,
    body: NotesBody,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Update Founder's stage notes (injected into Orchestrator prompt)."""
    _require_founder(current_user)
    from models.universe import Universe
    universe = db.query(Universe).filter(Universe.id == universe_id).first()
    if not universe:
        raise HTTPException(status_code=404, detail="Universe not found")

    macro = arc_service.ensure_macro_arc(db, universe)
    macro.stage_notes = body.stage_notes
    db.commit()
    return {"ok": True, "stage_notes": macro.stage_notes}


@router.post("/{universe_id}/advance-stage")
def advance_stage(
    universe_id: int,
    body: AdvanceStageBody,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Advance MacroArc to the next stage (or force a specific stage). Founder only."""
    _require_founder(current_user)

    force = None
    if body.force_stage:
        try:
            force = MacroStage(body.force_stage)
        except ValueError:
            valid = [s.value for s in MacroStage]
            raise HTTPException(status_code=400, detail=f"Invalid stage. Valid: {valid}")

    try:
        macro = arc_service.advance_stage(db, universe_id, force_stage=force)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    from models.universe import Universe
    universe = db.query(Universe).filter(Universe.id == universe_id).first()
    return {
        "ok": True,
        "new_stage": macro.current_stage.value,
        "new_stage_label": macro.stage_label,
        "macro_arc": _macro_dict(macro, universe.episode_count if universe else 0),
    }


@router.get("/{universe_id}/seasons")
def list_seasons(
    universe_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List all seasons for a universe."""
    from models.universe import SeasonArc
    seasons = (
        db.query(SeasonArc)
        .filter(SeasonArc.universe_id == universe_id)
        .order_by(SeasonArc.season_number.asc())
        .all()
    )
    return {"items": [_season_dict(s) for s in seasons], "total": len(seasons)}


@router.post("/{universe_id}/seasons")
def create_season(
    universe_id: int,
    body: CreateSeasonBody,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Start a new season (closes the current active one). Founder only."""
    _require_founder(current_user)
    try:
        season = arc_service.create_season(
            db=db,
            universe_id=universe_id,
            title=body.title,
            premise=body.premise,
            boss_conflict=body.boss_conflict,
            target_episodes=body.target_episodes,
            tone_start=body.tone_start,
            tone_end=body.tone_end,
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    return _season_dict(season)


@router.post("/{universe_id}/seasons/complete")
def complete_season(
    universe_id: int,
    body: CompleteSeasonBody,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Mark the active season as complete with a resolution text."""
    _require_founder(current_user)
    try:
        season = arc_service.complete_season(db, universe_id, body.resolution)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    return _season_dict(season)


@router.patch("/{universe_id}/seasons/{season_id}")
def update_season(
    universe_id: int,
    season_id: int,
    body: UpdateSeasonBody,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Update a season's metadata (title, premise, boss_conflict, target_episodes, tones). Founder only."""
    _require_founder(current_user)
    from models.universe import SeasonArc
    season = db.query(SeasonArc).filter(
        SeasonArc.id == season_id,
        SeasonArc.universe_id == universe_id,
    ).first()
    if not season:
        raise HTTPException(status_code=404, detail="Season not found")
    if body.title           is not None: season.title           = body.title
    if body.premise         is not None: season.premise         = body.premise
    if body.boss_conflict   is not None: season.boss_conflict   = body.boss_conflict
    if body.target_episodes is not None: season.target_episodes = body.target_episodes
    if body.tone_start      is not None: season.tone_start      = body.tone_start
    if body.tone_end        is not None: season.tone_end        = body.tone_end
    db.commit()
    db.refresh(season)
    return _season_dict(season)


@router.get("/{universe_id}/sacrifice-warning")
def sacrifice_warning(
    universe_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return sacrifice_ok flag + warning message for the current stage."""
    return arc_service.get_stage_sacrifice_warning(db, universe_id)


@router.post("/{universe_id}/rebirth")
def universe_rebirth(
    universe_id: int,
    body: RebirthBody,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Khải Huyền Rebirth — Archive universe đã hoàn thành Khải Huyền và khai sinh Universe mới kế thừa DNA.

    Yêu cầu:
      - Universe phải đang ở stage 'khai_huyen'
      - Chỉ Founder / Manager mới được gọi

    Kết quả:
      - Universe gốc được archived (không xóa, giữ nguyên lịch sử)
      - Universe mới được tạo với DNA kế thừa (characters, society, rules, formulas)
      - Universe mới bắt đầu từ stage khai_sinh
    """
    _require_founder(current_user)
    try:
        result = arc_service.initiate_universe_rebirth(
            db=db,
            source_universe_id=universe_id,
            new_name=body.new_name,
            new_description=body.new_description,
            new_genre=body.new_genre,
            new_platform=body.new_platform,
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    return result
