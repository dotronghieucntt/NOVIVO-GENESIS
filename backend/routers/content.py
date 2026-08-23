from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from pydantic import BaseModel
from database import get_db
from models.user import User
from models.script import Script
from models.universe import Episode, EpisodeStatus
from core.deps import get_current_user

router = APIRouter(prefix="/api/content", tags=["content"])


def _script_episode_number(script: Script) -> int | None:
    if not script.episode_ref:
        return None
    text = str(script.episode_ref).strip()
    if text.isdigit():
        return int(text)
    digits = "".join(ch for ch in text if ch.isdigit())
    return int(digits) if digits else None


def _find_script_episode(db: Session, script: Script, episodes_by_universe: dict | None = None) -> Episode | None:
    episode_number = _script_episode_number(script)
    if episodes_by_universe is not None:
        # Preloaded batch (see get_kanban) — avoids one query per script (N+1).
        episodes = episodes_by_universe.get(script.universe_id, [])
        if episode_number:
            direct = next((ep for ep in episodes if ep.episode_number == episode_number), None)
            if direct:
                return direct
    else:
        query = db.query(Episode).filter(Episode.universe_id == script.universe_id)
        if episode_number:
            direct = query.filter(Episode.episode_number == episode_number).first()
            if direct:
                return direct
        episodes = query.order_by(Episode.created_at.desc()).all()

    for ep in episodes:
        meta = ep.script_json or {}
        if meta.get("saved_script_id") == script.id:
            return ep
        if script.pool_idea_id and meta.get("pool_idea_id") == script.pool_idea_id:
            if not episode_number or ep.episode_number == episode_number:
                return ep
    return None


def _pool_script_is_approved(db: Session, script: Script, episodes_by_universe: dict | None = None) -> bool:
    if not script.pool_idea_id:
        return True
    episode = _find_script_episode(db, script, episodes_by_universe)
    return bool(episode and episode.status in [EpisodeStatus.approved, EpisodeStatus.published])


def _kanban_script_payload(db: Session, script: Script, episodes_by_universe: dict | None = None) -> dict:
    episode = _find_script_episode(db, script, episodes_by_universe) if script.universe_id else None
    episode_number = episode.episode_number if episode else _script_episode_number(script)
    return {
        "id": script.id,
        "title": script.title,
        "topic": script.topic,
        "status": script.status,
        "channel": script.channel,
        "tags": script.tags,
        "duration_seconds": script.duration_seconds,
        "created_at": script.created_at.isoformat(),
        "universe_id": script.universe_id,
        "episode_ref": script.episode_ref,
        "episode_number": episode_number,
        "episode_id": episode.id if episode else None,
        "episode_title": episode.title if episode else None,
        "pool_idea_id": script.pool_idea_id,
    }


def _kanban_dedupe_key(item: dict) -> tuple:
    if item.get("pool_idea_id") and item.get("universe_id") and item.get("episode_number"):
        return ("pool", item["pool_idea_id"], item["universe_id"], item["episode_number"])
    return ("script", item["id"])


class ScriptUpdate(BaseModel):
    title: str | None = None
    raw_script: str | None = None
    status: str | None = None
    channel: str | None = None
    tags: list[str] | None = None


@router.get("/scripts")
def list_scripts(
    status: str | None = None,
    channel: str | None = None,
    limit: int = Query(20, le=100),
    offset: int = 0,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = db.query(Script).filter(Script.owner_id == current_user.id)
    if status:
        query = query.filter(Script.status == status)
    if channel:
        query = query.filter(Script.channel == channel)
    total = query.count()
    scripts = query.order_by(Script.created_at.desc()).offset(offset).limit(limit).all()
    return {
        "total": total,
        "scripts": [
            {
                "id": s.id,
                "title": s.title,
                "topic": s.topic,
                "status": s.status,
                "channel": s.channel,
                "tags": s.tags,
                "duration_seconds": s.duration_seconds,
                "created_at": s.created_at.isoformat(),
            }
            for s in scripts
        ],
    }


@router.get("/scripts/{script_id}")
def get_script(
    script_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    script = db.query(Script).filter(
        Script.id == script_id, Script.owner_id == current_user.id
    ).first()
    if not script:
        raise HTTPException(status_code=404, detail="Kịch bản không tồn tại")
    episode = _find_script_episode(db, script) if script.universe_id else None
    episode_number = episode.episode_number if episode else _script_episode_number(script)
    return {
        "id": script.id,
        "title": script.title,
        "topic": script.topic,
        "script_data": script.script_data,
        "raw_script": script.raw_script,
        "status": script.status,
        "channel": script.channel,
        "tags": script.tags,
        "duration_seconds": script.duration_seconds,
        "created_at": script.created_at.isoformat(),
        "universe_id": script.universe_id,
        "episode_ref": script.episode_ref,
        "episode_number": episode_number,
        "episode_id": episode.id if episode else None,
        "episode_title": episode.title if episode else None,
        "pool_idea_id": script.pool_idea_id,
    }


@router.patch("/scripts/{script_id}")
def update_script(
    script_id: int,
    data: ScriptUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    script = db.query(Script).filter(
        Script.id == script_id, Script.owner_id == current_user.id
    ).first()
    if not script:
        raise HTTPException(status_code=404, detail="Kịch bản không tồn tại")
    for field, value in data.model_dump(exclude_none=True).items():
        setattr(script, field, value)
    db.commit()
    db.refresh(script)
    return {"id": script.id, "status": script.status, "title": script.title}


@router.delete("/scripts/{script_id}", status_code=204)
def delete_script(
    script_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    script = db.query(Script).filter(
        Script.id == script_id, Script.owner_id == current_user.id
    ).first()
    if not script:
        raise HTTPException(status_code=404, detail="Kịch bản không tồn tại")
    db.delete(script)
    db.commit()


@router.get("/kanban")
def get_kanban(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return scripts grouped by Kanban status."""
    statuses = ["Ý tưởng", "Đang tạo AI", "Hoàn thiện", "Đã đăng"]
    result = {s: [] for s in statuses}
    seen = set()

    scripts = db.query(Script).filter(Script.owner_id == current_user.id).order_by(Script.created_at.desc()).all()

    # Preload episodes for every universe referenced by these scripts in one query
    # instead of querying per-script inside the loop below (was an N+1 pattern).
    universe_ids = {s.universe_id for s in scripts if s.universe_id}
    episodes_by_universe: dict = {}
    if universe_ids:
        for ep in db.query(Episode).filter(Episode.universe_id.in_(universe_ids)).order_by(Episode.created_at.desc()).all():
            episodes_by_universe.setdefault(ep.universe_id, []).append(ep)

    for script in scripts:
        if script.status not in result or not _pool_script_is_approved(db, script, episodes_by_universe):
            continue
        item = _kanban_script_payload(db, script, episodes_by_universe)
        key = _kanban_dedupe_key(item)
        if key in seen:
            continue
        seen.add(key)
        result[script.status].append(item)

    return result
