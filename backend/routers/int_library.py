"""
KHO NỘI BỘ — Internal Library Router

CRUD cho 7 ngăn lore nội bộ của từng Universe:
  01. Biên niên sử    — /chronicle
  02. Hồ sơ nhân vật  — /characters  (đọc từ universe_characters, không CRUD ở đây)
  03. Bản đồ thế giới — /locations
  04. Kho vật phẩm    — /artifacts
  05. Luật lệ & cấm kỵ — /laws       (đọc từ Universe.unspoken_laws)
  06. Bí ẩn chưa giải — /mysteries
  07. Ký ức cộng đồng — /community   (đọc từ CommunitySignal)

Endpoints:
  GET  /api/int-library/{universe_id}/stats            — Dashboard 7 ngăn
  GET  /api/int-library/{universe_id}/search           — Semantic search toàn kho nội bộ
  POST /api/int-library/{universe_id}/reindex          — Rebuild ChromaDB index toàn bộ

  GET/POST/PATCH/DELETE /api/int-library/{universe_id}/chronicle/{id}
  GET/POST/PATCH/DELETE /api/int-library/{universe_id}/locations/{id}
  GET/POST/PATCH/DELETE /api/int-library/{universe_id}/artifacts/{id}
  GET/POST/PATCH/DELETE /api/int-library/{universe_id}/mysteries/{id}

  GET  /api/int-library/{universe_id}/characters       — Readonly list (source: universe_characters)
  GET  /api/int-library/{universe_id}/laws             — Readonly list (source: unspoken_laws)
  GET  /api/int-library/{universe_id}/community        — Readonly list (source: CommunitySignal)
"""

import logging
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from core.deps import get_current_user, get_db
from models.int_library import (
    LoreArtifact, LoreChronicleEvent, LoreLocation, LoreMystery, LoreStatus
)
from models.user import User, UserRole
from services import int_library_service as svc

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/int-library", tags=["int-library"])

def _require_manager(user: User):
    if user.role != UserRole.admin and (user.company_tier or 4) > 2:
        raise HTTPException(403, "Chỉ Manager / Admin mới được chỉnh sửa lore.")


def _require_universe(db, universe_id: int):
    """Reject writes aimed at a universe that does not exist.

    The create endpoints took `universe_id` straight from the path and wrote it to
    the row without checking, so a typo'd id silently produced lore that belongs to
    nothing: it never shows up in any UI (every list is scoped to a real universe)
    and never gets cleaned up when a universe is deleted.
    """
    from models.universe import Universe
    if not db.query(Universe.id).filter(Universe.id == universe_id).first():
        raise HTTPException(404, f"Không tìm thấy vũ trụ id={universe_id}")


# ─── Schemas ──────────────────────────────────────────────────────────────────

class ChronicleBody(BaseModel):
    title: str = Field(..., max_length=512)
    description: Optional[str] = None
    event_type: str = "world_event"  # world_event | background | episode_event
    episode_number: Optional[int] = None
    timeline_order: int = 0
    importance: int = Field(5, ge=1, le=10)
    characters_involved: list = []
    locations_involved: list = []
    artifacts_involved: list = []


class LocationBody(BaseModel):
    name: str = Field(..., max_length=256)
    location_type: Optional[str] = None
    description: Optional[str] = None
    significance: Optional[str] = None
    first_appeared_ep: Optional[int] = None
    status: str = "active"
    current_state: Optional[str] = None
    connected_to: list = []
    characters_here: list = []
    secrets: list = []
    metadata_json: dict = {}


class ArtifactBody(BaseModel):
    name: str = Field(..., max_length=256)
    artifact_type: Optional[str] = None
    description: Optional[str] = None
    significance: Optional[str] = None
    first_appeared_ep: Optional[int] = None
    status: str = "active"
    current_holder: Optional[str] = None
    current_location: Optional[str] = None
    power_or_effect: Optional[str] = None
    origin_story: Optional[str] = None
    related_characters: list = []
    related_mysteries: list = []
    metadata_json: dict = {}


class MysteryBody(BaseModel):
    title: str = Field(..., max_length=512)
    description: Optional[str] = None
    first_appeared_ep: Optional[int] = None
    status: str = "active"
    resolution: Optional[str] = None
    revealed_ep: Optional[int] = None
    clues: list = []
    tension_level: int = Field(5, ge=1, le=10)
    audience_theories: list = []
    related_characters: list = []
    related_locations: list = []
    related_artifacts: list = []
    metadata_json: dict = {}


class AddClueBody(BaseModel):
    ep: int
    clue: str


# ─── Stats & Search ───────────────────────────────────────────────────────────

@router.get("/{universe_id}/stats")
def get_stats(
    universe_id: int,
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    """Dashboard: đếm items theo từng ngăn + cảnh báo."""
    return svc.get_int_stats(universe_id, db)


@router.get("/{universe_id}/search")
def search_int_library(
    universe_id: int,
    q: str = Query(..., min_length=2),
    ngan: Optional[str] = Query(None, description="Lọc theo ngăn: bien_nien_su | ho_so_nhan_vat | ..."),
    n: int = Query(10, ge=1, le=50),
    _user: User = Depends(get_current_user),
):
    """Semantic search trong ChromaDB theo toàn bộ KHO NỘI BỘ."""
    from services.universe_memory_service import query_memory
    doc_types = [ngan] if ngan else list(svc.NGAN_ORDER)
    results = query_memory(q, universe_id=universe_id, doc_types=doc_types, n_results=n)
    return {"query": q, "ngan": ngan, "results": results}


@router.post("/{universe_id}/reindex")
def reindex_universe(
    universe_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Rebuild toàn bộ ChromaDB index cho KHO NỘI BỘ (7 ngăn) của Universe này."""
    _require_manager(user)
    counts = svc.reindex_all_for_universe(universe_id, db)
    return {"ok": True, "indexed": counts}


# ─── Ngăn 01: Biên niên sử ───────────────────────────────────────────────────

@router.get("/{universe_id}/chronicle")
def list_chronicle(
    universe_id: int,
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    q = db.query(LoreChronicleEvent).filter(LoreChronicleEvent.universe_id == universe_id)
    total = q.count()
    items = q.order_by(LoreChronicleEvent.timeline_order.asc()).offset(offset).limit(limit).all()
    return {"total": total, "items": [_chr_out(e) for e in items]}


@router.post("/{universe_id}/chronicle", status_code=201)
def add_chronicle(
    universe_id: int,
    body: ChronicleBody,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    _require_manager(user)
    _require_universe(db, universe_id)
    event = LoreChronicleEvent(
        universe_id=universe_id,
        source="manual",
        **body.model_dump(),
    )
    db.add(event)
    db.flush()
    svc.index_chronicle_event(event)
    db.commit()
    db.refresh(event)
    return _chr_out(event)


@router.patch("/{universe_id}/chronicle/{eid}")
def update_chronicle(
    universe_id: int, eid: int,
    body: ChronicleBody,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    _require_manager(user)
    event = _get_or_404(db, LoreChronicleEvent, universe_id, eid)
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(event, k, v)
    svc.index_chronicle_event(event)
    db.commit()
    return _chr_out(event)


@router.delete("/{universe_id}/chronicle/{eid}")
def delete_chronicle(
    universe_id: int, eid: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    _require_manager(user)
    event = _get_or_404(db, LoreChronicleEvent, universe_id, eid)
    _chroma_delete(event.chroma_id)
    db.delete(event)
    db.commit()
    return {"ok": True}


# ─── Ngăn 02: Hồ sơ nhân vật (readonly — CRUD qua /api/universe router) ──────

@router.get("/{universe_id}/characters")
def list_characters(
    universe_id: int,
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    """Readonly view của nhân vật — CRUD qua /api/universe/{id}/characters."""
    from models.universe import UniverseCharacter
    chars = db.query(UniverseCharacter).filter(UniverseCharacter.universe_id == universe_id).all()
    return {
        "total": len(chars),
        "note": "Thêm / sửa / xóa nhân vật qua /api/universe/{id}/characters",
        "items": [
            {
                "id": c.id, "name": c.name, "role": c.role.value,
                "description": c.description, "is_alive": c.is_alive,
                "last_status": c.last_status, "first_ep": c.first_ep,
            }
            for c in chars
        ]
    }


# ─── Ngăn 03: Bản đồ thế giới ────────────────────────────────────────────────

@router.get("/{universe_id}/locations")
def list_locations(
    universe_id: int,
    status: Optional[str] = Query(None),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    q = db.query(LoreLocation).filter(LoreLocation.universe_id == universe_id)
    if status:
        q = q.filter(LoreLocation.status == status)
    total = q.count()
    items = q.order_by(LoreLocation.id).offset(offset).limit(limit).all()
    return {"total": total, "items": [_loc_out(i) for i in items]}


@router.post("/{universe_id}/locations", status_code=201)
def add_location(
    universe_id: int, body: LocationBody,
    db: Session = Depends(get_db), user: User = Depends(get_current_user),
):
    _require_manager(user)
    _require_universe(db, universe_id)
    loc = LoreLocation(universe_id=universe_id, **body.model_dump())
    db.add(loc)
    db.flush()
    svc.index_location(loc)
    db.commit()
    db.refresh(loc)
    return _loc_out(loc)


@router.get("/{universe_id}/locations/{lid}")
def get_location(
    universe_id: int, lid: int,
    db: Session = Depends(get_db), _user: User = Depends(get_current_user),
):
    return _loc_out(_get_or_404(db, LoreLocation, universe_id, lid))


@router.patch("/{universe_id}/locations/{lid}")
def update_location(
    universe_id: int, lid: int, body: LocationBody,
    db: Session = Depends(get_db), user: User = Depends(get_current_user),
):
    _require_manager(user)
    loc = _get_or_404(db, LoreLocation, universe_id, lid)
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(loc, k, v)
    svc.index_location(loc)
    db.commit()
    return _loc_out(loc)


@router.delete("/{universe_id}/locations/{lid}")
def delete_location(
    universe_id: int, lid: int,
    db: Session = Depends(get_db), user: User = Depends(get_current_user),
):
    _require_manager(user)
    loc = _get_or_404(db, LoreLocation, universe_id, lid)
    _chroma_delete(loc.chroma_id)
    db.delete(loc)
    db.commit()
    return {"ok": True}


# ─── Ngăn 04: Kho vật phẩm ────────────────────────────────────────────────────

@router.get("/{universe_id}/artifacts")
def list_artifacts(
    universe_id: int,
    status: Optional[str] = Query(None),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db), _user: User = Depends(get_current_user),
):
    q = db.query(LoreArtifact).filter(LoreArtifact.universe_id == universe_id)
    if status:
        q = q.filter(LoreArtifact.status == status)
    total = q.count()
    items = q.order_by(LoreArtifact.id).offset(offset).limit(limit).all()
    return {"total": total, "items": [_art_out(i) for i in items]}


@router.post("/{universe_id}/artifacts", status_code=201)
def add_artifact(
    universe_id: int, body: ArtifactBody,
    db: Session = Depends(get_db), user: User = Depends(get_current_user),
):
    _require_manager(user)
    _require_universe(db, universe_id)
    art = LoreArtifact(universe_id=universe_id, **body.model_dump())
    db.add(art)
    db.flush()
    svc.index_artifact(art)
    db.commit()
    db.refresh(art)
    return _art_out(art)


@router.get("/{universe_id}/artifacts/{aid}")
def get_artifact(
    universe_id: int, aid: int,
    db: Session = Depends(get_db), _user: User = Depends(get_current_user),
):
    return _art_out(_get_or_404(db, LoreArtifact, universe_id, aid))


@router.patch("/{universe_id}/artifacts/{aid}")
def update_artifact(
    universe_id: int, aid: int, body: ArtifactBody,
    db: Session = Depends(get_db), user: User = Depends(get_current_user),
):
    _require_manager(user)
    art = _get_or_404(db, LoreArtifact, universe_id, aid)
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(art, k, v)
    svc.index_artifact(art)
    db.commit()
    return _art_out(art)


@router.delete("/{universe_id}/artifacts/{aid}")
def delete_artifact(
    universe_id: int, aid: int,
    db: Session = Depends(get_db), user: User = Depends(get_current_user),
):
    _require_manager(user)
    art = _get_or_404(db, LoreArtifact, universe_id, aid)
    _chroma_delete(art.chroma_id)
    db.delete(art)
    db.commit()
    return {"ok": True}


# ─── Ngăn 05: Luật lệ & cấm kỵ (readonly — CRUD qua /api/universe) ──────────

@router.get("/{universe_id}/laws")
def list_laws(
    universe_id: int,
    db: Session = Depends(get_db), _user: User = Depends(get_current_user),
):
    """Readonly view — Luật lệ ngầm của Universe. CRUD qua /api/universe/{id}."""
    from models.universe import Universe
    uni = db.query(Universe).filter(Universe.id == universe_id).first()
    if not uni:
        raise HTTPException(404, "Universe not found")
    laws = uni.unspoken_laws if isinstance(uni.unspoken_laws, list) else []
    return {
        "total": len(laws),
        "note": "Thêm / sửa luật ngầm qua /api/universe/{id} — field unspoken_laws",
        "items": laws,
    }


# ─── Ngăn 06: Bí ẩn chưa giải ────────────────────────────────────────────────

@router.get("/{universe_id}/mysteries")
def list_mysteries(
    universe_id: int,
    status: Optional[str] = Query(None, description="active | solved"),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db), _user: User = Depends(get_current_user),
):
    q = db.query(LoreMystery).filter(LoreMystery.universe_id == universe_id)
    if status:
        q = q.filter(LoreMystery.status == status)
    total = q.count()
    items = q.order_by(LoreMystery.tension_level.desc()).offset(offset).limit(limit).all()
    return {"total": total, "items": [_mys_out(i) for i in items]}


@router.post("/{universe_id}/mysteries", status_code=201)
def add_mystery(
    universe_id: int, body: MysteryBody,
    db: Session = Depends(get_db), user: User = Depends(get_current_user),
):
    _require_manager(user)
    _require_universe(db, universe_id)
    mys = LoreMystery(universe_id=universe_id, **body.model_dump())
    db.add(mys)
    db.flush()
    svc.index_mystery(mys)
    db.commit()
    db.refresh(mys)
    return _mys_out(mys)


@router.get("/{universe_id}/mysteries/{mid}")
def get_mystery(
    universe_id: int, mid: int,
    db: Session = Depends(get_db), _user: User = Depends(get_current_user),
):
    return _mys_out(_get_or_404(db, LoreMystery, universe_id, mid))


@router.patch("/{universe_id}/mysteries/{mid}")
def update_mystery(
    universe_id: int, mid: int, body: MysteryBody,
    db: Session = Depends(get_db), user: User = Depends(get_current_user),
):
    _require_manager(user)
    mys = _get_or_404(db, LoreMystery, universe_id, mid)
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(mys, k, v)
    svc.index_mystery(mys)
    db.commit()
    return _mys_out(mys)


@router.post("/{universe_id}/mysteries/{mid}/clue")
def add_clue(
    universe_id: int, mid: int, body: AddClueBody,
    db: Session = Depends(get_db), user: User = Depends(get_current_user),
):
    """Thêm manh mối mới vào một bí ẩn."""
    _require_manager(user)
    mys = _get_or_404(db, LoreMystery, universe_id, mid)
    clues = list(mys.clues or [])
    clues.append({"ep": body.ep, "clue": body.clue})
    mys.clues = clues
    svc.index_mystery(mys)
    db.commit()
    return _mys_out(mys)


@router.post("/{universe_id}/mysteries/{mid}/solve")
def solve_mystery(
    universe_id: int, mid: int,
    revealed_ep: int = Query(...),
    resolution: str = Query(...),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Đánh dấu bí ẩn đã được giải đáp."""
    _require_manager(user)
    mys = _get_or_404(db, LoreMystery, universe_id, mid)
    mys.status = "solved"
    mys.revealed_ep = revealed_ep
    mys.resolution = resolution
    svc.index_mystery(mys)
    db.commit()
    return _mys_out(mys)


@router.delete("/{universe_id}/mysteries/{mid}")
def delete_mystery(
    universe_id: int, mid: int,
    db: Session = Depends(get_db), user: User = Depends(get_current_user),
):
    _require_manager(user)
    mys = _get_or_404(db, LoreMystery, universe_id, mid)
    _chroma_delete(mys.chroma_id)
    db.delete(mys)
    db.commit()
    return {"ok": True}


# ─── Ngăn 07: Ký ức cộng đồng (readonly) ─────────────────────────────────────

@router.get("/{universe_id}/community")
def list_community_memory(
    universe_id: int,
    limit: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db), _user: User = Depends(get_current_user),
):
    """Readonly: ký ức cộng đồng từ CommunitySignal. CRUD qua /api/community."""
    from models.community import CommunitySignal
    signals = (
        db.query(CommunitySignal)
        .filter(CommunitySignal.universe_id == universe_id)
        .order_by(CommunitySignal.priority_score.desc())
        .limit(limit)
        .all()
    )
    return {
        "total": len(signals),
        "note": "Thêm ký ức cộng đồng qua /api/community",
        "items": [
            {
                "id": s.id,
                "signal_type": s.platform.value if hasattr(s.platform, 'value') else s.platform,
                "content": s.comment_text,
                "priority_score": s.priority_score,
                "source": s.author_handle,
            }
            for s in signals
        ],
    }


# ─── Internal helpers ──────────────────────────────────────────────────────────

def _get_or_404(db, model, universe_id, item_id):
    obj = db.query(model).filter(model.id == item_id, model.universe_id == universe_id).first()
    if not obj:
        raise HTTPException(404, f"{model.__tablename__} id={item_id} not found in universe {universe_id}")
    return obj


def _chroma_delete(chroma_id: Optional[str]):
    if not chroma_id:
        return
    try:
        from services.universe_memory_service import _get_collection
        col = _get_collection()
        if col:
            col.delete(ids=[chroma_id])
    except Exception as exc:
        logger.warning("[IntLibrary] ChromaDB delete failed: %s", exc)


def _chr_out(e: LoreChronicleEvent) -> dict:
    return {
        "id": e.id, "universe_id": e.universe_id, "title": e.title,
        "description": e.description, "event_type": e.event_type,
        "episode_number": e.episode_number, "timeline_order": e.timeline_order,
        "importance": e.importance, "source": e.source,
        "characters_involved": e.characters_involved,
        "locations_involved": e.locations_involved,
        "artifacts_involved": e.artifacts_involved,
        "created_at": e.created_at.isoformat() if e.created_at else None,
    }


def _loc_out(loc: LoreLocation) -> dict:
    return {
        "id": loc.id, "universe_id": loc.universe_id, "name": loc.name,
        "location_type": loc.location_type, "description": loc.description,
        "significance": loc.significance, "first_appeared_ep": loc.first_appeared_ep,
        "status": loc.status, "current_state": loc.current_state,
        "connected_to": loc.connected_to, "characters_here": loc.characters_here,
        "secrets": loc.secrets, "metadata_json": loc.metadata_json,
        "created_at": loc.created_at.isoformat() if loc.created_at else None,
    }


def _art_out(art: LoreArtifact) -> dict:
    return {
        "id": art.id, "universe_id": art.universe_id, "name": art.name,
        "artifact_type": art.artifact_type, "description": art.description,
        "significance": art.significance, "first_appeared_ep": art.first_appeared_ep,
        "status": art.status, "current_holder": art.current_holder,
        "current_location": art.current_location,
        "power_or_effect": art.power_or_effect, "origin_story": art.origin_story,
        "related_characters": art.related_characters,
        "related_mysteries": art.related_mysteries,
        "metadata_json": art.metadata_json,
        "created_at": art.created_at.isoformat() if art.created_at else None,
    }


def _mys_out(mys: LoreMystery) -> dict:
    return {
        "id": mys.id, "universe_id": mys.universe_id, "title": mys.title,
        "description": mys.description, "first_appeared_ep": mys.first_appeared_ep,
        "status": mys.status, "tension_level": mys.tension_level,
        "revealed_ep": mys.revealed_ep, "resolution": mys.resolution,
        "clues": mys.clues, "audience_theories": mys.audience_theories,
        "related_characters": mys.related_characters,
        "related_locations": mys.related_locations,
        "related_artifacts": mys.related_artifacts,
        "metadata_json": mys.metadata_json,
        "created_at": mys.created_at.isoformat() if mys.created_at else None,
    }
