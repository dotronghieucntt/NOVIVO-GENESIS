"""
NOVIVO GENESIS Universe Engine — Orchestrator Router (Tầng 2: Bộ Não Điều Phối)

Endpoints:
  POST /api/orchestrator/run/{universe_id}   — Generate next episode (script + timeline.json)
  GET  /api/orchestrator/episodes             — List all episodes (filtered)
  GET  /api/orchestrator/episodes/{id}        — Get episode detail + timeline.json
  PATCH /api/orchestrator/episodes/{id}       — Update episode fields (e.g., hook_text)
  DELETE /api/orchestrator/episodes/{id}      — Delete episode
"""

from typing import Optional
from datetime import datetime, timezone
import re

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session

from core.deps import get_current_user, require_admin, require_menu
from database import get_db
from core.ai_errors import ai_http_error
from models.user import User
from models.universe import Episode, EpisodeStatus, Universe

router = APIRouter(prefix="/api/orchestrator", tags=["orchestrator"])


# ──────────────────────────────────────────────
# SCHEMAS
# ──────────────────────────────────────────────

class OrchestratorRunRequest(BaseModel):
    extra_instructions: str = ""
    target_duration_seconds: int = 60
    target_episode_number: Optional[int] = None
    source_idea_id: Optional[int] = None



class EpisodeUpdate(BaseModel):
    title:        Optional[str] = None
    hook_text:    Optional[str] = None
    voice_speed:  Optional[float] = None
    status:       Optional[EpisodeStatus] = None
    review_notes: Optional[str] = None


# ──────────────────────────────────────────────
# SERIALIZATION
# ──────────────────────────────────────────────

def _ep_out(ep: Episode, include_timeline: bool = False) -> dict:
    out = {
        "id":              ep.id,
        "universe_id":     ep.universe_id,
        "episode_number":  ep.episode_number,
        "title":           ep.title,
        "hook_text":       ep.hook_text,
        "narrative":       ep.narrative,
        "voice_speed":     ep.voice_speed,
        "conflict_delta":  ep.conflict_delta,
        "status":          ep.status.value,
        "review_notes":    ep.review_notes,
        "reviewer_id":     ep.reviewer_id,
        "created_at":      ep.created_at.isoformat() if ep.created_at else None,
        "updated_at":      ep.updated_at.isoformat() if ep.updated_at else None,
        "reviewed_at":     ep.reviewed_at.isoformat() if ep.reviewed_at else None,
        "published_at":    ep.published_at.isoformat() if ep.published_at else None,
    }
    if include_timeline:
        out["script_json"]  = ep.script_json
        out["timeline_json"] = ep.timeline_json
    return out


def _parse_episode_number(value: Optional[str]) -> Optional[int]:
    if not value:
        return None
    s = str(value).strip()
    explicit = re.search(r"(?:tập|tap|ep|episode)\s*#?\s*(\d+)", s, re.IGNORECASE)
    if explicit:
        return int(explicit.group(1))
    fallback = re.search(r"\d+", s)
    return int(fallback.group(0)) if fallback else None


# ──────────────────────────────────────────────
# ENDPOINTS
# ──────────────────────────────────────────────

@router.post("/run/{universe_id}")
async def run_orchestrator(
    universe_id: int,
    body: OrchestratorRunRequest,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    """
    Generate the next episode for a Universe (blocking — waits for Gemini response).
    Returns the new Episode with full timeline_json.
    """
    from services.orchestrator_service import run_orchestrator as _run

    universe = db.query(Universe).filter(Universe.id == universe_id).first()
    if not universe:
        raise HTTPException(404, "Universe not found")
    if universe.status.value != "active":
        raise HTTPException(400, f"Universe is '{universe.status.value}' — only active universes can be orchestrated")

    # ── Module 7 Gate: Knowledge Graph readiness check ────────────────────────
    from services.graph_service import check_universe_ready_for_orchestrator
    readiness = check_universe_ready_for_orchestrator(db, universe_id)
    if not readiness["ready"]:
        raise HTTPException(
            status_code=422,
            detail={
                "blocked": True,
                "message": f"Universe '{universe.name}' chưa đủ điều kiện — Orchestrator bị chặn bởi Knowledge Graph.",
                "readiness": readiness["readiness"],
                "blockers": readiness["blockers"],
            },
        )
    # ─────────────────────────────────────────────────────────────────────────

    target_episode_number = body.target_episode_number
    if not target_episode_number and body.source_idea_id:
        try:
            from models.pool import IdeaResult
            idea = db.query(IdeaResult).filter(
                IdeaResult.id == body.source_idea_id,
                IdeaResult.universe_id == universe_id,
            ).first()
            if idea and idea.master_prompt:
                target_episode_number = _parse_episode_number(idea.master_prompt.episode_ref)
        except Exception:
            target_episode_number = body.target_episode_number

    try:
        ep = await _run(
            db,
            universe_id,
            extra_instructions=body.extra_instructions,
            target_duration_seconds=body.target_duration_seconds,
            target_episode_number=target_episode_number,
        )
    except RuntimeError as e:
        # Nearly always "AI provider unavailable / no key" rather than a real crash,
        # so map it to the same 429/503/504 vocabulary the rest of the app uses.
        raise ai_http_error(e, "sinh kịch bản")

    # LUẬT 1 — MINH BẠCH HOÀN TOÀN: ghi trail event cho mọi lần sinh kịch bản
    try:
        from services import trail_service
        from models.trail import ActionType
        trail_service.record(
            db          = db,
            actor_id    = _.id,
            action_type = ActionType.script_generated,
            detail      = {
                "universe_id":  universe_id,
                "episode_id":   ep.id,
                "episode_num":  ep.episode_number,
                "extra_instructions": body.extra_instructions or "",
            },
            summary     = f"🎬 {_.full_name or _.username} — Sinh kịch bản Tập {ep.episode_number} (Universe #{universe_id})",
            universe_id = universe_id,
            episode_id  = ep.id,
        )
    except Exception:
        pass  # Trail must never block generation

    # CẤP 1 — GHI LỊCH SỬ TIẾN HÓA TỪNG TẬP: mỗi tập generated → auto-record vào episode_history
    try:
        from services import evolution_map_service as _evo_svc
        _evo_svc.record_episode_evolution(db, universe_id, ep.episode_number, ep.id)
    except Exception:
        pass  # Evolution tracking must never block generation

    # CẤP 1 — DRAMA QUALITY AUTO-EVALUATE: chạy 5 checks sau khi sinh kịch bản
    try:
        import asyncio as _asyncio
        from services import drama_service as _drama_svc
        _script_text = ""
        if ep.script_json:
            import json as _j
            _scenes = ep.script_json.get("scenes", [])
            _script_text = _j.dumps(_scenes, ensure_ascii=False)[:4000]
        if not _script_text and ep.narrative:
            _script_text = ep.narrative
        if _script_text:
            _asyncio.create_task(
                _drama_svc.evaluate_drama(db, universe_id, ep.episode_number, _script_text)
            )
    except Exception:
        pass  # Drama evaluation must never block generation

    # Module 15 — post-gen sociology evaluation (non-blocking background task)
    try:
        import asyncio as _asyncio_soc
        from services import sociology_service as _soc_svc
        _script_text_soc = ""
        if ep.script_json and isinstance(ep.script_json, dict):
            import json as _js
            _scenes_soc = ep.script_json.get("scenes", [])
            _script_text_soc = _js.dumps(_scenes_soc, ensure_ascii=False)[:4000]
        if not _script_text_soc and ep.narrative:
            _script_text_soc = ep.narrative
        if _script_text_soc:
            _asyncio_soc.create_task(
                _soc_svc.ai_evaluate_episode(db, universe_id, ep.episode_number, _script_text_soc)
            )
    except Exception:
        pass  # Sociology evaluation must never block generation

    return _ep_out(ep, include_timeline=True)


@router.get("/episodes")
def list_episodes(
    universe_id: Optional[int] = None,
    status: Optional[str] = None,
    search: Optional[str] = Query(None, description="Search by title or hook_text"),
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=200),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    q = db.query(Episode)
    if universe_id:
        q = q.filter(Episode.universe_id == universe_id)
    if status:
        q = q.filter(Episode.status == status)
    if search:
        pattern = f"%{search}%"
        q = q.filter(
            Episode.title.ilike(pattern) | Episode.hook_text.ilike(pattern)
        )
    total = q.count()
    episodes = q.order_by(Episode.episode_number.desc()).offset(skip).limit(limit).all()
    return {
        "total": total,
        "items": [_ep_out(ep) for ep in episodes],
    }


@router.get("/episodes/{episode_id}")
def get_episode(
    episode_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    ep = db.query(Episode).filter(Episode.id == episode_id).first()
    if not ep:
        raise HTTPException(404, "Episode not found")
    return _ep_out(ep, include_timeline=True)


@router.patch("/episodes/{episode_id}")
def update_episode(
    episode_id: int,
    body: EpisodeUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(require_menu("/orchestrator")),
):
    ep = db.query(Episode).filter(Episode.id == episode_id).first()
    if not ep:
        raise HTTPException(404, "Episode not found")

    data = body.model_dump(exclude_none=True)

    # Track review
    if "status" in data and data["status"] in (EpisodeStatus.approved, EpisodeStatus.rough_cut):
        ep.reviewer_id = user.id
        ep.reviewed_at = datetime.now(timezone.utc)
    if "status" in data and data["status"] == EpisodeStatus.published:
        ep.published_at = datetime.now(timezone.utc)

    was_published_before = ep.status == EpisodeStatus.published
    for k, v in data.items():
        setattr(ep, k, v)
    ep.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(ep)

    if data.get("status") == EpisodeStatus.approved:
        try:
            from services.pool_service import create_kanban_script_from_episode
            create_kanban_script_from_episode(db, ep.id, user.id)
            db.refresh(ep)
        except ValueError:
            pass

    # If episode just became published → sync Kanban + schedule learning loop check-ins + generate T+0 questions
    if ep.status == EpisodeStatus.published and not was_published_before:
        try:
            from services.pool_service import create_kanban_script_from_episode
            create_kanban_script_from_episode(db, ep.id, user.id, status="Đã đăng", allow_non_pool=True)
            db.refresh(ep)
        except Exception as _ke:
            import logging
            logging.getLogger(__name__).warning("[Orchestrator] kanban sync failed after publish (non-fatal): %s", _ke)
        try:
            from services.learning_service import schedule_checkins as _sched_ci
            _sched_ci(db, ep.id)
        except Exception as _le:
            import logging
            logging.getLogger(__name__).warning("[Orchestrator] schedule_checkins failed (non-fatal): %s", _le)
        # Generate T+0 questions immediately
        import asyncio
        try:
            asyncio.get_event_loop().create_task(_gen_post_questions_orch(ep.id))
        except RuntimeError:
            pass  # No running loop — startup maintenance will handle it

    return _ep_out(ep, include_timeline=True)



async def _gen_post_questions_orch(episode_id: int):
    """Background coroutine: generate T+0 check-in questions right after publish."""
    import asyncio
    await asyncio.sleep(2)
    from database import SessionLocal
    from models.learning import EpisodeCheckIn, CheckInTiming, CheckInStatus
    from services.learning_service import generate_questions
    db = SessionLocal()
    try:
        ci = db.query(EpisodeCheckIn).filter(
            EpisodeCheckIn.episode_id == episode_id,
            EpisodeCheckIn.timing == CheckInTiming.post,
            EpisodeCheckIn.status == CheckInStatus.pending,
        ).first()
        if ci and not ci.questions:
            await generate_questions(db, ci.id)
    except Exception as _e:
        import logging
        logging.getLogger(__name__).warning("[Orchestrator] T+0 question gen failed: %s", _e)
    finally:
        db.close()


@router.delete("/episodes/{episode_id}", status_code=204)
def delete_episode(
    episode_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    ep = db.query(Episode).filter(Episode.id == episode_id).first()
    if not ep:
        raise HTTPException(404, "Episode not found")
    db.delete(ep)
    db.commit()
