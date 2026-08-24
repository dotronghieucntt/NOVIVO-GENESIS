"""
NOVIVO GENESIS — Platform Algorithm Router (Module 8)

Prefix: /api/platform
Endpoints:
  GET  /rules                       — List all active rules (filterable by platform/universe)
  GET  /rules/{id}                  — Get single rule
  POST /rules                       — Create rule (admin)
  PATCH /rules/{id}                 — Update rule (admin)
  DELETE /rules/{id}                — Delete rule (admin, 204)
  POST /chatbot/parse               — AI parse Founder's insight (async, admin)
  POST /chatbot/confirm             — Save parsed draft as trained rule (admin)
  GET  /block                       — Get formatted platform block for Orchestrator
  GET  /distribution/{episode_id}   — Get full distribution package for an episode
  GET  /stats                       — Rule counts per platform
"""

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session
from typing import Optional

from core.deps import get_db, get_current_user, require_admin
from core.ai_errors import ai_http_error
from models.universe import Episode
from services import platform_service

router = APIRouter(prefix="/api/platform", tags=["platform"])


# ─── Schemas ──────────────────────────────────────────────────────────────────

class RuleCreate(BaseModel):
    platform:    str
    rule_type:   str
    title:       str
    content:     str
    why:         Optional[str] = None
    data_point:  Optional[str] = None
    source:      str = "trained"
    universe_id: Optional[int] = None
    priority:    int = 5
    is_active:   bool = True


class RuleUpdate(BaseModel):
    title:       Optional[str] = None
    content:     Optional[str] = None
    why:         Optional[str] = None
    data_point:  Optional[str] = None
    priority:    Optional[int] = None
    is_active:   Optional[bool] = None


class ParseRequest(BaseModel):
    description: str
    platform:    str


class ConfirmRequest(BaseModel):
    draft:       dict
    universe_id: Optional[int] = None


class BlockRequest(BaseModel):
    platform:    str
    universe_id: Optional[int] = None


# ─── Rule CRUD ────────────────────────────────────────────────────────────────

@router.get("/rules")
def list_rules(
    platform:    Optional[str] = None,
    universe_id: Optional[int] = None,
    db: Session = Depends(get_db),
    _=Depends(get_current_user),
):
    from models.universe import PlatformRule
    q = db.query(PlatformRule).filter(PlatformRule.is_active == True)
    if platform:
        q = q.filter(PlatformRule.platform == platform)
    if universe_id is not None:
        q = q.filter(
            (PlatformRule.universe_id == universe_id) | (PlatformRule.universe_id == None)
        )
    rules = q.order_by(PlatformRule.priority.asc()).all()
    return [
        {
            "id":          r.id,
            "platform":    r.platform,
            "rule_type":   r.rule_type,
            "source":      r.source,
            "title":       r.title,
            "content":     r.content,
            "why":         r.why,
            "data_point":  r.data_point,
            "universe_id": r.universe_id,
            "priority":    r.priority,
            "is_active":   r.is_active,
            "created_at":  r.created_at.isoformat() if r.created_at else None,
        }
        for r in rules
    ]


@router.get("/rules/{rule_id}")
def get_rule(rule_id: int, db: Session = Depends(get_db), _=Depends(get_current_user)):
    from models.universe import PlatformRule
    r = db.query(PlatformRule).filter(PlatformRule.id == rule_id).first()
    if not r:
        raise HTTPException(status_code=404, detail="Rule not found")
    return r


@router.post("/rules", status_code=201)
def create_rule(body: RuleCreate, db: Session = Depends(get_db), _=Depends(require_admin)):
    rule = platform_service.create_rule(db, body.model_dump())
    return {"ok": True, "id": rule.id}


@router.patch("/rules/{rule_id}")
def update_rule(rule_id: int, body: RuleUpdate, db: Session = Depends(get_db), _=Depends(require_admin)):
    rule = platform_service.update_rule(db, rule_id, body.model_dump(exclude_none=True))
    if not rule:
        raise HTTPException(status_code=404, detail="Rule not found")
    return {"ok": True}


@router.delete("/rules/{rule_id}", status_code=204)
def delete_rule(rule_id: int, db: Session = Depends(get_db), _=Depends(require_admin)):
    if not platform_service.delete_rule(db, rule_id):
        raise HTTPException(status_code=404, detail="Rule not found")


# ─── Chatbot ──────────────────────────────────────────────────────────────────

@router.post("/chatbot/parse")
async def chatbot_parse(body: ParseRequest, _=Depends(require_admin), db: Session = Depends(get_db)):
    """Founder describes a channel insight → AI parses into structured draft."""
    try:
        return await platform_service.parse_platform_insight(body.description, body.platform)
    except Exception as e:
        raise ai_http_error(e, "phân tích insight nền tảng")


@router.post("/chatbot/confirm", status_code=201)
def chatbot_confirm(body: ConfirmRequest, db: Session = Depends(get_db), _=Depends(require_admin)):
    """Save AI-parsed draft as a trained platform rule."""
    data = body.draft.copy()
    data["source"] = "trained"
    if body.universe_id:
        data["universe_id"] = body.universe_id
    rule = platform_service.create_rule(db, data)
    return {"ok": True, "id": rule.id}


# ─── Utilities ────────────────────────────────────────────────────────────────

@router.post("/block")
def get_block(body: BlockRequest, db: Session = Depends(get_db), _=Depends(get_current_user)):
    """Return formatted platform block (for preview / Orchestrator debug)."""
    block = platform_service.get_platform_block(db, body.platform, body.universe_id)
    return {"block": block}


@router.get("/distribution/{episode_id}")
def get_distribution_package(
    episode_id:  int,
    platform:    str,
    db: Session = Depends(get_db),
    _=Depends(get_current_user),
):
    """Return complete distribution package for a staff member to post this episode."""
    ep = db.query(Episode).filter(Episode.id == episode_id).first()
    if not ep:
        raise HTTPException(status_code=404, detail="Episode not found")

    # Extract episode summary from content JSON if available
    summary = ""
    try:
        content = ep.content_json or {}
        if isinstance(content, str):
            import json
            content = json.loads(content)
        summary = content.get("summary") or content.get("hook") or ""
    except Exception:
        pass

    pkg = platform_service.get_distribution_package(
        db           = db,
        platform     = platform,
        universe_id  = ep.universe_id,
        episode_title= ep.title or f"Tập {ep.episode_number}",
        episode_summary = summary,
        episode_number  = ep.episode_number or 0,
    )
    return pkg


@router.get("/stats")
def stats(db: Session = Depends(get_db), _=Depends(get_current_user)):
    return platform_service.get_stats(db)
