"""
NOVIVO Universe Engine — Pool Service (Hồ Tổng Hợp / Pooling Idea Engine)

4-bước xử lý:
  1. THU THẬP  — collect_signals(): quét toàn bộ module, tổng hợp tín hiệu mới
  2. LỌC & NÉN — filter_and_group(): AI Haiku loại bỏ trùng lặp, phân nhóm, xếp ưu tiên
  3. TỔNG HỢP  — synthesize_master_prompt(): AI Sonnet tạo MasterPrompt hoàn chỉnh
  4. SINH Ý TƯỞNG — generate_ideas(): multi-agent sinh 3 concept, Sonnet tổng hợp, Haiku QC

Push interface (mỗi module gọi để đẩy tín hiệu):
  push_signal(db, universe_id, nguon_module, loai_tin_hieu, noi_dung, ...)
"""

import json
import logging
import re
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import func
from sqlalchemy.orm import Session

from models.pool import (
    PoolSignal, MasterPrompt, IdeaResult,
    SignalType, SignalUrgency, SignalStatus, IdeaStatus,
)
from config import settings

logger = logging.getLogger(__name__)

# ── Module label map (nguon_module → display name) ────────────────────────────
MODULE_LABELS = {
    # Nhóm Nội Dung
    "quy_tac":       "Bộ Luật Máu",
    "thu_vien":      "Thư Viện 2 Kho",
    "dong_thoi_gian":"Dòng Thời Gian",
    "xa_hoi_van_vat":"Xã Hội Vạn Vật",
    "cong_nghe_loi": "Công Nghệ Lõi",
    "ky_xao":        "Kỹ Xảo",
    "he_tu_tuong":   "Hệ Tư Tưởng",
    "cam_xuc":       "Cảm Xúc",
    "su_kien":       "Sự Kiện Thực Tế",
    "nhan_khau":     "Nhân Khẩu Học",
    "chinh_tri":     "Quyền Lực & Giai Cấp",
    "tien_hoa":      "Cơ Cấu Tiến Hóa",
    "drama":         "Drama & Âu",
    "xa_hoi_hoc":    "Xã Hội Học",
    "he_thong_mo":   "Hệ Thống Mở",
    "gia_tri":       "Giá Trị & Chân Lý",
    # Nhóm Vận Hành
    "knowledge_graph":"Knowledge Graph",
    "failure_lib":    "Thư Viện Thất Bại",
    "canvas":         "Canvas Intelligence",
    "activity_trail": "Activity Trail",
    "nguoi_thay":     "Người Thầy (Learning)",
    # Nhóm Kỹ Thuật
    "timeline_node":  "Mạng Lưới Sống",
    "code_review":    "AI Code Review",
    "self_optim":     "Self Optimization",
    # Thủ công
    "manual":         "Founder (Thủ công)",
}

SIGNAL_TYPE_LABELS = {
    SignalType.co_hoi:    "Cơ Hội",
    SignalType.canh_bao:  "Cảnh Báo",
    SignalType.yeu_cau:   "Yêu Cầu",
    SignalType.ghi_nhan:  "Ghi Nhận",
    SignalType.mau_thuan: "Mâu Thuẫn",
    SignalType.tiem_nang: "Tiềm Năng",
}

URGENCY_LABELS = {
    SignalUrgency.khan_cap:   "🔴 Khẩn cấp",
    SignalUrgency.quan_trong: "🟡 Quan trọng",
    SignalUrgency.tham_khao:  "🟢 Tham khảo",
}


def _coerce_enum(enum_cls, value, field_name: str):
    if value is None or isinstance(value, enum_cls):
        return value
    try:
        return enum_cls(value)
    except Exception as exc:
        raise ValueError(f"Invalid {field_name}: {value}") from exc


def _as_list(value) -> list:
    if value is None:
        return []
    if isinstance(value, list):
        return value
    if isinstance(value, tuple):
        return list(value)
    if isinstance(value, str):
        return [v.strip() for v in value.replace("\n", ",").split(",") if v.strip()]
    return [value]


def _as_dict(value) -> dict:
    return value if isinstance(value, dict) else {}


# ──────────────────────────────────────────────────────────────────────────────
# PUSH INTERFACE — Các module khác gọi hàm này để đẩy tín hiệu vào Pool
# ──────────────────────────────────────────────────────────────────────────────

def push_signal(
    db: Session,
    universe_id: Optional[int],
    nguon_module: str,
    loai_tin_hieu: str,           # SignalType value string
    noi_dung: str,
    do_khan_cap: str = "tham_khao",
    de_xuat_hanh_dong: Optional[str] = None,
    du_lieu_ho_tro: Optional[dict] = None,
    tags: Optional[list] = None,
    is_real_time: bool = False,
) -> PoolSignal:
    """
    Đẩy 1 tín hiệu mới vào Pool. Bất kỳ module nào cũng có thể gọi hàm này.
    Là điểm entry duy nhất để tạo PoolSignal.
    """
    # Generate pool_id: POOL_XXXX
    last = db.query(func.max(PoolSignal.id)).scalar() or 0
    pool_id = f"POOL_{last + 1:04d}"

    signal = PoolSignal(
        pool_id=pool_id,
        universe_id=universe_id,
        nguon_module=nguon_module,
        loai_tin_hieu=_coerce_enum(SignalType, loai_tin_hieu, "loai_tin_hieu"),
        do_khan_cap=_coerce_enum(SignalUrgency, do_khan_cap, "do_khan_cap"),
        noi_dung=noi_dung,
        de_xuat_hanh_dong=de_xuat_hanh_dong,
        du_lieu_ho_tro=_as_dict(du_lieu_ho_tro),
        tags=_as_list(tags),
        is_real_time=is_real_time,
        status=SignalStatus.pending,
    )
    db.add(signal)
    db.commit()
    db.refresh(signal)
    logger.info("[Pool] New signal %s from %s (%s)", pool_id, nguon_module, loai_tin_hieu)
    return signal


# ──────────────────────────────────────────────────────────────────────────────
# CRUD
# ──────────────────────────────────────────────────────────────────────────────

def get_signals(
    db: Session,
    universe_id: Optional[int] = None,
    status: Optional[str] = None,
    loai: Optional[str] = None,
    do_khan_cap: Optional[str] = None,
    nguon_module: Optional[str] = None,
    search: Optional[str] = None,
    limit: int = 100,
    offset: int = 0,
):
    q = db.query(PoolSignal)
    if universe_id:
        q = q.filter(PoolSignal.universe_id == universe_id)
    if status:
        q = q.filter(PoolSignal.status == _coerce_enum(SignalStatus, status, "status"))
    if loai:
        q = q.filter(PoolSignal.loai_tin_hieu == _coerce_enum(SignalType, loai, "loai"))
    if do_khan_cap:
        q = q.filter(PoolSignal.do_khan_cap == _coerce_enum(SignalUrgency, do_khan_cap, "do_khan_cap"))
    if nguon_module:
        q = q.filter(PoolSignal.nguon_module == nguon_module)
    if search:
        pattern = f"%{search}%"
        q = q.filter(
            PoolSignal.noi_dung.ilike(pattern) |
            PoolSignal.de_xuat_hanh_dong.ilike(pattern) |
            PoolSignal.pool_id.ilike(pattern)
        )
    return q.order_by(PoolSignal.do_khan_cap.asc(), PoolSignal.created_at.desc()).offset(offset).limit(limit).all()


def get_signal(db: Session, signal_id: int) -> Optional[PoolSignal]:
    return db.query(PoolSignal).filter(PoolSignal.id == signal_id).first()


def update_signal_status(db: Session, signal_id: int, new_status: str) -> Optional[PoolSignal]:
    s = db.query(PoolSignal).filter(PoolSignal.id == signal_id).first()
    if s:
        s.status = _coerce_enum(SignalStatus, new_status, "status")
        db.commit()
        db.refresh(s)
    return s


def update_signal(db: Session, signal_id: int, data: dict) -> Optional[PoolSignal]:
    """Edit signal content fields (noi_dung, de_xuat_hanh_dong, do_khan_cap, loai_tin_hieu, tags)."""
    s = db.query(PoolSignal).filter(PoolSignal.id == signal_id).first()
    if not s:
        return None
    allowed = ("noi_dung", "de_xuat_hanh_dong", "do_khan_cap", "loai_tin_hieu", "tags", "is_real_time")
    for key, val in data.items():
        if key in allowed and val is not None:
            if key == "do_khan_cap":
                val = _coerce_enum(SignalUrgency, val, key)
            elif key == "loai_tin_hieu":
                val = _coerce_enum(SignalType, val, key)
            elif key == "tags":
                val = _as_list(val)
            setattr(s, key, val)
    db.commit()
    db.refresh(s)
    return s


def delete_signal(db: Session, signal_id: int) -> bool:
    s = db.query(PoolSignal).filter(PoolSignal.id == signal_id).first()
    if s:
        db.delete(s)
        db.commit()
        return True
    return False


def batch_update_status(db: Session, signal_ids: list[int], new_status: str) -> int:
    """Update status of multiple signals at once. Returns count updated."""
    count = 0
    for sid in signal_ids:
        s = db.query(PoolSignal).filter(PoolSignal.id == sid).first()
        if s:
            s.status = _coerce_enum(SignalStatus, new_status, "status")
            count += 1
    db.commit()
    return count


def delete_archived(db: Session, universe_id: Optional[int] = None) -> int:
    """Delete all archived signals (cleanup). Returns count deleted."""
    q = db.query(PoolSignal).filter(PoolSignal.status == SignalStatus.archived)
    if universe_id:
        q = q.filter(PoolSignal.universe_id == universe_id)
    count = q.count()
    q.delete(synchronize_session=False)
    db.commit()
    return count


def get_stats(
    db: Session, universe_id: Optional[int] = None) -> dict:
    q = db.query(PoolSignal)
    if universe_id:
        q = q.filter(PoolSignal.universe_id == universe_id)
    total = q.count()
    pending    = q.filter(PoolSignal.status == SignalStatus.pending).count()
    processed  = q.filter(PoolSignal.status == SignalStatus.processed).count()
    used       = q.filter(PoolSignal.status == SignalStatus.used).count()
    archived   = q.filter(PoolSignal.status == SignalStatus.archived).count()
    failed     = q.filter(PoolSignal.status == SignalStatus.failed).count()
    khan_cap   = q.filter(PoolSignal.do_khan_cap == SignalUrgency.khan_cap,
                           PoolSignal.status == SignalStatus.pending).count()
    quan_trong = q.filter(PoolSignal.do_khan_cap == SignalUrgency.quan_trong,
                           PoolSignal.status == SignalStatus.pending).count()
    tham_khao  = q.filter(PoolSignal.do_khan_cap == SignalUrgency.tham_khao,
                           PoolSignal.status == SignalStatus.pending).count()
    # Module breakdown
    from sqlalchemy import text
    module_q = q.filter(PoolSignal.status == SignalStatus.pending)
    module_counts = {}
    for s in module_q.all():
        lbl = MODULE_LABELS.get(s.nguon_module, s.nguon_module)
        module_counts[lbl] = module_counts.get(lbl, 0) + 1

    last_mp = (
        db.query(MasterPrompt)
        .filter(MasterPrompt.universe_id == universe_id if universe_id else True)
        .order_by(MasterPrompt.created_at.desc())
        .first()
    ) if universe_id else (
        db.query(MasterPrompt).order_by(MasterPrompt.created_at.desc()).first()
    )

    return {
        "total": total,
        "pending": pending,
        "processed": processed,
        "used": used,
        "archived": archived,
        "failed": failed,
        "khan_cap": khan_cap,
        "quan_trong": quan_trong,
        "tham_khao": tham_khao,
        "module_breakdown": dict(sorted(module_counts.items(), key=lambda x: -x[1])[:8]),
        "last_master_prompt": {
            "id": last_mp.id,
            "created_at": last_mp.created_at.isoformat(),
            "token_count": last_mp.token_count,
            "ideas_generated": last_mp.ideas_generated,
        } if last_mp else None,
    }


def get_master_prompts(db: Session, universe_id: Optional[int] = None, limit: int = 20):
    q = db.query(MasterPrompt)
    if universe_id:
        q = q.filter(MasterPrompt.universe_id == universe_id)
    return q.order_by(MasterPrompt.created_at.desc()).limit(limit).all()


def delete_master_prompt(db: Session, mp_id: int) -> bool:
    """Delete a master prompt and its associated ideas."""
    mp = db.query(MasterPrompt).filter(MasterPrompt.id == mp_id).first()
    if not mp:
        return False
    # Cascade delete ideas
    db.query(IdeaResult).filter(IdeaResult.master_prompt_id == mp_id).delete(synchronize_session=False)
    # Reset signals that were linked to this MP
    db.query(PoolSignal).filter(PoolSignal.master_prompt_id == mp_id).update(
        {PoolSignal.master_prompt_id: None}, synchronize_session=False
    )
    db.delete(mp)
    db.commit()
    return True


def get_recent_activity(db: Session, universe_id: Optional[int] = None, limit: int = 15) -> dict:
    """Return latest signals and ideas for activity feed."""
    sq = db.query(PoolSignal)
    iq = db.query(IdeaResult)
    if universe_id:
        sq = sq.filter(PoolSignal.universe_id == universe_id)
        iq = iq.join(MasterPrompt, IdeaResult.master_prompt_id == MasterPrompt.id).filter(
            MasterPrompt.universe_id == universe_id
        )
    recent_signals = sq.order_by(PoolSignal.created_at.desc()).limit(limit).all()
    recent_ideas = iq.order_by(IdeaResult.created_at.desc()).limit(10).all()
    return {
        "signals": [_signal_out(s) for s in recent_signals],
        "ideas": [_idea_out(i) for i in recent_ideas],
    }


def get_master_prompt(db: Session, mp_id: int) -> Optional[MasterPrompt]:
    return db.query(MasterPrompt).filter(MasterPrompt.id == mp_id).first()


def get_ideas(db: Session, universe_id: Optional[int] = None, status: Optional[str] = None,
              concept_label: Optional[str] = None, limit: int = 30):
    q = db.query(IdeaResult)
    if universe_id:
        q = q.filter(IdeaResult.universe_id == universe_id)
    if status:
        q = q.filter(IdeaResult.status == _coerce_enum(IdeaStatus, status, "status"))
    if concept_label:
        q = q.filter(IdeaResult.concept_label == concept_label)
    return q.order_by(IdeaResult.created_at.desc()).limit(limit).all()


def delete_idea(db: Session, idea_id: int) -> bool:
    idea = db.query(IdeaResult).filter(IdeaResult.id == idea_id).first()
    if not idea:
        return False
    db.delete(idea)
    db.commit()
    return True


def set_idea_status(db: Session, idea_id: int, new_status: str, why: Optional[str] = None) -> Optional[IdeaResult]:
    idea = db.query(IdeaResult).filter(IdeaResult.id == idea_id).first()
    if idea:
        idea.status = _coerce_enum(IdeaStatus, new_status, "status")
        if why:
            idea.why_chosen = why
        db.commit()
        db.refresh(idea)
    return idea


# ──────────────────────────────────────────────────────────────────────────────
# BƯỚC 2 — LỌC & NÉN (AI Haiku)
# ──────────────────────────────────────────────────────────────────────────────

async def filter_and_group(signals: list[PoolSignal]) -> dict:
    """
    Haiku đọc toàn bộ signals, loại trùng lặp, xếp nhóm ưu tiên.
    Returns { "group_a": [...ids], "group_b": [...ids], "group_c": [...ids], "summary": str }
    """
    from services.gemini_service import generate_text

    if not signals:
        return {"group_a": [], "group_b": [], "group_c": [], "summary": "Không có tín hiệu nào"}

    lines = []
    for s in signals:
        urgency_label = {"khan_cap": "🔴", "quan_trong": "🟡", "tham_khao": "🟢"}.get(
            s.do_khan_cap.value if hasattr(s.do_khan_cap, 'value') else s.do_khan_cap, "🟢"
        )
        lines.append(
            f"[{s.pool_id}] {urgency_label} [{s.nguon_module}] "
            f"({s.loai_tin_hieu}) — {s.noi_dung[:200]}"
        )

    signal_text = "\n".join(lines)

    prompt = f"""Bạn là AI lọc tín hiệu thông minh của hệ thống NOVIVO.

Dưới đây là {len(signals)} tín hiệu mới trong Hồ Ý Tưởng (Pool):

{signal_text}

NHIỆM VỤ:
1. Loại bỏ các tín hiệu trùng lặp (giữ lại 1 tín hiệu đại diện)
2. Loại bỏ tín hiệu yếu / không liên quan đến sáng tạo nội dung
3. Phân nhóm theo độ ưu tiên:
   - Nhóm A: Cần xử lý NGAY HÔM NAY (khan cấp + quan trọng nhất)
   - Nhóm B: Quan trọng nhưng chưa khẩn (cần xử lý trong tuần)
   - Nhóm C: Lưu để tham khảo (có thể bỏ qua lần này)

OUTPUT JSON (chỉ JSON, không giải thích thêm):
{{
  "group_a": ["POOL_XXX", "POOL_YYY"],
  "group_b": ["POOL_ZZZ"],
  "group_c": ["POOL_AAA", "POOL_BBB"],
  "duplicates_removed": ["POOL_CCC"],
  "summary": "Tóm tắt ngắn gọn về nhóm A và lý do ưu tiên"
}}"""

    try:
        raw = await generate_text(prompt, temperature=0.3)
        m = re.search(r'\{.*\}', raw, re.DOTALL)
        if m:
            return json.loads(m.group())
    except Exception as e:
        logger.warning("[Pool] filter_and_group AI failed: %s", e)

    # Fallback: classify by urgency
    group_a, group_b, group_c = [], [], []
    for s in signals:
        urgency = s.do_khan_cap.value if hasattr(s.do_khan_cap, 'value') else str(s.do_khan_cap)
        if urgency == "khan_cap":
            group_a.append(s.pool_id)
        elif urgency == "quan_trong":
            group_b.append(s.pool_id)
        else:
            group_c.append(s.pool_id)
    return {
        "group_a": group_a, "group_b": group_b, "group_c": group_c,
        "duplicates_removed": [],
        "summary": f"Phân loại tự động: {len(group_a)} khẩn, {len(group_b)} quan trọng, {len(group_c)} tham khảo",
    }


# ──────────────────────────────────────────────────────────────────────────────
# BƯỚC 3 — TỔNG HỢP MASTER PROMPT (AI Sonnet / Gemini Flash)
# ──────────────────────────────────────────────────────────────────────────────

async def synthesize_master_prompt(
    db: Session,
    universe_id: int,
    signal_ids: Optional[list[int]] = None,
    episode_ref: Optional[str] = None,
) -> MasterPrompt:
    """
    Tổng hợp signals thành MasterPrompt.
    Nếu signal_ids=None thì lấy tất cả signals pending của universe.
    """
    from services.gemini_service import generate_text

    # Lấy signals
    q = db.query(PoolSignal).filter(PoolSignal.status == SignalStatus.pending)
    if universe_id:
        q = q.filter(PoolSignal.universe_id == universe_id)
    if signal_ids:
        q = q.filter(PoolSignal.id.in_(signal_ids))
    signals = q.order_by(PoolSignal.do_khan_cap.asc(), PoolSignal.created_at.desc()).all()

    if not signals:
        raise ValueError("Không có tín hiệu pending nào để tổng hợp")

    # Lọc & nhóm
    grouped = await filter_and_group(signals)
    group_a_ids = grouped.get("group_a", [])

    # Lấy signals nhóm A cho master prompt body
    group_a_signals = [s for s in signals if s.pool_id in group_a_ids]
    all_included = signals if not group_a_signals else group_a_signals

    # Lấy thông tin universe
    from models.universe import Universe
    universe = db.query(Universe).filter(Universe.id == universe_id).first()
    uni_name = universe.name if universe else f"Universe #{universe_id}"
    uni_phase = getattr(universe, 'phase', 'unknown') if universe else 'unknown'

    # Build signal blocks
    signal_blocks = []
    for s in all_included:
        module_display = MODULE_LABELS.get(s.nguon_module, s.nguon_module)
        signal_blocks.append(
            f"[{s.loai_tin_hieu.upper() if hasattr(s.loai_tin_hieu, 'upper') else s.loai_tin_hieu}] "
            f"«{module_display}»\n{s.noi_dung}"
            + (f"\n→ Đề xuất: {s.de_xuat_hanh_dong}" if s.de_xuat_hanh_dong else "")
            + (f"\n→ Dữ liệu: {json.dumps(s.du_lieu_ho_tro, ensure_ascii=False)}" if s.du_lieu_ho_tro else "")
        )
    signal_text = "\n\n".join(signal_blocks)

    ep_line = f"— TẬP {episode_ref}" if episode_ref else "— TẠO Ý TƯỞNG MỚI"

    synthesis_prompt = f"""Bạn là AI tổng hợp ngữ cảnh của hệ thống NOVIVO.

Vũ trụ: {uni_name} (giai đoạn: {uni_phase})
{f'Tập tham chiếu: {episode_ref}' if episode_ref else ''}
Số tín hiệu: {len(all_included)}

TÍN HIỆU TỪ CÁC MODULE:
{signal_text}

NHIỆM VỤ: Tổng hợp tất cả thông tin trên thành 1 MASTER PROMPT ngắn gọn, súc tích.
Master Prompt phải:
1. Mô tả trạng thái hiện tại của vũ trụ (phase, căng thẳng đang có)
2. Liệt kê tất cả tín hiệu quan trọng theo nhóm module
3. Chỉ rõ CƠ HỘI NHẬN THẤY (tín hiệu nào kết hợp được)
4. Ghi rõ NHIỆM VỤ CHO PHÒNG SÁNG TẠO

Format Master Prompt:
───────────────────────────────────────────
MASTER PROMPT — {uni_name} {ep_line}
───────────────────────────────────────────
TRẠNG THÁI VŨ TRỤ:
[...]

TÍN HIỆU TỪ MODULE:
[...]

CƠ HỘI NHẬN THẤY:
[...]

NHIỆM VỤ CHO PHÒNG SÁNG TẠO:
[...]
───────────────────────────────────────────"""

    try:
        body = await generate_text(synthesis_prompt, temperature=0.5)
    except Exception as e:
        logger.error("[Pool] Master prompt synthesis failed: %s", e)
        body = f"[AUTO-GENERATED]\nVũ trụ: {uni_name}\n\nTÍN HIỆU:\n{signal_text}"

    # Count tokens (approx)
    token_count = len(body.split()) * 4 // 3

    mp = MasterPrompt(
        universe_id=universe_id,
        episode_ref=episode_ref,
        signal_ids=[s.id for s in all_included],
        signal_count=len(all_included),
        urgent_count=sum(1 for s in all_included
                         if (s.do_khan_cap.value if hasattr(s.do_khan_cap, 'value') else s.do_khan_cap) == "khan_cap"),
        important_count=sum(1 for s in all_included
                            if (s.do_khan_cap.value if hasattr(s.do_khan_cap, 'value') else s.do_khan_cap) == "quan_trong"),
        token_count=token_count,
        body=body,
        synthesis_notes=grouped.get("summary", ""),
        ideas_generated=0,
    )
    db.add(mp)
    db.flush()

    # Update signal statuses
    for s in all_included:
        s.status = SignalStatus.processed
        s.master_prompt_id = mp.id
    db.commit()
    db.refresh(mp)

    logger.info("[Pool] MasterPrompt #%d created: %d signals, ~%d tokens",
                mp.id, len(all_included), token_count)
    return mp


# ──────────────────────────────────────────────────────────────────────────────
# BƯỚC 4 — SINH Ý TƯỞNG (Multi-agent Phòng Sáng Tạo)
# ──────────────────────────────────────────────────────────────────────────────

async def generate_ideas(db: Session, master_prompt_id: int) -> list[IdeaResult]:
    """
    Từ 1 MasterPrompt, gọi multi-agent để sinh 3 concept khác nhau,
    Sonnet tổng hợp chọn 1 tốt nhất, Haiku QC, trả về danh sách IdeaResult.
    """
    from services.gemini_service import generate_text
    import asyncio

    mp = db.query(MasterPrompt).filter(MasterPrompt.id == master_prompt_id).first()
    if not mp:
        raise ValueError(f"MasterPrompt #{master_prompt_id} không tồn tại")

    context = mp.body

    # Agent 1: Script Concepter — 3 concept kịch bản khác nhau
    async def run_script_agent():
        prompt = f"""{context}

NHIỆM VỤ (Script Concepter — Gemini Flash):
Viết 3 CONCEPT KỊCH BẢN KHÁC NHAU cho tập này. Mỗi concept phải:
- Có tiêu đề hấp dẫn
- Có hook 3 giây đầu
- Có cấu trúc 3 hồi cơ bản
- Giải quyết ít nhất 1-2 tín hiệu từ Pool
- Phù hợp với giai đoạn vũ trụ hiện tại

Format mỗi concept:
## Concept [A/B/C]: [Tiêu đề]
Hook: ...
Cấu trúc: ...
Tín hiệu giải quyết: ...
Điểm mạnh: ..."""
        return await generate_text(prompt, temperature=0.85)

    # Agent 2: Trend Researcher — Phân tích video viral tương tự
    async def run_trend_agent():
        prompt = f"""{context}

NHIỆM VỤ (Trend Researcher — Gemini Flash):
Phân tích 3-5 loại video đang viral có thể áp dụng cho tập này.
Với mỗi trend:
- Mô tả format/cấu trúc trend
- Tại sao nó viral
- Cách áp dụng vào ngữ cảnh vũ trụ này
- Rủi ro nếu làm không khéo

Format:
## Trend [số]: [Tên trend]
Format: ...
Tại sao viral: ...
Áp dụng vào vũ trụ: ...
Rủi ro: ..."""
        return await generate_text(prompt, temperature=0.7)

    # Agent 3: Opportunity Analyzer — Cơ hội ẩn
    async def run_opportunity_agent():
        prompt = f"""{context}

NHIỆM VỤ (Opportunity Analyzer — Gemini Flash):
Phân tích các CƠ HỘI ẨN trong tập hợp tín hiệu trên.
Tìm các kết hợp không ai nghĩ đến:
- 2-3 tín hiệu kết hợp tạo ra "đòn bẩy" gì?
- Có "điểm giao" nào giữa cảm xúc khán giả + trend + giai đoạn vũ trụ?
- Cơ hội nào chỉ xuất hiện lúc này, sau 1 tuần sẽ hết?

Format:
## Cơ hội [số]: [Mô tả ngắn]
Kết hợp tín hiệu: ...
Đòn bẩy: ...
Thời hạn: ..."""
        return await generate_text(prompt, temperature=0.75)

    # Chạy 3 agents song song
    try:
        script_raw, trend_raw, opportunity_raw = await asyncio.gather(
            run_script_agent(), run_trend_agent(), run_opportunity_agent(),
            return_exceptions=True
        )
    except Exception as e:
        logger.error("[Pool] Multi-agent generation failed: %s", e)
        script_raw = trend_raw = opportunity_raw = ""

    def _safe(r): return r if isinstance(r, str) else f"[Agent error: {r}]"
    script_raw = _safe(script_raw)
    trend_raw = _safe(trend_raw)
    opportunity_raw = _safe(opportunity_raw)

    # Sonnet tổng hợp — chọn concept tốt nhất + bổ sung trend + opportunity
    synthesis_prompt = f"""{context}

═══ OUTPUT TỪ 3 AGENTS ═══

📝 SCRIPT CONCEPTER:
{script_raw}

📈 TREND RESEARCHER:
{trend_raw}

🔍 OPPORTUNITY ANALYZER:
{opportunity_raw}

═══ NHIỆM VỤ TỔNG HỢP ═══
Bạn là AI tổng hợp (Sonnet).

1. Chọn Concept tốt nhất từ Script Concepter (A, B, hoặc C)
2. Lồng ghép insight từ Trend Researcher vào concept đó
3. Tích hợp cơ hội ẩn từ Opportunity Analyzer
4. Tạo ra 1 KẾT QUẢ CUỐI cùng hoàn chỉnh:

## KẾT QUẢ TỔNG HỢP CUỐI
Concept được chọn: [A/B/C] — Lý do: ...
Tiêu đề: ...
Hook (3 giây): ...
Cấu trúc đầy đủ: ...
Trend áp dụng: ...
Cơ hội ẩn khai thác: ...
Tín hiệu Pool được giải quyết: ...
Điểm kỳ vọng: Retention ___%, Share ___%, Comment sâu ___% """

    try:
        final_idea = await generate_text(synthesis_prompt, temperature=0.6)
    except Exception as e:
        logger.error("[Pool] Synthesis failed: %s", e)
        final_idea = script_raw[:3000]

    # Haiku QC
    qc_prompt = f"""Kiểm tra nhanh concept sau theo checklist NOVIVO:

{final_idea[:2000]}

Checklist:
[ ] Có hook rõ ràng trong 3 giây đầu
[ ] Có cấu trúc 3 hồi
[ ] Phù hợp giai đoạn vũ trụ  
[ ] Giải quyết ít nhất 1 tín hiệu từ Pool
[ ] Không vi phạm Bộ Luật Máu

Trả lời: PASS hoặc FAIL + lý do ngắn (1-2 câu)"""

    try:
        qc_result = await generate_text(qc_prompt, temperature=0.2)
        qc_passed = "PASS" in qc_result.upper()
    except Exception:
        qc_result = "QC chưa chạy được"
        qc_passed = None

    # Lưu 3 IdeaResult: Script Concepts, Trend Research, Final (tổng hợp)
    ideas = []
    for label, agent_role, body, is_final in [
        ("Concept", "Script Concepter (Flash)", script_raw, False),
        ("Trend",   "Trend Researcher (Flash)",  trend_raw, False),
        ("Final",   "Tổng Hợp (Sonnet)",        final_idea, True),
    ]:
        idea = IdeaResult(
            master_prompt_id=mp.id,
            universe_id=mp.universe_id,
            concept_label=label,
            agent_role=agent_role,
            title=f"{'Ý Tưởng Cuối' if is_final else label} — {datetime.now(timezone.utc).strftime('%d/%m %H:%M')}",
            body=body,
            signals_addressed=mp.signal_ids,
            qc_notes=qc_result if is_final else None,
            qc_passed=qc_passed if is_final else None,
            status=IdeaStatus.draft,
        )
        db.add(idea)
        ideas.append(idea)

    mp.ideas_generated = (mp.ideas_generated or 0) + 3
    db.commit()
    for i in ideas:
        db.refresh(i)

    logger.info("[Pool] Generated %d ideas from MasterPrompt #%d", len(ideas), mp.id)
    return ideas


# ──────────────────────────────────────────────────────────────────────────────
# FULL ENGINE RUN — Chạy toàn bộ 4 bước trong 1 lần
# ──────────────────────────────────────────────────────────────────────────────

async def run_full_engine(
    db: Session,
    universe_id: int,
    episode_ref: Optional[str] = None,
    signal_ids: Optional[list[int]] = None,
) -> dict:
    """
    Chạy toàn bộ pipeline:
    Thu thập → Lọc → MasterPrompt → Sinh Ý Tưởng
    Returns { "master_prompt": {...}, "ideas": [...] }
    """
    mp = await synthesize_master_prompt(db, universe_id, signal_ids=signal_ids, episode_ref=episode_ref)
    ideas = await generate_ideas(db, mp.id)

    return {
        "master_prompt": _mp_out(mp),
        "ideas": [_idea_out(i) for i in ideas],
    }


# ──────────────────────────────────────────────────────────────────────────────
# OUTPUT HELPERS
# ──────────────────────────────────────────────────────────────────────────────

def _signal_out(s: PoolSignal) -> dict:
    return {
        "id": s.id,
        "pool_id": s.pool_id,
        "universe_id": s.universe_id,
        "nguon_module": s.nguon_module,
        "nguon_label": MODULE_LABELS.get(s.nguon_module, s.nguon_module),
        "loai_tin_hieu": s.loai_tin_hieu.value if hasattr(s.loai_tin_hieu, 'value') else s.loai_tin_hieu,
        "do_khan_cap": s.do_khan_cap.value if hasattr(s.do_khan_cap, 'value') else s.do_khan_cap,
        "noi_dung": s.noi_dung,
        "de_xuat_hanh_dong": s.de_xuat_hanh_dong,
        "du_lieu_ho_tro": s.du_lieu_ho_tro or {},
        "tags": s.tags or [],
        "status": s.status.value if hasattr(s.status, 'value') else s.status,
        "is_real_time": s.is_real_time,
        "master_prompt_id": s.master_prompt_id,
        "created_at": s.created_at.isoformat() if s.created_at else None,
        "updated_at": s.updated_at.isoformat() if s.updated_at else None,
    }


def _mp_out(mp: MasterPrompt) -> dict:
    return {
        "id": mp.id,
        "universe_id": mp.universe_id,
        "episode_ref": mp.episode_ref,
        "signal_ids": mp.signal_ids or [],
        "signal_count": mp.signal_count,
        "urgent_count": mp.urgent_count,
        "important_count": mp.important_count,
        "token_count": mp.token_count,
        "body": mp.body,
        "synthesis_notes": mp.synthesis_notes,
        "ideas_generated": mp.ideas_generated,
        "selected_idea_id": mp.selected_idea_id,
        "created_at": mp.created_at.isoformat() if mp.created_at else None,
    }


def _idea_out(i: IdeaResult) -> dict:
    return {
        "id": i.id,
        "master_prompt_id": i.master_prompt_id,
        "universe_id": i.universe_id,
        "concept_label": i.concept_label,
        "agent_role": i.agent_role,
        "title": i.title,
        "body": i.body,
        "signals_addressed": i.signals_addressed or [],
        "why_chosen": i.why_chosen,
        "qc_notes": i.qc_notes,
        "qc_passed": i.qc_passed,
        "status": i.status.value if hasattr(i.status, 'value') else i.status,
        "created_at": i.created_at.isoformat() if i.created_at else None,
    }
