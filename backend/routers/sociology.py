"""
Module 15 — Xã hội học Router

Endpoints:
  GET  /api/sociology/reference                  — 7 issues catalog, reflection questions
  GET  /api/sociology/{id}                       — get config for a universe
  PUT  /api/sociology/{id}                       — upsert config (active issues, primary issue)
  GET  /api/sociology/{id}/block                 — preview Orchestrator injection block
  POST /api/sociology/{id}/analyze               — AI maps 7 issues to this universe
  POST /api/sociology/{id}/evaluate              — AI evaluates an episode's sociology depth
  GET  /api/sociology/{id}/evaluation-log        — history of AI evaluations
"""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel, ConfigDict
from typing import Optional

from core.deps import get_db, get_current_user
from core.http_errors import from_value_error
from services import sociology_service as svc

router = APIRouter(prefix="/api/sociology", tags=["sociology"])


# ─── Schemas ──────────────────────────────────────────────────────────────────

class IssueConfig(BaseModel):
    # extra="allow" keeps any field the UI round-trips that is not listed here
    # (it sends `label`, and rows written by the AI mapper also carry `emoji`,
    # `depth_score`, `last_used_episode`) instead of silently dropping them.
    model_config = ConfigDict(extra="allow")

    issue_id:             str
    is_active:            bool = True
    universe_mapping:     Optional[str] = None
    current_arc_focus:    Optional[str] = None
    intensity:            Optional[int] = 5    # 1-10
    audience_recognition: Optional[int] = 5    # 1-10
    label:                Optional[str] = None


class UpsertBody(BaseModel):
    primary_issue:         Optional[str]                   = None
    # Typed on purpose: this used to be a bare `list`, so a caller could store
    # e.g. ["abc"] in the JSON column. Every later read then died in _to_dict on
    # `i.get("is_active")` and the whole Sociology page answered 500 forever.
    active_issues:         Optional[list[IssueConfig]]     = None
    reflection_questions:  Optional[list[str]]             = None
    cross_connections:     Optional[dict]                  = None


class EvaluateBody(BaseModel):
    episode_num:  int
    script_text:  str   # raw script text or JSON-stringified script_data


# ─── Static Reference ─────────────────────────────────────────────────────────

@router.get("/reference")
def get_reference(_user=Depends(get_current_user)):
    """
    Static reference:
    - All 7 sociological issues with full descriptions
    - 4 reflection questions
    - Cross-module connection map
    - Depth verdict scale
    """
    return svc.get_all_issues_reference()


# ─── Per-Universe Config ───────────────────────────────────────────────────────

@router.get("/{universe_id}")
def get_config(
    universe_id: int,
    db: Session = Depends(get_db),
    _user=Depends(get_current_user),
):
    """Get the sociology config for a universe. Returns null if not configured yet."""
    from models.universe import Universe
    universe = db.query(Universe).filter(Universe.id == universe_id).first()
    if not universe:
        raise HTTPException(404, f"Universe {universe_id} not found")

    cfg = svc.get_config(db, universe_id)
    if not cfg:
        # Auto-create empty config
        cfg_obj = svc.ensure_config(db, universe)
        cfg = svc._to_dict(cfg_obj)

    return {
        "universe_id":   universe_id,
        "universe_name": universe.name,
        "config":        cfg,
        "issues_catalog": {
            k: {"number": v["number"], "label": v["label"], "emoji": v["emoji"],
                "why_powerful": v["why_powerful"]}
            for k, v in svc.SOCIOLOGY_ISSUES.items()
        },
    }


@router.put("/{universe_id}")
def upsert_config(
    universe_id: int,
    body: UpsertBody,
    db: Session = Depends(get_db),
    _user=Depends(get_current_user),
):
    """
    Update sociology config for a universe.
    - Set primary_issue (the spine of the universe)
    - Activate/deactivate individual issues with universe-specific mappings
    - Override reflection questions
    """
    data = {k: v for k, v in body.model_dump().items() if v is not None}
    if not data:
        raise HTTPException(422, "No fields to update")
    try:
        return svc.upsert_config(db, universe_id, data)
    except ValueError as e:
        # 404 chỉ đúng khi bản ghi không tồn tại; giá trị sai phải là 422.
        raise from_value_error(e)


@router.get("/{universe_id}/block")
def preview_block(
    universe_id: int,
    db: Session = Depends(get_db),
    _user=Depends(get_current_user),
):
    """Preview the Orchestrator injection block for this universe."""
    block = svc.get_sociology_block(db, universe_id)
    return {
        "universe_id": universe_id,
        "block":       block,
        "has_content": bool(block.strip()),
    }


# ─── AI Analysis ──────────────────────────────────────────────────────────────

@router.post("/{universe_id}/analyze")
async def analyze_universe(
    universe_id: int,
    db: Session = Depends(get_db),
    _user=Depends(get_current_user),
):
    """
    AI reads this universe's description + society structure and:
    1. Identifies which of the 7 sociological issues fit this universe
    2. Maps each issue specifically to this universe's world
    3. Suggests the primary issue (spine of the universe)
    4. Sets cross-module connections

    Saves result directly to SociologyConfig.
    """
    try:
        return await svc.ai_map_issues(db, universe_id)
    except ValueError as e:
        # 404 chỉ đúng khi bản ghi không tồn tại; giá trị sai phải là 422.
        raise from_value_error(e)


# ─── Episode Evaluation ───────────────────────────────────────────────────────

@router.post("/{universe_id}/evaluate")
async def evaluate_episode(
    universe_id: int,
    body: EvaluateBody,
    db: Session = Depends(get_db),
    _user=Depends(get_current_user),
):
    """
    AI evaluates how well a generated episode reflects the active sociological issues.
    
    Checks 4 reflection questions:
    1. Tập này phản chiếu vấn đề xã hội học nào?
    2. Khán giả đang sống vấn đề đó ở mức độ nào?
    3. Vũ trụ có tôn trọng sự phức tạp không?
    4. Khán giả xem xong sẽ nghĩ gì về cuộc sống của chính họ?

    Returns: verdict (PROFOUND/DEEP/SURFACE/ABSENT) + per-issue depth scores + improvement suggestions.
    Updates SociologyConfig depth_score.
    """
    if not body.script_text or len(body.script_text.strip()) < 20:
        raise HTTPException(422, "script_text quá ngắn")
    try:
        return await svc.ai_evaluate_episode(
            db, universe_id, body.episode_num, body.script_text
        )
    except ValueError as e:
        # 404 chỉ đúng khi bản ghi không tồn tại; giá trị sai phải là 422.
        raise from_value_error(e)


@router.get("/{universe_id}/evaluation-log")
def get_evaluation_log(
    universe_id: int,
    db: Session = Depends(get_db),
    _user=Depends(get_current_user),
):
    """All past AI evaluations for this universe, newest first."""
    cfg = svc.get_config(db, universe_id)
    if not cfg:
        raise HTTPException(404, f"Sociology config for universe {universe_id} not found")
    log = list(reversed(cfg.get("evaluation_log", [])))
    return {
        "universe_id":    universe_id,
        "total":          len(log),
        "depth_score":    cfg["depth_score"],
        "depth_verdict":  cfg["depth_verdict"],
        "evaluation_log": log,
    }
