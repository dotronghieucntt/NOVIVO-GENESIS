"""
NOVIVO GENESIS Universe Engine — Viral Formula Service (Công Nghệ Lõi — Module 5)

The 5th prompt layer. Complete 5-layer architecture:

  System Prompt  = QUY TẮC          (rules — all, never filtered)
  User Message:
    [Layer 1]    = DÒNG THỜI GIAN   (arc state — where are we in the story)
    [Layer 2]    = XÃ HỘI VẠN VẬT  (society — social OS)
    [Layer 3]    = THƯ VIỆN         (RAG library — lore/style/metrics top-K)
    [Layer 4]    = NHÂN VẬT + HOT MEMORY + YÊU CẦU
    [Layer 5]    = CÔNG NGHỆ LÕI   (viral formulas — top-K, filtered)  ← HERE

Unlike layers 1-4, this layer IS filtered by RAG — but with hard business filters applied
BEFORE semantic search:
  1. Only active formulas
  2. Exclude saturated (DA_BAO_HOA)
  3. Match content_type affinity
  4. Match arc_stage affinity (if specified)
  5. Exclude recently used (cooldown period)

Self-evolution via saturation detection:
  - Performance tracked per use (views, watch_rate)
  - If avg drops >40% over 3 consecutive uses → auto-tag as "warning"
  - If avg drops >40% over 5 consecutive uses → auto-tag as "saturated"
  - Saturated formulas are hidden from Orchestrator until manually re-enabled

Chatbot input interface:
  Founder describes a video they observed → AI parses into formula JSON → Founder approves
"""

import logging
import json
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy.orm import Session

from models.universe import (
    Universe, Episode, ViralFormula, FormulaType, FormulaSaturation,
)
from config import settings
from services.chroma_ef import get_embedding_function
from services.chroma_compat import get_collection_with_legacy_fallback
from services.chroma_ef import get_embedding_function

logger = logging.getLogger(__name__)

# ── ChromaDB collection for formula semantic search ────────────────────────────
_FORMULA_COLLECTION_NAME = "novivo_genesis_formula_library"
_FORMULA_LEGACY_COLLECTION_NAME = "novivo" + "_formula_library"
_formula_client = None
_formula_collection = None
_formula_available: Optional[bool] = None


def _get_formula_collection():
    global _formula_client, _formula_collection, _formula_available
    if _formula_available is False:
        return None
    if _formula_collection is not None:
        return _formula_collection
    try:
        import chromadb
        _formula_client = chromadb.PersistentClient(path=settings.CHROMA_PERSIST_DIR)
        _formula_collection = _formulaget_collection_with_legacy_fallback(_client,
            name=_FORMULA_COLLECTION_NAME,
            legacy_name=_FORMULA_LEGACY_COLLECTION_NAME,
            embedding_function=get_embedding_function(),
            metadata={"hnsw:space": "cosine"},
        )
        _formula_available = True
        logger.info("[Formula] ChromaDB collection '%s' ready", _FORMULA_COLLECTION_NAME)
        return _formula_collection
    except Exception as e:
        logger.warning("[Formula] ChromaDB unavailable: %s — formula layer disabled", e)
        _formula_available = False
        return None


def _safe_meta(d: dict) -> dict:
    """ChromaDB metadata values must be str/int/float/bool."""
    out = {}
    for k, v in d.items():
        if isinstance(v, (str, int, float, bool)):
            out[k] = v
        elif v is None:
            out[k] = ""
        else:
            out[k] = str(v)
    return out


def _formula_doc_text(f: ViralFormula) -> str:
    """Build semantic search document text from formula fields."""
    parts = [
        f"Tên: {f.name}",
        f"Loại: {f.formula_type.value}",
        f"Cơ chế: {f.psychology_mechanism}",
    ]
    if f.hook_structure:
        parts.append(f"Hook: {f.hook_structure}")
    if f.body_structure:
        parts.append(f"Thân: {f.body_structure}")
    if f.climax_structure:
        parts.append(f"Đỉnh điểm: {f.climax_structure}")
    if f.tail_structure:
        parts.append(f"Đuôi: {f.tail_structure}")
    if f.best_for:
        parts.append(f"Hiệu quả với: {', '.join(f.best_for)}")
    if f.not_for:
        parts.append(f"Không dùng cho: {', '.join(f.not_for)}")
    return " | ".join(parts)


# ──────────────────────────────────────────────
# INDEX / SYNC
# ──────────────────────────────────────────────

def index_formula(f: ViralFormula) -> None:
    """Add or update a formula in ChromaDB for semantic search."""
    col = _get_formula_collection()
    if col is None:
        return
    try:
        doc_text = _formula_doc_text(f)
        meta = _safe_meta({
            "formula_id":   f.id,
            "formula_type": f.formula_type.value,
            "saturation":   f.saturation.value,
            "is_active":    f.is_active,
            "best_for":     json.dumps(f.best_for or []),
            "arc_stages":   json.dumps(f.arc_stages or []),
            "universe_id":  f.universe_id if f.universe_id is not None else "global",
        })
        col.upsert(
            ids=[f"formula_{f.id}"],
            documents=[doc_text],
            metadatas=[meta],
        )
    except Exception as e:
        logger.warning("[Formula] Index error formula %s: %s", f.id, e)


def reindex_all_formulas(db: Session) -> int:
    """Rebuild ChromaDB index for all active formulas."""
    formulas = db.query(ViralFormula).filter(ViralFormula.is_active == True).all()
    for f in formulas:
        index_formula(f)
    logger.info("[Formula] Reindexed %d formulas", len(formulas))
    return len(formulas)


# ──────────────────────────────────────────────
# CRUD
# ──────────────────────────────────────────────

def create_formula(db: Session, data: dict) -> ViralFormula:
    """Create a new ViralFormula and index it."""
    f = ViralFormula(**{k: v for k, v in data.items() if hasattr(ViralFormula, k)})
    f.episodes_used = []
    f.use_count = 0
    f.saturation = FormulaSaturation.fresh
    f.is_active = True
    db.add(f)
    db.commit()
    db.refresh(f)
    index_formula(f)
    logger.info("[Formula] Created formula '%s' (id=%d)", f.name, f.id)
    try:
        from services.observability_service import log_change
        from models.universe import ChangeType
        log_change(db, module="formula", change_type=ChangeType.added,
                   entity_type="ViralFormula", entity_id=f.id,
                   entity_title=f.title or f.name, reason="Thêm mới", author="system")
    except Exception:
        pass
    return f


def update_formula(db: Session, formula_id: int, data: dict) -> Optional[ViralFormula]:
    """Partial update a formula. Re-indexes in ChromaDB."""
    f = db.query(ViralFormula).filter(ViralFormula.id == formula_id).first()
    if not f:
        return None
    old_vals = {k: getattr(f, k, None) for k in data if k not in ("id", "created_at")}
    for k, v in data.items():
        if hasattr(f, k) and k not in ("id", "created_at"):
            setattr(f, k, v)
    f.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(f)
    index_formula(f)
    try:
        from services.observability_service import log_change
        from models.universe import ChangeType
        log_change(db, module="formula", change_type=ChangeType.updated,
                   entity_type="ViralFormula", entity_id=f.id,
                   entity_title=f.title or f.name,
                   old_value=old_vals, new_value=data, reason="Cập nhật", author="system")
    except Exception:
        pass
    return f


def delete_formula(db: Session, formula_id: int) -> bool:
    """Soft-delete a formula (is_active=False) and remove from ChromaDB."""
    f = db.query(ViralFormula).filter(ViralFormula.id == formula_id).first()
    if not f:
        return False
    title = f.title or f.name
    f.is_active = False
    f.updated_at = datetime.now(timezone.utc)
    db.commit()
    # Remove from ChromaDB
    col = _get_formula_collection()
    if col:
        try:
            col.delete(ids=[f"formula_{formula_id}"])
        except Exception:
            pass
    try:
        from services.observability_service import log_change
        from models.universe import ChangeType
        log_change(db, module="formula", change_type=ChangeType.removed,
                   entity_type="ViralFormula", entity_id=formula_id,
                   entity_title=title, reason="Xóa", author="system")
    except Exception:
        pass
    return True


# ──────────────────────────────────────────────
# PERFORMANCE TRACKING + SATURATION DETECTION
# ──────────────────────────────────────────────

def record_formula_use(
    db: Session,
    formula_id: int,
    episode_id: int,
    universe_slug: str,
) -> None:
    """Log that a formula was used in an episode (called by Orchestrator post-generation)."""
    f = db.query(ViralFormula).filter(ViralFormula.id == formula_id).first()
    if not f:
        return
    used = list(f.episodes_used or [])
    used.append({
        "episode_id":    episode_id,
        "universe_slug": universe_slug,
        "date":          datetime.now(timezone.utc).isoformat(),
    })
    f.episodes_used = used
    f.use_count = (f.use_count or 0) + 1
    f.updated_at = datetime.now(timezone.utc)
    db.commit()
    logger.debug("[Formula] Recorded use of formula %d in episode %d", formula_id, episode_id)


def update_formula_result(
    db: Session,
    formula_id: int,
    views: int,
    watch_rate: Optional[float] = None,
    episode_id: Optional[int] = None,
) -> ViralFormula:
    """
    Update rolling performance averages and auto-check saturation.

    Saturation rules:
      - "warning"   : last 3 uses average dropped >40% vs first 3 uses average
      - "saturated" : last 5 uses average dropped >40% vs overall peak average
    """
    f = db.query(ViralFormula).filter(ViralFormula.id == formula_id).first()
    if not f:
        raise ValueError(f"Formula {formula_id} not found")

    # Rolling average for views
    n = f.use_count or 1
    prev_avg = f.actual_avg_views or 0
    f.actual_avg_views = (prev_avg * (n - 1) + views) / n

    if watch_rate is not None:
        prev_watch = f.actual_watch_rate or 0
        f.actual_watch_rate = (prev_watch * (n - 1) + watch_rate) / n

    # Store per-use results in episodes_used (enrich last entry)
    if f.episodes_used:
        last_entry = dict(f.episodes_used[-1])
        last_entry["views"] = views
        last_entry["watch_rate"] = watch_rate
        f.episodes_used = list(f.episodes_used[:-1]) + [last_entry]

    # Auto saturation detection
    _check_saturation(f)

    f.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(f)
    index_formula(f)  # Re-index with updated saturation
    return f


def _check_saturation(f: ViralFormula) -> None:
    """In-place saturation check — mutates f.saturation and f.saturation_detail."""
    entries = [e for e in (f.episodes_used or []) if "views" in e]
    if len(entries) < 3 or f.saturation == FormulaSaturation.saturated:
        return

    view_series = [e["views"] for e in entries]

    # Peak is the rolling avg at use_count/2 point or max of first half
    mid = max(1, len(view_series) // 2)
    peak_avg = sum(view_series[:mid]) / mid
    if peak_avg == 0:
        return

    # Recent 3 runs
    recent3 = sum(view_series[-3:]) / 3
    drop3 = (peak_avg - recent3) / peak_avg

    if len(view_series) >= 5:
        recent5 = sum(view_series[-5:]) / 5
        drop5 = (peak_avg - recent5) / peak_avg
        if drop5 > 0.40:
            f.saturation = FormulaSaturation.saturated
            f.saturation_detail = (
                f"Đã bão hòa: 5 lần gần nhất avg {recent5/1e6:.2f}M "
                f"vs peak {peak_avg/1e6:.2f}M (giảm {drop5*100:.0f}%)"
            )
            logger.info("[Formula] Formula %d marked SATURATED", f.id)
            return

    if drop3 > 0.40:
        f.saturation = FormulaSaturation.warning
        f.saturation_detail = (
            f"Cảnh báo: 3 lần gần nhất avg {recent3/1e6:.2f}M "
            f"vs peak {peak_avg/1e6:.2f}M (giảm {drop3*100:.0f}%)"
        )
        logger.info("[Formula] Formula %d marked WARNING", f.id)
    else:
        # Recovering
        if f.saturation == FormulaSaturation.warning:
            f.saturation = FormulaSaturation.fresh
            f.saturation_detail = None


# ──────────────────────────────────────────────
# QUERY — for Orchestrator injection
# ──────────────────────────────────────────────

def query_formulas(
    db: Session,
    universe_id: Optional[int],
    hint: str = "",
    content_types: Optional[list] = None,
    arc_stage: Optional[str] = None,
    exclude_recently_used_eps: int = 5,   # skip if used in last N episodes of this universe
    top_k: int = 2,
) -> list[ViralFormula]:
    """
    Query top-K formulas relevant to the current episode context.

    Filtering logic:
      1. Must be active
      2. Must NOT be saturated
      3. If content_types provided → only formulas that list at least one matching type
      4. If arc_stage provided → only formulas that support this stage (or are stage-agnostic)
      5. Exclude formulas used in the last `exclude_recently_used_eps` episodes
      6. Semantic re-rank via ChromaDB if hint provided, else return by use_count ASC

    Returns SQL model objects (not dicts) so caller can do formula_to_dict() if needed.
    """
    # Step 1: pull candidates from SQL (active, not saturated)
    q = db.query(ViralFormula).filter(
        ViralFormula.is_active == True,
        ViralFormula.saturation != FormulaSaturation.saturated,
    )
    # Filter by universe scope (global + universe-specific)
    if universe_id is not None:
        q = q.filter(
            (ViralFormula.universe_id == universe_id) | (ViralFormula.universe_id == None)
        )
    candidates: list[ViralFormula] = q.all()

    # Step 2: filter by content_type affinity
    if content_types:
        content_types_lower = [c.lower() for c in content_types]
        candidates = [
            f for f in candidates
            if not f.best_for  # no restriction = applicable everywhere
            or any(ct in content_types_lower for ct in [x.lower() for x in (f.best_for or [])])
        ]

    # Step 3: filter by arc_stage affinity
    if arc_stage:
        candidates = [
            f for f in candidates
            if not f.arc_stages  # [] = all stages
            or arc_stage in (f.arc_stages or [])
        ]

    # Step 4: exclude recently used
    if exclude_recently_used_eps > 0 and universe_id is not None:
        # Get the last N episode IDs for this universe
        recent_eps = (
            db.query(Episode.id)
            .filter(Episode.universe_id == universe_id)
            .order_by(Episode.id.desc())
            .limit(exclude_recently_used_eps)
            .all()
        )
        recent_ep_ids = {row[0] for row in recent_eps}
        def was_used_recently(f: ViralFormula) -> bool:
            if not f.episodes_used:
                return False
            return any(e.get("episode_id") in recent_ep_ids for e in f.episodes_used)
        candidates = [f for f in candidates if not was_used_recently(f)]

    if not candidates:
        return []

    # Step 5: semantic re-rank via ChromaDB if hint available
    if hint and len(candidates) > top_k:
        col = _get_formula_collection()
        if col is not None:
            try:
                candidate_ids = [f"formula_{f.id}" for f in candidates]
                results = col.query(
                    query_texts=[hint],
                    where={"formula_id": {"$in": [f.id for f in candidates]}},
                    n_results=min(top_k, len(candidates)),
                    include=["metadatas"],
                )
                if results and results.get("ids") and results["ids"][0]:
                    ranked_ids = {
                        int(doc_id.replace("formula_", ""))
                        for doc_id in results["ids"][0]
                    }
                    ranked = [f for f in candidates if f.id in ranked_ids]
                    if ranked:
                        return ranked[:top_k]
            except Exception as e:
                logger.debug("[Formula] ChromaDB re-rank failed, falling back: %s", e)

    # Fallback: prefer least-used (fresher), then warning before saturated-adjacent
    candidates.sort(key=lambda f: (f.saturation.value, f.use_count or 0))
    return candidates[:top_k]


# ──────────────────────────────────────────────
# ORCHESTRATOR BLOCK BUILDER
# ──────────────────────────────────────────────

_SATURATION_LABELS = {
    FormulaSaturation.fresh:     "✅ Mới",
    FormulaSaturation.warning:   "⚠️ Cảnh báo giảm hiệu quả",
    FormulaSaturation.saturated: "🔴 Đã bão hòa",
}


def get_formula_block(
    db: Session,
    universe_id: Optional[int],
    hint: str = "",
    content_types: Optional[list] = None,
    arc_stage: Optional[str] = None,
    top_k: int = 2,
) -> str:
    """
    Returns the CÔNG NGHỆ LÕI block for injection into the Orchestrator user message.

    This IS filtered (unlike layers 1-4) — RAG + business filters select the most
    relevant formulas for today's episode. The Orchestrator uses them as structural
    WEAPONS, not hard rules.
    """
    formulas = query_formulas(
        db=db,
        universe_id=universe_id,
        hint=hint,
        content_types=content_types,
        arc_stage=arc_stage,
        top_k=top_k,
    )

    if not formulas:
        return ""

    lines = [
        "╔══════════════════════════════════════════════════════════════╗",
        "║          CÔNG NGHỆ LÕI — VŨ KHÍ VIRAL HÔM NAY              ║",
        "║  Công thức tâm lý học khán giả được chọn lọc cho tập này.  ║",
        "║  Đây là GỢI Ý CHIẾN LƯỢC — không phải luật cứng.           ║",
        "╚══════════════════════════════════════════════════════════════╝",
        "",
    ]

    for i, f in enumerate(formulas, 1):
        lines.append(f"▶ CÔNG THỨC {i}: {f.name.upper()} [{f.formula_type.value.upper()}]")
        lines.append(f"  Cơ chế tâm lý: {f.psychology_mechanism}")

        if f.hook_structure:
            lines.append(f"  Hook (0-3s): {f.hook_structure}")
        if f.body_structure:
            lines.append(f"  Thân bài: {f.body_structure}")
        if f.climax_structure:
            lines.append(f"  Đỉnh điểm: {f.climax_structure}")
        if f.tail_structure:
            lines.append(f"  Đuôi / Cliffhanger: {f.tail_structure}")

        if f.best_for:
            lines.append(f"  Hiệu quả nhất với: {', '.join(f.best_for)}")
        if f.not_for:
            lines.append(f"  Tránh dùng cho: {', '.join(f.not_for)}")

        # Show evidence if available
        if f.reference_views:
            watch_str = f" | Xem hết: {f.reference_watch_rate*100:.0f}%" if f.reference_watch_rate else ""
            lines.append(f"  Bằng chứng tham khảo: {f.reference_views/1e6:.1f}M views{watch_str}")
        if f.actual_avg_views:
            watch_str = f" | Xem hết: {f.actual_watch_rate*100:.0f}%" if f.actual_watch_rate else ""
            lines.append(
                f"  Hiệu quả thực tế ({f.use_count} lần dùng): "
                f"avg {f.actual_avg_views/1e6:.1f}M views{watch_str} "
                f"[{_SATURATION_LABELS[f.saturation]}]"
            )

        lines.append("")

    lines.append("  → Orchestrator: tích hợp ít nhất 1 trong các công thức trên vào cấu trúc tập hôm nay.")
    lines.append("══════════════════════════════════════════════════════════════════")
    return "\n".join(lines)


# ──────────────────────────────────────────────
# CHATBOT PARSE — AI-assisted formula input
# ──────────────────────────────────────────────

async def parse_formula_from_description(description: str) -> dict:
    """
    Use Gemini to parse a free-text formula description into structured JSON.
    Used by the Công Nghệ Lõi chatbot intake interface.

    Returns a dict ready to be passed to create_formula() after Founder approval.
    """
    from services.gemini_service import generate_text

    system = """\
Bạn là chuyên gia phân tích công thức viral video ngắn.
Nhiệm vụ: parse mô tả của người dùng thành JSON cấu trúc công thức viral.

JSON schema cần xuất:
{
  "name": "Tên ngắn gọn của công thức (tiếng Việt không dấu cũng OK)",
  "formula_type": "hook|retention|twist|pacing|structure|cliffhanger|emotion",
  "psychology_mechanism": "Cơ chế tâm lý học giải thích TẠI SAO nó hoạt động",
  "hook_structure": "Mô tả cách triển khai ở Hook (0-3 giây) — null nếu không áp dụng",
  "body_structure": "Mô tả phần thân — null nếu không áp dụng",
  "climax_structure": "Mô tả đỉnh điểm / reveal — null nếu không áp dụng",
  "tail_structure": "Mô tả đuôi / cliffhanger — null nếu không áp dụng",
  "best_for": ["danh_sach", "noi_dung_phu_hop"],
  "not_for": ["danh_sach", "khong_phu_hop"],
  "arc_stages": [],
  "reference_url": null,
  "reference_views": null,
  "reference_watch_rate": null
}

Chỉ xuất JSON thuần. Không markdown, không giải thích."""

    prompt = f"Mô tả công thức:\n{description}\n\nParse thành JSON:"
    raw = await generate_text(prompt, system_instruction=system, temperature=0.3)

    # Strip markdown code fences if present
    raw = raw.strip()
    if raw.startswith("```"):
        raw = raw.split("```")[1]
        if raw.startswith("json"):
            raw = raw[4:]
    raw = raw.strip().rstrip("```").strip()

    try:
        parsed = json.loads(raw)
    except json.JSONDecodeError as e:
        raise ValueError(f"AI returned invalid JSON: {e}\nRaw: {raw[:300]}")

    return parsed


# ──────────────────────────────────────────────
# STATS
# ──────────────────────────────────────────────

def get_formula_stats(db: Session) -> dict:
    total = db.query(ViralFormula).filter(ViralFormula.is_active == True).count()
    fresh = db.query(ViralFormula).filter(
        ViralFormula.is_active == True, ViralFormula.saturation == FormulaSaturation.fresh
    ).count()
    warning = db.query(ViralFormula).filter(
        ViralFormula.is_active == True, ViralFormula.saturation == FormulaSaturation.warning
    ).count()
    saturated = db.query(ViralFormula).filter(
        ViralFormula.is_active == True, ViralFormula.saturation == FormulaSaturation.saturated
    ).count()
    col = _get_formula_collection()
    chroma_count = col.count() if col else -1
    return {
        "total": total,
        "fresh": fresh,
        "warning": warning,
        "saturated": saturated,
        "chroma_indexed": chroma_count,
    }





