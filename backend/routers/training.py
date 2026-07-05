"""
Training Chatbot Router — /api/training
3-phase: create session → chat turns → confirm/discard
+ Style Bank CRUD
"""
from fastapi import APIRouter, Depends, HTTPException, status, UploadFile, File, Form
from sqlalchemy.orm import Session
from typing import Optional
import shutil
import uuid
import os

from database import get_db
from core.deps import get_current_user, require_admin
from models.user import User
from models.training import (
    TrainingSession, TrainingMessage, TrainingSessionStatus,
    StyleEntry, StyleCategory,
)
from services.training_service import (
    chat_turn, confirm_session, discard_session, get_style_bank,
)

router = APIRouter(prefix="/api/training", tags=["training"])

# Directory for uploaded images
_UPLOAD_DIR = os.path.join(os.path.dirname(__file__), "..", "media", "training_uploads")
os.makedirs(_UPLOAD_DIR, exist_ok=True)


# ──────────────────────────────────────────────
# SESSION MANAGEMENT
# ──────────────────────────────────────────────

@router.post("/sessions", status_code=201)
async def create_session(
    universe_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Create a new training session (Pha 1 begins)."""
    session = TrainingSession(
        universe_id=universe_id,
        created_by=current_user.id,
        status=TrainingSessionStatus.collecting,
    )
    db.add(session)
    db.commit()
    db.refresh(session)
    return {
        "id": session.id,
        "status": session.status,
        "universe_id": session.universe_id,
        "created_at": session.created_at,
    }


@router.get("/sessions")
def list_sessions(
    skip: int = 0,
    limit: int = 20,
    status: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List training sessions."""
    q = db.query(TrainingSession)
    if status:
        try:
            q = q.filter(TrainingSession.status == TrainingSessionStatus(status))
        except ValueError:
            pass
    total = q.count()
    items = q.order_by(TrainingSession.id.desc()).offset(skip).limit(limit).all()
    return {
        "total": total,
        "items": [_session_schema(s) for s in items],
    }


@router.get("/sessions/{session_id}")
def get_session(
    session_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get session details including all messages."""
    session = db.query(TrainingSession).filter(TrainingSession.id == session_id).first()
    if not session:
        raise HTTPException(404, "Session not found")
    return {
        **_session_schema(session),
        "messages": [_msg_schema(m) for m in session.messages],
    }


@router.delete("/sessions/{session_id}", status_code=204)
def delete_session(
    session_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    session = db.query(TrainingSession).filter(TrainingSession.id == session_id).first()
    if not session:
        raise HTTPException(404, "Session not found")
    db.delete(session)
    db.commit()


# ──────────────────────────────────────────────
# PHA 1: CHAT TURNS
# ──────────────────────────────────────────────

@router.post("/sessions/{session_id}/chat")
async def send_message(
    session_id: int,
    message: str = Form(...),
    image: Optional[UploadFile] = File(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Send a message to the training bot.
    Supports optional image upload (screenshot of competitor videos, style refs).
    Returns bot reply + phase info.
    """
    session = db.query(TrainingSession).filter(TrainingSession.id == session_id).first()
    if not session:
        raise HTTPException(404, "Session not found")
    if session.status not in (TrainingSessionStatus.collecting,):
        raise HTTPException(400, f"Session is in '{session.status}' phase, not collecting")

    # Handle optional image upload
    image_path = None
    if image and image.filename:
        ext = os.path.splitext(image.filename)[-1].lower()
        safe_filename = f"{uuid.uuid4()}{ext}"
        dest = os.path.join(_UPLOAD_DIR, safe_filename)
        with open(dest, "wb") as f:
            shutil.copyfileobj(image.file, f)
        image_path = dest

    result = await chat_turn(db, session_id, message, image_path=image_path)
    return result


# ──────────────────────────────────────────────
# PHA 3: CONFIRM / DISCARD
# ──────────────────────────────────────────────

@router.post("/sessions/{session_id}/confirm")
async def confirm(
    session_id: int,
    universe_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Confirm and write extracted data to DB.
    Optionally link to an existing universe_id; if null, creates a new universe.
    """
    session = db.query(TrainingSession).filter(TrainingSession.id == session_id).first()
    if not session:
        raise HTTPException(404, "Session not found")
    if session.status != TrainingSessionStatus.extracted:
        raise HTTPException(400, f"Session must be in 'extracted' phase to confirm (current: {session.status})")

    try:
        counts = await confirm_session(db, session_id, universe_id=universe_id)
    except Exception as e:
        raise HTTPException(500, str(e))

    return {
        "status": "confirmed",
        "created": counts,
        "session_id": session_id,
    }


@router.post("/sessions/{session_id}/discard")
def discard(
    session_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Discard session — marks as discarded, no data written."""
    session = db.query(TrainingSession).filter(TrainingSession.id == session_id).first()
    if not session:
        raise HTTPException(404, "Session not found")
    discard_session(db, session_id)
    return {"status": "discarded", "session_id": session_id}


# ──────────────────────────────────────────────
# STYLE BANK
# ──────────────────────────────────────────────

@router.get("/styles")
def list_styles(
    universe_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List style entries (universe-specific + global)."""
    items = get_style_bank(db, universe_id=universe_id)
    return {"items": [_style_schema(s) for s in items]}


@router.post("/styles", status_code=201)
def create_style(
    universe_id: Optional[int] = None,
    category: str = "visual",
    key: str = "",
    value: str = "",
    is_global: bool = False,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Manually add a style entry."""
    try:
        cat = StyleCategory(category)
    except ValueError:
        raise HTTPException(400, f"Invalid category: {category}")
    entry = StyleEntry(
        universe_id=universe_id if not is_global else None,
        category=cat,
        key=key,
        value=value,
        is_global=is_global,
    )
    db.add(entry)
    db.commit()
    db.refresh(entry)
    return _style_schema(entry)


@router.patch("/styles/{style_id}")
def update_style(
    style_id: int,
    value: Optional[str] = None,
    confidence: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    entry = db.query(StyleEntry).filter(StyleEntry.id == style_id).first()
    if not entry:
        raise HTTPException(404, "Style entry not found")
    if value is not None:
        entry.value = value
    if confidence is not None:
        entry.confidence = max(0, min(100, confidence))
    db.commit()
    return _style_schema(entry)


@router.delete("/styles/{style_id}", status_code=204)
def delete_style(
    style_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    entry = db.query(StyleEntry).filter(StyleEntry.id == style_id).first()
    if not entry:
        raise HTTPException(404, "Style entry not found")
    db.delete(entry)
    db.commit()


# ──────────────────────────────────────────────
# SCHEMA HELPERS
# ──────────────────────────────────────────────

def _session_schema(s: TrainingSession) -> dict:
    return {
        "id": s.id,
        "title": s.title,
        "status": s.status,
        "universe_id": s.universe_id,
        "created_by": s.created_by,
        "extracted_json": s.extracted_json,
        "extraction_summary": s.extraction_summary,
        "created_at": s.created_at,
        "extracted_at": s.extracted_at,
        "confirmed_at": s.confirmed_at,
        "message_count": len(s.messages) if s.messages is not None else 0,
    }


def _msg_schema(m: TrainingMessage) -> dict:
    return {
        "id": m.id,
        "role": m.role,
        "content": m.content,
        "image_path": m.image_path,
        "is_extraction_trigger": m.is_extraction_trigger,
        "created_at": m.created_at,
    }


def _style_schema(s: StyleEntry) -> dict:
    return {
        "id": s.id,
        "universe_id": s.universe_id,
        "source_session_id": s.source_session_id,
        "category": s.category,
        "key": s.key,
        "value": s.value,
        "confidence": s.confidence,
        "is_global": s.is_global,
        "created_at": s.created_at,
    }
