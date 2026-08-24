"""
NOVIVO GENESIS — Founder Voice Router

Prefix: /api/voice
"""
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session
from typing import Optional

from core.deps import get_db, get_current_user, require_admin
from core.ai_errors import ai_http_error
from services import founder_voice_service

router = APIRouter(prefix="/api/voice", tags=["founder_voice"])


class EntryCreate(BaseModel):
    category:          str
    title:             str
    content:           str
    reasoning:         Optional[str] = None
    example:           Optional[str] = None
    anti_example:      Optional[str] = None
    universe_id:       Optional[int] = None
    applies_to_genre:  Optional[str] = None
    weight:            int = 5
    is_active:         bool = True


class EntryUpdate(BaseModel):
    category:          Optional[str] = None
    title:             Optional[str] = None
    content:           Optional[str] = None
    reasoning:         Optional[str] = None
    example:           Optional[str] = None
    anti_example:      Optional[str] = None
    weight:            Optional[int] = None
    is_active:         Optional[bool] = None
    applies_to_genre:  Optional[str] = None


class ParseRequest(BaseModel):
    observation:  str
    universe_id:  Optional[int] = None


class ConfirmRequest(BaseModel):
    draft:        dict
    universe_id:  Optional[int] = None


@router.get("/entries")
def list_entries(
    universe_id: Optional[int] = None,
    category:    Optional[str] = None,
    db: Session = Depends(get_db),
    _=Depends(get_current_user),
):
    from models.universe import FounderVoiceEntry
    q = db.query(FounderVoiceEntry).filter(FounderVoiceEntry.is_active == True)
    if universe_id is not None:
        from sqlalchemy import or_
        q = q.filter(or_(FounderVoiceEntry.universe_id == universe_id,
                         FounderVoiceEntry.universe_id == None))
    if category:
        q = q.filter(FounderVoiceEntry.category == category)
    entries = q.order_by(FounderVoiceEntry.weight.desc()).all()
    return [
        {
            "id":               e.id,
            "category":         e.category.value,
            "title":            e.title,
            "content":          e.content,
            "reasoning":        e.reasoning,
            "example":          e.example,
            "anti_example":     e.anti_example,
            "universe_id":      e.universe_id,
            "applies_to_genre": e.applies_to_genre,
            "weight":           e.weight,
            "is_active":        e.is_active,
            "created_at":       e.created_at.isoformat() if e.created_at else None,
        }
        for e in entries
    ]


@router.get("/entries/{entry_id}")
def get_entry(entry_id: int, db: Session = Depends(get_db), _=Depends(get_current_user)):
    from models.universe import FounderVoiceEntry
    e = db.query(FounderVoiceEntry).filter(FounderVoiceEntry.id == entry_id).first()
    if not e:
        raise HTTPException(status_code=404, detail="Entry not found")
    return {
        "id":               e.id,
        "category":         e.category.value,
        "title":            e.title,
        "content":          e.content,
        "reasoning":        e.reasoning,
        "example":          e.example,
        "anti_example":     e.anti_example,
        "universe_id":      e.universe_id,
        "applies_to_genre": e.applies_to_genre,
        "weight":           e.weight,
        "is_active":        e.is_active,
        "created_at":       e.created_at.isoformat() if e.created_at else None,
    }


@router.post("/entries", status_code=201)
def create_entry(body: EntryCreate, db: Session = Depends(get_db), _=Depends(require_admin)):
    entry = founder_voice_service.create_entry(db, body.model_dump())
    return {"ok": True, "id": entry.id}


@router.patch("/entries/{entry_id}")
def update_entry(entry_id: int, body: EntryUpdate, db: Session = Depends(get_db), _=Depends(require_admin)):
    entry = founder_voice_service.update_entry(db, entry_id, body.model_dump(exclude_none=True))
    if not entry:
        raise HTTPException(status_code=404, detail="Entry not found")
    return {"ok": True}


@router.delete("/entries/{entry_id}", status_code=204)
def delete_entry(entry_id: int, db: Session = Depends(get_db), _=Depends(require_admin)):
    if not founder_voice_service.delete_entry(db, entry_id):
        raise HTTPException(status_code=404, detail="Entry not found")


@router.post("/chatbot/parse")
async def chatbot_parse(body: ParseRequest, _=Depends(require_admin)):
    try:
        return await founder_voice_service.parse_voice_entry(body.observation)
    except Exception as e:
        raise ai_http_error(e, "phân tích quan sát Founder")


@router.post("/chatbot/confirm", status_code=201)
def chatbot_confirm(body: ConfirmRequest, db: Session = Depends(get_db), _=Depends(require_admin)):
    data = body.draft.copy()
    if body.universe_id:
        data["universe_id"] = body.universe_id
    entry = founder_voice_service.create_entry(db, data)
    return {"ok": True, "id": entry.id}


@router.post("/reindex")
def reindex(db: Session = Depends(get_db), _=Depends(require_admin)):
    count = founder_voice_service.reindex_all(db)
    return {"ok": True, "indexed": count}


@router.get("/query")
def query_voice_rag(
    hint: str,
    universe_id: Optional[int] = None,
    top_k: int = 5,
    db: Session = Depends(get_db),
    _=Depends(get_current_user),
):
    """
    Semantic (RAG) search trong Voice Journal.
    Dùng để tìm triết lý phù hợp nhất với một ngữ cảnh kịch bản cụ thể.
    """
    entries = founder_voice_service.query_voice(db, hint, universe_id, top_k)
    return [
        {
            "id":          e.id,
            "category":    e.category.value,
            "title":       e.title,
            "content":     e.content,
            "reasoning":   e.reasoning,
            "weight":      e.weight,
        }
        for e in entries
    ]


@router.get("/stats")
def stats(db: Session = Depends(get_db), _=Depends(get_current_user)):
    return founder_voice_service.get_stats(db)
