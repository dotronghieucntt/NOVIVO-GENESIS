"""
NOVIVO GENESIS Universe Engine — Cinematic Technique Service (Kỹ Xảo — Module 6)

The 6th prompt layer. Complete 6-layer architecture:

  System Prompt  = QUY TẮC          (rules — all, never filtered)
  User Message:
    [Layer 1]    = DÒNG THỜI GIAN   (arc state)
    [Layer 2]    = XÃ HỘI VẠN VẬT  (society)
    [Layer 3]    = THƯ VIỆN         (RAG library)
    [Layer 4]    = NHÂN VẬT + HOT MEMORY + YÊU CẦU
    [Layer 5]    = CÔNG NGHỆ LÕI   (viral formulas)
    [Layer 6]    = KỸ XẢO          (cinematic techniques) ← HERE

Two sub-layers:
  Tầng A (ke_chuyen): storytelling techniques → Agent writes scenes accordingly
  Tầng B (hau_ky):   post-production → FFmpeg commands + staff instructions

Auto-triggering:
  When the Orchestrator selects a ke_chuyen technique, it automatically
  resolves and includes the triggered hau_ky techniques in the block,
  so the Agent can include concrete FFmpeg parameters in the timeline JSON.

Chatbot input:
  Founder describes a technique observed → AI parses → Founder approves → saved
"""

import logging
import json
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy.orm import Session

from models.universe import (
    CinematicTechnique, TechniqueTang, TechniqueNhom,
)
from config import settings
from services.chroma_ef import get_embedding_function
from services.chroma_compat import get_collection_with_legacy_fallback
from services.chroma_ef import get_embedding_function

logger = logging.getLogger(__name__)

# ── ChromaDB ───────────────────────────────────────────────────────────────────
_TECHNIQUE_COLLECTION_NAME = "novivo_genesis_technique_library"
_TECHNIQUE_LEGACY_COLLECTION_NAME = "novivo" + "_technique_library"
_technique_client = None
_technique_collection = None
_technique_available: Optional[bool] = None


def _get_technique_collection():
    global _technique_client, _technique_collection, _technique_available
    if _technique_available is False:
        return None
    if _technique_collection is not None:
        return _technique_collection
    try:
        import chromadb
        _technique_client = chromadb.PersistentClient(path=settings.CHROMA_PERSIST_DIR)
        _technique_collection = _techniqueget_collection_with_legacy_fallback(_client,
            name=_TECHNIQUE_COLLECTION_NAME,
            legacy_name=_TECHNIQUE_LEGACY_COLLECTION_NAME,
            embedding_function=get_embedding_function(),
            metadata={"hnsw:space": "cosine"},
        )
        _technique_available = True
        logger.info("[Technique] ChromaDB collection '%s' ready", _TECHNIQUE_COLLECTION_NAME)
        return _technique_collection
    except Exception as e:
        logger.warning("[Technique] ChromaDB unavailable: %s — technique layer disabled", e)
        _technique_available = False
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


def _technique_doc_text(t: CinematicTechnique) -> str:
    parts = [
        f"Kỹ xảo: {t.name}",
        f"Tầng: {t.tang.value if t.tang else ''}",
        f"Nhóm: {t.nhom.value if t.nhom else ''}",
        f"Cơ chế: {t.co_che or ''}",
        f"Cảm xúc: {t.cam_xuc or ''}",
        f"Khi nào dùng: {t.khi_nao_dung or ''}",
        f"Kết hợp tốt với: {', '.join(t.ket_hop_tot_voi or [])}",
        f"Không dùng với: {', '.join(t.khong_dung_voi or [])}",
    ]
    if t.ffmpeg_command:
        parts.append(f"FFmpeg: {t.ffmpeg_command}")
    return "\n".join(parts)


def index_technique(t: CinematicTechnique) -> None:
    col = _get_technique_collection()
    if col is None:
        return
    try:
        meta = _safe_meta({
            "technique_id": t.id,
            "tang": t.tang.value if t.tang else "",
            "nhom": t.nhom.value if t.nhom else "",
            "is_active": t.is_active,
            "universe_id": t.universe_id if t.universe_id is not None else "",
        })
        col.upsert(
            ids=[str(t.id)],
            documents=[_technique_doc_text(t)],
            metadatas=[meta],
        )
    except Exception as e:
        logger.warning("[Technique] ChromaDB index error: %s", e)


def reindex_all_techniques(db: Session) -> None:
    col = _get_technique_collection()
    if col is None:
        return
    techniques = db.query(CinematicTechnique).filter(CinematicTechnique.is_active == True).all()
    print(f"[Technique] Reindexing {len(techniques)} techniques into ChromaDB…")
    for t in techniques:
        index_technique(t)
    print("[Technique] Reindex complete.")


# ── CRUD ───────────────────────────────────────────────────────────────────────

def create_technique(db: Session, data: dict) -> CinematicTechnique:
    t = CinematicTechnique(
        name             = data["name"],
        tang             = TechniqueTang(data["tang"]),
        nhom             = TechniqueNhom(data["nhom"]),
        co_che           = data["co_che"],
        cam_xuc          = data.get("cam_xuc"),
        khi_nao_dung     = data.get("khi_nao_dung"),
        ket_hop_tot_voi  = data.get("ket_hop_tot_voi", []),
        khong_dung_voi   = data.get("khong_dung_voi", []),
        triggers_hau_ky  = data.get("triggers_hau_ky", []),
        ffmpeg_command   = data.get("ffmpeg_command"),
        ffmpeg_notes     = data.get("ffmpeg_notes"),
        is_active        = data.get("is_active", True),
        universe_id      = data.get("universe_id"),
    )
    db.add(t)
    db.commit()
    db.refresh(t)
    index_technique(t)
    try:
        from services.observability_service import log_change
        from models.universe import ChangeType
        log_change(db, module="technique", change_type=ChangeType.added,
                   entity_type="CinematicTechnique", entity_id=t.id,
                   entity_title=t.name, reason="Thêm mới", author="system")
    except Exception:
        pass
    return t


def update_technique(db: Session, technique_id: int, data: dict) -> CinematicTechnique:
    t = db.query(CinematicTechnique).filter(CinematicTechnique.id == technique_id).first()
    if t is None:
        raise ValueError(f"Technique {technique_id} not found")
    old_vals = {f: getattr(t, f, None) for f in data}
    for field in [
        "name", "co_che", "cam_xuc", "khi_nao_dung",
        "ket_hop_tot_voi", "khong_dung_voi", "triggers_hau_ky",
        "ffmpeg_command", "ffmpeg_notes", "is_active", "universe_id",
        "actual_retention_delta", "comment_reaction",
    ]:
        if field in data:
            setattr(t, field, data[field])
    if "tang" in data:
        t.tang = TechniqueTang(data["tang"])
    if "nhom" in data:
        t.nhom = TechniqueNhom(data["nhom"])
    t.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(t)
    index_technique(t)
    try:
        from services.observability_service import log_change
        from models.universe import ChangeType
        log_change(db, module="technique", change_type=ChangeType.updated,
                   entity_type="CinematicTechnique", entity_id=t.id,
                   entity_title=t.name,
                   old_value={k: str(v)[:100] for k, v in old_vals.items()},
                   new_value={k: str(v)[:100] for k, v in data.items()},
                   reason="Cập nhật", author="system")
    except Exception:
        pass
    return t


def delete_technique(db: Session, technique_id: int) -> bool:
    t = db.query(CinematicTechnique).filter(CinematicTechnique.id == technique_id).first()
    if t is None:
        return False
    title = t.name
    t.is_active = False
    t.updated_at = datetime.now(timezone.utc)
    db.commit()
    col = _get_technique_collection()
    if col:
        try:
            col.delete(ids=[str(technique_id)])
        except Exception:
            pass
    try:
        from services.observability_service import log_change
        from models.universe import ChangeType
        log_change(db, module="technique", change_type=ChangeType.removed,
                   entity_type="CinematicTechnique", entity_id=technique_id,
                   entity_title=title, reason="Vô hiệu hóa", author="system")
    except Exception:
        pass
    return True


def record_technique_use(db: Session, technique_id: int, episode_id: int, universe_slug: str) -> None:
    t = db.query(CinematicTechnique).filter(CinematicTechnique.id == technique_id).first()
    if t is None:
        return
    history = list(t.episodes_used or [])
    history.append({
        "episode_id": episode_id,
        "universe_slug": universe_slug,
        "date": datetime.now(timezone.utc).isoformat(),
    })
    t.episodes_used = history
    t.use_count = (t.use_count or 0) + 1
    t.updated_at = datetime.now(timezone.utc)
    db.commit()


def update_technique_result(
    db: Session,
    technique_id: int,
    retention_delta: float,
    comment_reaction: Optional[str] = None,
    episode_id: Optional[int] = None,
) -> CinematicTechnique:
    t = db.query(CinematicTechnique).filter(CinematicTechnique.id == technique_id).first()
    if t is None:
        raise ValueError(f"Technique {technique_id} not found")
    # Rolling average of retention_delta
    n = t.use_count or 1
    prev = t.actual_retention_delta or 0.0
    t.actual_retention_delta = (prev * (n - 1) + retention_delta) / n
    if comment_reaction:
        t.comment_reaction = comment_reaction
    # Optionally record the episode this result came from
    if episode_id is not None:
        history = list(t.episodes_used or [])
        history.append({
            "episode_id": episode_id,
            "retention_delta": retention_delta,
            "date": datetime.now(timezone.utc).isoformat(),
        })
        t.episodes_used = history
        t.use_count = (t.use_count or 0) + 1
    t.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(t)
    return t


# ── Query for Orchestrator ─────────────────────────────────────────────────────

def query_techniques(
    db: Session,
    universe_id: Optional[int] = None,
    tang: Optional[str] = None,
    nhom: Optional[str] = None,
    hint: Optional[str] = None,
    top_k: int = 3,
) -> list:
    """
    Return top-K active techniques filtered by tang/nhom/universe.
    If hint provided → semantic re-rank via ChromaDB.
    """
    q = db.query(CinematicTechnique).filter(CinematicTechnique.is_active == True)

    if tang:
        try:
            q = q.filter(CinematicTechnique.tang == TechniqueTang(tang))
        except ValueError:
            pass
    if nhom:
        try:
            q = q.filter(CinematicTechnique.nhom == TechniqueNhom(nhom))
        except ValueError:
            pass
    if universe_id is not None:
        # Include global (universe_id=NULL) + universe-specific
        from sqlalchemy import or_
        q = q.filter(
            or_(CinematicTechnique.universe_id == None, CinematicTechnique.universe_id == universe_id)
        )

    candidates = q.all()
    if not candidates:
        return []

    # Semantic re-rank if hint available
    if hint:
        col = _get_technique_collection()
        if col and len(candidates) > 1:
            try:
                where_clause: dict = {"is_active": True}
                results = col.query(
                    query_texts=[hint],
                    n_results=min(top_k * 3, max(len(candidates), 1)),
                    where=where_clause,
                )
                ranked_ids = [int(x) for x in results["ids"][0]]
                id_score = {tid: idx for idx, tid in enumerate(ranked_ids)}
                candidates.sort(key=lambda t: id_score.get(t.id, 9999))
            except Exception as e:
                logger.debug("[Technique] ChromaDB query error: %s", e)

    return candidates[:top_k]


def get_technique_block(
    db: Session,
    universe_id: Optional[int] = None,
    hint: Optional[str] = None,
    scene_context: Optional[str] = None,
    top_k: int = 3,
) -> str:
    """
    Build Layer 6 block for Orchestrator user message.
    Queries ke_chuyen techniques + resolves their hau_ky triggers.
    Returns formatted Vietnamese text block.
    """
    # Query storytelling techniques
    ke_chuyen = query_techniques(
        db, universe_id=universe_id,
        tang="ke_chuyen",
        hint=hint or scene_context,
        top_k=top_k,
    )

    if not ke_chuyen:
        return ""

    # Resolve all triggered hau_ky techniques
    triggered_names: set = set()
    for t in ke_chuyen:
        for name in (t.triggers_hau_ky or []):
            triggered_names.add(name)

    hau_ky_map: dict = {}
    if triggered_names:
        hau_ky_list = (
            db.query(CinematicTechnique)
            .filter(
                CinematicTechnique.is_active == True,
                CinematicTechnique.tang == TechniqueTang.hau_ky,
                CinematicTechnique.name.in_(list(triggered_names)),
            )
            .all()
        )
        hau_ky_map = {t.name: t for t in hau_ky_list}

    # Build block
    lines = ["=== KỸ XẢO (Cinematic Techniques — Layer 6) ==="]

    for t in ke_chuyen:
        lines.append(f"\n[{t.nhom.value.upper()}] {t.name}")
        lines.append(f"  Cơ chế: {t.co_che}")
        if t.cam_xuc:
            lines.append(f"  Cảm xúc: {t.cam_xuc}")
        if t.khi_nao_dung:
            lines.append(f"  Khi nào dùng: {t.khi_nao_dung}")
        if t.ket_hop_tot_voi:
            lines.append(f"  Kết hợp tốt với: {', '.join(t.ket_hop_tot_voi)}")
        if t.khong_dung_voi:
            lines.append(f"  Tránh dùng khi: {', '.join(t.khong_dung_voi)}")

        # Triggered hau_ky
        triggered = [hau_ky_map[n] for n in (t.triggers_hau_ky or []) if n in hau_ky_map]
        if triggered:
            lines.append("  → Hậu kỳ tự động:")
            for h in triggered:
                cmd = f" | FFmpeg: `{h.ffmpeg_command}`" if h.ffmpeg_command else ""
                lines.append(f"    • [{h.nhom.value}] {h.name}{cmd}")
                if h.co_che:
                    lines.append(f"      {h.co_che}")

    lines.append(
        "\nYÊU CẦU: Viết cảnh tích hợp các kỹ xảo trên. "
        "Ghi rõ trong timeline JSON: transition, audio_effect, color_grade, text_effect."
    )
    return "\n".join(lines)


def get_technique_stats(db: Session) -> dict:
    total = db.query(CinematicTechnique).filter(CinematicTechnique.is_active == True).count()
    ke_chuyen = db.query(CinematicTechnique).filter(
        CinematicTechnique.is_active == True,
        CinematicTechnique.tang == TechniqueTang.ke_chuyen,
    ).count()
    hau_ky = db.query(CinematicTechnique).filter(
        CinematicTechnique.is_active == True,
        CinematicTechnique.tang == TechniqueTang.hau_ky,
    ).count()
    col = _get_technique_collection()
    chroma_indexed = 0
    if col:
        try:
            chroma_indexed = col.count()
        except Exception:
            pass
    return {
        "total": total,
        "ke_chuyen": ke_chuyen,
        "hau_ky": hau_ky,
        "chroma_indexed": chroma_indexed,
    }


# ── Chatbot parse ──────────────────────────────────────────────────────────────

async def parse_technique_from_description(description: str) -> dict:
    """
    AI-parse a free-text technique description into a CinematicTechnique draft JSON.
    """
    from services.gemini_service import generate_text

    prompt = f"""Mày là chuyên gia kỹ xảo điện ảnh và hậu kỳ video.

Người dùng mô tả một kỹ xảo họ quan sát được:
"{description}"

Phân tích và trả về JSON hợp lệ (không có markdown, không có giải thích):
{{
  "name": "Tên kỹ xảo ngắn gọn (tiếng Việt, 2-5 từ)",
  "tang": "ke_chuyen hoặc hau_ky",
  "nhom": "một trong: slow_reveal|false_ending|pov_shift|time_compression|contrast_cut|callback|cliffhanger_noi_tap|chuyen_canh|am_thanh|mau_sac|chu_do_hoa",
  "co_che": "Giải thích cơ chế tâm lý / kỹ thuật — TẠI SAO nó hoạt động (1-3 câu)",
  "cam_xuc": "Cảm xúc khán giả khi nhận kỹ xảo này",
  "khi_nao_dung": "Bối cảnh và thời điểm nên dùng",
  "ket_hop_tot_voi": ["Tên kỹ xảo khác phối hợp tốt"],
  "khong_dung_voi": ["Cảnh hoặc ngữ cảnh không nên dùng"],
  "triggers_hau_ky": ["Nếu tang=ke_chuyen, liệt kê tên kỹ xảo hau_ky nào nên kèm theo"],
  "ffmpeg_command": "Nếu tang=hau_ky và có thể suy ra lệnh FFmpeg, ghi vào đây. Ví dụ: afade=t=out:st={{frame}}:d=0.1. Nếu không biết để null",
  "ffmpeg_notes": "Ghi chú thêm về cách dùng FFmpeg nếu có"
}}"""

    raw = await generate_text(prompt, temperature=0.3)
    raw = raw.strip()
    if raw.startswith("```"):
        raw = raw.split("```")[1]
        if raw.startswith("json"):
            raw = raw[4:]
    try:
        return json.loads(raw.strip())
    except json.JSONDecodeError:
        import re
        m = re.search(r"\{.*\}", raw, re.DOTALL)
        if m:
            return json.loads(m.group())
        raise ValueError(f"AI không trả về JSON hợp lệ: {raw[:200]}")


# ── Default Seed ───────────────────────────────────────────────────────────────

# Complete set of techniques from the spec.
# Hậu kỳ (Tầng B) are seeded first so Tầng A can reference them by name in triggers_hau_ky.
_DEFAULT_HAU_KY: list[dict] = [
    # ── Chuyển cảnh ─────────────────────────────────────────────────────────────
    {
        "name": "Cut thẳng", "tang": "hau_ky", "nhom": "chuyen_canh",
        "co_che": "Cắt trực tiếp không hiệu ứng — tạo cảm giác hành động nhanh, thực tế, không sến.",
        "cam_xuc": "Căng thẳng, tốc độ, sự kiện đang xảy ra",
        "khi_nao_dung": "Cảnh hành động nhanh, đối thoại căng, reveal bất ngờ",
        "ket_hop_tot_voi": ["Contrast cut", "POV shift"],
        "khong_dung_voi": ["Kết thúc giai đoạn", "cảnh hồi tưởng buồn"],
        "ffmpeg_command": None,
        "ffmpeg_notes": "Default — không cần lệnh đặc biệt. Ghép thẳng hai cảnh.",
    },
    {
        "name": "Fade to black", "tang": "hau_ky", "nhom": "chuyen_canh",
        "co_che": "Màn hình tối dần — tạo cảm giác kết thúc, cái chết, bước ngoặt lớn.",
        "cam_xuc": "Kết thúc giai đoạn, cái chết, mất mát, nghiêm trọng",
        "khi_nao_dung": "Kết thúc act, cái chết nhân vật, chuyển giai đoạn thời gian",
        "ket_hop_tot_voi": ["False ending", "Time compression"],
        "khong_dung_voi": ["Cảnh hài hước", "cảnh năng lượng cao"],
        "ffmpeg_command": "fade=t=out:st={start}:d=0.5,fade=t=in:st=0:d=0.5",
        "ffmpeg_notes": "Thay {start} bằng giây bắt đầu fade. Duration 0.5s là chuẩn.",
    },
    {
        "name": "Whip pan", "tang": "hau_ky", "nhom": "chuyen_canh",
        "co_che": "Quét camera ngang tốc độ cao — tạo motion blur chuyển cảnh. Năng lượng cao, hài hước.",
        "cam_xuc": "Năng lượng cao, bất ngờ, hài hước",
        "khi_nao_dung": "POV shift, chuyển góc nhìn đột ngột, contrast cut năng lượng",
        "ket_hop_tot_voi": ["POV shift", "Contrast cut"],
        "khong_dung_voi": ["Cảnh buồn", "Fade to black"],
        "ffmpeg_command": "minterpolate=fps=60:mi_mode=blend,unsharp=5:5:2:5:5:0",
        "ffmpeg_notes": "Cần stock footage whip pan hoặc tạo blur artificially. Thay bằng zoom blur nếu cần.",
    },
    {
        "name": "Zoom punch", "tang": "hau_ky", "nhom": "chuyen_canh",
        "co_che": "Zoom vào nhanh đột ngột — nhấn mạnh điểm quan trọng, tạo shock micro.",
        "cam_xuc": "Nhấn mạnh, quan trọng, bất ngờ",
        "khi_nao_dung": "Reveal thông tin quan trọng, mặt nhân vật lúc shock, số liệu gây sốc",
        "ket_hop_tot_voi": ["Silence đột ngột", "Cliffhanger nội tập"],
        "khong_dung_voi": ["Cảnh bình thường không có điểm nhấn"],
        "ffmpeg_command": "zoompan=z='if(lte(zoom,1.0),1.5,max(1.001,zoom-0.0015))':d=25:s=hd1080",
        "ffmpeg_notes": "Tốc độ zoom điều chỉnh bằng d= (số frame). d=10 = nhanh, d=25 = vừa.",
    },
    {
        "name": "Match cut", "tang": "hau_ky", "nhom": "chuyen_canh",
        "co_che": "Cắt giữa 2 cảnh có hình dạng/chuyển động giống nhau — tạo liên tưởng visual mạnh.",
        "cam_xuc": "Ẩn dụ, liên tưởng, thế giới song song",
        "khi_nao_dung": "So sánh 2 nhân vật, trước-sau, ẩn dụ cuộc đời",
        "ket_hop_tot_voi": ["Time compression", "Callback"],
        "khong_dung_voi": ["Cảnh không có điểm tương đồng visual"],
        "ffmpeg_command": None,
        "ffmpeg_notes": "Thực hiện trong edit — ghép 2 clip có composition giống nhau tại điểm cắt.",
    },
    # ── Âm thanh ────────────────────────────────────────────────────────────────
    {
        "name": "Whoosh", "tang": "hau_ky", "nhom": "am_thanh",
        "co_che": "Tiếng vèo chuyển cảnh — não tự động hiểu 'chuyện tiếp theo'. Tốc độ cao, năng lượng.",
        "cam_xuc": "Tốc độ, chuyển tiếp nhanh",
        "khi_nao_dung": "Transition nhanh, time lapse, montage",
        "ket_hop_tot_voi": ["Whip pan", "Time compression", "Cut thẳng"],
        "khong_dung_voi": ["Cảnh buồn", "Kết thúc"],
        "ffmpeg_command": "amix=inputs=2:duration=first",
        "ffmpeg_notes": "Mix whoosh.mp3 vào audio track tại frame chuyển cảnh.",
    },
    {
        "name": "Heartbeat", "tang": "hau_ky", "nhom": "am_thanh",
        "co_che": "Tiếng tim đập — kích hoạt stress response sinh lý. Tăng tension hiệu quả nhất.",
        "cam_xuc": "Hồi hộp, nguy hiểm, tension tăng dần",
        "khi_nao_dung": "Build-up trước reveal, cảnh nguy hiểm, cliffhanger",
        "ket_hop_tot_voi": ["Cliffhanger nội tập", "Slow reveal"],
        "khong_dung_voi": ["Cảnh hài hước", "Cảnh vui vẻ"],
        "ffmpeg_command": "amix=inputs=2:duration=first",
        "ffmpeg_notes": "Mix heartbeat.mp3 bắt đầu từ giây cần build tension.",
    },
    {
        "name": "Silence đột ngột", "tang": "hau_ky", "nhom": "am_thanh",
        "co_che": "Cắt âm thanh đột ngột — não sẽ shock mạnh hơn bất kỳ âm thanh to nào. Khoảng trống âm thanh = drama.",
        "cam_xuc": "Shock, bàng hoàng, trong vắng",
        "khi_nao_dung": "Reveal phản bội, cái chết bất ngờ, POV shift cảm xúc mạnh",
        "ket_hop_tot_voi": ["POV shift", "Zoom punch"],
        "khong_dung_voi": ["Cảnh hài hước", "Cảnh vui vẻ"],
        "ffmpeg_command": "afade=t=out:st={frame_start}:d=0.1",
        "ffmpeg_notes": "Thay {frame_start} bằng giây cần cắt âm thanh. d=0.1 = cut gần như tức thì.",
    },
    {
        "name": "Echo giảm dần", "tang": "hau_ky", "nhom": "am_thanh",
        "co_che": "Tiếng vang nhỏ dần — cảm giác xa dần, kết thúc, quá khứ phai nhạt.",
        "cam_xuc": "Xa cách, kết thúc, hoài niệm",
        "khi_nao_dung": "Kết thúc cảnh, hồi tưởng, nhân vật rời đi",
        "ket_hop_tot_voi": ["Callback", "Fade to black"],
        "khong_dung_voi": ["Cảnh hành động", "Cảnh năng lượng cao"],
        "ffmpeg_command": "aecho=0.8:0.88:60:0.4",
        "ffmpeg_notes": "Điều chỉnh delay=60 (ms) và decay=0.4 theo cảm xúc cần thiết.",
    },
    # ── Màu sắc ─────────────────────────────────────────────────────────────────
    {
        "name": "Desaturate", "tang": "hau_ky", "nhom": "mau_sac",
        "co_che": "Giảm bão hòa màu — não liên kết với buồn, nghèo, quá khứ, ký ức.",
        "cam_xuc": "Buồn, nghèo nàn, quá khứ, ký ức",
        "khi_nao_dung": "Cảnh hồi tưởng, trước-sau (before = desaturate), giai đoạn nghèo",
        "ket_hop_tot_voi": ["Fade to black", "Echo giảm dần"],
        "khong_dung_voi": ["Cảnh thành công", "Cảnh vui vẻ"],
        "ffmpeg_command": "eq=saturation=0.3",
        "ffmpeg_notes": "saturation=0 = trắng đen hoàn toàn. saturation=0.3 = gần xám, còn một chút màu.",
    },
    {
        "name": "Warm tone", "tang": "hau_ky", "nhom": "mau_sac",
        "co_che": "Tone ấm vàng/cam — não liên kết với thành công, sung túc, hạnh phúc.",
        "cam_xuc": "Thành công, ấm áp, sung túc, hiện tại tốt đẹp",
        "khi_nao_dung": "Cảnh đỉnh cao, cảnh hạnh phúc, giai đoạn thành công",
        "ket_hop_tot_voi": ["Callback", "Contrast cut"],
        "khong_dung_voi": ["Cảnh nguy hiểm", "Cảnh nghèo"],
        "ffmpeg_command": "colortemperature=temperature=7500",
        "ffmpeg_notes": "Hoặc dùng: curves=r='0 0 128 148 255 255':g='0 0 128 128 255 255':b='0 0 128 108 255 255'",
    },
    {
        "name": "Cool blue", "tang": "hau_ky", "nhom": "mau_sac",
        "co_che": "Tone lạnh xanh — não liên kết với nguy hiểm, lạnh lẽo, tương lai bất định.",
        "cam_xuc": "Nguy hiểm, lạnh lẽo, cô đơn, tương lai bất định",
        "khi_nao_dung": "Cảnh tương lai, cảnh nguy hiểm, giai đoạn biến cố",
        "ket_hop_tot_voi": ["Silence đột ngột", "High contrast"],
        "khong_dung_voi": ["Cảnh ấm áp gia đình", "Cảnh thành công"],
        "ffmpeg_command": "colortemperature=temperature=4500",
        "ffmpeg_notes": "Hoặc: curves=r='0 0 128 108 255 255':g='0 0 128 128 255 255':b='0 0 128 148 255 255'",
    },
    {
        "name": "High contrast", "tang": "hau_ky", "nhom": "mau_sac",
        "co_che": "Tăng contrast mạnh — tạo kịch tính, đối lập giai cấp, visual mạnh mẽ.",
        "cam_xuc": "Kịch tính, đối lập, giai cấp, quyền lực",
        "khi_nao_dung": "Cảnh đối đầu, giai cấp xã hội rõ rệt, khoảnh khắc kịch tính",
        "ket_hop_tot_voi": ["Cool blue", "Cut thẳng"],
        "khong_dung_voi": ["Cảnh nhẹ nhàng", "Cảnh hồi tưởng"],
        "ffmpeg_command": "eq=contrast=1.5:brightness=-0.1:saturation=1.2",
        "ffmpeg_notes": "contrast=1.5 đủ mạnh. Trên 2.0 sẽ burn highlights.",
    },
    # ── Chữ & đồ họa ────────────────────────────────────────────────────────────
    {
        "name": "Typewriter text", "tang": "hau_ky", "nhom": "chu_do_hoa",
        "co_che": "Chữ xuất hiện từng ký tự — tạo cảm giác bí ẩn đang được tiết lộ từng phần.",
        "cam_xuc": "Bí ẩn, hồi hộp, tiết lộ dần",
        "khi_nao_dung": "Slow reveal thông tin, tiết lộ bí mật, câu hook đầu tập",
        "ket_hop_tot_voi": ["Slow reveal", "Heartbeat"],
        "khong_dung_voi": ["Thông tin thông thường không cần drama"],
        "ffmpeg_command": "drawtext=fontfile=/path/to/font.ttf:text='{text}':enable='between(t,{start},{end})'",
        "ffmpeg_notes": "Cần script để vẽ từng ký tự một. Thay thế bằng After Effects nếu cần.",
    },
    {
        "name": "Shake text", "tang": "hau_ky", "nhom": "chu_do_hoa",
        "co_che": "Chữ rung lắc — tạo cảm giác nguy hiểm, cấp bách, hệ thống đang sụp đổ.",
        "cam_xuc": "Nguy hiểm, cấp bách, hệ thống lung lay",
        "khi_nao_dung": "Cảnh nguy hiểm cấp bách, cảnh cảnh báo, cảnh hệ thống lung lay",
        "ket_hop_tot_voi": ["Heartbeat", "Cool blue"],
        "khong_dung_voi": ["Thông tin bình thường"],
        "ffmpeg_command": "drawtext=...:x='w/2+random(1)*10-5':y='h/2+random(2)*10-5'",
        "ffmpeg_notes": "Dùng random() để tạo rung ngẫu nhiên. Giá trị 10-5 = biên độ rung.",
    },
    {
        "name": "Counter đếm", "tang": "hau_ky", "nhom": "chu_do_hoa",
        "co_che": "Số đếm ngược/lên — kích thích dopamine, khán giả muốn xem đến hết để thấy kết quả.",
        "cam_xuc": "Kỳ vọng, dopamine, tiến trình",
        "khi_nao_dung": "Tiến trình (ngày 1/2/3...), đếm ngược reveal, số tiền tăng dần",
        "ket_hop_tot_voi": ["Time compression", "Warm tone"],
        "khong_dung_voi": ["Cảnh cảm xúc thuần túy không liên quan số liệu"],
        "ffmpeg_command": "drawtext=fontfile=/path/to/font.ttf:text='%{expr_int_format\\:n\\:d\\:0}':fontsize=48",
        "ffmpeg_notes": "Dùng biến frame n để tạo counter. Cần tính toán frame/số tương ứng.",
    },
    {
        "name": "Highlight đỏ", "tang": "hau_ky", "nhom": "chu_do_hoa",
        "co_che": "Viền/nền đỏ xung quanh thông tin — tạo cảm giác cảnh báo, nguy hiểm, quan trọng.",
        "cam_xuc": "Cảnh báo, quan trọng, nguy hiểm",
        "khi_nao_dung": "Số liệu gây sốc, cảnh báo quan trọng, thông tin cốt lõi cần nhấn mạnh",
        "ket_hop_tot_voi": ["Zoom punch", "Shake text"],
        "khong_dung_voi": ["Thông tin không quan trọng"],
        "ffmpeg_command": "drawbox=x={x}:y={y}:w={w}:h={h}:color=red@0.3:t=fill,drawbox=x={x}:y={y}:w={w}:h={h}:color=red:t=3",
        "ffmpeg_notes": "t=fill = nền mờ. t=3 = viền dày 3px. Điều chỉnh x,y,w,h theo vị trí text.",
    },
]

_DEFAULT_KE_CHUYEN: list[dict] = [
    {
        "name": "Slow reveal", "tang": "ke_chuyen", "nhom": "slow_reveal",
        "co_che": "Giấu thông tin, hé lộ từng phần nhỏ — khai thác Zeigarnik effect: não ghét bỏ dở, sẽ tiếp tục xem để hoàn chỉnh mảnh ghép.",
        "cam_xuc": "Tò mò, hồi hộp, không thể tắt",
        "khi_nao_dung": "Khi muốn giữ tension dài — reveal bí mật, thân phận, kết quả của nỗ lực",
        "ket_hop_tot_voi": ["Heartbeat", "Typewriter text", "Cliffhanger nội tập"],
        "khong_dung_voi": ["Cảnh hài hước", "Thông tin cần truyền đạt nhanh"],
        "triggers_hau_ky": ["Typewriter text", "Heartbeat"],
    },
    {
        "name": "False ending", "tang": "ke_chuyen", "nhom": "false_ending",
        "co_che": "Tạo cảm giác tập sắp kết thúc (khán giả sắp tắt) rồi bổ sung twist mới — buộc họ xem thêm. Tăng watch time 15-25%.",
        "cam_xuc": "Ngạc nhiên, bị lừa theo cách dễ chịu, muốn xem tiếp",
        "khi_nao_dung": "Giữa tập khi muốn giữ chân khán giả sắp rời đi, hoặc cuối tập để dẫn sang tập sau",
        "ket_hop_tot_voi": ["Silence đột ngột", "Fade to black"],
        "khong_dung_voi": ["Cảnh mở đầu — khán giả chưa đầu tư"],
        "triggers_hau_ky": ["Fade to black", "Silence đột ngột"],
    },
    {
        "name": "POV shift", "tang": "ke_chuyen", "nhom": "pov_shift",
        "co_che": "Đổi góc nhìn đột ngột — khán giả nhìn thấy sự việc qua mắt nhân vật khác, tạo empathy và thông tin mới bất ngờ.",
        "cam_xuc": "Empathy, bất ngờ, thay đổi cảm xúc 180 độ",
        "khi_nao_dung": "Khi muốn tạo empathy với nhân vật phụ, khi muốn reveal thông tin mà nhân vật chính chưa biết",
        "ket_hop_tot_voi": ["Whip pan", "Silence đột ngột"],
        "khong_dung_voi": ["Cảnh kể chuyện tuyến tính đơn giản"],
        "triggers_hau_ky": ["Whip pan", "Silence đột ngột"],
    },
    {
        "name": "Time compression", "tang": "ke_chuyen", "nhom": "time_compression",
        "co_che": "Nhảy thời gian nhanh — timelapse cảm xúc. Cho khán giả thấy kết quả của nỗ lực dài mà không buồn tẻ.",
        "cam_xuc": "Tiến trình, thành tích, kỳ vọng",
        "khi_nao_dung": "Biến đổi lớn (trước-sau), quá trình xây dựng dài, timelapse ngày tháng",
        "ket_hop_tot_voi": ["Whoosh", "Counter đếm", "Match cut"],
        "khong_dung_voi": ["Cảnh cần diễn biến chi tiết từng bước"],
        "triggers_hau_ky": ["Whoosh", "Counter đếm"],
    },
    {
        "name": "Contrast cut", "tang": "ke_chuyen", "nhom": "contrast_cut",
        "co_che": "Cắt sang cảnh đối lập hoàn toàn về cảm xúc/visual — tạo shock cognitive, hài hước hoặc phê phán xã hội.",
        "cam_xuc": "Shock, hài hước đen, phê phán, đối lập giai cấp",
        "khi_nao_dung": "Sau cảnh nghèo cắt sang giàu sang. Sau câu nói hoa mỹ cắt sang thực tế xấu xí.",
        "ket_hop_tot_voi": ["Cut thẳng", "High contrast", "Warm tone"],
        "khong_dung_voi": ["Cảnh cần duy trì một tone cảm xúc nhất quán"],
        "triggers_hau_ky": ["Cut thẳng", "High contrast"],
    },
    {
        "name": "Callback", "tang": "ke_chuyen", "nhom": "callback",
        "co_che": "Nhắc lại chi tiết từ tập/cảnh trước — kích hoạt memory reward khi khán giả nhận ra. Tăng series loyalty.",
        "cam_xuc": "Nhận ra, kết nối, thỏa mãn ('à, mình đã thấy cái này trước đó!')",
        "khi_nao_dung": "Giải thích chi tiết tưởng như vô nghĩa từ tập trước. Kết nối arc dài hạn.",
        "ket_hop_tot_voi": ["Warm tone", "Echo giảm dần", "Match cut"],
        "khong_dung_voi": ["Tập đầu tiên (chưa có gì để callback)"],
        "triggers_hau_ky": ["Warm tone", "Echo giảm dần"],
    },
    {
        "name": "Cliffhanger nội tập", "tang": "ke_chuyen", "nhom": "cliffhanger_noi_tap",
        "co_che": "Ngắt giữa chừng khi căng nhất — Zeigarnik effect đỉnh cao. Não không thể chấp nhận vòng lặp mở, bắt buộc xem tiếp.",
        "cam_xuc": "Không thể tắt, phải biết kết quả, bị trap hoàn hảo",
        "khi_nao_dung": "Khoảnh khắc căng nhất của tập — nhân vật sắp ra quyết định, sắp được reveal, sắp thua hoặc thắng",
        "ket_hop_tot_voi": ["Heartbeat", "Zoom punch", "Silence đột ngột"],
        "khong_dung_voi": ["Cảnh bình thường", "Đầu tập (chưa đủ investment)"],
        "triggers_hau_ky": ["Heartbeat", "Zoom punch", "Silence đột ngột"],
    },
]


def seed_default_techniques(db: Session) -> int:
    """
    Seed the default Kỹ Xảo library on first startup.
    Seeds Tầng B (hau_ky) first so Tầng A can reference them in triggers_hau_ky.
    Idempotent — skips if techniques already exist (checked by name).

    Returns number of techniques actually inserted.
    """
    existing_names = {
        t.name for t in db.query(CinematicTechnique).with_entities(CinematicTechnique.name).all()
    }
    inserted = 0

    # Seed hau_ky first
    for data in _DEFAULT_HAU_KY:
        if data["name"] not in existing_names:
            t = CinematicTechnique(
                name            = data["name"],
                tang            = TechniqueTang(data["tang"]),
                nhom            = TechniqueNhom(data["nhom"]),
                co_che          = data["co_che"],
                cam_xuc         = data.get("cam_xuc"),
                khi_nao_dung    = data.get("khi_nao_dung"),
                ket_hop_tot_voi = data.get("ket_hop_tot_voi", []),
                khong_dung_voi  = data.get("khong_dung_voi", []),
                triggers_hau_ky = [],
                ffmpeg_command  = data.get("ffmpeg_command"),
                ffmpeg_notes    = data.get("ffmpeg_notes"),
                is_active       = True,
            )
            db.add(t)
            inserted += 1

    db.commit()

    # Refresh existing names after hau_ky seed
    existing_names = {
        t.name for t in db.query(CinematicTechnique).with_entities(CinematicTechnique.name).all()
    }

    # Seed ke_chuyen (references hau_ky names in triggers_hau_ky)
    for data in _DEFAULT_KE_CHUYEN:
        if data["name"] not in existing_names:
            t = CinematicTechnique(
                name            = data["name"],
                tang            = TechniqueTang(data["tang"]),
                nhom            = TechniqueNhom(data["nhom"]),
                co_che          = data["co_che"],
                cam_xuc         = data.get("cam_xuc"),
                khi_nao_dung    = data.get("khi_nao_dung"),
                ket_hop_tot_voi = data.get("ket_hop_tot_voi", []),
                khong_dung_voi  = data.get("khong_dung_voi", []),
                triggers_hau_ky = data.get("triggers_hau_ky", []),
                ffmpeg_command  = None,
                ffmpeg_notes    = None,
                is_active       = True,
            )
            db.add(t)
            inserted += 1

    db.commit()

    if inserted > 0:
        print(f"[Technique] Seeded {inserted} default techniques")
        # Index newly seeded techniques
        new_techniques = db.query(CinematicTechnique).filter(CinematicTechnique.is_active == True).all()
        for t in new_techniques:
            index_technique(t)

    return inserted





