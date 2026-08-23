import json
from fastapi import APIRouter, Depends, Query
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from pydantic import BaseModel
from database import get_db
from models.user import User
from models.script import ChatMessage, Script
from models.content import ContentHistory
from core.deps import get_current_user
from services.agent_service import chat_with_agent

router = APIRouter(prefix="/api/chat", tags=["chat"])


class ChatRequest(BaseModel):
    message: str
    history: list[dict] = []   # [{"role": "user"|"assistant", "content": "..."}]
    script_id: int | None = None
    script_context: str = ""
    universe_id: int | None = None   # Focus AI on a specific universe


def _build_universe_context(db: Session, universe_id: int) -> str:
    """Build context string from a specific universe's data."""
    from models.universe import Universe
    u = db.query(Universe).filter(Universe.id == universe_id).first()
    if not u:
        return ""
    lines = [f"\n=== 🌌 VŨ TRỤ ĐANG ĐƯỢC CHỌN: {u.name} (ID: {u.id}) ==="]
    lines.append("⚠️ Khi tạo nội dung, hãy ưu tiên và tham chiếu vũ trụ này.")
    if u.description:
        lines.append(f"Mô tả vũ trụ: {u.description}")
    if u.genre:
        lines.append(f"Thể loại/Niche: {u.genre}")
    if u.platform:
        lines.append(f"Nền tảng phát hành: {u.platform}")
    if u.lore_summary:
        lines.append(f"Tóm tắt lore: {u.lore_summary}")
    if u.unspoken_laws:
        laws = u.unspoken_laws if isinstance(u.unspoken_laws, list) else []
        if laws:
            lines.append("Mười Điều Răn (Luật bất thành văn):")
            for law in laws[:10]:
                if isinstance(law, dict):
                    lines.append(f"  - {law.get('law', str(law))}")
                else:
                    lines.append(f"  - {law}")
    if u.characters:
        names = [c.name for c in u.characters[:15] if c.name]
        if names:
            lines.append(f"Nhân vật ({len(u.characters)}): {', '.join(names)}")
    ep_count = len(u.episodes) if u.episodes else u.episode_count or 0
    lines.append(f"Số tập đã sản xuất: {ep_count}")
    lines.append("=== HẾT CONTEXT VŨ TRỤ ===\n")
    return "\n".join(lines)


def _build_db_context(db: Session, user_id: int) -> str:
    """Build a context string from user's recent DB data for the agent."""
    lines = []

    # Recent content history (topics)
    topics = (
        db.query(ContentHistory)
        .filter(ContentHistory.owner_id == user_id)
        .order_by(ContentHistory.created_at.desc())
        .limit(50)
        .all()
    )
    if topics:
        lines.append("=== LỊCH SỬ Ý TƯỞNG / CHỦ ĐỀ GẦN ĐÂY (50 mới nhất) ===")
        for t in topics:
            status = t.status.value if hasattr(t.status, 'value') else str(t.status)
            date_str = t.created_at.strftime("%d/%m/%Y") if t.created_at else ""
            channel_str = f" [{t.channel}]" if t.channel else ""
            angle_str = f" — {t.angle}" if t.angle else ""
            lines.append(f"- [{date_str}{channel_str}] [{status}] {t.topic}{angle_str}")
        lines.append("")

    # Recent scripts
    scripts = (
        db.query(Script)
        .filter(Script.owner_id == user_id)
        .order_by(Script.created_at.desc())
        .limit(20)
        .all()
    )
    if scripts:
        lines.append("=== KỊCH BẢN GẦN ĐÂY (20 mới nhất) ===")
        for s in scripts:
            date_str = s.created_at.strftime("%d/%m/%Y") if s.created_at else ""
            channel_str = f" [{s.channel}]" if s.channel else ""
            status_str = f" [{s.status}]" if s.status else ""
            tags_str = f" #{' #'.join(s.tags)}" if s.tags else ""
            lines.append(f"- [ID:{s.id}] [{date_str}{channel_str}{status_str}] {s.title}{tags_str}")
        lines.append("")

    return "\n".join(lines)


@router.post("/stream")
async def chat_stream(
    req: ChatRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Streaming chat endpoint — returns text/event-stream."""
    full_response = []
    db_context = _build_db_context(db, current_user.id)
    if req.universe_id:
        db_context = _build_universe_context(db, req.universe_id) + db_context

    async def event_generator():
        try:
            async for chunk in chat_with_agent(
                user_message=req.message,
                history=req.history,
                script_context=req.script_context,
                db_context=db_context,
                db=db,
                owner_id=current_user.id,
                universe_id=req.universe_id or 0,
            ):
                full_response.append(chunk)
                # The frontend (streamChat in api.js) splits the raw SSE stream on "\n" and
                # treats every line starting with "data: " as one chunk of text. A literal
                # newline (or other control char) inside `chunk` would therefore split it
                # across multiple lines and silently drop everything after the first one.
                # JSON-encode the payload so it always stays on a single line; the frontend
                # chat components (ChatInterface/FloatingChat) JSON.parse it back. The
                # DB-persisted message below still uses the original, un-encoded chunk.
                yield f"data: {json.dumps(chunk)}\n\n"
        finally:
            # Runs even if the client disconnects mid-stream (tab closed, network drop) —
            # StreamingResponse cancels this generator on disconnect, which used to skip
            # the save-to-DB step below entirely and silently lose an already-generated
            # (and already-billed) AI reply. Persist whatever was produced so far instead.
            if full_response:
                try:
                    user_msg = ChatMessage(
                        role="user",
                        content=req.message,
                        script_id=req.script_id,
                        owner_id=current_user.id,
                    )
                    ai_msg = ChatMessage(
                        role="assistant",
                        content="".join(full_response),
                        script_id=req.script_id,
                        owner_id=current_user.id,
                    )
                    db.add_all([user_msg, ai_msg])
                    db.commit()
                except Exception:
                    db.rollback()

        yield "data: [DONE]\n\n"

    return StreamingResponse(event_generator(), media_type="text/event-stream")


@router.get("/history")
def get_chat_history(
    script_id: int | None = None,
    limit: int = Query(50, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = db.query(ChatMessage).filter(ChatMessage.owner_id == current_user.id)
    if script_id:
        query = query.filter(ChatMessage.script_id == script_id)
    messages = query.order_by(ChatMessage.created_at.asc()).limit(limit).all()
    return [
        {
            "id": m.id,
            "role": m.role,
            "content": m.content,
            "created_at": m.created_at.isoformat(),
        }
        for m in messages
    ]


class DeleteMessagesRequest(BaseModel):
    ids: list[int] = []


@router.delete("/history")
def clear_chat_history(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Xóa toàn bộ lịch sử chat của user (chỉ các tin không gắn script_id)."""
    deleted = (
        db.query(ChatMessage)
        .filter(ChatMessage.owner_id == current_user.id, ChatMessage.script_id.is_(None))
        .delete(synchronize_session=False)
    )
    db.commit()
    return {"deleted": deleted}


@router.post("/messages/delete")
def delete_chat_messages(
    req: DeleteMessagesRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Xóa các tin nhắn chat theo danh sách ID (thuộc về user hiện tại)."""
    if not req.ids:
        return {"deleted": 0}
    deleted = (
        db.query(ChatMessage)
        .filter(
            ChatMessage.owner_id == current_user.id,
            ChatMessage.id.in_(req.ids),
        )
        .delete(synchronize_session=False)
    )
    db.commit()
    return {"deleted": deleted}
