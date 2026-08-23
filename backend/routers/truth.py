"""
NOVIVO GENESIS Universe Engine — Truth Router (Giá Trị & Chân Lý)
Prefix: /api/truth
"""

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from core.deps import get_db, get_current_user
from models.user import User, UserRole
from services import truth_service

router = APIRouter(prefix="/api/truth", tags=["truth"])


def _can_edit(user: User) -> bool:
    return user.role == UserRole.admin or (user.company_tier or 4) <= 2


# ──────────────────────────────────────────────
# REFERENCE (catalog + matrix)
# ──────────────────────────────────────────────

@router.get("/reference")
def get_reference(_: User = Depends(get_current_user)):
    """Return the full reference catalog: 7 categories + value×phase matrix + mandatory questions."""
    return truth_service.TRUTH_REFERENCE


# ──────────────────────────────────────────────
# UNIVERSAL TRUTH LIBRARY
# ──────────────────────────────────────────────

@router.get("/truths")
def list_truths(
    category: str = Query(None),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    truths = truth_service.get_truths(db, category=category)
    return [_truth_out(t) for t in truths]


@router.post("/truths", status_code=201)
def create_truth(
    body: dict,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if not _can_edit(current_user):
        raise HTTPException(403, "Chỉ admin/cấp quản lý mới có thể thêm chân lý")
    try:
        truth = truth_service.create_truth(db, body)
    except ValueError as exc:
        raise HTTPException(422, str(exc))
    return _truth_out(truth)


@router.get("/truths/{truth_id}")
def get_truth(
    truth_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    truth = truth_service.get_truth(db, truth_id)
    if not truth:
        raise HTTPException(404, "Không tìm thấy chân lý")
    return _truth_out(truth)


@router.patch("/truths/{truth_id}")
def update_truth(
    truth_id: int,
    body: dict,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if not _can_edit(current_user):
        raise HTTPException(403, "Chỉ admin/cấp quản lý mới có thể chỉnh sửa")
    try:
        truth = truth_service.update_truth(db, truth_id, body)
    except ValueError as exc:
        raise HTTPException(422, str(exc))
    if not truth:
        raise HTTPException(404, "Không tìm thấy chân lý")
    return _truth_out(truth)


@router.delete("/truths/{truth_id}", status_code=204)
def delete_truth(
    truth_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if current_user.role.value != "admin":
        raise HTTPException(403, "Chỉ admin mới có thể xóa")
    if not truth_service.delete_truth(db, truth_id):
        raise HTTPException(404, "Không tìm thấy chân lý")


# ──────────────────────────────────────────────
# UNIVERSE VALUES (per-universe configuration)
# ──────────────────────────────────────────────

@router.get("/universe/{universe_id}")
def get_universe_values(
    universe_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """Get universe value config + truths that match strongest_in_phases for this universe's arc stage."""
    uv = truth_service.get_universe_values(db, universe_id)

    # Include matched truths (optional enrichment)
    matched = []
    try:
        all_truths = truth_service.get_truths(db)
        for t in all_truths:
            if t.strongest_in_phases:
                matched.append(_truth_out(t))
    except Exception:
        pass

    return {
        "id": uv.id,
        "universe_id": uv.universe_id,
        "core_values": uv.core_values or [],
        "central_truth": uv.central_truth,
        "lesson_per_episode": uv.lesson_per_episode,
        "forbidden": uv.forbidden,
        "value_matrix": uv.value_matrix,
        "matched_truths": matched[:6],
        "created_at": uv.created_at.isoformat() if uv.created_at else None,
        "updated_at": uv.updated_at.isoformat() if uv.updated_at else None,
    }


@router.put("/universe/{universe_id}")
def upsert_universe_values(
    universe_id: int,
    body: dict,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if not _can_edit(current_user):
        raise HTTPException(403, "Chỉ admin/cấp quản lý mới có thể chỉnh sửa giá trị vũ trụ")
    uv = truth_service.upsert_universe_values(db, universe_id, body)
    return {
        "id": uv.id,
        "universe_id": uv.universe_id,
        "core_values": uv.core_values or [],
        "central_truth": uv.central_truth,
        "lesson_per_episode": uv.lesson_per_episode,
        "forbidden": uv.forbidden,
        "value_matrix": uv.value_matrix,
        "updated_at": uv.updated_at.isoformat() if uv.updated_at else None,
    }


@router.post("/universe/{universe_id}/validate")
async def validate_script(
    universe_id: int,
    body: dict,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """
    AI validation: run 3 mandatory value questions against a script text.
    Body: { "script_text": "..." }
    """
    script_text = body.get("script_text", "").strip()
    if not script_text:
        raise HTTPException(400, "Cần cung cấp script_text")
    result = await truth_service.validate_script_for_values(universe_id, script_text, db)
    return result


@router.post("/universe/{universe_id}/analyze-video")
async def analyze_video(
    universe_id: int,
    body: dict,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """
    Post-video analysis: assess if the published video delivered real value.
    Body: { "video_id": "...", "views": 0, "watch_rate": 0, "share_rate": 0, "deep_comment_rate": 0, "save_rate": 0, "notes_from_team": "..." }
    """
    video_id = body.get("video_id", "unknown")
    result = await truth_service.analyze_video_effectiveness(universe_id, video_id, body, db)
    return result


@router.get("/universe/{universe_id}/block")
def get_truth_block(
    universe_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """Preview the Orchestrator prompt block that would be injected for this universe."""
    block = truth_service.get_truth_block(db, universe_id)
    return {"block": block, "length": len(block)}


# ──────────────────────────────────────────────
# HELPERS
# ──────────────────────────────────────────────

def _truth_out(t) -> dict:
    return {
        "id": t.id,
        "truth_id": t.truth_id,
        "category": t.category,
        "statement": t.statement,
        "origins": t.origins or [],
        "life_manifestations": t.life_manifestations or [],
        "emotion_created": t.emotion_created,
        "demographic": t.demographic,
        "strongest_in_phases": t.strongest_in_phases or [],
        "used_in_videos": t.used_in_videos or [],
        "share_rate": t.share_rate,
        "is_active": t.is_active,
        "created_at": t.created_at.isoformat() if t.created_at else None,
    }
