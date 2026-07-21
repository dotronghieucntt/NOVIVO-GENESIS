"""
NOVIVO GENESIS Universe Memory Service
================================
Dedicated ChromaDB collection ("novivo_genesis_universe_memory") implementing the
3-tier memory architecture for the Orchestrator Agent:

  🔥 Hot   — Working memory: current episode context (in-prompt, not stored here)
  🌡️ Warm  — Episodic memory: per-episode lore summaries, indexed by universe+episode
  ❄️ Cold  — Semantic memory: ViralRules, StyleBank entries, Training extracts

Metadata schema stored per document:
  {
    "doc_type":    "rule" | "lore" | "style" | "training" | "metric_summary",
    "universe_id": int or "global",
    "universe_slug": str,
    "episode_id":  int (lore only),
    "episode_num": int (lore only),
    "category":    str  (rule category, style category, …),
    "is_mandatory": bool (rules only),
    "active":      bool,
  }

Metadata filtering example:
  collection.query(
      query_texts=["hook 3 giây"],
      where={"$and": [{"universe_id": {"$in": [42, "global"]}}, {"active": True}]},
      n_results=5
  )
"""

import logging
import re
import json
from typing import Optional
from sqlalchemy.orm import Session
import chromadb
from chromadb.api.models.Collection import Collection
from config import settings
from services.chroma_ef import get_embedding_function
from services.chroma_compat import get_collection_with_legacy_fallback

logger = logging.getLogger(__name__)

_MEMORY_COLLECTION_NAME = "novivo_genesis_universe_memory"
_MEMORY_LEGACY_COLLECTION_NAME = "novivo" + "_universe_memory"
_client: Optional[chromadb.ClientAPI] = None
_collection: Optional[Collection] = None
_available: Optional[bool] = None  # None = not yet tested


def _get_collection() -> Optional[Collection]:
    global _client, _collection, _available
    if _available is False:
        return None
    if _collection is not None:
        return _collection
    try:
        _client = chromadb.PersistentClient(path=settings.CHROMA_PERSIST_DIR)
        _collection = get_collection_with_legacy_fallback(_client,
            name=_MEMORY_COLLECTION_NAME,
            legacy_name=_MEMORY_LEGACY_COLLECTION_NAME,
            embedding_function=get_embedding_function(),
            metadata={"hnsw:space": "cosine"},
        )
        _available = True
        logger.info("[Memory] ChromaDB collection '%s' ready", _MEMORY_COLLECTION_NAME)
        return _collection
    except Exception as e:
        logger.warning("[Memory] ChromaDB unavailable: %s — memory layer disabled", e)
        _available = False
        return None


def _safe_meta(d: dict) -> dict:
    """ChromaDB metadata values must be str/int/float/bool. Coerce anything else."""
    out = {}
    for k, v in d.items():
        if isinstance(v, (str, int, float, bool)):
            out[k] = v
        elif v is None:
            out[k] = ""
        else:
            out[k] = str(v)
    return out


# ──────────────────────────────────────────────
# INDEXING — write to memory
# ──────────────────────────────────────────────

def index_viral_rule(rule) -> None:
    """Index a ViralRule into the Cold memory layer."""
    col = _get_collection()
    if col is None:
        return
    doc_id = f"rule_{rule.id}"
    text = f"[LUẬT VIRAL — {rule.category.value.upper()}] {rule.title}\n{rule.description}"
    if rule.constraint:
        text += f"\nRàng buộc: {json.dumps(rule.constraint, ensure_ascii=False)}"
    meta = _safe_meta({
        "doc_type":     "rule",
        "universe_id":  "global",
        "universe_slug": "global",
        "category":     rule.category.value,
        "is_mandatory": bool((rule.priority or 0) >= 8),   # priority>=8 ≈ mandatory
        "active":       bool(rule.is_active),
        "priority":     int(rule.priority or 5),
        "title":        rule.title,
    })
    try:
        col.upsert(ids=[doc_id], documents=[text], metadatas=[meta])
    except Exception as e:
        logger.warning("[Memory] Failed to index rule %s: %s", rule.id, e)


def index_all_viral_rules(db: Session) -> int:
    """Bulk re-index all active ViralRules. Returns count indexed."""
    from models.universe import ViralRule
    rules = db.query(ViralRule).all()
    for r in rules:
        index_viral_rule(r)
    return len(rules)


def index_episode_lore(episode, universe_slug: str) -> None:
    """Index an Episode's narrative into the Warm (episodic) memory layer."""
    col = _get_collection()
    if col is None or not episode.narrative:
        return
    doc_id = f"lore_ep_{episode.id}"
    text = (
        f"[LORE — Tập {episode.episode_number}] {episode.title or ''}\n"
        f"Hook: {episode.hook_text or ''}\n"
        f"Diễn biến: {episode.narrative}\n"
        f"Cliffhanger: {(episode.script_json or {}).get('cliffhanger', '')}"
    )
    meta = _safe_meta({
        "doc_type":      "lore",
        "universe_id":   int(episode.universe_id),
        "universe_slug": universe_slug,
        "episode_id":    int(episode.id),
        "episode_num":   int(episode.episode_number),
        "active":        True,
        "title":         episode.title or "",
    })
    try:
        col.upsert(ids=[doc_id], documents=[text], metadatas=[meta])
    except Exception as e:
        logger.warning("[Memory] Failed to index episode lore %s: %s", episode.id, e)


def index_style_entry(entry, universe_slug: str) -> None:
    """Index a StyleEntry into Cold memory."""
    col = _get_collection()
    if col is None:
        return
    doc_id = f"style_{entry.id}"
    text = f"[STYLE — {entry.category.value.upper()}] {entry.key}: {entry.value}"
    meta = _safe_meta({
        "doc_type":      "style",
        "universe_id":   int(entry.universe_id) if entry.universe_id else "global",
        "universe_slug": universe_slug or "global",
        "category":      entry.category.value,
        "is_global":     bool(entry.is_global),
        "active":        True,
        "title":         entry.key,
    })
    try:
        col.upsert(ids=[doc_id], documents=[text], metadatas=[meta])
    except Exception as e:
        logger.warning("[Memory] Failed to index style entry %s: %s", entry.id, e)


def index_training_extraction(session, universe_slug: str) -> None:
    """
    Index a confirmed training session's extracted data into Cold memory.
    Writes one doc per rule + one doc per style + one summary doc.
    """
    col = _get_collection()
    if col is None or not session.extracted_json:
        return
    data = session.extracted_json
    uid = int(session.universe_id) if session.universe_id else "global"

    # Index rules extracted from training
    for i, r in enumerate(data.get("viral_rules") or []):
        doc_id = f"training_{session.id}_rule_{i}"
        text = f"[TRAINING RULE — {r.get('category','?').upper()}] {r.get('title','')}: {r.get('description','')}"
        meta = _safe_meta({
            "doc_type":      "training",
            "universe_id":   uid,
            "universe_slug": universe_slug or "global",
            "category":      r.get("category", "structure"),
            "active":        True,
            "title":         r.get("title", ""),
        })
        try:
            col.upsert(ids=[doc_id], documents=[text], metadatas=[meta])
        except Exception as e:
            logger.warning("[Memory] training rule index error: %s", e)

    # Index styles from training
    for i, s in enumerate(data.get("styles") or []):
        doc_id = f"training_{session.id}_style_{i}"
        text = f"[TRAINING STYLE — {s.get('category','?').upper()}] {s.get('key','')}: {s.get('value','')}"
        meta = _safe_meta({
            "doc_type":      "training",
            "universe_id":   uid,
            "universe_slug": universe_slug or "global",
            "category":      s.get("category", "visual"),
            "active":        True,
            "title":         s.get("key", ""),
        })
        try:
            col.upsert(ids=[doc_id], documents=[text], metadatas=[meta])
        except Exception as e:
            logger.warning("[Memory] training style index error: %s", e)

    # Summary doc
    if session.extraction_summary:
        doc_id = f"training_{session.id}_summary"
        meta = _safe_meta({
            "doc_type":      "training",
            "universe_id":   uid,
            "universe_slug": universe_slug or "global",
            "category":      "summary",
            "active":        True,
            "title":         session.title or f"Training #{session.id}",
        })
        try:
            col.upsert(ids=[doc_id], documents=[session.extraction_summary], metadatas=[meta])
        except Exception as e:
            logger.warning("[Memory] training summary index error: %s", e)


def index_metric_summary(episode, platform_summary: str, universe_slug: str) -> None:
    """Index a performance metrics summary for an episode."""
    col = _get_collection()
    if col is None:
        return
    doc_id = f"metric_{episode.id}"
    text = (
        f"[METRICS — Tập {episode.episode_number}] {episode.title or ''}\n"
        f"{platform_summary}"
    )
    meta = _safe_meta({
        "doc_type":      "metric_summary",
        "universe_id":   int(episode.universe_id),
        "universe_slug": universe_slug,
        "episode_id":    int(episode.id),
        "episode_num":   int(episode.episode_number),
        "active":        True,
        "title":         f"Metrics Tập {episode.episode_number}",
    })
    try:
        col.upsert(ids=[doc_id], documents=[text], metadatas=[meta])
    except Exception as e:
        logger.warning("[Memory] Failed to index metrics for episode %s: %s", episode.id, e)


def delete_from_memory(doc_id: str) -> None:
    col = _get_collection()
    if col is None:
        return
    try:
        col.delete(ids=[doc_id])
    except Exception:
        pass


# ──────────────────────────────────────────────
# RETRIEVAL — read from memory
# ──────────────────────────────────────────────

def _build_where(universe_id: Optional[int], doc_types: list[str]) -> dict:
    """Build ChromaDB where-filter with universe scope + doc_type filter."""
    clauses = []

    # Universe filter: match exact universe OR global
    if universe_id is not None:
        clauses.append({
            "$or": [
                {"universe_id": str(universe_id)},
                {"universe_id": int(universe_id)},
                {"universe_id": "global"},
            ]
        })

    # Doc type filter
    if doc_types and len(doc_types) == 1:
        clauses.append({"doc_type": doc_types[0]})
    elif doc_types:
        clauses.append({"doc_type": {"$in": doc_types}})

    clauses.append({"active": True})

    if len(clauses) == 1:
        return clauses[0]
    return {"$and": clauses}


def query_memory(
    query_text: str,
    universe_id: Optional[int] = None,
    doc_types: Optional[list[str]] = None,
    n_results: int = 5,
) -> list[dict]:
    """
    Retrieve relevant memory chunks via semantic search + metadata filtering.

    Args:
        query_text:  Natural language query
        universe_id: Filter to this universe (+ global docs)
        doc_types:   e.g. ["rule", "lore", "style", "training", "metric_summary"]
        n_results:   Max chunks to return

    Returns:
        List of {"content": str, "metadata": dict, "distance": float}
    """
    col = _get_collection()
    if col is None:
        return _keyword_fallback(query_text, universe_id, doc_types, n_results)

    try:
        count = col.count()
        if count == 0:
            return []

        where = _build_where(universe_id, doc_types or [])

        results = col.query(
            query_texts=[query_text],
            where=where,
            n_results=min(n_results, count),
        )
        docs = results.get("documents", [[]])[0]
        metas = results.get("metadatas", [[]])[0]
        dists = results.get("distances", [[]])[0]

        return [
            {"content": doc, "metadata": metas[i], "distance": dists[i]}
            for i, doc in enumerate(docs)
        ]
    except Exception as e:
        logger.warning("[Memory] query failed (%s), using fallback", e)
        return _keyword_fallback(query_text, universe_id, doc_types, n_results)


def _keyword_fallback(
    query_text: str,
    universe_id: Optional[int],
    doc_types: Optional[list[str]],
    n_results: int,
) -> list[dict]:
    """
    Simple keyword fallback when ChromaDB is unavailable.
    Queries SQL tables directly: ViralRule, StyleEntry, Episode (narrative).
    """
    results = []
    keywords = set(re.findall(r"\w+", query_text.lower()))

    try:
        from database import SessionLocal
        db = SessionLocal()
        try:
            # Rules
            if not doc_types or "rule" in doc_types:
                from models.universe import ViralRule
                for r in db.query(ViralRule).filter(ViralRule.is_active == True).all():  # noqa: E712
                    text = f"[LUẬT VIRAL — {r.category.value.upper()}] {r.title}\n{r.description}"
                    score = sum(1 for kw in keywords if kw in text.lower())
                    if score:
                        results.append({"content": text, "metadata": {"doc_type": "rule", "title": r.title}, "distance": 1.0 / (score + 1), "_score": score})

            # Styles
            if not doc_types or "style" in doc_types:
                from models.training import StyleEntry
                q = db.query(StyleEntry)
                if universe_id:
                    q = q.filter((StyleEntry.universe_id == universe_id) | (StyleEntry.is_global == True))  # noqa: E712
                for s in q.all():
                    text = f"[STYLE — {s.category.value.upper()}] {s.key}: {s.value}"
                    score = sum(1 for kw in keywords if kw in text.lower())
                    if score:
                        results.append({"content": text, "metadata": {"doc_type": "style", "title": s.key}, "distance": 1.0 / (score + 1), "_score": score})

            # Episode lore
            if not doc_types or "lore" in doc_types:
                from models.universe import Episode
                q = db.query(Episode).filter(Episode.narrative != None)  # noqa: E711
                if universe_id:
                    q = q.filter(Episode.universe_id == universe_id)
                q = q.order_by(Episode.episode_number.desc()).limit(20)
                for ep in q.all():
                    text = f"[LORE — Tập {ep.episode_number}] {ep.title or ''}\n{ep.narrative}"
                    score = sum(1 for kw in keywords if kw in text.lower())
                    if score:
                        results.append({"content": text, "metadata": {"doc_type": "lore", "title": f"Tập {ep.episode_number}"}, "distance": 1.0 / (score + 1), "_score": score})

        finally:
            db.close()
    except Exception as e:
        logger.warning("[Memory] keyword fallback failed: %s", e)

    results.sort(key=lambda x: x.get("_score", 0), reverse=True)
    return results[:n_results]


# ──────────────────────────────────────────────
# HIERARCHICAL LORE SUMMARIZATION
# ──────────────────────────────────────────────

async def build_lore_summary_block(
    db: Session,
    universe_id: int,
    current_ep_num: int,
    chunk_size: int = 10,
) -> str:
    """
    Build a hierarchical lore summary for the orchestrator prompt.

    Episodes are grouped in chunks of `chunk_size`. Chunks before the last one
    are summarized using Gemini (and the summary cached in the memory collection).
    The last chunk (most recent episodes) is returned as full detail.

    Returns a ready-to-embed text block.
    """
    from models.universe import Episode
    from services.gemini_service import generate_text

    episodes = (
        db.query(Episode)
        .filter(Episode.universe_id == universe_id, Episode.narrative != None)  # noqa: E711
        .order_by(Episode.episode_number.asc())
        .all()
    )

    if not episodes:
        return ""

    # Split into chunks
    chunks: list[list] = []
    for i in range(0, len(episodes), chunk_size):
        chunks.append(episodes[i: i + chunk_size])

    lines = ["=== LỊCH SỬ VŨ TRỤ (phân tầng) ==="]

    for chunk_idx, chunk in enumerate(chunks):
        is_last = chunk_idx == len(chunks) - 1
        ep_range = f"Tập {chunk[0].episode_number}–{chunk[-1].episode_number}"

        if is_last:
            # Full detail for recent episodes
            lines.append(f"\n[CHI TIẾT — {ep_range}]")
            for ep in chunk:
                lines.append(
                    f"  Tập {ep.episode_number}: {ep.title or ''} | "
                    f"Hook: {ep.hook_text or ''} | "
                    f"Lore: {ep.narrative or ''}"
                )
        else:
            # Try to get cached summary from ChromaDB
            summary_id = f"lore_summary_u{universe_id}_chunk{chunk_idx}"
            col = _get_collection()
            cached = None
            if col:
                try:
                    res = col.get(ids=[summary_id])
                    if res and res.get("documents"):
                        cached = res["documents"][0]
                except Exception:
                    pass

            if not cached:
                # Generate summary via Gemini
                ep_texts = "\n".join(
                    f"Tập {ep.episode_number}: {ep.narrative or ''}"
                    for ep in chunk
                )
                prompt = (
                    f"Tóm tắt ngắn gọn lịch sử {ep_range} của vũ trụ nội dung "
                    f"(tối đa 200 từ, giữ lại các sự kiện quan trọng, nhân vật thay đổi, cliffhanger):\n\n"
                    f"{ep_texts}"
                )
                try:
                    cached = await generate_text(prompt, temperature=0.3)
                except Exception as e:
                    cached = f"[Lỗi tóm tắt: {e}]"

                # Cache in ChromaDB
                if col and cached and "[Lỗi" not in cached:
                    try:
                        from models.universe import Universe
                        uni = db.query(Universe).filter(Universe.id == universe_id).first()
                        slug = uni.slug if uni else str(universe_id)
                        col.upsert(
                            ids=[summary_id],
                            documents=[cached],
                            metadatas=[_safe_meta({
                                "doc_type":      "lore_summary",
                                "universe_id":   universe_id,
                                "universe_slug": slug,
                                "chunk_idx":     chunk_idx,
                                "ep_range":      ep_range,
                                "active":        True,
                                "title":         f"Lore Summary {ep_range}",
                            })],
                        )
                    except Exception:
                        pass

            lines.append(f"\n[TÓM TẮT — {ep_range}]")
            lines.append(f"  {cached}")

    lines.append("\n=====================================")
    return "\n".join(lines)


# ──────────────────────────────────────────────
# CONTEXT ASSEMBLY — used by Orchestrator
# ──────────────────────────────────────────────

async def build_agent_context(
    db: Session,
    universe_id: int,
    episode_topic_hint: str = "",
    n_rules: int = 0,
    n_lore: int = 4,
    n_styles: int = 4,
    n_training: int = 3,
    n_metrics: int = 2,
    n_noi_bo: int = 2,  # items per KHO NỘI BỘ ngăn (location/artifact/mystery)
) -> str:
    """
    Assembles the LIBRARY portion of the Orchestrator user message (RAG top-K).

    NOTE: n_rules defaults to 0 — ViralRules are MANDATORY HARD CONSTRAINTS and
    must be injected into the System Prompt in full (via _build_rules_block in
    orchestrator_service). They should NOT appear here (user message) because
    RAG top-K would silently drop rules that aren't semantically similar to the
    current topic, causing silent constraint violations.

    Set n_rules > 0 only for debug/inspection purposes.
    """
    query = episode_topic_hint or "kịch bản tập phim viral"

    sections = []

    # Rules — only queried when explicitly requested (debug mode)
    if n_rules > 0:
        rules = query_memory(query, universe_id=None, doc_types=["rule"], n_results=n_rules)
        if rules:
            sections.append("=== BỘ LUẬT MÁU (RAG debug — một phần) ===")
            for r in rules:
                sections.append(r["content"])

    lore    = query_memory(query, universe_id=universe_id, doc_types=["lore"],              n_results=n_lore)
    styles  = query_memory(query, universe_id=universe_id, doc_types=["style", "training"],  n_results=n_styles + n_training)
    metrics = query_memory(query, universe_id=universe_id, doc_types=["metric_summary"],     n_results=n_metrics)

    if lore:
        sections.append("=== KÝ ỨC TẬP GẦN ĐÂY (Episodic Memory) ===")
        for item in lore:
            sections.append(item["content"])

    if styles:
        sections.append("\n=== STYLE & TRAINING NOTES ===")
        for item in styles:
            sections.append(item["content"])

    if metrics:
        sections.append("\n=== FEEDBACK GẦN NHẤT ===")
        for item in metrics:
            sections.append(item["content"])

    # KHO NỘI BỘ — 7 ngăn lore entries (location, artifact, mystery, chronicle, character, law)
    if n_noi_bo > 0:
        _noi_bo_types = [
            "ban_do_the_gioi", "kho_vat_pham", "bi_an_chua_giai",
            "ho_so_nhan_vat", "luat_le_cam_ky", "bien_nien_su",
        ]
        _noi_bo_labels = {
            "ban_do_the_gioi": "🗺️ ĐỊA ĐIỂM",
            "kho_vat_pham":    "⚗️ VẬT PHẨM",
            "bi_an_chua_giai": "❓ BÍ ẨN",
            "ho_so_nhan_vat":  "👤 NHÂN VẬT",
            "luat_le_cam_ky":  "⚖️ LUẬT LỆ",
            "bien_nien_su":    "📖 SỰ KIỆN",
        }
        noi_bo_lines = []
        for dt in _noi_bo_types:
            items = query_memory(query, universe_id=universe_id, doc_types=[dt], n_results=n_noi_bo)
            if items:
                label = _noi_bo_labels.get(dt, dt)
                for it in items:
                    snippet = it["content"][:250].replace("\n", " ")
                    noi_bo_lines.append(f"  [{label}] {snippet}")
        if noi_bo_lines:
            sections.append("\n=== KHO NỘI BỘ — Lore Entities ===")
            sections.extend(noi_bo_lines)

    return "\n".join(sections)


# ──────────────────────────────────────────────
# ADMIN HELPERS
# ──────────────────────────────────────────────

def get_memory_stats() -> dict:
    """Return stats about what's indexed in the memory collection."""
    col = _get_collection()
    if col is None:
        return {"available": False, "total": 0}
    try:
        total = col.count()
        # Try to break down by doc_type
        breakdown = {}
        for dt in [
            "rule", "lore", "style", "training", "metric_summary", "lore_summary",
            "bien_nien_su", "ho_so_nhan_vat", "ban_do_the_gioi",
            "kho_vat_pham", "luat_le_cam_ky", "bi_an_chua_giai", "ky_uc_cong_dong",
        ]:
            try:
                r = col.get(where={"doc_type": dt})
                breakdown[dt] = len(r.get("ids") or [])
            except Exception:
                breakdown[dt] = "?"
        return {"available": True, "total": total, "breakdown": breakdown}
    except Exception as e:
        return {"available": True, "total": -1, "error": str(e)}


def reindex_universe(db: Session, universe_id: int) -> dict:
    """Full re-index of all memory for a given universe."""
    from models.universe import Universe, Episode, ViralRule
    from models.training import StyleEntry, TrainingSession, TrainingSessionStatus

    uni = db.query(Universe).filter(Universe.id == universe_id).first()
    if not uni:
        return {"error": "Universe not found"}

    slug = uni.slug or str(universe_id)
    counts = {"rules": 0, "lore": 0, "styles": 0, "training": 0}

    # Rules (global)
    for r in db.query(ViralRule).filter(ViralRule.is_active == True).all():  # noqa: E712
        index_viral_rule(r)
        counts["rules"] += 1

    # Episode lore
    for ep in db.query(Episode).filter(Episode.universe_id == universe_id, Episode.narrative != None).all():  # noqa: E711
        index_episode_lore(ep, slug)
        counts["lore"] += 1

    # Style entries
    for s in db.query(StyleEntry).filter(
        (StyleEntry.universe_id == universe_id) | (StyleEntry.is_global == True)  # noqa: E712
    ).all():
        u_slug = slug if not s.is_global else "global"
        index_style_entry(s, u_slug)
        counts["styles"] += 1

    # Training sessions
    for sess in db.query(TrainingSession).filter(
        TrainingSession.universe_id == universe_id,
        TrainingSession.status == TrainingSessionStatus.confirmed,
    ).all():
        index_training_extraction(sess, slug)
        counts["training"] += 1

    return counts


async def reindex_all(db: Session) -> dict:
    """Full re-index across all universes."""
    from models.universe import Universe
    total = {"rules": 0, "lore": 0, "styles": 0, "training": 0}

    # Global rules first
    total["rules"] = index_all_viral_rules(db)

    from models.universe import Universe
    universes = db.query(Universe).all()
    for uni in universes:
        counts = reindex_universe(db, uni.id)
        for k in ("lore", "styles", "training"):
            total[k] = total.get(k, 0) + counts.get(k, 0)

    return total
