"""
KHO TƯ LIỆU THỰC TẾ — External Library Service

Pipeline:
  1. crawl_for_universe()    — Tavily search + crawler_service → lưu ExtCrawlJob + ExtLibraryItem(raw)
  2. process_pending_items() — Gemini Flash: tóm tắt + gắn tag + đánh giá → status=processed
  3. embed_processed_items() — ChromaDB `novivo_genesis_ext_library` → status=embedded
  4. get_ext_context_block() — Query ChromaDB → format block cho Orchestrator

ChromaDB collection: `novivo_genesis_ext_library`
Metadata schema: { universe_id, doc_type, item_id, title, tags_str }
"""

import asyncio
import json
import logging
import re
from datetime import datetime, timezone
from typing import Optional

import chromadb
from sqlalchemy.orm import Session

from config import settings
from models.ext_library import (
    ExtCrawlConfig, ExtCrawlJob, ExtCrawlJobStatus,
    ExtDocType, ExtItemStatus, ExtLibraryItem,
)
from services import gemini_service as gemini
from services.chroma_ef import get_embedding_function
from services.chroma_compat import get_collection_with_legacy_fallback
from services.chroma_ef import get_embedding_function

logger = logging.getLogger(__name__)

# ─── ChromaDB ─────────────────────────────────────────────────────────────────

_EXT_COLLECTION = "novivo_genesis_ext_library"
_EXT_LEGACY_COLLECTION = "novivo" + "_ext_library"
_client: Optional[chromadb.ClientAPI] = None
_collection = None
_chroma_ok: Optional[bool] = None


def _get_ext_collection():
    global _client, _collection, _chroma_ok
    if _chroma_ok is False:
        return None
    if _collection is not None:
        return _collection
    try:
        _client = chromadb.PersistentClient(path=settings.CHROMA_PERSIST_DIR)
        _collection = get_collection_with_legacy_fallback(_client,
            name=_EXT_COLLECTION,
            legacy_name=_EXT_LEGACY_COLLECTION,
            embedding_function=get_embedding_function(),
            metadata={"hnsw:space": "cosine"},
        )
        _chroma_ok = True
        logger.info("[ExtLibrary] ChromaDB collection '%s' ready", _EXT_COLLECTION)
        return _collection
    except Exception as exc:
        logger.warning("[ExtLibrary] ChromaDB unavailable: %s", exc)
        _chroma_ok = False
        return None


# ─── Processing prompts ────────────────────────────────────────────────────────

_SUMMARIZE_PROMPT = {
    ExtDocType.science: """Bạn là chuyên gia tóm tắt tài liệu khoa học cho hệ thống sáng tác video.
Phân tích tài liệu này và trả về JSON:
{{
  "summary": "Tóm tắt 200-400 từ — trích xuất thông tin cốt lõi",
  "key_facts": ["fact1", "fact2", "fact3"],
  "tags": ["tag1", "tag2"],
  "relevance_score": 0.0-1.0,
  "apply_to": ["ví dụ ứng dụng vào sáng tác video"]
}}
Tài liệu:\n{content}""",

    ExtDocType.competitor: """Bạn là chuyên gia phân tích đối thủ trên mạng xã hội.
Phân tích thông tin này và trả về JSON:
{{
  "summary": "Tóm tắt ngắn về nội dung / channel đối thủ",
  "hook_type": "loại hook sử dụng (vd: am_thanh_giat_minh, cau_hoi_gap, reveal_cuoi)",
  "format": "định dạng video (vd: timelapse_60s, narrative_story)",
  "cong_thuc_phat_hien": "công thức nội dung của họ",
  "co_the_hoc": true/false,
  "tags": ["tag1", "tag2"],
  "relevance_score": 0.0-1.0,
  "universe_phu_hop": ["universe nào phù hợp học từ video này"]
}}
Nội dung:\n{content}""",

    ExtDocType.image_ref: """Bạn là art director phân tích tham chiếu hình ảnh cho sản xuất AI video.
Phân tích hình ảnh / mô tả này và trả về JSON:
{{
  "summary": "Mô tả style hình ảnh",
  "style_tags": ["dark", "moody", "cinematic"],
  "mau_chinh": ["#1A1A1A", "#D4AF37"],
  "cam_xuc": "cảm xúc gợi lên (vd: bi_an_sang_trong)",
  "midjourney_prompt": "prompt AI image tương ứng để reproduce",
  "tags": ["tag1", "tag2"],
  "relevance_score": 0.0-1.0,
  "dung_cho_giai_doan": "giai đoạn nào trong arc (khai_sinh/cuc_thinh/suy_tan)"
}}
Mô tả:\n{content}""",

    ExtDocType.sound_ref: """Bạn là sound designer phân tích âm thanh / nhạc cho sản xuất video.
Phân tích thông tin này và trả về JSON:
{{
  "summary": "Mô tả âm thanh",
  "bpm": 120,
  "cam_xuc": "cảm xúc gợi lên (vd: cang_thang_tang_dan)",
  "phu_hop_canh": ["xung_dot", "lo_bi_mat"],
  "khong_dung_canh": ["vui_ve", "binh_yen"],
  "tags": ["tag1", "tag2"],
  "relevance_score": 0.0-1.0,
  "hieu_qua_du_kien": "dự đoán hiệu quả khi dùng"
}}
Thông tin:\n{content}""",

    ExtDocType.research: """Bạn là nhà tâm lý học / xã hội học phân tích nghiên cứu khoa học.
Phân tích nghiên cứu này và trả về JSON:
{{
  "summary": "Tóm tắt kết luận chính",
  "ket_luan_chinh": "Luận điểm cốt lõi của nghiên cứu",
  "ap_dung_vao": "Áp dụng vào phần nào của hệ thống NOVIVO GENESIS",
  "module_lien_quan": ["cong_thuc_viral", "he_thong_cam_xuc"],
  "tags": ["tag1", "tag2"],
  "relevance_score": 0.0-1.0,
  "hieu_qua_thuc_te": "Dự đoán hiệu quả thực tế"
}}
Nghiên cứu:\n{content}""",

    ExtDocType.trend: """Bạn là chuyên gia văn hóa / trend phân tích xu hướng internet.
Phân tích trend này và trả về JSON:
{{
  "summary": "Mô tả trend",
  "nhan_khau_hoc": "Nhóm đối tượng chủ yếu",
  "platform_manh": ["TikTok", "Pinterest"],
  "ngon_ngu_dac_trung": ["moody", "atmospheric"],
  "mau_sac_dac_trung": ["navy", "brown"],
  "con_hieu_qua_den": "YYYY-QX hoặc mô tả thời hạn",
  "tags": ["tag1", "tag2"],
  "relevance_score": 0.0-1.0,
  "universe_phu_hop": ["Universe phù hợp khai thác trend này"]
}}
Trend:\n{content}""",
}


def _extract_json(text: str) -> dict:
    cleaned = re.sub(r"```(?:json)?\s*", "", text).strip().rstrip("`").strip()
    m = re.search(r"\{.*\}", cleaned, re.DOTALL)
    if not m:
        return {}
    try:
        return json.loads(m.group(0))
    except Exception:
        return {}


# ─── Step 2: AI Processing ────────────────────────────────────────────────────

async def process_item(item_id: int, db: Session) -> bool:
    """
    Gemini Flash: tóm tắt + gắn tag + đánh giá mức độ phù hợp.
    Returns True nếu thành công.
    """
    item: ExtLibraryItem = db.query(ExtLibraryItem).filter(ExtLibraryItem.id == item_id).first()
    if not item:
        return False
    if item.status not in (ExtItemStatus.raw,):
        return False  # Already processed

    content = (item.raw_content or item.title or "")[:6000]  # Cap for token budget
    prompt_tpl = _SUMMARIZE_PROMPT.get(item.doc_type)
    if not prompt_tpl:
        return False

    prompt = prompt_tpl.format(content=content)

    try:
        raw_resp = await gemini.generate_text(prompt, temperature=0.3)
        parsed = _extract_json(raw_resp)
    except Exception as exc:
        logger.error("[ExtLibrary] process_item %d error: %s", item_id, exc)
        return False

    if not parsed:
        return False

    item.summary          = parsed.get("summary", "")
    item.tags             = parsed.get("tags", [])
    item.relevance_score  = float(parsed.get("relevance_score", 0.5))
    item.priority         = "high" if item.relevance_score >= 0.8 else ("low" if item.relevance_score < 0.4 else "medium")
    item.status           = ExtItemStatus.processed

    # Merge parsed fields into metadata_json
    existing_meta = item.metadata_json or {}
    merged = {**existing_meta}
    for k, v in parsed.items():
        if k not in ("summary", "tags", "relevance_score"):
            merged[k] = v
    item.metadata_json = merged

    db.commit()
    return True


async def process_pending_items(db: Session, universe_id: Optional[int] = None, batch: int = 20):
    """Process all raw items (or for a specific universe)."""
    q = db.query(ExtLibraryItem).filter(ExtLibraryItem.status == ExtItemStatus.raw)
    if universe_id is not None:
        q = q.filter(ExtLibraryItem.universe_id == universe_id)
    items = q.limit(batch).all()
    ok = 0
    for item in items:
        success = await process_item(item.id, db)
        if success:
            ok += 1
        await asyncio.sleep(0.3)  # Rate limit
    logger.info("[ExtLibrary] Processed %d/%d items", ok, len(items))
    return ok


# ─── Step 3: ChromaDB Embedding ───────────────────────────────────────────────

def embed_item(item: ExtLibraryItem) -> bool:
    """Embed a processed item into ChromaDB. Returns True on success."""
    col = _get_ext_collection()
    if col is None:
        return False

    embed_text = f"{item.title}\n{item.summary or ''}\n{' '.join(item.tags or [])}"
    meta = {
        "universe_id": item.universe_id or 0,
        "doc_type": item.doc_type.value,
        "item_id": item.id,
        "title": item.title[:200],
        "tags_str": ",".join(item.tags or [])[:500],
        "priority": item.priority or "medium",
        "relevance_score": item.relevance_score or 0.5,
    }
    chroma_id = f"ext_{item.id}"

    try:
        # Upsert — safe if called multiple times
        col.upsert(
            ids=[chroma_id],
            documents=[embed_text[:2000]],
            metadatas=[meta],
        )
        item.chroma_id = chroma_id
        return True
    except Exception as exc:
        logger.error("[ExtLibrary] embed_item %d error: %s", item.id, exc)
        return False


def embed_processed_items(db: Session, universe_id: Optional[int] = None, batch: int = 50):
    """Embed all processed-but-not-yet-embedded items."""
    q = db.query(ExtLibraryItem).filter(ExtLibraryItem.status == ExtItemStatus.processed)
    if universe_id is not None:
        q = q.filter(ExtLibraryItem.universe_id == universe_id)
    items = q.limit(batch).all()
    ok = 0
    for item in items:
        if embed_item(item):
            item.status = ExtItemStatus.embedded
            ok += 1
    if ok:
        db.commit()
    logger.info("[ExtLibrary] Embedded %d/%d items", ok, len(items))
    return ok


# ─── Step 1: Crawl ───────────────────────────────────────────────────────────

async def _search_and_save(
    query: str,
    doc_type: ExtDocType,
    universe_id: Optional[int],
    job_id: int,
    db: Session,
    max_results: int = 5,
) -> int:
    """Run Tavily search and save raw items."""
    from services.web_search_service import search_trending
    results = await search_trending(query, max_results=max_results)
    saved = 0
    for r in results:
        title = r.get("title", query)[:512]
        # Dedup by title + universe_id + doc_type
        exists = (
            db.query(ExtLibraryItem)
            .filter(
                ExtLibraryItem.title == title,
                ExtLibraryItem.universe_id == universe_id,
                ExtLibraryItem.doc_type == doc_type,
            )
            .first()
        )
        if exists:
            continue
        item = ExtLibraryItem(
            universe_id=universe_id,
            doc_type=doc_type,
            status=ExtItemStatus.raw,
            title=title,
            source_url=r.get("url"),
            raw_content=r.get("snippet", ""),
            crawl_source="tavily",
            crawl_job_id=job_id,
        )
        db.add(item)
        saved += 1
    db.commit()
    return saved


async def crawl_for_universe(universe_id: int, db: Session, doc_types: Optional[list] = None):
    """
    Chạy toàn bộ crawl pipeline cho một Universe.
    doc_types=None → crawl tất cả loại theo lịch.
    """
    config: ExtCrawlConfig = (
        db.query(ExtCrawlConfig)
        .filter(ExtCrawlConfig.universe_id == universe_id, ExtCrawlConfig.is_active.is_(True))
        .first()
    )
    if not config:
        logger.info("[ExtLibrary] No crawl config for universe %d — skipping", universe_id)
        return

    sources: dict = config.sources_json or {}
    schedule: dict = config.schedule_json or {}
    last_crawl: dict = config.last_crawl_json or {}

    _type_map = {
        "kien_thuc_nen": ExtDocType.science,
        "doi_thu": ExtDocType.competitor,
        "hinh_anh_ref": ExtDocType.image_ref,
        "am_thanh": ExtDocType.sound_ref,
        "nghien_cuu": ExtDocType.research,
        "xu_huong": ExtDocType.trend,
    }

    for source_key, doc_type in _type_map.items():
        if doc_types and doc_type.value not in doc_types:
            continue

        queries = sources.get(source_key, [])
        if not queries:
            continue

        # Check schedule
        freq = schedule.get(source_key, "weekly")
        last_str = last_crawl.get(source_key)
        if last_str:
            last_dt = datetime.fromisoformat(last_str)
            elapsed = (datetime.now(timezone.utc) - last_dt).total_seconds()
            freq_seconds = {"daily": 86400, "weekly": 604800, "monthly": 2592000}
            min_elapsed = freq_seconds.get(freq, 604800)
            if elapsed < min_elapsed:
                logger.debug("[ExtLibrary] Skip %s for universe %d — not due yet", source_key, universe_id)
                continue

        for query_str in queries[:5]:  # Cap 5 queries per type
            job = ExtCrawlJob(
                universe_id=universe_id,
                doc_type=doc_type,
                status=ExtCrawlJobStatus.running,
                source_query=query_str,
                started_at=datetime.now(timezone.utc),
            )
            db.add(job)
            db.flush()

            try:
                saved = await _search_and_save(
                    query=query_str,
                    doc_type=doc_type,
                    universe_id=universe_id,
                    job_id=job.id,
                    db=db,
                )
                job.items_found = saved
                job.items_saved = saved
                job.status = ExtCrawlJobStatus.done
            except Exception as exc:
                job.status = ExtCrawlJobStatus.failed
                job.error_msg = str(exc)[:500]
                logger.error("[ExtLibrary] crawl error for %s/%d: %s", source_key, universe_id, exc)
            finally:
                job.finished_at = datetime.now(timezone.utc)
                db.commit()

            await asyncio.sleep(0.5)

        # Update last crawl timestamp
        updated_last = dict(last_crawl)
        updated_last[source_key] = datetime.now(timezone.utc).isoformat()
        config.last_crawl_json = updated_last
        db.commit()

    # Auto-process + embed new raw items
    await process_pending_items(db, universe_id=universe_id)
    embed_processed_items(db, universe_id=universe_id)
    logger.info("[ExtLibrary] Crawl + process complete for universe %d", universe_id)


# ─── Query: Orchestrator Block ────────────────────────────────────────────────

def query_ext_library(
    universe_id: int,
    query: str,
    doc_type: Optional[ExtDocType] = None,
    n: int = 5,
) -> list[dict]:
    """
    Semantic search trong ChromaDB collection novivo_genesis_ext_library.
    Returns list of {title, summary, doc_type, metadata_json}.
    """
    col = _get_ext_collection()
    if col is None:
        return _query_db_fallback(universe_id, query, doc_type, n)

    where_filter: dict = {
        "$or": [
            {"universe_id": {"$eq": universe_id}},
            {"universe_id": {"$eq": 0}},  # Global items
        ]
    }
    if doc_type:
        where_filter = {
            "$and": [
                where_filter,
                {"doc_type": {"$eq": doc_type.value}},
            ]
        }

    try:
        results = col.query(
            query_texts=[query],
            n_results=min(n, max(1, col.count())),
            where=where_filter,
            include=["documents", "metadatas", "distances"],
        )
    except Exception as exc:
        logger.warning("[ExtLibrary] ChromaDB query error: %s", exc)
        return _query_db_fallback(universe_id, query, doc_type, n)

    items = []
    for doc, meta in zip(
        results.get("documents", [[]])[0],
        results.get("metadatas", [[]])[0],
    ):
        items.append({
            "title": meta.get("title", ""),
            "doc_type": meta.get("doc_type", ""),
            "item_id": meta.get("item_id"),
            "summary": doc,
            "tags": meta.get("tags_str", "").split(","),
            "priority": meta.get("priority", "medium"),
        })
    return items


def _query_db_fallback(
    universe_id: int,
    query: str,
    doc_type: Optional[ExtDocType],
    n: int,
) -> list[dict]:
    """SQLite fallback: keyword match on title + summary."""
    # This is imported lazily to avoid circular imports at module load
    return []


def get_ext_context_block(
    universe_id: int,
    hint: str,
    db: Session,
    n_per_type: int = 2,
) -> str:
    """
    Build KHO TƯ LIỆU context block for Orchestrator.
    Queries all 6 types, formats into a concise block.
    Returns "" if no external library items exist.
    """
    all_items = []

    type_labels = {
        ExtDocType.science:    ("📚", "TÀI LIỆU KHOA HỌC"),
        ExtDocType.competitor: ("🎯", "PHÂN TÍCH ĐỐI THỦ"),
        ExtDocType.image_ref:  ("🖼️", "HÌNH ẢNH THAM KHẢO"),
        ExtDocType.sound_ref:  ("🎵", "ÂM THANH THAM KHẢO"),
        ExtDocType.research:   ("🧠", "XÃ HỘI HỌC & TÂM LÝ"),
        ExtDocType.trend:      ("🔥", "TREND & VĂN HÓA"),
    }

    lines = ["╔═══════════════════════════════════════════════════════════════"]
    lines.append("║ KHO TƯ LIỆU THỰC TẾ — External Reference Library")
    lines.append("║ Agent: Dùng dữ liệu này để đảm bảo độ chính xác khoa học,")
    lines.append("║ style hình ảnh cụ thể, âm thanh đúng cảm xúc, và hiểu xu hướng khán giả.")
    lines.append("╚═══════════════════════════════════════════════════════════════")

    has_content = False
    for doc_type, (emoji, label) in type_labels.items():
        items = query_ext_library(universe_id, hint, doc_type=doc_type, n=n_per_type)
        if not items:
            continue
        has_content = True
        lines.append(f"\n{emoji} {label}:")
        for item in items:
            meta = ""
            lines.append(f"  • {item['title']}")
            if item.get("summary"):
                # Show first 300 chars of summary
                summary_short = item["summary"][:300].replace("\n", " ")
                lines.append(f"    → {summary_short}")
            tags = [t.strip() for t in item.get("tags", []) if t.strip()]
            if tags:
                lines.append(f"    🏷️ {', '.join(tags[:5])}")

    if not has_content:
        return ""

    return "\n".join(lines)


# ─── Stats & Management ────────────────────────────────────────────────────────

def get_library_stats(universe_id: int, db: Session) -> dict:
    """
    Returns counts per doc_type + last crawl time + warnings.
    Used by management dashboard API.
    """
    from sqlalchemy import func

    rows = (
        db.query(ExtLibraryItem.doc_type, ExtLibraryItem.status, func.count().label("cnt"))
        .filter(
            ExtLibraryItem.universe_id == universe_id,
            ExtLibraryItem.status != ExtItemStatus.rejected,
        )
        .group_by(ExtLibraryItem.doc_type, ExtLibraryItem.status)
        .all()
    )

    counts: dict = {}
    pending = 0
    for row in rows:
        dt = row.doc_type.value
        if dt not in counts:
            counts[dt] = {"total": 0, "embedded": 0, "pending": 0}
        counts[dt]["total"] += row.cnt
        if row.status == ExtItemStatus.embedded:
            counts[dt]["embedded"] += row.cnt
        elif row.status in (ExtItemStatus.raw, ExtItemStatus.processed):
            counts[dt]["pending"] += row.cnt
            pending += row.cnt

    # Last crawl config
    config = (
        db.query(ExtCrawlConfig)
        .filter(ExtCrawlConfig.universe_id == universe_id)
        .first()
    )
    last_crawl = config.last_crawl_json if config else {}
    crawl_sources = config.sources_json if config else {}

    # Warnings
    warnings = []
    for dt in ExtDocType:
        if dt.value not in counts or counts[dt.value]["total"] == 0:
            warnings.append({
                "type": dt.value,
                "message": f"Chưa có tài liệu {dt.value} — {_type_display(dt)}",
                "action": "Thêm nguồn crawl hoặc thêm thủ công",
            })
        elif counts[dt.value]["embedded"] == 0 and counts[dt.value]["total"] > 0:
            warnings.append({
                "type": dt.value,
                "message": f"{counts[dt.value]['total']} tài liệu {dt.value} chưa được xử lý AI",
                "action": "Chạy process_pending",
            })

    return {
        "universe_id": universe_id,
        "counts": counts,
        "total_items": sum(c["total"] for c in counts.values()),
        "pending_ai_processing": pending,
        "last_crawl": last_crawl,
        "crawl_configured": bool(crawl_sources),
        "warnings": warnings,
    }


def _type_display(dt: ExtDocType) -> str:
    _labels = {
        ExtDocType.science:    "Tài liệu khoa học",
        ExtDocType.competitor: "Phân tích đối thủ",
        ExtDocType.image_ref:  "Hình ảnh tham khảo",
        ExtDocType.sound_ref:  "Âm thanh tham khảo",
        ExtDocType.research:   "Xã hội học & tâm lý",
        ExtDocType.trend:      "Trend & văn hóa",
    }
    return _labels.get(dt, dt.value)


# ─── Crawl config helpers ──────────────────────────────────────────────────────

def get_or_create_crawl_config(universe_id: int, db: Session) -> ExtCrawlConfig:
    config = (
        db.query(ExtCrawlConfig)
        .filter(ExtCrawlConfig.universe_id == universe_id)
        .first()
    )
    if not config:
        config = ExtCrawlConfig(
            universe_id=universe_id,
            sources_json={},
            schedule_json={
                "kien_thuc_nen": "monthly",
                "doi_thu": "weekly",
                "hinh_anh_ref": "weekly",
                "am_thanh": "monthly",
                "nghien_cuu": "monthly",
                "xu_huong": "daily",
            },
            last_crawl_json={},
        )
        db.add(config)
        db.commit()
        db.refresh(config)
    return config


def upsert_crawl_config(universe_id: int, sources: dict, schedule: dict, db: Session) -> ExtCrawlConfig:
    config = get_or_create_crawl_config(universe_id, db)
    if sources:
        config.sources_json = sources
    if schedule:
        config.schedule_json = schedule
    db.commit()
    db.refresh(config)
    return config





