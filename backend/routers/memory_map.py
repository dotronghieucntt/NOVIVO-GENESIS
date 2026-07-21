"""
BẢN ĐỒ KÝ ỨC — Memory Map Router
Prefix: /api/memory-map

Hiển thị đồ thị ký ức của một Vũ trụ — các sự kiện diễn ra trong từng tập
và liên kết giữa chúng. Tự động trích xuất từ ý tưởng được duyệt (pool idea selected).

Endpoints:
  GET   /api/memory-map/{universe_id}               — Toàn bộ đồ thị (nodes + edges + stats)
  GET   /api/memory-map/{universe_id}/events/{id}   — Chi tiết 1 node
  POST  /api/memory-map/{universe_id}/events        — Thêm sự kiện thủ công
  PATCH /api/memory-map/{universe_id}/events/{id}   — Sửa sự kiện
  DELETE /api/memory-map/{universe_id}/events/{id}  — Xoá sự kiện
  POST  /api/memory-map/{universe_id}/link          — Thêm 1 cạnh liên kết
  POST  /api/memory-map/{universe_id}/relink        — AI phát hiện lại toàn bộ liên kết
  POST  /api/memory-map/{universe_id}/extract/{idea_id} — Trích xuất lại sự kiện từ 1 idea
"""

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from core.deps import get_current_user, get_db
from models.user import User, UserRole
from services import memory_map_service as svc

router = APIRouter(prefix="/api/memory-map", tags=["memory-map"])


def _require_manager(user: User):
    if user.role != UserRole.admin and (user.company_tier or 4) > 2:
        raise HTTPException(403, "Chỉ Manager / Admin mới được chỉnh sửa bản đồ ký ức.")


# ─── Schemas ──────────────────────────────────────────────────────────────────

class EventBody(BaseModel):
    title: str = Field(..., max_length=512)
    description: Optional[str] = None
    event_type: str = "world_event"
    episode_number: Optional[int] = None
    timeline_order: Optional[int] = None
    importance: int = Field(5, ge=1, le=10)
    characters_involved: list = []
    locations_involved: list = []
    artifacts_involved: list = []


class LinkBody(BaseModel):
    from_id: int
    to_id: int
    relation: str = "continues"  # causes|continues|reveals|contradicts|parallels|resolves|escalates
    note: Optional[str] = None


# ─── Graph & events ───────────────────────────────────────────────────────────

@router.get("/{universe_id}")
def get_map(
    universe_id: int,
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    """Trả về toàn bộ đồ thị ký ức (nodes + edges + stats)."""
    return svc.build_memory_graph(db, universe_id)


@router.get("/{universe_id}/events/{event_id}")
def get_event(
    universe_id: int, event_id: int,
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    e = svc.get_event(db, event_id)
    if not e or e.universe_id != universe_id:
        raise HTTPException(404, "Sự kiện không tồn tại")
    return svc._node_out(e)


@router.post("/{universe_id}/events", status_code=201)
def add_event(
    universe_id: int, body: EventBody,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    _require_manager(user)
    e = svc.add_manual_event(db, universe_id, body.model_dump())
    return svc._node_out(e)


@router.patch("/{universe_id}/events/{event_id}")
def update_event(
    universe_id: int, event_id: int, body: EventBody,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    _require_manager(user)
    e = svc.get_event(db, event_id)
    if not e or e.universe_id != universe_id:
        raise HTTPException(404, "Sự kiện không tồn tại")
    updated = svc.update_event(db, event_id, body.model_dump(exclude_unset=True))
    return svc._node_out(updated)


@router.delete("/{universe_id}/events/{event_id}")
def delete_event(
    universe_id: int, event_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    _require_manager(user)
    e = svc.get_event(db, event_id)
    if not e or e.universe_id != universe_id:
        raise HTTPException(404, "Sự kiện không tồn tại")
    svc.delete_event(db, event_id)
    return {"ok": True}


# ─── Liên kết ─────────────────────────────────────────────────────────────────

@router.post("/{universe_id}/link")
def add_link(
    universe_id: int, body: LinkBody,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    _require_manager(user)
    ok = svc.add_link(db, body.from_id, body.to_id, body.relation, body.note or "")
    if not ok:
        raise HTTPException(404, "Sự kiện nguồn không tồn tại")
    return {"ok": True}


@router.post("/{universe_id}/relink")
async def relink(
    universe_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """AI quét lại toàn bộ sự kiện, phát hiện lại các liên kết."""
    _require_manager(user)
    result = await svc.link_related_events(db, universe_id)
    return {"ok": True, **result}


@router.post("/{universe_id}/extract/{idea_id}")
async def extract_from_idea(
    universe_id: int, idea_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Trích xuất lại sự kiện ký ức từ 1 ý tưởng (idea) đã duyệt."""
    _require_manager(user)
    from models.pool import IdeaResult
    idea = db.query(IdeaResult).filter(IdeaResult.id == idea_id).first()
    if not idea:
        raise HTTPException(404, "Ý tưởng không tồn tại")
    if idea.universe_id and idea.universe_id != universe_id:
        raise HTTPException(400, "Ý tưởng không thuộc vũ trụ này")
    events = await svc.extract_events_from_idea(db, idea)
    return {"ok": True, "extracted": len(events), "events": [svc._node_out(e) for e in events]}
