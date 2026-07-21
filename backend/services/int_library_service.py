"""
KHO NỘI BỘ — Internal Library Service

7 ngăn quản lý lore nội bộ của từng Universe.

Ngăn nào lấy dữ liệu từ đâu:
  01. bien_nien_su    ← LoreChronicleEvent (auto từ Episode + manual)
  02. ho_so_nhan_vat  ← UniverseCharacter (đã có)
  03. ban_do_the_gioi ← LoreLocation (MỚI)
  04. kho_vat_pham    ← LoreArtifact (MỚI)
  05. luat_le_cam_ky  ← Universe.unspoken_laws (đã có) + ViralRule
  06. bi_an_chua_giai ← LoreMystery (MỚI)
  07. ky_uc_cong_dong ← CommunitySignal + Episode lore summaries (đã có)

ChromaDB: dùng chung collection 'novivo_genesis_universe_memory'
  doc_type values: bien_nien_su | ho_so_nhan_vat | ban_do_the_gioi |
                   kho_vat_pham | luat_le_cam_ky | bi_an_chua_giai | ky_uc_cong_dong
"""

import json
import logging
from typing import Optional

from sqlalchemy.orm import Session

logger = logging.getLogger(__name__)

# ─── 7 ngăn constants ─────────────────────────────────────────────────────────

NGAN_ORDER = [
    "bien_nien_su",
    "ho_so_nhan_vat",
    "ban_do_the_gioi",
    "kho_vat_pham",
    "luat_le_cam_ky",
    "bi_an_chua_giai",
    "ky_uc_cong_dong",
]

NGAN_LABELS = {
    "bien_nien_su":    ("📖", "BIÊN NIÊN SỬ", "Sự kiện & timeline"),
    "ho_so_nhan_vat":  ("👤", "HỒ SƠ NHÂN VẬT", "Nhân vật & trạng thái"),
    "ban_do_the_gioi": ("🗺️", "BẢN ĐỒ THẾ GIỚI", "Địa điểm & không gian"),
    "kho_vat_pham":    ("⚗️", "KHO VẬT PHẨM", "Hiện vật & vật phẩm"),
    "luat_le_cam_ky":  ("⚖️", "LUẬT LỆ & CẤM KỴ", "Quy tắc ngầm & luật cộng đồng"),
    "bi_an_chua_giai": ("❓", "BÍ ẨN CHƯA GIẢI", "Câu hỏi &謎 mở"),
    "ky_uc_cong_dong": ("💬", "KÝ ỨC CỘNG ĐỒNG", "Phản hồi & cảm xúc khán giả"),
}


# ─── ChromaDB indexing ────────────────────────────────────────────────────────

def _get_mem_collection():
    """Shared ChromaDB collection with universe_memory_service."""
    from services.universe_memory_service import _get_collection
    return _get_collection()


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


def index_location(loc) -> None:
    """Ngăn 03 — Index a LoreLocation into ChromaDB."""
    col = _get_mem_collection()
    if col is None:
        return
    chroma_id = f"loc_{loc.id}"
    text = (
        f"[ĐỊA ĐIỂM — {loc.location_type or 'unknown'}] {loc.name}\n"
        f"Mô tả: {loc.description or ''}\n"
        f"Vai trò: {loc.significance or ''}\n"
        f"Trạng thái: {loc.status} | {loc.current_state or ''}"
    )
    meta = _safe_meta({
        "doc_type":     "ban_do_the_gioi",
        "universe_id":  int(loc.universe_id),
        "title":        loc.name,
        "status":       loc.status,
        "active":       loc.status == "active",
    })
    try:
        col.upsert(ids=[chroma_id], documents=[text[:2000]], metadatas=[meta])
        loc.chroma_id = chroma_id
    except Exception as exc:
        logger.warning("[IntLibrary] index_location %d: %s", loc.id, exc)


def index_artifact(art) -> None:
    """Ngăn 04 — Index a LoreArtifact into ChromaDB."""
    col = _get_mem_collection()
    if col is None:
        return
    chroma_id = f"art_{art.id}"
    text = (
        f"[VẬT PHẨM — {art.artifact_type or 'unknown'}] {art.name}\n"
        f"Mô tả: {art.description or ''}\n"
        f"Sức mạnh / Hiệu ứng: {art.power_or_effect or ''}\n"
        f"Nguồn gốc: {art.origin_story or ''}\n"
        f"Hiện tại: {art.current_holder or ''} tại {art.current_location or ''}"
    )
    meta = _safe_meta({
        "doc_type":     "kho_vat_pham",
        "universe_id":  int(art.universe_id),
        "title":        art.name,
        "status":       art.status,
        "active":       art.status == "active",
    })
    try:
        col.upsert(ids=[chroma_id], documents=[text[:2000]], metadatas=[meta])
        art.chroma_id = chroma_id
    except Exception as exc:
        logger.warning("[IntLibrary] index_artifact %d: %s", art.id, exc)


def index_mystery(mys) -> None:
    """Ngăn 06 — Index a LoreMystery into ChromaDB."""
    col = _get_mem_collection()
    if col is None:
        return
    chroma_id = f"mys_{mys.id}"
    clues_text = ""
    if mys.clues:
        clues_text = " | ".join(
            f"Tập {c.get('ep','?')}: {c.get('clue','')}"
            for c in (mys.clues or [])[:5]
        )
    text = (
        f"[BÍ ẨN — Căng thẳng {mys.tension_level}/10] {mys.title}\n"
        f"Mô tả: {mys.description or ''}\n"
        f"Manh mối: {clues_text}\n"
        f"Trạng thái: {'Chưa giải' if mys.status == 'active' else mys.resolution or 'Đã giải'}"
    )
    meta = _safe_meta({
        "doc_type":      "bi_an_chua_giai",
        "universe_id":   int(mys.universe_id),
        "title":         mys.title,
        "tension_level": int(mys.tension_level or 5),
        "status":        mys.status,
        "active":        mys.status == "active",
    })
    try:
        col.upsert(ids=[chroma_id], documents=[text[:2000]], metadatas=[meta])
        mys.chroma_id = chroma_id
    except Exception as exc:
        logger.warning("[IntLibrary] index_mystery %d: %s", mys.id, exc)


def index_chronicle_event(event) -> None:
    """Ngăn 01 — Index a LoreChronicleEvent into ChromaDB."""
    col = _get_mem_collection()
    if col is None:
        return
    chroma_id = f"chr_{event.id}"
    text = (
        f"[BIÊN NIÊN SỬ — {event.event_type}] {event.title}\n"
        f"Tập: {event.episode_number or 'Trước tập 1'} | Thứ tự: {event.timeline_order}\n"
        f"Mô tả: {event.description or ''}"
    )
    meta = _safe_meta({
        "doc_type":     "bien_nien_su",
        "universe_id":  int(event.universe_id),
        "title":        event.title,
        "episode_num":  int(event.episode_number or 0),
        "importance":   int(event.importance or 5),
        "active":       True,
    })
    try:
        col.upsert(ids=[chroma_id], documents=[text[:2000]], metadatas=[meta])
        event.chroma_id = chroma_id
    except Exception as exc:
        logger.warning("[IntLibrary] index_chronicle %d: %s", event.id, exc)


def reindex_all_for_universe(universe_id: int, db: Session) -> dict:
    """
    Bulk re-index tất cả 7 ngăn cho một Universe vào ChromaDB.
    Gọi khi: cập nhật nhiều thứ cùng lúc hoặc rebuild sau schema migration.
    """
    from models.int_library import LoreLocation, LoreArtifact, LoreMystery, LoreChronicleEvent
    from models.universe import Universe, UniverseCharacter

    counts = {n: 0 for n in NGAN_ORDER}

    # Ngăn 01 — Biên niên sử
    events = db.query(LoreChronicleEvent).filter(LoreChronicleEvent.universe_id == universe_id).all()
    for e in events:
        index_chronicle_event(e)
    counts["bien_nien_su"] = len(events)

    # Ngăn 02 — Hồ sơ nhân vật (dùng doc_type hiện có = "lore" thông qua universe_memory_service)
    chars = db.query(UniverseCharacter).filter(UniverseCharacter.universe_id == universe_id).all()
    col = _get_mem_collection()
    if col:
        for ch in chars:
            alive = "Còn sống" if ch.is_alive else "Đã chết/mất tích"
            text = (
                f"[NHÂN VẬT — {ch.role.value}] {ch.name}\n"
                f"Mô tả: {ch.description or ''}\n"
                f"Trạng thái: {ch.last_status or alive}"
            )
            meta = _safe_meta({
                "doc_type":     "ho_so_nhan_vat",
                "universe_id":  int(universe_id),
                "title":        ch.name,
                "role":         ch.role.value,
                "is_alive":     bool(ch.is_alive),
                "active":       bool(ch.is_alive),
            })
            try:
                col.upsert(ids=[f"char_{ch.id}"], documents=[text], metadatas=[meta])
            except Exception as exc:
                logger.warning("[IntLibrary] char index %d: %s", ch.id, exc)
    counts["ho_so_nhan_vat"] = len(chars)

    # Ngăn 03 — Bản đồ thế giới
    locs = db.query(LoreLocation).filter(LoreLocation.universe_id == universe_id).all()
    for loc in locs:
        index_location(loc)
    counts["ban_do_the_gioi"] = len(locs)

    # Ngăn 04 — Kho vật phẩm
    arts = db.query(LoreArtifact).filter(LoreArtifact.universe_id == universe_id).all()
    for art in arts:
        index_artifact(art)
    counts["kho_vat_pham"] = len(arts)

    # Ngăn 05 — Luật lệ & cấm kỵ
    uni = db.query(Universe).filter(Universe.id == universe_id).first()
    law_count = 0
    if uni and col:
        laws = uni.unspoken_laws if isinstance(uni.unspoken_laws, list) else []
        for i, law in enumerate(laws):
            text = (
                f"[LUẬT LỆ & CẤM KỴ] {law.get('law', '')}\n"
                f"Thiết lập từ tập: {law.get('first_established_episode', '?')}\n"
                f"Đã củng cố: {law.get('times_reinforced', 1)} lần"
            )
            meta = _safe_meta({
                "doc_type":    "luat_le_cam_ky",
                "universe_id": int(universe_id),
                "title":       law.get('law', '')[:200],
                "active":      True,
            })
            try:
                col.upsert(ids=[f"law_{universe_id}_{i}"], documents=[text], metadatas=[meta])
                law_count += 1
            except Exception as exc:
                logger.warning("[IntLibrary] law index %d_%d: %s", universe_id, i, exc)
    counts["luat_le_cam_ky"] = law_count

    # Ngăn 06 — Bí ẩn chưa giải
    myss = db.query(LoreMystery).filter(LoreMystery.universe_id == universe_id).all()
    for mys in myss:
        index_mystery(mys)
    counts["bi_an_chua_giai"] = len(myss)

    # Ngăn 07 — Ký ức cộng đồng (CommunitySignal đã được index qua community_service)
    from models.community import CommunitySignal
    comm_count = db.query(CommunitySignal).filter(CommunitySignal.universe_id == universe_id).count()
    counts["ky_uc_cong_dong"] = comm_count

    if col:
        db.commit()
    return counts


# ─── Stats ────────────────────────────────────────────────────────────────────

def get_int_stats(universe_id: int, db: Session) -> dict:
    """
    Counts per ngăn + warnings for KHO NỘI BỘ management dashboard.
    """
    from models.int_library import LoreLocation, LoreArtifact, LoreMystery, LoreChronicleEvent
    from models.universe import Universe, UniverseCharacter, Episode
    from models.community import CommunitySignal

    uni = db.query(Universe).filter(Universe.id == universe_id).first()

    chr_count   = db.query(LoreChronicleEvent).filter(LoreChronicleEvent.universe_id == universe_id).count()
    char_count  = db.query(UniverseCharacter).filter(UniverseCharacter.universe_id == universe_id).count()
    loc_count   = db.query(LoreLocation).filter(LoreLocation.universe_id == universe_id).count()
    art_count   = db.query(LoreArtifact).filter(LoreArtifact.universe_id == universe_id).count()
    law_count   = len(uni.unspoken_laws if uni and isinstance(uni.unspoken_laws, list) else [])
    mys_count   = db.query(LoreMystery).filter(LoreMystery.universe_id == universe_id).count()
    mys_open    = db.query(LoreMystery).filter(
        LoreMystery.universe_id == universe_id, LoreMystery.status == "active"
    ).count()
    comm_count  = db.query(CommunitySignal).filter(CommunitySignal.universe_id == universe_id).count()
    ep_count    = db.query(Episode).filter(Episode.universe_id == universe_id).count()

    counts = {
        "bien_nien_su":    {"total": chr_count + ep_count, "chronicle_events": chr_count, "episodes": ep_count},
        "ho_so_nhan_vat":  {"total": char_count},
        "ban_do_the_gioi": {"total": loc_count},
        "kho_vat_pham":    {"total": art_count},
        "luat_le_cam_ky":  {"total": law_count},
        "bi_an_chua_giai": {"total": mys_count, "open": mys_open, "solved": mys_count - mys_open},
        "ky_uc_cong_dong": {"total": comm_count},
    }

    warnings = []
    if loc_count == 0:
        warnings.append({"ngan": "ban_do_the_gioi", "message": "Chưa có địa điểm nào được ghi nhận", "action": "Thêm địa điểm vào Bản đồ thế giới"})
    if art_count == 0:
        warnings.append({"ngan": "kho_vat_pham", "message": "Chưa có vật phẩm nào trong kho", "action": "Thêm hiện vật / vật phẩm đặc trưng"})
    if mys_count == 0:
        warnings.append({"ngan": "bi_an_chua_giai", "message": "Chưa có bí ẩn nào được gieo", "action": "Gieo ít nhất 1 bí ẩn để tạo retention"})
    if char_count == 0:
        warnings.append({"ngan": "ho_so_nhan_vat", "message": "Chưa có nhân vật nào", "action": "Thêm nhân vật vào Universe"})

    return {
        "universe_id": universe_id,
        "counts": counts,
        "total_items": sum(c["total"] for c in counts.values()),
        "warnings": warnings,
    }


# ─── Context block for Orchestrator ──────────────────────────────────────────

def get_int_context_block(universe_id: int, hint: str, n_per_ngan: int = 3) -> str:
    """
    Query KHO NỘI BỘ (ChromaDB) theo 7 ngăn, format block cho Orchestrator.
    Chỉ trả về "" nếu hoàn toàn không có gì.
    """
    from services.universe_memory_service import query_memory

    lines = [
        "╔═══════════════════════════════════════════════════════════════",
        "║ KHO NỘI BỘ — Lore Library (7 Ngăn)",
        "║ Agent: Dữ liệu này là THỰC TẾ của Vũ trụ — không được mâu thuẫn.",
        "╚═══════════════════════════════════════════════════════════════",
    ]

    ngan_doc_types = [
        ("bien_nien_su",    "📖 BIÊN NIÊN SỬ"),
        ("ho_so_nhan_vat",  "👤 HỒ SƠ NHÂN VẬT"),
        ("ban_do_the_gioi", "🗺️ BẢN ĐỒ THẾ GIỚI"),
        ("kho_vat_pham",    "⚗️ KHO VẬT PHẨM"),
        ("luat_le_cam_ky",  "⚖️ LUẬT LỆ & CẤM KỴ"),
        ("bi_an_chua_giai", "❓ BÍ ẨN CHƯA GIẢI"),
        ("ky_uc_cong_dong", "💬 KÝ ỨC CỘNG ĐỒNG"),
    ]

    has_content = False
    for doc_type, label in ngan_doc_types:
        results = query_memory(hint, universe_id=universe_id, doc_types=[doc_type], n_results=n_per_ngan)
        if not results:
            continue
        has_content = True
        lines.append(f"\n{label}:")
        for r in results:
            snippet = r["content"][:300].replace("\n", " ")
            lines.append(f"  • {snippet}")

    # ── Nối thêm block Bản đồ Ký ức (sự kiện đã diễn ra, tham chiếu cho tập sau) ──
    try:
        from services.memory_map_service import memory_context_block
        mem_block = memory_context_block(None, universe_id)
        if mem_block:
            lines.append("\n" + mem_block)
            has_content = True
    except Exception:
        pass

    return "\n".join(lines) if has_content else ""
