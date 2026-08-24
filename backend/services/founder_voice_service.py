"""
NOVIVO GENESIS Universe Engine — Founder Voice Service

"Hồn của Founder" — triết lý thẩm mỹ của người sáng lập.
Không phải rule (prescriptive) — mà là aesthetic conviction.

ChromaDB collection: novivo_genesis_founder_voice
Inject vào Orchestrator giữa Layer 3 (Thư Viện) và Layer 4 (Nhân vật) —
Agent luôn nghe thấy tiếng nói của Founder trước khi viết từng tập.

Chatbot interface:
  Founder nói: "Tao thấy video X đẹp vì..."
  AI parse → draft FounderVoiceEntry → Founder confirm → lưu + index

RAG query:
  Mỗi tập, top-K entries relevant nhất được inject làm Layer 3.5
"""

import logging
import json
import uuid
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy.orm import Session

from models.universe import FounderVoiceEntry, VoiceCategory
from config import settings
from services.gemini_service import generate_text
from services.chroma_ef import get_embedding_function, get_chroma_client
from services.chroma_compat import get_collection_with_legacy_fallback

logger = logging.getLogger(__name__)

_VOICE_COLLECTION = "novivo_genesis_founder_voice"
_VOICE_LEGACY_COLLECTION = "novivo" + "_founder_voice"
_voice_client = None
_voice_collection = None
_voice_available: Optional[bool] = None


def _get_collection():
    global _voice_client, _voice_collection, _voice_available
    if _voice_available is False:
        return None
    if _voice_collection is not None:
        return _voice_collection
    try:
        import chromadb
        _voice_client = get_chroma_client()
        _voice_collection = get_collection_with_legacy_fallback(_voice_client,
            name=_VOICE_COLLECTION,
            legacy_name=_VOICE_LEGACY_COLLECTION,
            embedding_function=get_embedding_function(),
            metadata={"hnsw:space": "cosine"},
        )
        _voice_available = True
        logger.info("[FounderVoice] ChromaDB collection '%s' ready", _VOICE_COLLECTION)
        return _voice_collection
    except Exception as e:
        logger.warning("[FounderVoice] ChromaDB unavailable: %s", e)
        _voice_available = False
        return None


def _safe_meta(d: dict) -> dict:
    out = {}
    for k, v in d.items():
        if isinstance(v, (str, int, float, bool)):
            out[k] = v
        elif v is None:
            out[k] = ""
        else:
            out[k] = str(v)
    return out


def _entry_doc_text(e: FounderVoiceEntry) -> str:
    parts = [
        f"Danh mục: {e.category.value}",
        f"Tiêu đề: {e.title}",
        f"Quan điểm: {e.content}",
    ]
    if e.reasoning:
        parts.append(f"Lý do: {e.reasoning}")
    if e.example:
        parts.append(f"Ví dụ: {e.example}")
    if e.anti_example:
        parts.append(f"Tránh: {e.anti_example}")
    return " | ".join(parts)


def _index_entry(entry: FounderVoiceEntry) -> None:
    col = _get_collection()
    if col is None:
        return
    doc_id = entry.chroma_id or f"voice_{entry.id}"
    col.upsert(
        ids=[doc_id],
        documents=[_entry_doc_text(entry)],
        metadatas=[_safe_meta({
            "id":          entry.id,
            "category":    entry.category.value,
            "universe_id": entry.universe_id,
            "weight":      entry.weight,
        })],
    )


def reindex_all(db: Session) -> int:
    """Rebuild ChromaDB index from SQLite. Idempotent."""
    col = _get_collection()
    if col is None:
        return 0
    entries = db.query(FounderVoiceEntry).filter(FounderVoiceEntry.is_active == True).all()
    for e in entries:
        if not e.chroma_id:
            e.chroma_id = f"voice_{e.id}"
        _index_entry(e)
    db.commit()
    return len(entries)


# ─── CRUD ─────────────────────────────────────────────────────────────────────

def create_entry(db: Session, data: dict) -> FounderVoiceEntry:
    entry = FounderVoiceEntry(**data)
    entry.chroma_id = f"voice_{uuid.uuid4().hex[:12]}"
    db.add(entry)
    db.commit()
    db.refresh(entry)
    _index_entry(entry)
    try:
        from services.observability_service import log_change
        from models.universe import ChangeType
        log_change(db, module="voice", change_type=ChangeType.added,
                   entity_type="FounderVoiceEntry", entity_id=entry.id,
                   entity_title=entry.title, reason="Thêm mới", author="system")
    except Exception:
        pass
    return entry


def update_entry(db: Session, entry_id: int, data: dict) -> Optional[FounderVoiceEntry]:
    entry = db.query(FounderVoiceEntry).filter(FounderVoiceEntry.id == entry_id).first()
    if not entry:
        return None
    old_vals = {k: getattr(entry, k, None) for k in data}
    for k, v in data.items():
        if hasattr(entry, k):
            setattr(entry, k, v)
    entry.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(entry)
    _index_entry(entry)
    try:
        from services.observability_service import log_change
        from models.universe import ChangeType
        log_change(db, module="voice", change_type=ChangeType.updated,
                   entity_type="FounderVoiceEntry", entity_id=entry.id,
                   entity_title=entry.title,
                   old_value={k: str(v)[:100] for k, v in old_vals.items()},
                   new_value={k: str(v)[:100] for k, v in data.items()},
                   reason="Cập nhật", author="system")
    except Exception:
        pass
    return entry


def delete_entry(db: Session, entry_id: int) -> bool:
    entry = db.query(FounderVoiceEntry).filter(FounderVoiceEntry.id == entry_id).first()
    if not entry:
        return False
    title = entry.title
    col = _get_collection()
    if col and entry.chroma_id:
        try:
            col.delete(ids=[entry.chroma_id])
        except Exception:
            pass
    db.delete(entry)
    db.commit()
    try:
        from services.observability_service import log_change
        from models.universe import ChangeType
        log_change(db, module="voice", change_type=ChangeType.removed,
                   entity_type="FounderVoiceEntry", entity_id=entry_id,
                   entity_title=title, reason="Xóa", author="system")
    except Exception:
        pass
    return True


# ─── RAG Query ────────────────────────────────────────────────────────────────

def query_voice(
    db: Session,
    hint: str,
    universe_id: Optional[int] = None,
    top_k: int = 5,
) -> list[FounderVoiceEntry]:
    """
    Semantic search: returns top-K voice entries most relevant to the episode context.
    Falls back to all entries (by weight desc) if ChromaDB unavailable.
    """
    col = _get_collection()
    if col is None:
        q = db.query(FounderVoiceEntry).filter(FounderVoiceEntry.is_active == True)
        if universe_id:
            q = q.filter(
                (FounderVoiceEntry.universe_id == universe_id) |
                (FounderVoiceEntry.universe_id == None)
            )
        return q.order_by(FounderVoiceEntry.weight.desc()).limit(top_k).all()

    try:
        where_filter = {"$or": [
            {"universe_id": universe_id},
            {"universe_id": ""},
        ]} if universe_id else None

        results = col.query(
            query_texts=[hint],
            n_results=min(top_k * 2, max(col.count(), 1)),
            where=where_filter,
            include=["metadatas", "distances"],
        )
        ids = [m["id"] for m in results["metadatas"][0]]
        entries = db.query(FounderVoiceEntry).filter(
            FounderVoiceEntry.id.in_(ids),
            FounderVoiceEntry.is_active == True,
        ).all()

        # Re-rank by weight × relevance
        id_to_dist = {m["id"]: d for m, d in zip(results["metadatas"][0], results["distances"][0])}
        entries.sort(key=lambda e: id_to_dist.get(e.id, 1.0) / max(e.weight, 1))
        return entries[:top_k]

    except Exception as exc:
        logger.warning("[FounderVoice] query failed: %s", exc)
        q = db.query(FounderVoiceEntry).filter(FounderVoiceEntry.is_active == True)
        if universe_id:
            q = q.filter(
                (FounderVoiceEntry.universe_id == universe_id) |
                (FounderVoiceEntry.universe_id == None)
            )
        return q.order_by(FounderVoiceEntry.weight.desc()).limit(top_k).all()


def get_voice_block(
    db: Session,
    universe_id: Optional[int],
    hint: str,
    top_k: int = 5,
) -> str:
    """
    Returns formatted block for Orchestrator Layer 3.5.
    If no entries exist, returns empty string (no injection needed).
    """
    entries = query_voice(db, hint, universe_id, top_k)
    if not entries:
        return ""

    category_labels = {
        "aesthetics":    "🎨 THẨM MỸ",
        "tone":          "🎭 GIỌNG ĐIỆU",
        "pacing":        "⚡ NHỊP ĐỘ",
        "emotion":       "❤️  CẢM XÚC MỤC TIÊU",
        "values":        "🌟 GIÁ TRỊ CỐT LÕI",
        "visual":        "📷 THỊ GIÁC",
        "storytelling":  "📖 TRIẾT LÝ KỂ CHUYỆN",
        # Có dữ liệu thật nhưng thiếu ở đây — trước giờ rơi vào fallback
        # và vào prompt dưới dạng slug trần "BELIEF" / "STYLE" / "VALUE".
        "belief":        "🧭 NIỀM TIN CỐT LÕI",
        "style":         "✨ PHONG CÁCH",
        "value":         "🌟 GIÁ TRỊ CỐT LÕI",
    }

    lines = ["=== TIẾNG NÓI FOUNDER (Triết lý thẩm mỹ — đọc để hiểu hồn của hệ thống) ==="]
    for e in entries:
        cat = category_labels.get(e.category.value, e.category.value.upper())
        lines.append(f"\n[{cat}] {e.title}")
        lines.append(f"  {e.content}")
        if e.reasoning:
            lines.append(f"  → Vì: {e.reasoning}")
        if e.example:
            lines.append(f"  → Ví dụ tốt: {e.example}")
        if e.anti_example:
            lines.append(f"  → TRÁNH: {e.anti_example}")

    lines.append(
        "\nKhi sinh kịch bản, hãy để triết lý trên thẩm thấu vào từng cảnh — "
        "không phải copy literal, mà là spirit."
    )
    return "\n".join(lines)


# ─── Chatbot Parse ────────────────────────────────────────────────────────────

async def parse_voice_entry(observation: str) -> dict:
    """
    Founder describes what they find beautiful/ugly/true →
    AI extracts structured FounderVoiceEntry draft.
    """
    prompt = f"""Founder vừa chia sẻ quan điểm thẩm mỹ/triết lý sáng tác:

"{observation}"

Hãy phân tích và trích xuất JSON (chỉ JSON, không text khác):
{{
  "category": "aesthetics|tone|pacing|emotion|values|visual|storytelling",
  "title": "Tiêu đề ngắn tóm tắt quan điểm (tối đa 60 ký tự)",
  "content": "Diễn đạt lại quan điểm rõ ràng và trọn vẹn",
  "reasoning": "Tại sao Founder cảm thấy vậy — động lực sâu bên dưới",
  "example": "Ví dụ cụ thể nếu Founder đề cập (để trống nếu không có)",
  "anti_example": "Điều trái ngược cần tránh (để trống nếu không rõ)",
  "weight": 5
}}

Ghi nhớ: đây là triết lý thẩm mỹ cá nhân, không phải quy tắc.
Capture the WHY behind the observation, not just the WHAT.
"""
    raw = await generate_text(prompt, temperature=0.4)
    try:
        start = raw.find("{")
        end   = raw.rfind("}") + 1
        parsed = json.loads(raw[start:end])
        return {"ok": True, "draft": parsed}
    except Exception as e:
        logger.warning("[FounderVoice] parse failed: %s", e)
        return {
            "ok": False,
            "draft": {
                "category":    "aesthetics",
                "title":       "Quan điểm của Founder",
                "content":     observation,
                "reasoning":   "",
                "example":     "",
                "anti_example":"",
                "weight":      5,
            },
        }


def get_stats(db: Session) -> dict:
    total = db.query(FounderVoiceEntry).filter(FounderVoiceEntry.is_active == True).count()
    by_category = {}
    for cat in VoiceCategory:
        by_category[cat.value] = db.query(FounderVoiceEntry).filter(
            FounderVoiceEntry.category == cat,
            FounderVoiceEntry.is_active == True,
        ).count()
    return {"total": total, "by_category": by_category}





