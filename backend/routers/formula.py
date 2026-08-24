"""
NOVIVO GENESIS Universe Engine — Viral Formula Router (Công Nghệ Lõi — Module 5)

Endpoints:
  GET    /api/formula/                         List all formulas (with filters)
  POST   /api/formula/                         Create formula manually (admin)
  GET    /api/formula/{id}                     Get single formula
  PATCH  /api/formula/{id}                     Update formula
  DELETE /api/formula/{id}                     Soft-delete formula
  POST   /api/formula/{id}/result              Record actual performance result
  POST   /api/formula/chatbot/parse            AI-parse free text → formula JSON draft
  POST   /api/formula/chatbot/confirm          Confirm AI draft → save as formula
  POST   /api/formula/reindex                  Rebuild ChromaDB index (admin)
  GET    /api/formula/stats                    Stats (total / fresh / warning / saturated)
  POST   /api/formula/query                    Query top-K formulas (same as Orchestrator)
"""

from typing import Optional, List
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session

from core.deps import get_current_user, require_admin
from database import get_db
from core.http_errors import from_value_error
from core.ai_errors import ai_http_error
from models.user import User
from models.universe import ViralFormula, FormulaType, FormulaSaturation
from services import formula_service

router = APIRouter(prefix="/api/formula", tags=["formula"])


# ──────────────────────────────────────────────
# SCHEMAS
# ──────────────────────────────────────────────

class FormulaCreate(BaseModel):
    name:                str
    formula_type:        FormulaType
    psychology_mechanism: str
    hook_structure:      Optional[str]  = None
    body_structure:      Optional[str]  = None
    climax_structure:    Optional[str]  = None
    tail_structure:      Optional[str]  = None
    best_for:            Optional[list] = None
    not_for:             Optional[list] = None
    arc_stages:          Optional[list] = None
    reference_url:       Optional[str]  = None
    reference_views:     Optional[int]  = None
    reference_watch_rate: Optional[float] = None
    universe_id:         Optional[int]  = None


class FormulaUpdate(BaseModel):
    name:                Optional[str]   = None
    formula_type:        Optional[FormulaType] = None
    psychology_mechanism: Optional[str]  = None
    hook_structure:      Optional[str]   = None
    body_structure:      Optional[str]   = None
    climax_structure:    Optional[str]   = None
    tail_structure:      Optional[str]   = None
    best_for:            Optional[list]  = None
    not_for:             Optional[list]  = None
    arc_stages:          Optional[list]  = None
    reference_url:       Optional[str]   = None
    reference_views:     Optional[int]   = None
    reference_watch_rate: Optional[float] = None
    saturation:          Optional[FormulaSaturation] = None
    is_active:           Optional[bool]  = None


class FormulaResultIn(BaseModel):
    views:       int
    watch_rate:  Optional[float] = None   # 0.0–1.0, optional
    episode_id:  Optional[int]  = None


class FormulaParseIn(BaseModel):
    description: str      # Free text from Founder


class FormulaConfirmIn(BaseModel):
    """Approve the AI-parsed draft (optionally edited) and save as formula."""
    draft:       dict
    universe_id: Optional[int] = None


class FormulaQueryIn(BaseModel):
    universe_id:    Optional[int]  = None
    hint:           str            = ""
    content_types:  Optional[list] = None
    arc_stage:      Optional[str]  = None
    exclude_recent: int            = 5
    top_k:          int            = 2


# ──────────────────────────────────────────────
# HELPERS
# ──────────────────────────────────────────────

def _formula_out(f: ViralFormula) -> dict:
    return {
        "id":                  f.id,
        "name":                f.name,
        "formula_type":        f.formula_type.value,
        "psychology_mechanism": f.psychology_mechanism,
        "hook_structure":      f.hook_structure,
        "body_structure":      f.body_structure,
        "climax_structure":    f.climax_structure,
        "tail_structure":      f.tail_structure,
        "best_for":            f.best_for or [],
        "not_for":             f.not_for or [],
        "arc_stages":          f.arc_stages or [],
        "reference_url":       f.reference_url,
        "reference_views":     f.reference_views,
        "reference_watch_rate": f.reference_watch_rate,
        "episodes_used":       f.episodes_used or [],
        "use_count":           f.use_count or 0,
        "actual_avg_views":    f.actual_avg_views,
        "actual_watch_rate":   f.actual_watch_rate,
        "saturation":          f.saturation.value,
        "saturation_detail":   f.saturation_detail,
        "is_active":           f.is_active,
        "universe_id":         f.universe_id,
        "created_at":          f.created_at.isoformat() if f.created_at else None,
        "updated_at":          f.updated_at.isoformat() if f.updated_at else None,
    }


# ──────────────────────────────────────────────
# LIST
# ──────────────────────────────────────────────

@router.get("/")
def list_formulas(
    formula_type:  Optional[str]  = Query(None),
    saturation:    Optional[str]  = Query(None),
    universe_id:   Optional[int]  = Query(None),
    active_only:   bool           = Query(True),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """List all viral formulas with optional filters."""
    q = db.query(ViralFormula)
    if active_only:
        q = q.filter(ViralFormula.is_active == True)
    if formula_type:
        q = q.filter(ViralFormula.formula_type == formula_type)
    if saturation:
        q = q.filter(ViralFormula.saturation == saturation)
    if universe_id is not None:
        q = q.filter(
            (ViralFormula.universe_id == universe_id) | (ViralFormula.universe_id == None)
        )
    formulas = q.order_by(ViralFormula.created_at.desc()).all()
    return [_formula_out(f) for f in formulas]


# ──────────────────────────────────────────────
# STATS  (must be before /{formula_id} to avoid shadowing)
# ──────────────────────────────────────────────

@router.get("/stats")
def formula_stats(
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    return formula_service.get_formula_stats(db)


# ──────────────────────────────────────────────
# CREATE
# ──────────────────────────────────────────────

@router.post("/", status_code=201)
def create_formula(
    body: FormulaCreate,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    """Create a new viral formula manually (admin only)."""
    f = formula_service.create_formula(db, body.model_dump(exclude_none=True))
    return _formula_out(f)


# ──────────────────────────────────────────────
# GET / UPDATE / DELETE
# ──────────────────────────────────────────────

@router.get("/{formula_id}")
def get_formula(
    formula_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    f = db.query(ViralFormula).filter(ViralFormula.id == formula_id).first()
    if not f:
        raise HTTPException(404, "Formula not found")
    return _formula_out(f)


@router.patch("/{formula_id}")
def update_formula(
    formula_id: int,
    body: FormulaUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    f = formula_service.update_formula(db, formula_id, body.model_dump(exclude_none=True))
    if not f:
        raise HTTPException(404, "Formula not found")
    return _formula_out(f)


@router.delete("/{formula_id}", status_code=204)
def delete_formula(
    formula_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    ok = formula_service.delete_formula(db, formula_id)
    if not ok:
        raise HTTPException(404, "Formula not found")


# ──────────────────────────────────────────────
# PERFORMANCE RESULT
# ──────────────────────────────────────────────

@router.post("/{formula_id}/result")
def record_result(
    formula_id: int,
    body: FormulaResultIn,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    """
    Record real performance data for a formula after an episode goes live.
    Triggers automatic saturation detection.
    """
    try:
        f = formula_service.update_formula_result(
            db, formula_id, body.views,
            watch_rate=body.watch_rate,
            episode_id=body.episode_id,
        )
    except ValueError as e:
        # 404 chỉ đúng khi bản ghi không tồn tại; giá trị sai phải là 422.
        raise from_value_error(e)
    return _formula_out(f)


# ──────────────────────────────────────────────
# CHATBOT INTAKE
# ──────────────────────────────────────────────

@router.post("/chatbot/parse")
async def chatbot_parse(
    body: FormulaParseIn,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    """
    AI parses a free-text formula description → structured JSON draft.

    The Founder then reviews the draft and calls /chatbot/confirm to save it.
    This mirrors the Training Chatbot flow but targets the Formula DB.

    Example input:
      "Tao vừa xem video 50M view. Nó giấu kết quả đến giây 45.
       Hook đầu chỉ hé lộ 10%. Ngách dọn nhà. Retention 72%."
    """
    try:
        draft = await formula_service.parse_formula_from_description(body.description)
    except ValueError as e:
        raise HTTPException(422, f"AI parse failed: {e}")
    except Exception as e:
        raise ai_http_error(e, "phân tích công thức bằng AI")
    return {"draft": draft, "message": "Xem lại draft, chỉnh sửa nếu cần, rồi gọi /chatbot/confirm"}


@router.post("/chatbot/confirm", status_code=201)
def chatbot_confirm(
    body: FormulaConfirmIn,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    """
    Founder approves (and optionally edits) the AI-parsed draft → saved as formula.
    """
    data = dict(body.draft)
    if body.universe_id is not None:
        data["universe_id"] = body.universe_id
    # Convert formula_type string to enum
    try:
        data["formula_type"] = FormulaType(data.get("formula_type", "structure"))
    except ValueError:
        data["formula_type"] = FormulaType.structure

    try:
        f = formula_service.create_formula(db, data)
    except Exception as e:
        raise HTTPException(400, f"Save failed: {e}")
    return _formula_out(f)


# ──────────────────────────────────────────────
# QUERY (same logic as Orchestrator Layer 5)
# ──────────────────────────────────────────────

@router.post("/query")
def query_formulas(
    body: FormulaQueryIn,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """
    Query top-K formulas exactly as the Orchestrator would.
    Useful for previewing what formulas would be injected for a given episode context.
    """
    formulas = formula_service.query_formulas(
        db=db,
        universe_id=body.universe_id,
        hint=body.hint,
        content_types=body.content_types,
        arc_stage=body.arc_stage,
        exclude_recently_used_eps=body.exclude_recent,
        top_k=body.top_k,
    )
    return {
        "count": len(formulas),
        "formulas": [_formula_out(f) for f in formulas],
        "prompt_block": formula_service.get_formula_block(
            db=db,
            universe_id=body.universe_id,
            hint=body.hint,
            content_types=body.content_types,
            arc_stage=body.arc_stage,
            top_k=body.top_k,
        ),
    }


# ──────────────────────────────────────────────
# ADMIN UTILITIES
# ──────────────────────────────────────────────

@router.post("/reindex")
def reindex_formulas(
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    """Rebuild the ChromaDB formula index from scratch."""
    count = formula_service.reindex_all_formulas(db)
    return {"reindexed": count}
