"""
Module Cộng Đồng — Community Signal Service
Comment của khán giả → phân tích pattern → hàng đợi ý tưởng → Orchestrator ưu tiên.
"""
from __future__ import annotations
import json
import logging
from datetime import datetime, timezone
from sqlalchemy.orm import Session
from models.community import CommunitySignal, SignalStatus, SignalPlatform

log = logging.getLogger(__name__)


def ingest_comments(
    db: Session,
    universe_id: int,
    comments: list[dict],
    episode_id: int | None = None,
    platform: str = "manual",
) -> list[dict]:
    """
    Nạp batch comments vào hệ thống.

    comments: list of {"text": str, "author": str, "likes": int}
    Trả về list signals đã tạo.
    """
    created = []
    for c in comments:
        text = (c.get("text") or "").strip()
        if not text:
            continue
        sig = CommunitySignal(
            universe_id=universe_id,
            episode_id=episode_id,
            platform=platform if platform in [p.value for p in SignalPlatform] else SignalPlatform.manual,
            comment_text=text,
            author_handle=c.get("author"),
            comment_count=c.get("count", 1),
            likes_on_comment=c.get("likes", 0),
            status=SignalStatus.raw,
        )
        db.add(sig)
        created.append(sig)
    db.commit()
    for s in created:
        db.refresh(s)
    return [_signal_out(s) for s in created]


async def analyze_patterns(db: Session, universe_id: int) -> dict:
    """
    AI phân tích tất cả raw signals của Universe:
    - Cluster theo topic
    - Sinh idea_summary per signal
    - Tính priority_score
    - Cập nhật status → analyzed
    """
    from services.gemini_service import generate_text

    raw_signals = db.query(CommunitySignal).filter(
        CommunitySignal.universe_id == universe_id,
        CommunitySignal.status == SignalStatus.raw,
    ).limit(50).all()

    if not raw_signals:
        return {"analyzed": 0, "message": "Không có raw signals cần phân tích"}

    comments_text = "\n".join(
        f"[{i+1}] ({s.likes_on_comment} likes, {s.comment_count} người): {s.comment_text}"
        for i, s in enumerate(raw_signals)
    )

    prompt = f"""Bạn là chuyên gia phân tích cộng đồng content video — hiểu sâu về tâm lý khán giả hiện đại.

Dưới đây là các comment từ khán giả. Phân tích từng comment và trả về JSON array (CHỈ JSON):

COMMENTS:
{comments_text}

Với mỗi comment, trả về:
[
  {{
    "index": 1,
    "pattern": "Ngắn gọn: pattern khán giả muốn gì (VD: Muốn thấy cảnh mùa đông, Hỏi về nhân vật X)",
    "sentiment": "positive|negative|neutral|curious",
    "idea_summary": "Ý tưởng kịch bản cụ thể có thể sinh ra từ comment này",
    "topic_tags": ["tag1", "tag2"],
    "priority_score": 0.0,
    "archetype_signal": "tên archetype key HOẶC null"
  }}
]

Cho trường archetype_signal, xác định archetype nào khán giả đang phản ứng với:
  "sa_nga"             — comment tranh cãi ai đúng/sai, lên án nhân vật, chia phe cancel
  "phuc_sinh"          — comment về comeback, vươn lên, transformation, trước/sau
  "tien_tri"           — comment dự đoán, "tao đoán là...", "tập sau sẽ...", ai đoán đúng
  "muoi_dieu_ran"      — comment về luật ngầm của Vũ trụ, "theo quy tắc thì...", fan giải thích rule
  "cam_do"             — comment tranh luận hai phe, "phe A vs phe B", nên chọn X hay Y
  "cong_dong_dau_tien" — comment "tôi xem từ đầu", "fan cũ mới hiểu", tự hào là early adopter
  "ngay_tan_the"       — comment FOMO, "nếu bỏ lỡ sẽ...", "phải xem không hiểu tập sau", thúc giục xem
  null                 — comment không rõ thuộc archetype nào

priority_score = (likes × 0.3 + curiosity_level × 3 + emotion_strength × 4) / 10
Curiosity_level: 0-10 tuỳ comment thể hiện sự tò mò cao hay không
Emotion_strength: 0-10 tuỳ mức độ cảm xúc"""

    try:
        raw = await generate_text(prompt, temperature=0.5)
        raw = raw.strip()
        if raw.startswith("```"):
            raw = raw.split("```")[1]
            if raw.startswith("json"):
                raw = raw[4:]
        results = json.loads(raw.strip())
        if not isinstance(results, list):
            results = []
    except Exception as e:
        log.warning(f"Community analysis failed: {e}")
        results = []

    updated = 0
    for item in results:
        idx = item.get("index", 0) - 1
        if 0 <= idx < len(raw_signals):
            sig = raw_signals[idx]
            sig.pattern = item.get("pattern")
            sig.sentiment = item.get("sentiment")
            sig.idea_summary = item.get("idea_summary")
            sig.topic_tags = item.get("topic_tags", [])
            sig.priority_score = float(item.get("priority_score", 0))
            sig.archetype_signal = item.get("archetype_signal")
            sig.status = SignalStatus.analyzed
            updated += 1

    # Fallback: mark remaining as analyzed with defaults
    for sig in raw_signals:
        if sig.status == SignalStatus.raw:
            sig.pattern = "Chưa phân tích"
            sig.sentiment = "neutral"
            sig.status = SignalStatus.analyzed

    db.commit()
    return {"analyzed": updated, "total_raw": len(raw_signals)}


def promote_to_queue(db: Session, signal_id: int, user_id: int | None = None) -> dict:
    """Duyệt signal vào hàng đợi ý tưởng — Orchestrator sẽ ưu tiên khi sinh kịch bản."""
    sig = db.query(CommunitySignal).filter(CommunitySignal.id == signal_id).first()
    if not sig:
        raise ValueError(f"Signal {signal_id} not found")
    sig.status = SignalStatus.queued
    sig.approved_by = user_id
    sig.approved_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(sig)
    return _signal_out(sig)


def reject_signal(db: Session, signal_id: int) -> dict:
    sig = db.query(CommunitySignal).filter(CommunitySignal.id == signal_id).first()
    if not sig:
        raise ValueError(f"Signal {signal_id} not found")
    sig.status = SignalStatus.rejected
    db.commit()
    db.refresh(sig)
    return _signal_out(sig)


def list_signals(
    db: Session,
    universe_id: int | None = None,
    status: str | None = None,
    platform: str | None = None,
    episode_id: int | None = None,
    search: str | None = None,
    skip: int = 0,
    limit: int = 50,
) -> list[dict]:
    from sqlalchemy import or_
    q = db.query(CommunitySignal)
    if universe_id:
        q = q.filter(CommunitySignal.universe_id == universe_id)
    if status:
        q = q.filter(CommunitySignal.status == status)
    if platform:
        q = q.filter(CommunitySignal.platform == platform)
    if episode_id:
        q = q.filter(CommunitySignal.episode_id == episode_id)
    if search:
        term = f"%{search}%"
        q = q.filter(or_(
            CommunitySignal.comment_text.ilike(term),
            CommunitySignal.pattern.ilike(term),
            CommunitySignal.idea_summary.ilike(term),
        ))
    q = q.order_by(CommunitySignal.priority_score.desc(), CommunitySignal.scraped_at.desc())
    items = q.offset(skip).limit(limit).all()
    return [_signal_out(s) for s in items]


def get_stats(db: Session, universe_id: int) -> dict:
    """Thống kê nhanh: số tín hiệu theo status + archetype breakdown."""
    from sqlalchemy import func
    from collections import Counter

    rows = (
        db.query(CommunitySignal.status, func.count(CommunitySignal.id))
        .filter(CommunitySignal.universe_id == universe_id)
        .group_by(CommunitySignal.status)
        .all()
    )
    counts: dict[str, int] = {}
    for status, cnt in rows:
        k = status.value if hasattr(status, 'value') else status
        counts[k] = cnt

    arch_rows = (
        db.query(CommunitySignal.archetype_signal)
        .filter(
            CommunitySignal.universe_id == universe_id,
            CommunitySignal.archetype_signal.isnot(None),
            CommunitySignal.status.in_([SignalStatus.analyzed, SignalStatus.queued]),
        )
        .all()
    )
    arch_counts = Counter(r[0] for r in arch_rows if r[0])

    return {
        "total":    sum(counts.values()),
        "raw":      counts.get("raw", 0),
        "analyzed": counts.get("analyzed", 0),
        "queued":   counts.get("queued", 0),
        "rejected": counts.get("rejected", 0),
        "archetype_breakdown": dict(arch_counts.most_common()),
        "top_archetype": arch_counts.most_common(1)[0][0] if arch_counts else None,
    }


def restore_signal(db: Session, signal_id: int) -> dict:
    """Khôi phục tín hiệu bị từ chối → analyzed."""
    sig = db.query(CommunitySignal).filter(CommunitySignal.id == signal_id).first()
    if not sig:
        raise ValueError(f"Signal {signal_id} not found")
    sig.status = SignalStatus.analyzed
    sig.approved_by = None
    sig.approved_at = None
    db.commit()
    db.refresh(sig)
    return _signal_out(sig)


def get_idea_queue(db: Session, universe_id: int) -> str:
    """
    Trả về prompt block cho Orchestrator — danh sách ý tưởng từ cộng đồng.
    Inject vào user message để Agent biết khán giả đang muốn gì và archetype nào đang resonating.
    """
    queued = db.query(CommunitySignal).filter(
        CommunitySignal.universe_id == universe_id,
        CommunitySignal.status == SignalStatus.queued,
    ).order_by(CommunitySignal.priority_score.desc()).limit(5).all()

    if not queued:
        return ""

    # Tổng hợp archetype signals đang resonating
    from collections import Counter
    arch_counts: Counter = Counter()
    for sig in queued:
        if sig.archetype_signal:
            arch_counts[sig.archetype_signal] += 1

    _ARCH_LABELS = {
        "sa_nga":             "🍎 Sa Ngã (Cancel Culture)",
        "phuc_sinh":          "⚡ Phục Sinh (Comeback)",
        "tien_tri":           "🔮 Tiên Tri (Prediction)",
        "muoi_dieu_ran":      "⚖️ Mười Điều Răn (Community Rules)",
        "cam_do":             "🐍 Cám Dỗ (Temptation Arc)",
        "cong_dong_dau_tien": "✝️ Cộng Đồng Đầu Tiên (Founding Story)",
        "ngay_tan_the":       "🌑 Ngày Tận Thế (FOMO)",
    }

    lines = [
        "TÍN HIỆU CỘNG ĐỒNG (khán giả đang muốn xem — ưu tiên lồng ghép nếu phù hợp):",
    ]

    if arch_counts:
        arch_summary = " | ".join(
            f"{_ARCH_LABELS.get(k, k)} ×{v}"
            for k, v in arch_counts.most_common()
        )
        lines.append(f"  Archetype đang resonating: {arch_summary}")
        lines.append(f"  → Kịch bản tập này nên tăng cường archetype đang được phản hồi nhiều nhất.")

    lines.append("")
    for sig in queued:
        arch_tag = f" [{_ARCH_LABELS.get(sig.archetype_signal, sig.archetype_signal)}]" if sig.archetype_signal else ""
        lines.append(
            f"  • [{sig.comment_count} người, score={sig.priority_score:.1f}]{arch_tag} "
            f"{sig.pattern or sig.comment_text[:80]}"
        )
        if sig.idea_summary:
            lines.append(f"    → Ý tưởng: {sig.idea_summary}")
    return "\n".join(lines)


def mark_signal_used(db: Session, signal_id: int, episode_id: int) -> None:
    """Đánh dấu signal đã được dùng trong một tập."""
    sig = db.query(CommunitySignal).filter(CommunitySignal.id == signal_id).first()
    if sig:
        sig.used_in_episode = episode_id
        db.commit()


def _signal_out(s: CommunitySignal) -> dict:
    return {
        "id":               s.id,
        "universe_id":      s.universe_id,
        "episode_id":       s.episode_id,
        "platform":         s.platform.value if hasattr(s.platform, 'value') else s.platform,
        "comment_text":     s.comment_text,
        "author_handle":    s.author_handle,
        "comment_count":    s.comment_count,
        "likes_on_comment": s.likes_on_comment,
        "pattern":          s.pattern,
        "sentiment":        s.sentiment,
        "idea_summary":     s.idea_summary,
        "topic_tags":       s.topic_tags or [],
        "archetype_signal": s.archetype_signal,
        "priority_score":   s.priority_score,
        "status":           s.status.value if hasattr(s.status, 'value') else s.status,
        "approved_at":      s.approved_at.isoformat() if s.approved_at else None,
        "scraped_at":       s.scraped_at.isoformat() if s.scraped_at else None,
    }
