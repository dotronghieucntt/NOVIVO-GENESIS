"""
NOVIVO GENESIS — Kỹ Xảo Router (Module 6: Cinematic Technique Library)

Endpoints:
  GET    /api/technique/               — list (filterable by tang/nhom/universe)
  POST   /api/technique/               — create (admin)
  GET    /api/technique/stats          — stats
  GET    /api/technique/{id}           — get single
  PATCH  /api/technique/{id}           — update (admin)
  DELETE /api/technique/{id}           — soft-delete (admin, 204)
  POST   /api/technique/{id}/result    — record actual performance (admin)
  POST   /api/technique/chatbot/parse  — AI-parse free text → draft JSON (admin)
  POST   /api/technique/chatbot/confirm— save AI draft (admin, 201)
  POST   /api/technique/query          — query top-K (Orchestrator-style preview)
  POST   /api/technique/reindex        — rebuild ChromaDB index (admin)
"""

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from typing import Optional
from sqlalchemy.orm import Session

from core.deps import get_db, get_current_user, require_admin
from core.http_errors import from_value_error
from core.ai_errors import ai_http_error
from services import technique_service

router = APIRouter(prefix="/api/technique", tags=["technique"])


# ── Schemas ────────────────────────────────────────────────────────────────────

class TechniqueCreate(BaseModel):
    name:            str
    tang:            str   # ke_chuyen | hau_ky
    nhom:            str
    co_che:          str
    cam_xuc:         Optional[str] = None
    khi_nao_dung:    Optional[str] = None
    ket_hop_tot_voi: list[str] = []
    khong_dung_voi:  list[str] = []
    triggers_hau_ky: list[str] = []
    ffmpeg_command:  Optional[str] = None
    ffmpeg_notes:    Optional[str] = None
    is_active:       bool = True
    universe_id:     Optional[int] = None


class TechniqueUpdate(BaseModel):
    name:                    Optional[str] = None
    tang:                    Optional[str] = None
    nhom:                    Optional[str] = None
    co_che:                  Optional[str] = None
    cam_xuc:                 Optional[str] = None
    khi_nao_dung:            Optional[str] = None
    ket_hop_tot_voi:         Optional[list[str]] = None
    khong_dung_voi:          Optional[list[str]] = None
    triggers_hau_ky:         Optional[list[str]] = None
    ffmpeg_command:          Optional[str] = None
    ffmpeg_notes:            Optional[str] = None
    is_active:               Optional[bool] = None
    universe_id:             Optional[int] = None
    actual_retention_delta:  Optional[float] = None
    comment_reaction:        Optional[str] = None


class TechniqueResultIn(BaseModel):
    retention_delta:  float           # e.g. 0.12 = +12%
    comment_reaction: Optional[str] = None  # cao / trung_binh / thap
    episode_id:       Optional[int] = None  # episode this result came from


class TechniqueParseIn(BaseModel):
    description: str


class TechniqueConfirmIn(BaseModel):
    draft:       dict
    universe_id: Optional[int] = None


class TechniqueQueryIn(BaseModel):
    universe_id:    Optional[int] = None
    tang:           Optional[str] = None
    nhom:           Optional[str] = None
    hint:           Optional[str] = None
    scene_context:  Optional[str] = None
    top_k:          int = 3


# ── Helper ─────────────────────────────────────────────────────────────────────

_CP1252_REVERSE = {
    0x20AC: 0x80, 0x201A: 0x82, 0x0192: 0x83, 0x201E: 0x84,
    0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87, 0x02C6: 0x88,
    0x2030: 0x89, 0x0160: 0x8A, 0x2039: 0x8B, 0x0152: 0x8C,
    0x017D: 0x8E, 0x2018: 0x91, 0x2019: 0x92, 0x201C: 0x93,
    0x201D: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97,
    0x02DC: 0x98, 0x2122: 0x99, 0x0161: 0x9A, 0x203A: 0x9B,
    0x0153: 0x9C, 0x017E: 0x9E, 0x0178: 0x9F,
}


def _cp1252_bytes(text: str) -> bytes | None:
    out = bytearray()
    for ch in text:
        code = ord(ch)
        if code <= 0xFF:
            out.append(code)
        elif code in _CP1252_REVERSE:
            out.append(_CP1252_REVERSE[code])
        else:
            return None
    return bytes(out)


def _mojibake_score(text: str) -> int:
    markers = ("Ã", "Ä", "Â", "Å", "Æ", "Ð", "ð", "áº", "á»", "â€")
    return sum(text.count(m) for m in markers) + sum(0x80 <= ord(ch) <= 0x9F for ch in text)


def _repair_mojibake(value):
    if not isinstance(value, str) or not value:
        return value
    current = value
    for _ in range(3):
        raw = _cp1252_bytes(current)
        if raw is None:
            break
        try:
            decoded = raw.decode("utf-8")
        except UnicodeDecodeError:
            break
        if decoded == current or _mojibake_score(decoded) > _mojibake_score(current):
            break
        current = decoded
    return current


def _normalize_text_deep(value):
    if isinstance(value, str):
        return _repair_mojibake(value)
    if isinstance(value, list):
        return [_normalize_text_deep(v) for v in value]
    if isinstance(value, dict):
        return {k: _normalize_text_deep(v) for k, v in value.items()}
    return value


def _out(t) -> dict:
    return _normalize_text_deep({
        "id":                    t.id,
        "name":                  t.name,
        "tang":                  t.tang.value if t.tang else None,
        "nhom":                  t.nhom.value if t.nhom else None,
        "co_che":                t.co_che,
        "cam_xuc":               t.cam_xuc,
        "khi_nao_dung":          t.khi_nao_dung,
        "ket_hop_tot_voi":       t.ket_hop_tot_voi or [],
        "khong_dung_voi":        t.khong_dung_voi or [],
        "triggers_hau_ky":       t.triggers_hau_ky or [],
        "ffmpeg_command":        t.ffmpeg_command,
        "ffmpeg_notes":          t.ffmpeg_notes,
        "use_count":             t.use_count or 0,
        "actual_retention_delta":t.actual_retention_delta,
        "comment_reaction":      t.comment_reaction,
        "episodes_used":         t.episodes_used or [],
        "is_active":             t.is_active,
        "universe_id":           t.universe_id,
        "created_at":            t.created_at.isoformat() if t.created_at else None,
        "updated_at":            t.updated_at.isoformat() if t.updated_at else None,
    })


# ── Endpoints ──────────────────────────────────────────────────────────────────

@router.get("/stats")
def get_stats(db: Session = Depends(get_db), _=Depends(get_current_user)):
    return technique_service.get_technique_stats(db)


@router.get("/")
def list_techniques(
    tang:        Optional[str] = None,
    nhom:        Optional[str] = None,
    universe_id: Optional[int] = None,
    active_only: bool = True,
    db: Session = Depends(get_db),
    _=Depends(get_current_user),
):
    from models.universe import CinematicTechnique, TechniqueTang, TechniqueNhom
    from sqlalchemy import or_
    q = db.query(CinematicTechnique)
    if active_only:
        q = q.filter(CinematicTechnique.is_active == True)
    if tang:
        try:
            q = q.filter(CinematicTechnique.tang == TechniqueTang(tang))
        except ValueError:
            pass
    if nhom:
        try:
            q = q.filter(CinematicTechnique.nhom == TechniqueNhom(nhom))
        except ValueError:
            pass
    if universe_id is not None:
        q = q.filter(
            or_(CinematicTechnique.universe_id == None, CinematicTechnique.universe_id == universe_id)
        )
    results = q.order_by(CinematicTechnique.tang, CinematicTechnique.nhom, CinematicTechnique.id).all()
    return [_out(t) for t in results]


@router.post("/", status_code=status.HTTP_201_CREATED)
def create_technique(body: TechniqueCreate, db: Session = Depends(get_db), _=Depends(require_admin)):
    t = technique_service.create_technique(db, body.model_dump())
    return _out(t)


@router.get("/{technique_id}")
def get_technique(technique_id: int, db: Session = Depends(get_db), _=Depends(get_current_user)):
    from models.universe import CinematicTechnique
    t = db.query(CinematicTechnique).filter(CinematicTechnique.id == technique_id).first()
    if t is None:
        raise HTTPException(status_code=404, detail="Technique not found")
    return _out(t)


@router.patch("/{technique_id}")
def update_technique(
    technique_id: int,
    body: TechniqueUpdate,
    db: Session = Depends(get_db),
    _=Depends(require_admin),
):
    data = {k: v for k, v in body.model_dump().items() if v is not None}
    try:
        t = technique_service.update_technique(db, technique_id, data)
    except ValueError as e:
        # 404 chỉ đúng khi bản ghi không tồn tại; giá trị sai phải là 422.
        raise from_value_error(e)
    return _out(t)


@router.delete("/{technique_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_technique(technique_id: int, db: Session = Depends(get_db), _=Depends(require_admin)):
    ok = technique_service.delete_technique(db, technique_id)
    if not ok:
        raise HTTPException(status_code=404, detail="Technique not found")


@router.post("/{technique_id}/result")
def record_result(
    technique_id: int,
    body: TechniqueResultIn,
    db: Session = Depends(get_db),
    _=Depends(require_admin),
):
    try:
        t = technique_service.update_technique_result(
            db, technique_id, body.retention_delta, body.comment_reaction, body.episode_id
        )
    except ValueError as e:
        # 404 chỉ đúng khi bản ghi không tồn tại; giá trị sai phải là 422.
        raise from_value_error(e)
    return _out(t)


@router.post("/chatbot/parse")
async def chatbot_parse(body: TechniqueParseIn, _=Depends(require_admin)):
    try:
        draft = await technique_service.parse_technique_from_description(body.description)
        return {"draft": draft}
    except Exception as e:
        raise ai_http_error(e, "phân tích kỹ xảo bằng AI")


@router.post("/chatbot/confirm", status_code=status.HTTP_201_CREATED)
def chatbot_confirm(body: TechniqueConfirmIn, db: Session = Depends(get_db), _=Depends(require_admin)):
    data = dict(body.draft)
    if body.universe_id is not None:
        data["universe_id"] = body.universe_id
    try:
        t = technique_service.create_technique(db, data)
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))
    return _out(t)


@router.post("/query")
def query_preview(body: TechniqueQueryIn, db: Session = Depends(get_db), _=Depends(get_current_user)):
    """Preview what Layer 6 block the Orchestrator would generate."""
    block = technique_service.get_technique_block(
        db=db,
        universe_id=body.universe_id,
        hint=body.hint,
        scene_context=body.scene_context,
        top_k=body.top_k,
    )
    techniques = technique_service.query_techniques(
        db=db,
        universe_id=body.universe_id,
        tang=body.tang,
        nhom=body.nhom,
        hint=body.hint or body.scene_context,
        top_k=body.top_k,
    )
    return {"block": block, "techniques": [_out(t) for t in techniques]}


@router.post("/reindex")
def reindex(db: Session = Depends(get_db), _=Depends(require_admin)):
    technique_service.reindex_all_techniques(db)
    return {"ok": True}
