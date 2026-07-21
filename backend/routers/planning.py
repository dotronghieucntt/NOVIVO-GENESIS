from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional
from datetime import datetime, timezone
import re
from difflib import SequenceMatcher
from database import get_db
from models.user import User
from models.content import ContentHistory, ContentStatus
from models.script import Script
from core.deps import get_current_user
from services.agent_service import generate_daily_topics, write_script

router = APIRouter(prefix="/api/planning", tags=["planning"])

_VI_STOPWORDS = {
    "và", "của", "cho", "với", "trong", "ngoài", "một", "những", "các", "được",
    "để", "khi", "nếu", "thì", "là", "về", "từ", "tại", "này", "kia", "đó",
    "video", "tiktok", "reels", "shorts", "chủ", "đề", "câu", "chuyện", "cách",
    "làm", "tạo", "bằng", "như", "mới", "nhất", "phần", "tập",
}


def _idea_tokens(text: str) -> set[str]:
    words = re.findall(r"[\wÀ-ỹ]+", text.lower(), flags=re.UNICODE)
    return {word for word in words if len(word) > 2 and word not in _VI_STOPWORDS}


def _idea_similarity(a: str, b: str) -> float:
    a_norm = " ".join(a.lower().split())
    b_norm = " ".join(b.lower().split())
    if not a_norm or not b_norm:
        return 0.0
    char_ratio = SequenceMatcher(None, a_norm, b_norm).ratio()
    a_tokens = _idea_tokens(a_norm)
    b_tokens = _idea_tokens(b_norm)
    token_ratio = len(a_tokens & b_tokens) / len(a_tokens | b_tokens) if a_tokens and b_tokens else 0.0
    return max(char_ratio, token_ratio)


def _find_duplicate_idea(db: Session, owner_id: int, topic: str, angle: str = "", universe_id: Optional[int] = None, exclude_id: Optional[int] = None) -> Optional[ContentHistory]:
    query = db.query(ContentHistory).filter(
        ContentHistory.owner_id == owner_id,
        ContentHistory.source == "planning",
    )
    if universe_id is not None:
        query = query.filter(ContentHistory.universe_id == universe_id)
    if exclude_id is not None:
        query = query.filter(ContentHistory.id != exclude_id)
    candidate = f"{topic} — {angle}" if angle else topic
    for item in query.order_by(ContentHistory.created_at.desc()).limit(500).all():
        existing = f"{item.topic} — {item.angle}" if item.angle else item.topic
        if _idea_similarity(candidate, existing) >= 0.4:
            return item
    return None


class PlanRequest(BaseModel):
    channel: str = "TikTok chung"
    num_topics: int = 3
    extra_context: str = ""
    duration_seconds: int = 60
    universe_id: Optional[int] = None


class TopicOut(BaseModel):
    title: str
    angle: str
    hook: str
    estimated_duration: int
    tags: list[str]


class ScriptRequest(BaseModel):
    topic: str
    angle: str = ""
    duration_seconds: int = 60
    channel: str = ""
    target_model: Optional[str] = None
    style_notes: str = ""
    save: bool = True
    universe_id: Optional[int] = None
    episode_ref: Optional[str] = None


class IdeaCreateRequest(BaseModel):
    topic: str
    angle: str = ""
    channel: str = "TikTok chung"
    status: str = "Ý tưởng"
    universe_id: Optional[int] = None


class IdeaUpdateRequest(BaseModel):
    topic: Optional[str] = None
    angle: Optional[str] = None
    channel: Optional[str] = None
    status: Optional[str] = None


@router.post("/topics")
async def plan_topics(
    req: PlanRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Generate 2-3 anti-duplicate topic ideas."""
    past_query = db.query(ContentHistory.topic, ContentHistory.angle).filter(
        ContentHistory.owner_id == current_user.id,
        ContentHistory.source == "planning",
    )
    if req.universe_id is not None:
        past_query = past_query.filter(ContentHistory.universe_id == req.universe_id)
    past_rows = past_query.order_by(ContentHistory.created_at.desc()).limit(500).all()
    past_topics = [
        f"{topic} — {angle}" if angle else topic
        for topic, angle in past_rows
        if topic
    ]

    try:
        topics = await generate_daily_topics(
            past_topics=past_topics,
            channel=req.channel,
            num_topics=req.num_topics,
            extra_context=req.extra_context,
            duration_seconds=req.duration_seconds,
            universe_id=req.universe_id,
            db=db,
        )
    except Exception as e:
        err = str(e)
        if "429" in err or "RESOURCE_EXHAUSTED" in err or "spending cap" in err.lower():
            raise HTTPException(status_code=429, detail="Gemini API đã hết quota / vượt spending cap. Vào AI Studio để kiểm tra.")
        if "503" in err or "UNAVAILABLE" in err or "high demand" in err.lower():
            raise HTTPException(status_code=503, detail="AI đang quá tải, vui lòng thử lại sau ít phút.")
        raise HTTPException(status_code=500, detail=f"Lỗi tạo chủ đề: {err[:200]}")
    return {"topics": topics}


@router.post("/script")
async def create_script(
    req: ScriptRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Generate a full shooting script and optionally save it."""
    try:
        script_data = await write_script(
            topic=req.topic,
            angle=req.angle,
            duration_seconds=req.duration_seconds,
            channel=req.channel,
            target_model=req.target_model,
            style_notes=req.style_notes,
            db=db,
            universe_id=req.universe_id,
        )
    except Exception as e:
        err = str(e)
        if "429" in err or "RESOURCE_EXHAUSTED" in err or "spending cap" in err.lower():
            raise HTTPException(status_code=429, detail="Gemini API đã hết quota / vượt spending cap. Vào AI Studio để kiểm tra.")
        if "503" in err or "UNAVAILABLE" in err or "high demand" in err.lower():
            raise HTTPException(status_code=503, detail="AI đang quá tải, vui lòng thử lại sau ít phút.")
        raise HTTPException(status_code=500, detail=f"Lỗi tạo kịch bản: {err[:200]}")

    if req.save:
        # Save topic to history (anti-duplication tracking)
        history = ContentHistory(
            topic=req.topic,
            angle=req.angle,
            channel=req.channel,
            source="script",
            universe_id=req.universe_id,
            owner_id=current_user.id,
        )
        db.add(history)

        # Save script
        script = Script(
            title=script_data.get("title", req.topic),
            topic=req.topic,
            script_data=script_data,
            raw_script=str(script_data),
            duration_seconds=req.duration_seconds,
            channel=req.channel,
            tags=script_data.get("hashtags", []),
            universe_id=req.universe_id,
            episode_ref=req.episode_ref,
            owner_id=current_user.id,
        )
        db.add(script)
        db.commit()
        db.refresh(script)
        return {"script": script_data, "saved_id": script.id}

    return {"script": script_data}


@router.get("/history")
def get_history(
    limit: int = Query(20, le=100),
    offset: int = 0,
    universe_id: Optional[int] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = db.query(ContentHistory).filter(
        ContentHistory.owner_id == current_user.id
    ).order_by(ContentHistory.created_at.desc())
    if universe_id is not None:
        query = query.filter(ContentHistory.universe_id == universe_id)
    total = query.count()
    items = query.offset(offset).limit(limit).all()
    return {
        "total": total,
        "items": [_idea_out(h) for h in items],
    }


def _idea_out(h: ContentHistory) -> dict:
    return {
        "id": h.id,
        "topic": h.topic,
        "angle": h.angle or "",
        "channel": h.channel or "",
        "status": h.status.value if hasattr(h.status, "value") else str(h.status),
        "universe_id": h.universe_id,
        "created_at": h.created_at.isoformat() if h.created_at else "",
    }


@router.get("/ideas")
def list_ideas(
    limit: int = Query(50, le=200),
    offset: int = 0,
    status: str = None,
    universe_id: Optional[int] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List all ideas/topics with optional status and universe filter."""
    query = db.query(ContentHistory).filter(
        ContentHistory.owner_id == current_user.id,
        ContentHistory.source == "planning",
    ).order_by(ContentHistory.created_at.desc())
    if status:
        query = query.filter(ContentHistory.status == status)
    if universe_id is not None:
        query = query.filter(ContentHistory.universe_id == universe_id)
    total = query.count()
    items = query.offset(offset).limit(limit).all()
    return {"total": total, "items": [_idea_out(h) for h in items]}


@router.post("/ideas", status_code=201)
def create_idea(
    req: IdeaCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Manually create a new idea."""
    duplicate = _find_duplicate_idea(db, current_user.id, req.topic, req.angle, req.universe_id)
    if duplicate:
        raise HTTPException(
            status_code=409,
            detail=f"Ý tưởng quá giống mục đã có: {duplicate.topic}",
        )
    h = ContentHistory(
        topic=req.topic,
        angle=req.angle,
        channel=req.channel,
        source="planning",
        universe_id=req.universe_id,
        owner_id=current_user.id,
    )
    db.add(h)
    db.commit()
    db.refresh(h)
    return _idea_out(h)


@router.patch("/ideas/{idea_id}")
def update_idea(
    idea_id: int,
    req: IdeaUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Update topic, angle, channel or status of an idea."""
    h = db.query(ContentHistory).filter(
        ContentHistory.id == idea_id,
        ContentHistory.owner_id == current_user.id,
    ).first()
    if not h:
        raise HTTPException(status_code=404, detail="Không tìm thấy ý tưởng")
    next_topic = req.topic if req.topic is not None else h.topic
    next_angle = req.angle if req.angle is not None else (h.angle or "")
    duplicate = _find_duplicate_idea(db, current_user.id, next_topic, next_angle, h.universe_id, exclude_id=h.id)
    if duplicate:
        raise HTTPException(
            status_code=409,
            detail=f"Ý tưởng quá giống mục đã có: {duplicate.topic}",
        )
    if req.topic is not None:
        h.topic = req.topic
    if req.angle is not None:
        h.angle = req.angle
    if req.channel is not None:
        h.channel = req.channel
    if req.status is not None:
        h.status = req.status
    db.commit()
    db.refresh(h)
    return _idea_out(h)


@router.delete("/ideas/{idea_id}", status_code=204)
def delete_idea(
    idea_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Delete an idea."""
    h = db.query(ContentHistory).filter(
        ContentHistory.id == idea_id,
        ContentHistory.owner_id == current_user.id,
    ).first()
    if not h:
        raise HTTPException(status_code=404, detail="Không tìm thấy ý tưởng")
    db.delete(h)
    db.commit()
