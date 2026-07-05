"""
Module 13 — Drama & Ý Kiến Trái Chiều Router

Endpoints:
  GET  /api/drama/reference                      — catalog: formula, pain points, controversy types, red lines
  GET  /api/drama/{universe_id}                  — full drama config with guide
  GET  /api/drama/{universe_id}/profile          — raw dict for edit form
  PUT  /api/drama/{universe_id}                  — upsert
  GET  /api/drama/{universe_id}/guide            — writing guide cross-linked with audience demographics
  POST /api/drama/{universe_id}/generate         — AI-generate controversy questions from universe lore
  POST /api/drama/{universe_id}/evaluate         — AI self-evaluation of a draft script (5 checks)
  POST /api/drama/{universe_id}/validate-text    — quick red-line scan only (no AI needed)
"""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional

from core.deps import get_db, get_current_user
from services import drama_service as svc

router = APIRouter(prefix="/api/drama", tags=["drama"])


# ─── Schemas ──────────────────────────────────────────────────────────────────

class DramaUpsertBody(BaseModel):
    pain_points:             Optional[list] = None
    drama_formula:           Optional[dict] = None
    controversy_questions:   Optional[list] = None
    active_topics:           Optional[list] = None
    confidence_score:        Optional[int]  = None


class EvaluateBody(BaseModel):
    episode_num:  int
    script_text:  str


class ValidateBody(BaseModel):
    text: str


class GenerateBody(BaseModel):
    universe_lore: Optional[str] = ""


# ─── Static Reference ─────────────────────────────────────────────────────────

@router.get("/reference")
def get_reference(_user=Depends(get_current_user)):
    """
    Full static catalog:
    - 4-step drama formula
    - Pain points by demographic group
    - 4 controversy question types
    - Red lines
    - 5 AI evaluation checks
    """
    return {
        "drama_formula_steps": svc.DRAMA_FORMULA_STEPS,
        "pain_point_catalog": svc.PAIN_POINT_CATALOG,
        "controversy_question_types": svc.CONTROVERSY_QUESTION_TYPES,
        "red_lines": svc.RED_LINES,
        "eval_checks": svc.DRAMA_EVAL_CHECKS,
        "biblical_anchor": (
            "Kinh Thánh là cuốn sách drama nhất từng được viết. "
            "Mỗi drama phục vụ hành trình lớn hơn — không có drama vô nghĩa."
        ),
        "cortisol_mechanic": (
            "Khi thấy xung đột / bất công / tranh cãi → Não tiết Cortisol → "
            "Tập trung cao độ → Không thể nhìn đi chỗ khác → Phải biết kết quả. "
            "Đây chính xác là cơ chế scroll-stopping."
        ),
    }


# ─── Full Config ──────────────────────────────────────────────────────────────

@router.get("/{universe_id}")
def get_drama_config(
    universe_id: int,
    db: Session = Depends(get_db),
    _user=Depends(get_current_user),
):
    """Full drama config: current state + writing guide."""
    cfg = svc.get_map(db, universe_id)
    guide = svc.get_drama_guide(db, universe_id)
    data = svc._to_dict(cfg)
    data["guide"] = guide
    return data


@router.get("/{universe_id}/profile")
def get_drama_profile(
    universe_id: int,
    db: Session = Depends(get_db),
    _user=Depends(get_current_user),
):
    """Raw dict for edit form."""
    cfg = svc.get_map(db, universe_id)
    return svc._to_dict(cfg)


# ─── Upsert ───────────────────────────────────────────────────────────────────

@router.put("/{universe_id}")
def upsert_drama_config(
    universe_id: int,
    body: DramaUpsertBody,
    db: Session = Depends(get_db),
    _user=Depends(get_current_user),
):
    """Save/update drama config for a universe."""
    data = {k: v for k, v in body.dict().items() if v is not None}
    return svc.upsert_config(db, universe_id, data)


# ─── Writing Guide ────────────────────────────────────────────────────────────

@router.get("/{universe_id}/guide")
def get_writing_guide(
    universe_id: int,
    db: Session = Depends(get_db),
    _user=Depends(get_current_user),
):
    """
    Writing guide for drama construction.
    Cross-linked with audience demographics to match pain points.
    Includes:
    - 4-step formula configured for this universe
    - Pain points matched to detected audience age range
    - Controversy question templates
    - Red lines
    - 5 evaluation check framework
    """
    return svc.get_drama_guide(db, universe_id)


# ─── Generate Controversy Questions ──────────────────────────────────────────

@router.post("/{universe_id}/generate")
async def generate_controversy_questions(
    universe_id: int,
    body: GenerateBody,
    db: Session = Depends(get_db),
    _user=Depends(get_current_user),
):
    """
    AI-generate 4 controversy questions tailored to this universe.
    One question per type: no_right_wrong | ethics_vs_reality | loyalty_vs_principle | generation_gap
    
    Optionally saves to config if questions look good.
    """
    questions = await svc.generate_controversy_questions(
        db, universe_id, universe_lore=body.universe_lore or ""
    )

    # Auto-save to config
    if questions:
        svc.upsert_config(db, universe_id, {"controversy_questions": questions})

    return {
        "universe_id": universe_id,
        "generated": len(questions),
        "questions": questions,
        "note": "Đã lưu vào drama config. Có thể chỉnh sửa qua PUT /{universe_id}.",
    }


# ─── Evaluate Script ─────────────────────────────────────────────────────────

@router.post("/{universe_id}/evaluate")
async def evaluate_drama(
    universe_id: int,
    body: EvaluateBody,
    db: Session = Depends(get_db),
    _user=Depends(get_current_user),
):
    """
    AI self-evaluation of a draft script for drama quality (5 checks).
    
    5 checks:
    1. has_logic          — Drama có logic trong Vũ trụ không?
    2. pain_universal     — Vấn đề nhức nhối có phổ quát không?
    3. both_sides_valid   — Tranh cãi có 2 phe đều có lý không?
    4. red_line_clear     — Có vi phạm ranh giới đỏ không?
    5. emotion_aligned    — Cảm xúc được thiết kế có phù hợp không?
    
    → pass all 5: kịch bản được approve
    → fail any: điều chỉnh hoặc từ chối
    """
    if not body.script_text or len(body.script_text.strip()) < 20:
        raise HTTPException(status_code=422, detail="script_text quá ngắn — cần ít nhất 20 ký tự")

    result = await svc.evaluate_drama(
        db, universe_id, body.episode_num, body.script_text
    )
    return result


# ─── Red Line Scan ────────────────────────────────────────────────────────────

@router.post("/{universe_id}/validate-text")
def validate_text(
    universe_id: int,
    body: ValidateBody,
    db: Session = Depends(get_db),
    _user=Depends(get_current_user),
):
    """
    Quick red-line scan on any text (no AI needed).
    Use for real-time input validation in the frontend.
    Returns list of violations found (empty list = clean).
    """
    if not body.text:
        return {"violations": [], "clean": True}

    violations = svc.detect_red_lines(body.text)
    return {
        "clean": len(violations) == 0,
        "violations": violations,
        "total": len(violations),
    }
