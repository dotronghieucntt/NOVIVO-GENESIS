"""
NOVIVO GENESIS Universe Engine — Failure Library Service

Học từ thất bại có hệ thống.
Mỗi video chết → ghi lại CHÍNH XÁC tại sao → ép Agent đọc trước khi lặp lại.

ChromaDB collection: novivo_genesis_failure_library
Inject vào Orchestrator sau Layer 6 (Kỹ Xảo) như một "TRÁNH" block —
Agent biết những cái bẫy đã từng đốt tiền trước khi viết.

RAG query: top-K failure entries có context gần nhất với tập sắp sinh.
"""

import logging
import json
import uuid
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy.orm import Session

from models.universe import FailureEntry, FailureType, Episode
from config import settings
from services.gemini_service import generate_text
from services.chroma_ef import get_embedding_function
from services.chroma_compat import get_collection_with_legacy_fallback
from services.chroma_ef import get_embedding_function

logger = logging.getLogger(__name__)

_FAILURE_COLLECTION = "novivo_genesis_failure_library"
_FAILURE_LEGACY_COLLECTION = "novivo" + "_failure_library"
_failure_client = None
_failure_collection = None
_failure_available: Optional[bool] = None


def _get_collection():
    global _failure_client, _failure_collection, _failure_available
    if _failure_available is False:
        return None
    if _failure_collection is not None:
        return _failure_collection
    try:
        import chromadb
        _failure_client = chromadb.PersistentClient(path=settings.CHROMA_PERSIST_DIR)
        _failure_collection = _failureget_collection_with_legacy_fallback(_client,
            name=_FAILURE_COLLECTION,
            legacy_name=_FAILURE_LEGACY_COLLECTION,
            embedding_function=get_embedding_function(),
            metadata={"hnsw:space": "cosine"},
        )
        _failure_available = True
        logger.info("[FailureLib] ChromaDB collection '%s' ready", _FAILURE_COLLECTION)
        return _failure_collection
    except Exception as e:
        logger.warning("[FailureLib] ChromaDB unavailable: %s", e)
        _failure_available = False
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


def _entry_doc_text(e: FailureEntry) -> str:
    parts = [
        f"Loại thất bại: {e.failure_type.value}",
        f"Tiêu đề: {e.title}",
        f"Chuyện gì xảy ra: {e.what_happened}",
        f"Bài học: {e.lesson}",
    ]
    if e.root_cause:
        parts.append(f"Nguyên nhân gốc: {e.root_cause}")
    if e.never_again:
        parts.append(f"Không bao giờ lặp lại: {e.never_again}")
    if e.genre:
        parts.append(f"Thể loại: {e.genre}")
    return " | ".join(parts)


def _index_entry(entry: FailureEntry) -> None:
    col = _get_collection()
    if col is None:
        return
    doc_id = entry.chroma_id or f"fail_{entry.id}"
    col.upsert(
        ids=[doc_id],
        documents=[_entry_doc_text(entry)],
        metadatas=[_safe_meta({
            "id":           entry.id,
            "failure_type": entry.failure_type.value,
            "universe_id":  entry.universe_id,
            "genre":        entry.genre,
            "platform":     entry.platform,
        })],
    )


def reindex_all(db: Session) -> int:
    col = _get_collection()
    if col is None:
        return 0
    entries = db.query(FailureEntry).filter(FailureEntry.is_active == True).all()
    for e in entries:
        if not e.chroma_id:
            e.chroma_id = f"fail_{e.id}"
        _index_entry(e)
    db.commit()
    return len(entries)


# ─── CRUD ─────────────────────────────────────────────────────────────────────

def create_entry(db: Session, data: dict) -> FailureEntry:
    entry = FailureEntry(**data)
    entry.chroma_id = f"fail_{uuid.uuid4().hex[:12]}"
    db.add(entry)
    db.commit()
    db.refresh(entry)
    _index_entry(entry)
    try:
        from services.observability_service import log_change
        from models.universe import ChangeType
        log_change(db, module="failure", change_type=ChangeType.added,
                   entity_type="FailureEntry", entity_id=entry.id,
                   entity_title=entry.title, reason="Thêm mới", author="system")
    except Exception:
        pass
    return entry


def update_entry(db: Session, entry_id: int, data: dict) -> Optional[FailureEntry]:
    entry = db.query(FailureEntry).filter(FailureEntry.id == entry_id).first()
    if not entry:
        return None
    old_vals = {k: getattr(entry, k, None) for k in data if k not in ("id",)}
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
        log_change(db, module="failure", change_type=ChangeType.updated,
                   entity_type="FailureEntry", entity_id=entry.id,
                   entity_title=entry.title, old_value={k: str(v)[:100] for k, v in old_vals.items()},
                   new_value={k: str(v)[:100] for k, v in data.items()},
                   reason="Cập nhật", author="system")
    except Exception:
        pass
    return entry


def delete_entry(db: Session, entry_id: int) -> bool:
    entry = db.query(FailureEntry).filter(FailureEntry.id == entry_id).first()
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
        log_change(db, module="failure", change_type=ChangeType.removed,
                   entity_type="FailureEntry", entity_id=entry_id,
                   entity_title=title, reason="Xóa", author="system")
    except Exception:
        pass
    return True


# ─── RAG Query ────────────────────────────────────────────────────────────────

def query_failures(
    db: Session,
    hint: str,
    universe_id: Optional[int] = None,
    genre: Optional[str] = None,
    top_k: int = 3,
) -> list[FailureEntry]:
    """
    Semantic search for most relevant failure entries.
    Falls back to recent entries if ChromaDB unavailable.
    """
    col = _get_collection()
    if col is None or col.count() == 0:
        q = db.query(FailureEntry).filter(FailureEntry.is_active == True)
        if universe_id:
            q = q.filter(
                (FailureEntry.universe_id == universe_id) |
                (FailureEntry.universe_id == None)
            )
        return q.order_by(FailureEntry.created_at.desc()).limit(top_k).all()

    try:
        results = col.query(
            query_texts=[hint],
            n_results=min(top_k * 2, max(col.count(), 1)),
            include=["metadatas", "distances"],
        )
        ids = [m["id"] for m in results["metadatas"][0]]
        entries = db.query(FailureEntry).filter(
            FailureEntry.id.in_(ids),
            FailureEntry.is_active == True,
        ).all()
        return entries[:top_k]
    except Exception as exc:
        logger.warning("[FailureLib] query failed: %s", exc)
        q = db.query(FailureEntry).filter(FailureEntry.is_active == True)
        return q.order_by(FailureEntry.created_at.desc()).limit(top_k).all()


def get_failure_block(
    db: Session,
    universe_id: Optional[int],
    hint: str,
    genre: Optional[str] = None,
    top_k: int = 3,
) -> str:
    """
    Returns formatted TRÁNH block for Orchestrator.
    Empty string if no failure entries yet.
    """
    entries = query_failures(db, hint, universe_id, genre, top_k)
    if not entries:
        return ""

    failure_labels = {
        "hook_failed":       "Hook thất bại",
        "retention_drop":    "Retention sụp giữa chừng",
        "no_share":          "Không ai share",
        "wrong_timing":      "Sai thời điểm đăng",
        "audience_mismatch": "Nội dung lạc audience",
        "formula_saturated": "Công thức đã bão hòa",
        "technical_issue":   "Lỗi kỹ thuật",
        "narrative_broken":  "Kịch bản logic hỏng",
        "platform_penalty":  "Platform phạt",
        "custom":            "Thất bại khác",
    }

    lines = ["=== THƯ VIỆN THẤT BẠI (Đọc trước — đây là những cái bẫy đã đốt tiền thật) ==="]
    for e in entries:
        ftype = failure_labels.get(e.failure_type.value, e.failure_type.value)
        retention_str = f" | Retention: {int(e.retention_rate*100)}%" if e.retention_rate else ""
        lines.append(f"\n⛔ [{ftype}] {e.title}{retention_str}")
        lines.append(f"   Chuyện gì xảy ra: {e.what_happened}")
        lines.append(f"   Bài học: {e.lesson}")
        if e.never_again:
            lines.append(f"   TUYỆT ĐỐI KHÔNG: {e.never_again}")

    lines.append(
        "\nTRUỚC KHI VIẾT — hãy đảm bảo kịch bản này không lặp lại bất kỳ pattern nào ở trên."
    )
    return "\n".join(lines)


# ─── AI-assisted Post-mortem ──────────────────────────────────────────────────

async def parse_failure_report(
    description: str,
    universe_id: Optional[int] = None,
    follow_up_context: Optional[str] = None,
) -> dict:
    """
    Founder describes a failed video → AI structures it into a FailureEntry draft.
    If the description is vague, returns follow_up question instead of a complete draft.
    follow_up_context: original description from previous turn (for multi-turn clarification).
    """
    # Build full context: if this is a follow-up, combine both messages
    full_context = description
    if follow_up_context:
        full_context = f"{follow_up_context}\n\nBổ sung từ Founder: {description}"

    prompt = f"""Founder đang mô tả một video thất bại:

"{full_context}"

Nhiệm vụ:
1. Nếu mô tả ĐỦ RÕ RÀNG (có ít nhất: chuyện gì xảy ra + tại sao) → Phân tích và trả về JSON HOÀN CHỈNH.
2. Nếu mô tả QUÁ NGẮN HOẶC CHUNG CHUNG (< 30 từ, thiếu chi tiết cụ thể) → trả về JSON với follow_up.

Trả về JSON (chỉ JSON, không text khác):
{{
  "follow_up": null,
  "failure_type": "hook_failed|retention_drop|no_share|wrong_timing|audience_mismatch|formula_saturated|technical_issue|narrative_broken|platform_penalty|custom",
  "title": "Tiêu đề ngắn mô tả thất bại (tối đa 80 ký tự, bao gồm số liệu nếu có)",
  "what_happened": "Mô tả chính xác cái gì xảy ra với video này",
  "root_cause": "Phân tích nguyên nhân gốc rễ tại sao nó thất bại",
  "lesson": "Bài học rút ra — Agent phải đọc và hiểu cái này",
  "never_again": "Pattern/cụm từ/cấu trúc TUYỆT ĐỐI không lặp lại (hoặc để trống)",
  "retention_rate": null,
  "genre": ""
}}

Nếu cần hỏi thêm, đặt follow_up = câu hỏi cụ thể (VD: "Video này drop ở giây nào? Hook câu đầu nói gì?").
Nếu đủ thông tin, đặt follow_up = null và điền đầy đủ các trường còn lại.
Hãy thẳng thắn và cụ thể. Mơ hồ = vô dụng.
"""
    raw = await generate_text(prompt, temperature=0.3)
    try:
        start = raw.find("{")
        end   = raw.rfind("}") + 1
        parsed = json.loads(raw[start:end])
        if universe_id:
            parsed["universe_id"] = universe_id
        follow_up = parsed.pop("follow_up", None)
        return {
            "ok":       True,
            "draft":    parsed,
            "follow_up": follow_up,
            "context_used": full_context,
        }
    except Exception as e:
        logger.warning("[FailureLib] parse failed: %s", e)
        return {
            "ok": False,
            "draft": {
                "failure_type":  "custom",
                "title":         "Video thất bại",
                "what_happened": full_context,
                "root_cause":    "",
                "lesson":        "",
                "never_again":   "",
                "universe_id":   universe_id,
            },
            "follow_up": None,
            "context_used": full_context,
        }


def auto_flag_from_metric(db: Session, ep, metric, flags: list = None) -> None:
    """
    Auto-create FailureEntry/entries when analytics detects bad KPIs.
    flags: list of tuples, e.g. [("retention","..."), ("dislike","..."), ("low_views","..."), ("neg_comment","...")]
    Each distinct failure type gets its own entry for precise Agent learning.
    Tagged [AUTO] so Founder can review and enrich them.
    """
    try:
        r3             = metric.retention_3s
        r30            = metric.retention_30s
        views          = metric.views or 0
        dislikes       = getattr(metric, 'dislikes', None) or 0
        neg_comments   = getattr(metric, 'negative_comment_count', None) or 0
        total_comments = metric.comments or 0

        from models.universe import Universe as _Uni
        ep_title = ep.title or f"Tập {ep.episode_number}"
        uni_name = ""
        try:
            uni = db.query(_Uni).filter(_Uni.id == ep.universe_id).first()
            uni_name = f" ({uni.name})" if uni else ""
        except Exception:
            pass

        flag_types = set(f[0] for f in flags) if flags else set()

        entries_to_create = []

        # ── Flag 1: Retention (hook or mid-drop) ─────────────────────────────
        if "retention" in flag_types or (
            not flag_types and (
                (r3 is not None and r3 < 70) or (r30 is not None and r30 < 40)
            )
        ):
            if r3 is not None and r3 < 50:
                ftype  = FailureType.hook_failed
                what   = f"Hook 3 giây thất bại: chỉ {r3:.0f}% vượt qua giây thứ 3 (ngưỡng: 70%)."
                lesson = "Hook quá yếu, cần gây shock/tò mò ngay từ giây đầu tiên. Kiểm tra lại câu mở đầu."
                never  = "Không mở bằng câu trung tính, giới thiệu dài dòng, hoặc thiếu âm thanh giật mình."
            else:
                drop_info = f" tại giây thứ {metric.drop_second}" if metric.drop_second else ""
                ftype  = FailureType.retention_drop
                what   = f"Retention sụp mạnh{drop_info}: {r30:.0f}% xem được 30 giây (ngưỡng: 40%)."
                lesson = "Đoạn giữa tập (10-30s) quá loãng hoặc thiếu tension. Cần cliffhanger mini sớm hơn."
                never  = "Không để đoạn 10-30s không có action, reveal, hoặc câu hỏi chưa được trả lời."
            entries_to_create.append((ftype, what, lesson, never, r30 or r3))

        # ── Flag 2: View thấp bất thường ─────────────────────────────────────
        if "low_views" in flag_types:
            flag_detail = next((f[1] for f in flags if f[0] == "low_views"), f"views={views:,}")
            entries_to_create.append((
                FailureType.custom,
                f"View thấp bất thường: {flag_detail}.",
                "Tập này thấp hơn trung bình vũ trụ đáng kể. Kiểm tra lại hook, thời điểm đăng, và thumbnail.",
                None,
                None,
            ))

        # ── Flag 3: Dislike rate cao ──────────────────────────────────────────
        if "dislike" in flag_types:
            flag_detail = next((f[1] for f in flags if f[0] == "dislike"), f"dislikes={dislikes}")
            entries_to_create.append((
                FailureType.audience_mismatch,
                f"Dislike rate cao: {flag_detail}.",
                "Nội dung này gây phản ứng tiêu cực mạnh. Có thể sai tone, sai audience, hoặc gây khó chịu.",
                "Không lặp lại cách tiếp cận, góc nhìn, hoặc giọng điệu của tập này.",
                None,
            ))

        # ── Flag 4: Comment tiêu cực nhiều ───────────────────────────────────
        if "neg_comment" in flag_types:
            entries_to_create.append((
                FailureType.audience_mismatch,
                f"Comment tiêu cực nhiều: {neg_comments}/{total_comments} comments tiêu cực.",
                "Audience phản ứng tiêu cực với nội dung này. Founder nên đọc comment để biết chính xác vấn đề.",
                None,
                None,
            ))

        # Fallback: no explicit flags, infer from raw values
        if not entries_to_create:
            entries_to_create.append((
                FailureType.retention_drop,
                f"Hiệu suất thấp: views={views:,}, retention 3s={r3}%, 30s={r30}%.",
                "Tập này không đạt KPI tối thiểu — cần phân tích thêm.",
                None,
                r30 or r3,
            ))

        for (ftype, what, lesson, never, ret_rate) in entries_to_create:
            data = {
                "failure_type": ftype.value,
                "title":        f"[AUTO] {ep_title}{uni_name} — {ftype.value}",
                "what_happened": what,
                "root_cause":   "Phát hiện tự động bởi hệ thống Analytics. Founder nên bổ sung nguyên nhân thật sự.",
                "lesson":       lesson,
                "never_again":  never,
                "retention_rate": ret_rate,
                "view_count":   views,
                "episode_id":   ep.id,
                "universe_id":  ep.universe_id,
                "is_active":    True,
            }
            entry = create_entry(db, data)
            logger.info("[FailureLib] Auto-flagged ep %s → entry #%s (%s)", ep.id, entry.id, ftype.value)

    except Exception as exc:
        logger.warning("[FailureLib] auto_flag_from_metric failed (non-fatal): %s", exc)


def get_stats(db: Session) -> dict:
    total = db.query(FailureEntry).filter(FailureEntry.is_active == True).count()
    by_type = {}
    for ftype in FailureType:
        by_type[ftype.value] = db.query(FailureEntry).filter(
            FailureEntry.failure_type == ftype,
            FailureEntry.is_active == True,
        ).count()
    # avg_retention from entries that have it
    r_vals = [
        e.retention_rate for e in
        db.query(FailureEntry).filter(
            FailureEntry.is_active == True,
            FailureEntry.retention_rate.isnot(None)
        ).all()
    ]
    avg_retention = round(sum(r_vals) / len(r_vals), 1) if r_vals else None
    # auto-flagged count
    auto_flagged = db.query(FailureEntry).filter(
        FailureEntry.is_active == True,
        FailureEntry.title.like('[AUTO]%'),
    ).count()
    return {
        "total":        total,
        "by_type":      by_type,
        "avg_retention": avg_retention,
        "auto_flagged": auto_flagged,
    }





