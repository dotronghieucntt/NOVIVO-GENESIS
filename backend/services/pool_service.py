"""
NOVIVO GENESIS Universe Engine — Pool Service (Hồ Tổng Hợp / Pooling Idea Engine)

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

from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from models.pool import (
    PoolSignal, MasterPrompt, IdeaResult,
    SignalType, SignalUrgency, SignalStatus, IdeaStatus,
)
from config import settings
from models.script import Script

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
    "community":     "Cộng Đồng",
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
    "nhan_vat":       "Hồ Sơ Nhân Vật",
    "bi_an":          "Bí Ẩn Chưa Giải",
    "bien_nien_su":   "Biên Niên Sử",
    "platform":       "Thuật Toán Nền Tảng",
    "trend_alert":    "Trend Spotter",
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
# STEP 1 — THU THẬP: collect_signals()
# Quét các module đã setup, đẩy tín hiệu mới vào Pool. Chống trùng bằng source_ref.
# ──────────────────────────────────────────────────────────────────────────────

def collect_signals(db: Session, universe_id: Optional[int], force: bool = False) -> dict:
    """
    Bước 1 THU THẬP — quét các module nguồn đã có data, tự đẩy tín hiệu vào Pool.

    - Chống trùng: mỗi tín hiệu lưu du_lieu_ho_tro["source_ref"] = "<module>:<id>".
      Trước khi collect, load các ref đã có của universe vào set; skip nếu trùng.
    - force=True: bỏ qua dedup (đẩy lại tất cả thành tín hiệu pending mới).
    - Mỗi collector bọc try/except riêng — 1 module lỗi không làm sập batch.

    Returns: { collected, skipped, by_module, total_pending }
    """
    if not universe_id:
        return {"collected": 0, "skipped": 0, "by_module": {}, "total_pending": 0,
                "error": "universe_id is required"}

    # Lazy import (match codebase pattern — tránh import-cycle lúc module load)
    from models.universe import (
        ViralRule, FailureEntry, UniverseSociety, Universe, UniverseCharacter,
        ViralFormula, FormulaSaturation, CinematicTechnique, PlatformRule,
        PlatformRuleType,
    )
    from models.realworld_event import RealWorldEvent, EventStatus
    from models.community import CommunitySignal, SignalStatus as CommSignalStatus
    from models.open_system import IdeaProposal
    from models.power_map import PowerMap
    from models.audience_profile import AudienceProfile
    from models.timeline_node import TimelineNode, NodeStatus, NodeType
    from models.int_library import LoreMystery, LoreChronicleEvent, LoreStatus
    from models.drama import DramaConfig
    from models.department import TrendAlert

    now = datetime.now(timezone.utc)

    def _val(value):
        return value.value if hasattr(value, "value") else value

    def _short(value, limit=240):
        text = str(value or "").strip()
        if len(text) <= limit:
            return text
        return text[:limit].rsplit(" ", 1)[0].rstrip(" ,.;:—–-") + "..."

    def _list(value):
        return value if isinstance(value, list) else []

    def _active_flag(item):
        if not isinstance(item, dict):
            return False
        return item.get("active", item.get("is_active", True)) is not False

    def _metric_dict(entity_type, entity_id, **kwargs):
        data = {"entity_type": entity_type, "entity_id": entity_id}
        data.update({k: v for k, v in kwargs.items() if v is not None})
        return data

    # ── Load existing source_refs for dedup ───────────────────────────────────
    if force:
        existing_refs: set = set()
    else:
        rows = db.query(PoolSignal.du_lieu_ho_tro).filter(
            PoolSignal.universe_id == universe_id
        ).all()
        existing_refs = {
            r[0].get("source_ref") for r in rows
            if isinstance(r[0], dict) and r[0].get("source_ref")
        }

    collected = 0
    skipped = 0
    by_module: dict = {}

    def _emit(module_key, ref, loai, urgency, noi_dung, de_xuat=None, tags=None, du_lieu=None):
        """Helper: dedup-check rồi push_signal. Nonlocal counters."""
        nonlocal collected, skipped
        if not noi_dung or not noi_dung.strip():
            return
        if not force and ref in existing_refs:
            skipped += 1
            return
        data = {"source_ref": ref}
        if isinstance(du_lieu, dict):
            data.update(du_lieu)
        try:
            push_signal(
                db=db,
                universe_id=universe_id,
                nguon_module=module_key,
                loai_tin_hieu=loai,
                do_khan_cap=urgency,
                noi_dung=noi_dung.strip(),
                de_xuat_hanh_dong=de_xuat,
                tags=tags or [module_key, "auto_collect"],
                du_lieu_ho_tro=data,
            )
        except Exception as exc:
            logger.warning("[Pool] collect push failed (%s/%s): %s", module_key, ref, exc)
            return
        existing_refs.add(ref)
        collected += 1
        by_module[module_key] = by_module.get(module_key, 0) + 1

    # ── Collector 1: quy_tac (Bộ Luật Máu / ViralRule active) ─────────────────
    try:
        rules = db.query(ViralRule).filter(
            ViralRule.is_active.is_(True),
            or_(ViralRule.universe_id == universe_id, ViralRule.universe_id.is_(None)),
        ).order_by(ViralRule.priority.desc()).limit(10).all()
        for r in rules:
            cat = r.category.value if r.category else "rule"
            _emit(
                "quy_tac", f"quy_tac:{r.id}", SignalType.ghi_nhan, SignalUrgency.tham_khao,
                noi_dung=f"Bộ Luật Máu [{cat}]: {r.title} — {(r.description or '')[:200]}",
                de_xuat="Đảm bảo kịch bản tuân thủ luật này.",
            )
    except Exception as exc:
        logger.warning("[Pool] collect quy_tac failed: %s", exc)

    # ── Collector 2: failure_lib (Thư Viện Thất Bại / FailureEntry active) ────
    try:
        fails = db.query(FailureEntry).filter(
            FailureEntry.is_active.is_(True),
            or_(FailureEntry.universe_id == universe_id, FailureEntry.universe_id.is_(None)),
        ).order_by(FailureEntry.created_at.desc()).limit(15).all()
        for f in fails:
            ftype = f.failure_type.value if f.failure_type else "fail"
            noi_dung = f"Thất bại cần tránh [{ftype}]: {f.title} — Bài học: {(f.lesson or '')[:200]}"
            de_xuat = None
            if f.never_again:
                de_xuat = f"TRÁNH: {f.never_again}"
            elif f.root_cause:
                de_xuat = f"Nguyên nhân gốc: {f.root_cause[:200]}"
            _emit(
                "failure_lib", f"failure_lib:{f.id}", SignalType.canh_bao, SignalUrgency.quan_trong,
                noi_dung=noi_dung, de_xuat=de_xuat,
            )
    except Exception as exc:
        logger.warning("[Pool] collect failure_lib failed: %s", exc)

    # ── Collector 3: su_kien (Sự Kiện Thực Tế / RealWorldEvent active) ────────
    try:
        evs = db.query(RealWorldEvent).filter(
            RealWorldEvent.status.in_([EventStatus.detected, EventStatus.matched, EventStatus.approved]),
        ).order_by(RealWorldEvent.created_at.desc()).limit(20).all()
        for ev in evs:
            if ev.expires_at and ev.expires_at < now:
                continue  # cửa sổ thời gian đã qua
            tw = ev.time_window_hours or 48
            noi_dung = f"Sự kiện thực tế: {ev.title}"
            if ev.summary:
                noi_dung += f" — {ev.summary[:200]}"
            if ev.social_emotion:
                noi_dung += f" | Cảm xúc xã hội: {ev.social_emotion}"
            _emit(
                "su_kien", f"su_kien:{ev.id}",
                SignalType.canh_bao if ev.is_sensitive else SignalType.co_hoi,
                SignalUrgency.khan_cap if tw <= 24 else SignalUrgency.quan_trong,
                noi_dung=noi_dung,
                de_xuat=f"Phản hồi trong {tw}h — chọn góc độ phù hợp cho vũ trụ.",
            )
    except Exception as exc:
        logger.warning("[Pool] collect su_kien failed: %s", exc)

    # ── Collector 4: community (Cộng Đồng / CommunitySignal queued) ───────────
    try:
        csigs = db.query(CommunitySignal).filter(
            CommunitySignal.universe_id == universe_id,
            CommunitySignal.status == CommSignalStatus.queued,
        ).order_by(CommunitySignal.priority_score.desc()).limit(20).all()
        for s in csigs:
            body = s.idea_summary or s.pattern or (s.comment_text or "")[:150]
            plat = s.platform.value if s.platform else "social"
            _emit(
                "community", f"community:{s.id}", SignalType.yeu_cau,
                SignalUrgency.quan_trong if (s.priority_score or 0) >= 50 else SignalUrgency.tham_khao,
                noi_dung=f"Yêu cầu từ cộng đồng [{plat}]: {body}",
                de_xuat="Ưu tiên cho kịch bản gần nhất theo mong đợi khán giả.",
            )
    except Exception as exc:
        logger.warning("[Pool] collect community failed: %s", exc)

    # ── Collector 5: he_thong_mo (Hệ Thống Mở / IdeaProposal PENDING|HAY) ─────
    try:
        props = db.query(IdeaProposal).filter(
            or_(IdeaProposal.universe_id == universe_id, IdeaProposal.universe_id.is_(None)),
            IdeaProposal.founder_verdict.in_(["PENDING", "HAY"]),
        ).order_by(IdeaProposal.ai_confidence.desc()).limit(15).all()
        for p in props:
            _emit(
                "he_thong_mo", f"he_thong_mo:{p.id}", SignalType.tiem_nang,
                SignalUrgency.quan_trong if (p.ai_confidence or 5) >= 7 else SignalUrgency.tham_khao,
                noi_dung=f"Ý tưởng mở [{p.founder_verdict}]: {p.title} — {(p.description or '')[:200]}",
                de_xuat=(f"Góc độ tiềm năng: {p.potential_angle}" if p.potential_angle else None),
            )
    except Exception as exc:
        logger.warning("[Pool] collect he_thong_mo failed: %s", exc)

    # ── Collector 6: chinh_tri (Quyền Lực / PowerMap — 1 row/universe) ────────
    try:
        pm = db.query(PowerMap).filter(PowerMap.universe_id == universe_id).first()
        if pm and pm.conflict_faction_a:
            stakes = pm.conflict_stakes or "nguồn lực / quyền lực"
            noi_dung = (
                f"Xung đột quyền lực: [{pm.conflict_faction_a}] VS "
                f"[{pm.conflict_faction_b or '?'}] — Cân bằng: {pm.conflict_balance or 'không rõ'}. "
                f"Đang đe dọa: {stakes}"
            )
            _emit(
                "chinh_tri", f"chinh_tri:u{universe_id}", SignalType.mau_thuan, SignalUrgency.quan_trong,
                noi_dung=noi_dung,
                de_xuat="Khai thác xung đột này làm động lực drama cho kịch bản.",
            )
    except Exception as exc:
        logger.warning("[Pool] collect chinh_tri failed: %s", exc)

    # ── Collector 7: nhan_khau (Nhân Khẩu Học / AudienceProfile — 1 row) ──────
    try:
        ap = db.query(AudienceProfile).filter(AudienceProfile.universe_id == universe_id).first()
        if ap and (ap.deepest_desires or ap.biggest_fears):
            parts = []
            if ap.deepest_desires:
                parts.append("Mong muốn sâu sắc: " + ", ".join(ap.deepest_desires[:3]))
            if ap.biggest_fears:
                parts.append("Nỗi sợ lớn nhất: " + ", ".join(ap.biggest_fears[:3]))
            _emit(
                "nhan_khau", f"nhan_khau:u{universe_id}", SignalType.yeu_cau, SignalUrgency.tham_khao,
                noi_dung="Insight khán giả — " + " | ".join(parts),
                de_xuat=(f"Động lực xem: {ap.watch_motivation}" if ap.watch_motivation else None),
            )
    except Exception as exc:
        logger.warning("[Pool] collect nhan_khau failed: %s", exc)

    # ── Collector 8: xa_hoi_van_vat (Xã Hội Vạn Vật / UniverseSociety — 1 row) ─
    try:
        soc = db.query(UniverseSociety).filter(UniverseSociety.universe_id == universe_id).first()
        if soc:
            parts = []
            if soc.laws_supreme_taboo:
                parts.append(f"Taboo tối thượng: {soc.laws_supreme_taboo}")
            if soc.enemy_external:
                parts.append(f"Kẻ thù bên ngoài: {soc.enemy_external}")
            if soc.enemy_internal:
                parts.append(f"Kẻ thù bên trong: {soc.enemy_internal}")
            if parts:
                _emit(
                    "xa_hoi_van_vat", f"xa_hoi_van_vat:u{universe_id}",
                    SignalType.mau_thuan, SignalUrgency.tham_khao,
                    noi_dung="Cấu trúc xã hội vạn vật — " + " | ".join(parts),
                    de_xuat="Dùng taboo / kẻ thù làm nguồn mâu thuẫn cho kịch bản.",
                )
    except Exception as exc:
        logger.warning("[Pool] collect xa_hoi_van_vat failed: %s", exc)

    universe = db.query(Universe).filter(Universe.id == universe_id).first()

    # ── Collector 9: trend_alert (Trend Spotter / high-fit alerts) ───────────────
    try:
        trends = db.query(TrendAlert).filter(
            or_(TrendAlert.universe_id == universe_id, TrendAlert.universe_id.is_(None)),
            TrendAlert.opportunity_score >= 7,
            TrendAlert.used_in_session_id.is_(None),
        ).order_by(TrendAlert.opportunity_score.desc(), TrendAlert.scanned_at.desc()).limit(5).all()
        for t in trends:
            score = float(t.opportunity_score or 0)
            scanned_at = t.scanned_at
            is_recent = bool(scanned_at and scanned_at.tzinfo and (now - scanned_at).total_seconds() <= 72 * 3600)
            urgency = SignalUrgency.khan_cap if score >= 9 and is_recent else SignalUrgency.quan_trong if score >= 8 else SignalUrgency.tham_khao
            _emit(
                "trend_alert", f"trend_alert:{t.id}", SignalType.co_hoi, urgency,
                noi_dung=f"Trend đang nổi: {t.trend_title} — Score {score:g}/10. {_short(t.trend_description or t.universe_fit)}",
                de_xuat=t.recommended_action or "Chuyển trend này thành hook hoặc format thử nghiệm cho tập gần nhất.",
                tags=["trend", "time_sensitive", "department"],
                du_lieu=_metric_dict("trend_alert", t.id, score=score, scanned_at=str(scanned_at) if scanned_at else None),
            )
    except Exception as exc:
        logger.warning("[Pool] collect trend_alert failed: %s", exc)

    # ── Collector 10: drama (DramaConfig active pain / controversy / red-lines) ──
    try:
        dc = db.query(DramaConfig).filter(DramaConfig.universe_id == universe_id).first()
        if dc:
            for idx, pain in enumerate([p for p in _list(dc.pain_points) if _active_flag(p)][:2]):
                pain_text = pain.get("pain") or pain.get("universe_expression")
                if not pain_text:
                    continue
                _emit(
                    "drama", f"drama_config:{dc.id}:pain:{idx}", SignalType.co_hoi, SignalUrgency.quan_trong,
                    noi_dung=f"Nỗi đau drama có thể phản chiếu: {_short(pain_text)}"
                             + (f" — Trong vũ trụ: {_short(pain.get('universe_expression'), 160)}" if pain.get("universe_expression") else ""),
                    de_xuat="Biến nỗi đau này thành lựa chọn khó, mất mát hoặc va chạm cảm xúc trong tập tới.",
                    tags=["drama", "pain_point"],
                    du_lieu=_metric_dict("drama_pain", dc.id, index=idx, demographic=pain.get("demographic_group")),
                )
            for idx, q in enumerate([q for q in _list(dc.controversy_questions) if _active_flag(q)][:2]):
                question = q.get("question")
                if not question:
                    continue
                _emit(
                    "drama", f"drama_config:{dc.id}:controversy:{idx}", SignalType.mau_thuan, SignalUrgency.quan_trong,
                    noi_dung=f"Câu hỏi chia phe: {_short(question)}"
                             + (f" | Phe A: {_short(q.get('side_a'), 120)}" if q.get("side_a") else "")
                             + (f" | Phe B: {_short(q.get('side_b'), 120)}" if q.get("side_b") else ""),
                    de_xuat="Gieo tranh cãi có kiểm soát để hai phe đều có lý, không biến thành đúng/sai đơn giản.",
                    tags=["drama", "controversy", str(q.get("type") or "")],
                    du_lieu=_metric_dict("drama_controversy", dc.id, index=idx, type=q.get("type")),
                )
            unresolved_topics = [t for t in _list(dc.active_topics) if isinstance(t, dict) and not t.get("resolved")]
            for idx, topic in enumerate(unresolved_topics[:2]):
                intensity = int(topic.get("intensity") or 0)
                _emit(
                    "drama", f"drama_config:{dc.id}:topic:{idx}", SignalType.tiem_nang,
                    SignalUrgency.quan_trong if intensity >= 7 else SignalUrgency.tham_khao,
                    noi_dung=f"Chủ đề căng thẳng đang active: {_short(topic.get('topic'))} — intensity {intensity}/10",
                    de_xuat="Tiếp tục đẩy chủ đề này bằng một tình huống cụ thể hoặc chuẩn bị payoff.",
                    tags=["drama", "active_topic"],
                    du_lieu=_metric_dict("drama_topic", dc.id, index=idx, intensity=intensity),
                )
            red_lines = _list(dc.red_line_log)
            if red_lines:
                red = red_lines[-1]
                if isinstance(red, dict):
                    detail = red.get("detail") or red.get("violation_type")
                    if detail:
                        _emit(
                            "drama", f"drama_config:{dc.id}:redline:{len(red_lines) - 1}",
                            SignalType.canh_bao, SignalUrgency.khan_cap,
                            noi_dung=f"Cảnh báo ranh giới đỏ drama: {_short(detail)}",
                            de_xuat="Không lặp lại pattern này khi sinh ý tưởng/kịch bản mới.",
                            tags=["drama", "red_line"],
                            du_lieu=_metric_dict("drama_red_line", dc.id, index=len(red_lines) - 1, violation_type=red.get("violation_type")),
                        )
    except Exception as exc:
        logger.warning("[Pool] collect drama failed: %s", exc)

    # ── Collector 11: timeline_node (Mạng Lưới Sống / potential branches) ───────
    try:
        nodes = db.query(TimelineNode).filter(
            TimelineNode.universe_id == universe_id,
            TimelineNode.status.in_([NodeStatus.potential, NodeStatus.happened]),
        ).order_by(TimelineNode.probability_pct.desc(), TimelineNode.updated_at.desc(), TimelineNode.order_hint.asc()).limit(12).all()
        emitted = 0
        for n in nodes:
            node_type = _val(n.node_type)
            status = _val(n.status)
            seeds = _list(n.seeds_planted) + _list(n.seeds_harvested)
            is_candidate = status == NodeStatus.potential.value or node_type in {NodeType.branch.value, NodeType.main.value} or bool(seeds or n.consequences)
            if not is_candidate or not (n.description or n.agent_reasoning or n.consequences or seeds):
                continue
            loai = SignalType.mau_thuan if n.power_balance_after or n.consequences else SignalType.tiem_nang
            urgency = SignalUrgency.quan_trong if (n.probability_pct or 0) >= 70 or seeds or n.consequences else SignalUrgency.tham_khao
            _emit(
                "timeline_node", f"timeline_node:{n.id}", loai, urgency,
                noi_dung=f"Hướng timeline: {n.title} — {node_type}/{status}, xác suất {n.probability_pct or 0}%. {_short(n.description or n.agent_reasoning or n.consequences)}",
                de_xuat="Cân nhắc dùng node này làm hướng đi tập kế tiếp, đặc biệt nếu có seed/consequence cần xử lý.",
                tags=["timeline", node_type, status] + (["seed"] if seeds else []),
                du_lieu=_metric_dict("timeline_node", n.id, probability_pct=n.probability_pct, node_type=node_type, status=status),
            )
            emitted += 1
            if emitted >= 8:
                break
    except Exception as exc:
        logger.warning("[Pool] collect timeline_node failed: %s", exc)

    # ── Collector 12: bi_an (LoreMystery active open loops) ─────────────────────
    try:
        mysteries = db.query(LoreMystery).filter(
            LoreMystery.universe_id == universe_id,
            LoreMystery.status == LoreStatus.active.value,
            LoreMystery.tension_level >= 6,
        ).order_by(LoreMystery.tension_level.desc(), LoreMystery.updated_at.desc()).limit(5).all()
        for m in mysteries:
            clues = _list(m.clues)
            theories = _list(m.audience_theories)
            _emit(
                "bi_an", f"lore_mystery:{m.id}", SignalType.tiem_nang,
                SignalUrgency.quan_trong if (m.tension_level or 0) >= 8 else SignalUrgency.tham_khao,
                noi_dung=f"Bí ẩn chưa giải: {m.title} — tension {m.tension_level}/10. {_short(m.description)}"
                         + (f" | Manh mối: {_short(clues[0], 120)}" if clues else ""),
                de_xuat="Gieo thêm một manh mối nhỏ hoặc payoff từng phần; không giải toàn bộ nếu chưa đến thời điểm.",
                tags=["mystery", "open_loop", "lore"],
                du_lieu=_metric_dict("lore_mystery", m.id, tension_level=m.tension_level, clues=len(clues), theories=len(theories)),
            )
    except Exception as exc:
        logger.warning("[Pool] collect bi_an failed: %s", exc)

    # ── Collector 13: nhan_vat (UniverseCharacter canon state) ───────────────────
    try:
        primary_roles = {"protagonist", "antagonist", "supreme", "prophet", "angel"}
        chars = db.query(UniverseCharacter).filter(
            UniverseCharacter.universe_id == universe_id,
        ).order_by(UniverseCharacter.created_at.desc()).limit(30).all()
        ranked = sorted(chars, key=lambda c: (0 if _val(c.role) in primary_roles else 1, c.id))[:5]
        for c in ranked:
            role = _val(c.role)
            status = c.last_status or ""
            desc = c.description or ""
            if not (status.strip() or desc.strip()):
                continue
            status_lower = status.lower()
            conflict_words = ("phản", "bí mật", "đe dọa", "mâu thuẫn", "chết", "mất", "thù", "đối đầu")
            has_conflict = any(word in status_lower for word in conflict_words)
            _emit(
                "nhan_vat", f"character:{c.id}", SignalType.mau_thuan if has_conflict else SignalType.tiem_nang,
                SignalUrgency.quan_trong if role in primary_roles or status else SignalUrgency.tham_khao,
                noi_dung=f"Nhân vật canon [{role}]: {c.name} — {_short(status or desc)}",
                de_xuat="Khai thác trạng thái canon của nhân vật này; không bịa lệch quan hệ/vai trò nếu chưa có tín hiệu mới.",
                tags=["character", "continuity", str(role)],
                du_lieu=_metric_dict("character", c.id, role=role, is_alive=c.is_alive, first_ep=c.first_ep),
            )
    except Exception as exc:
        logger.warning("[Pool] collect nhan_vat failed: %s", exc)

    # ── Collector 14: cong_nghe_loi (ViralFormula active formulas) ──────────────
    try:
        formulas = db.query(ViralFormula).filter(
            ViralFormula.is_active.is_(True),
            or_(ViralFormula.universe_id == universe_id, ViralFormula.universe_id.is_(None)),
            ViralFormula.saturation != FormulaSaturation.saturated,
        ).order_by(ViralFormula.actual_watch_rate.desc().nullslast(), ViralFormula.reference_views.desc().nullslast(), ViralFormula.use_count.asc()).limit(5).all()
        for f in formulas:
            ftype = _val(f.formula_type)
            urgency = SignalUrgency.quan_trong if f.universe_id == universe_id or (f.actual_watch_rate or 0) >= 0.5 or (f.reference_views or 0) >= 100000 else SignalUrgency.tham_khao
            _emit(
                "cong_nghe_loi", f"viral_formula:{f.id}", SignalType.co_hoi, urgency,
                noi_dung=f"Công thức viral khả dụng [{ftype}]: {f.name} — {_short(f.psychology_mechanism)}"
                         + (f" | Hook: {_short(f.hook_structure, 140)}" if f.hook_structure else ""),
                de_xuat="Thử áp dụng công thức này vào hook, nhịp giữ chân hoặc cú lật của tập kế tiếp.",
                tags=["viral_formula", str(ftype)],
                du_lieu=_metric_dict("viral_formula", f.id, formula_type=ftype, use_count=f.use_count, watch_rate=f.actual_watch_rate, reference_views=f.reference_views),
            )
    except Exception as exc:
        logger.warning("[Pool] collect cong_nghe_loi failed: %s", exc)

    # ── Collector 15: platform (PlatformRule trained/default constraints) ────────
    try:
        platform_filter = []
        if universe and universe.target_platform:
            platform_filter.append(PlatformRule.platform == universe.target_platform)
        rules_q = db.query(PlatformRule).filter(
            PlatformRule.is_active.is_(True),
            or_(PlatformRule.universe_id == universe_id, PlatformRule.universe_id.is_(None)),
            *platform_filter,
        )
        prules = rules_q.order_by(PlatformRule.source.desc(), PlatformRule.priority.asc(), PlatformRule.updated_at.desc()).limit(5).all()
        for r in prules:
            rule_type = _val(r.rule_type)
            platform = _val(r.platform)
            if rule_type in {PlatformRuleType.retention.value, PlatformRuleType.content_format.value, PlatformRuleType.upload_timing.value}:
                loai = SignalType.yeu_cau
            elif rule_type == PlatformRuleType.algorithm_signal.value and (r.priority or 5) <= 2:
                loai = SignalType.canh_bao
            else:
                loai = SignalType.co_hoi
            _emit(
                "platform", f"platform_rule:{r.id}", loai,
                SignalUrgency.quan_trong if r.source == "trained" or (r.priority or 5) <= 2 else SignalUrgency.tham_khao,
                noi_dung=f"Rule nền tảng [{platform}/{rule_type}]: {r.title} — {_short(r.content)}"
                         + (f" | Data: {_short(r.data_point, 120)}" if r.data_point else ""),
                de_xuat="Áp rule này vào packaging/format/hook trước khi chốt ý tưởng sản xuất.",
                tags=["platform_rule", str(platform), str(rule_type), str(r.source)],
                du_lieu=_metric_dict("platform_rule", r.id, platform=platform, rule_type=rule_type, source=r.source, priority=r.priority),
            )
    except Exception as exc:
        logger.warning("[Pool] collect platform failed: %s", exc)

    # ── Collector 16: ky_xao (CinematicTechnique active storytelling devices) ───
    try:
        techs = db.query(CinematicTechnique).filter(
            CinematicTechnique.is_active.is_(True),
            or_(CinematicTechnique.universe_id == universe_id, CinematicTechnique.universe_id.is_(None)),
            or_(CinematicTechnique.actual_retention_delta.is_(None), CinematicTechnique.actual_retention_delta >= 0),
        ).order_by(CinematicTechnique.actual_retention_delta.desc().nullslast(), CinematicTechnique.use_count.asc()).limit(8).all()
        emitted = 0
        for t in techs:
            tang = _val(t.tang)
            nhom = _val(t.nhom)
            if not (t.co_che or t.cam_xuc or t.khi_nao_dung):
                continue
            urgency = SignalUrgency.quan_trong if (t.actual_retention_delta or 0) > 0 or t.comment_reaction == "cao" else SignalUrgency.tham_khao
            _emit(
                "ky_xao", f"cinematic_technique:{t.id}", SignalType.co_hoi, urgency,
                noi_dung=f"Kỹ xảo nên cân nhắc [{tang}/{nhom}]: {t.name} — {_short(t.co_che)}"
                         + (f" | Cảm xúc: {_short(t.cam_xuc, 120)}" if t.cam_xuc else ""),
                de_xuat=("Ghép kỹ thuật này vào hook/climax" + (f"; trigger hậu kỳ: {', '.join(_list(t.triggers_hau_ky)[:3])}" if _list(t.triggers_hau_ky) else ".")),
                tags=["cinematic", "technique", str(tang), str(nhom)],
                du_lieu=_metric_dict("cinematic_technique", t.id, tang=tang, nhom=nhom, retention_delta=t.actual_retention_delta, reaction=t.comment_reaction),
            )
            emitted += 1
            if emitted >= 5:
                break
    except Exception as exc:
        logger.warning("[Pool] collect ky_xao failed: %s", exc)

    # ── Collector 17: bien_nien_su (LoreChronicleEvent continuity callbacks) ────
    try:
        events = db.query(LoreChronicleEvent).filter(
            LoreChronicleEvent.universe_id == universe_id,
            LoreChronicleEvent.importance >= 7,
        ).order_by(LoreChronicleEvent.importance.desc(), LoreChronicleEvent.timeline_order.desc()).limit(5).all()
        for ev in events:
            chars = _list(ev.characters_involved)
            artifacts = _list(ev.artifacts_involved)
            urgency = SignalUrgency.quan_trong if len(chars) + len(artifacts) >= 2 else SignalUrgency.tham_khao
            _emit(
                "bien_nien_su", f"lore_chronicle:{ev.id}", SignalType.tiem_nang if urgency == SignalUrgency.quan_trong else SignalType.ghi_nhan,
                urgency,
                noi_dung=f"Sự kiện biên niên quan trọng: {ev.title} — importance {ev.importance}/10. {_short(ev.description)}",
                de_xuat="Dùng làm callback, hệ quả nền hoặc lời nhắc lịch sử để tăng continuity.",
                tags=["chronicle", "continuity", str(ev.event_type or "")],
                du_lieu=_metric_dict("lore_chronicle", ev.id, importance=ev.importance, episode_number=ev.episode_number, event_type=ev.event_type),
            )
    except Exception as exc:
        logger.warning("[Pool] collect bien_nien_su failed: %s", exc)

    total_pending = db.query(PoolSignal).filter(
        PoolSignal.universe_id == universe_id,
        PoolSignal.status == SignalStatus.pending,
    ).count()

    logger.info("[Pool] collect_signals u=%s collected=%d skipped=%d by_module=%s",
                universe_id, collected, skipped, by_module)
    return {
        "collected": collected,
        "skipped": skipped,
        "by_module": by_module,
        "total_pending": total_pending,
    }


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
    orphan_filter = (
        (PoolSignal.status == SignalStatus.processed) &
        (PoolSignal.master_prompt_id.is_(None))
    )
    usable_filter = (PoolSignal.status == SignalStatus.pending) | orphan_filter
    pending    = q.filter(usable_filter).count()
    processed  = q.filter(PoolSignal.status == SignalStatus.processed, PoolSignal.master_prompt_id.is_not(None)).count()
    used       = q.filter(PoolSignal.status == SignalStatus.used).count()
    archived   = q.filter(PoolSignal.status == SignalStatus.archived).count()
    failed     = q.filter(PoolSignal.status == SignalStatus.failed).count()
    khan_cap   = q.filter(PoolSignal.do_khan_cap == SignalUrgency.khan_cap,
                           usable_filter).count()
    quan_trong = q.filter(PoolSignal.do_khan_cap == SignalUrgency.quan_trong,
                           usable_filter).count()
    tham_khao  = q.filter(PoolSignal.do_khan_cap == SignalUrgency.tham_khao,
                           usable_filter).count()
    # Module breakdown
    from sqlalchemy import text
    module_q = q.filter(usable_filter)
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
              concept_label: Optional[str] = None, episode_ref: Optional[str] = None,
              limit: int = 30):
    q = db.query(IdeaResult)
    if universe_id:
        q = q.filter(IdeaResult.universe_id == universe_id)
    if status:
        q = q.filter(IdeaResult.status == _coerce_enum(IdeaStatus, status, "status"))
    if concept_label:
        q = q.filter(IdeaResult.concept_label == concept_label)
    if episode_ref:
        q = q.join(MasterPrompt, IdeaResult.master_prompt_id == MasterPrompt.id).filter(
            MasterPrompt.episode_ref == str(episode_ref).strip()
        )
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
        prev_status = idea.status
        idea.status = _coerce_enum(IdeaStatus, new_status, "status")
        if why:
            idea.why_chosen = why
        db.commit()
        db.refresh(idea)

        # ── Hook: khi idea được DUYỆT đưa vào sản xuất (selected) → trích xuất sự kiện vào Bản đồ Ký ức.
        # Chạy nền để không block UI. Fail không ảnh hưởng flow chính.
        if (
            prev_status != IdeaStatus.selected
            and idea.status == IdeaStatus.selected
            and idea.body
            and idea.universe_id
        ):
            try:
                _enqueue_memory_extraction(idea.id)
            except Exception as exc:
                logger.warning("[Pool] memory-map hook failed for idea #%d: %s", idea.id, exc)
    return idea


def _enqueue_memory_extraction(idea_id: int):
    """
    Đẩy tác vụ trích xuất ký ức vào background (fire-and-forget).
    Dùng asyncio để chạy extract_events_from_idea mà không block request.
    """
    import asyncio
    from database import SessionLocal

    async def _run():
        from services.memory_map_service import extract_events_from_idea
        db = SessionLocal()
        try:
            idea = db.query(IdeaResult).filter(IdeaResult.id == idea_id).first()
            if idea:
                await extract_events_from_idea(db, idea)
        except Exception as exc:
            logger.error("[Pool] background memory extraction idea #%d: %s", idea_id, exc)
        finally:
            db.close()

    try:
        loop = asyncio.get_event_loop()
        loop.create_task(_run())
    except RuntimeError:
        # Không có event loop (sync context) — chạy thread riêng
        import threading
        def _thread_run():
            try:
                asyncio.run(_run())
            except Exception as exc:
                logger.error("[Pool] thread memory extraction idea #%d: %s", idea_id, exc)
        threading.Thread(target=_thread_run, daemon=True).start()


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

    prompt = f"""Bạn là AI lọc tín hiệu thông minh của hệ thống NOVIVO GENESIS.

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

def _episode_number_from_ref(value: Optional[str]) -> Optional[int]:
    if not value:
        return None
    match = re.search(r"(?:tap|tập|ep|episode)\s*#?\s*(\d+)|\b(\d+)\b", str(value), re.IGNORECASE)
    if not match:
        return None
    raw = match.group(1) or match.group(2)
    return int(raw) if raw else None

def _signal_selection_bounds(episode_ref: Optional[str], total: int) -> tuple[int, int]:
    ep_no = _episode_number_from_ref(episode_ref)
    if ep_no == 1:
        return min(total, 8), min(total, 16)
    return min(total, 5), min(total, 12)

def _fallback_select_signals(signals: list[PoolSignal], grouped: dict, episode_ref: Optional[str]) -> list[PoolSignal]:
    """Deterministic fallback for curator: priority + foundation coverage."""
    if not signals:
        return []

    min_count, max_count = _signal_selection_bounds(episode_ref, len(signals))
    group_a_ids = {str(item).upper() for item in grouped.get("group_a", [])}
    group_b_ids = {str(item).upper() for item in grouped.get("group_b", [])}
    foundation_modules = [
        "nhan_vat", "drama", "xa_hoi_van_vat", "quy_tac", "nhan_khau",
        "timeline_node", "bi_an", "bien_nien_su", "cong_nghe_loi", "ky_xao",
        "platform", "trend_alert", "community", "su_kien",
    ]
    urgency_rank = {"khan_cap": 0, "quan_trong": 1, "tham_khao": 2}
    module_rank = {module: idx for idx, module in enumerate(foundation_modules)}

    def _sid(s: PoolSignal) -> set[str]:
        return {str(s.id).upper(), str(s.pool_id or "").upper()}

    def _rank(s: PoolSignal):
        urgency = s.do_khan_cap.value if hasattr(s.do_khan_cap, "value") else str(s.do_khan_cap or "")
        group_rank = 0 if _sid(s) & group_a_ids else 1 if _sid(s) & group_b_ids else 2
        return (group_rank, urgency_rank.get(urgency, 3), module_rank.get(s.nguon_module, 99), -int(s.id or 0))

    selected: list[PoolSignal] = []
    selected_ids: set[int] = set()

    def _add(s: PoolSignal):
        if s.id in selected_ids or len(selected) >= max_count:
            return
        selected.append(s)
        selected_ids.add(s.id)

    # First: best signal per foundation module for coverage.
    for module in foundation_modules:
        candidates = [s for s in signals if s.nguon_module == module]
        if candidates:
            _add(sorted(candidates, key=_rank)[0])
        if len(selected) >= min_count:
            break

    # Then: fill by global priority until minimum is reached.
    for s in sorted(signals, key=_rank):
        if len(selected) >= min_count:
            break
        _add(s)

    # Keep strong extra Group A items up to max.
    for s in sorted(signals, key=_rank):
        if len(selected) >= max_count:
            break
        if _sid(s) & group_a_ids:
            _add(s)

    return selected or signals[:max_count]

async def _curate_signals_for_master_prompt(
    signals: list[PoolSignal],
    grouped: dict,
    episode_ref: Optional[str],
    generate_text_func,
) -> tuple[list[PoolSignal], str]:
    """Let AI decide how many signals are needed, with bounded safeguards."""
    if not signals:
        return [], "No signals"

    min_count, max_count = _signal_selection_bounds(episode_ref, len(signals))
    signal_by_key: dict[str, PoolSignal] = {}
    compact_lines = []
    for s in signals:
        pool_id = str(s.pool_id or f"POOL_{s.id:04d}")
        signal_by_key[pool_id.upper()] = s
        signal_by_key[str(s.id).upper()] = s
        urgency = s.do_khan_cap.value if hasattr(s.do_khan_cap, "value") else str(s.do_khan_cap or "")
        stype = s.loai_tin_hieu.value if hasattr(s.loai_tin_hieu, "value") else str(s.loai_tin_hieu or "")
        compact_lines.append(
            f"[{pool_id}] module={s.nguon_module}; type={stype}; urgency={urgency}; "
            f"content={str(s.noi_dung or '')[:260]}; action={str(s.de_xuat_hanh_dong or '')[:160]}"
        )

    prompt = f"""You are the Signal Curator for NOVIVO GENESIS Pooling Idea.

Episode target: {episode_ref or 'unknown'}
Available signals: {len(signals)}
Allowed selected_count: minimum {min_count}, maximum {max_count}.

Choose the exact number of signals needed for a strong Master Prompt.
For Episode 1, prioritize foundation coverage: character, drama conflict, world/social rules, audience pull, timeline/lore, viral/technique/platform, trend/event only if relevant.
For later episodes, prioritize direct episode relevance, continuity, urgency, and non-duplication.
Do not select duplicates. Do not select weak signals just to fill space, unless below minimum.

Signals:
{chr(10).join(compact_lines)}

Return JSON only:
{{
  "recommended_count": 10,
  "selected": [{{"pool_id": "POOL_0001", "role": "drama_core", "reason": "..."}}],
  "excluded": [{{"pool_id": "POOL_0002", "reason": "duplicate/weak/not relevant"}}],
  "summary": "Why this amount is enough"
}}
"""
    try:
        raw = await generate_text_func(prompt, temperature=0.25)
        match = re.search(r"\{.*\}", raw, re.DOTALL)
        data = json.loads(match.group()) if match else {}
        selected_items = data.get("selected") or []
        selected: list[PoolSignal] = []
        seen: set[int] = set()
        for item in selected_items:
            key = str(item.get("pool_id") if isinstance(item, dict) else item).strip().upper()
            s = signal_by_key.get(key)
            if s and s.id not in seen:
                selected.append(s)
                seen.add(s.id)
            if len(selected) >= max_count:
                break
        if len(selected) < min_count:
            selected = _fallback_select_signals(signals, grouped, episode_ref)
            return selected, f"AI curator selected too few; fallback used. {grouped.get('summary', '')}"
        return selected, str(data.get("summary") or grouped.get("summary") or "AI curator selected source signals")
    except Exception as exc:
        logger.warning("[Pool] signal curator failed: %s", exc)
        return _fallback_select_signals(signals, grouped, episode_ref), f"Curator fallback used: {grouped.get('summary', '')}"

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

    if not signals and not signal_ids:
        orphan_q = db.query(PoolSignal).filter(
            PoolSignal.status == SignalStatus.processed,
            PoolSignal.master_prompt_id.is_(None),
        )
        if universe_id:
            orphan_q = orphan_q.filter(PoolSignal.universe_id == universe_id)
        signals = orphan_q.order_by(PoolSignal.do_khan_cap.asc(), PoolSignal.created_at.desc()).all()
        if signals:
            logger.warning("[Pool] Recovering %d processed signals without MasterPrompt", len(signals))

    if not signals:
        raise ValueError("Không có tín hiệu pending nào để tổng hợp")

    # Lọc & nhóm
    grouped = await filter_and_group(signals)
    group_a_ids = set()

    # Lấy signals nhóm A cho master prompt body, nhưng luôn giữ context nền quan trọng.
    group_a_signals = [s for s in signals if s.pool_id in group_a_ids or str(s.id) in group_a_ids]
    all_included = signals if not group_a_signals else group_a_signals
    if group_a_signals:
        critical_modules = {
            "nhan_vat", "timeline_node", "drama", "bi_an", "bien_nien_su",
            "cong_nghe_loi", "ky_xao", "platform", "xa_hoi_van_vat",
        }
        existing_ids = {s.id for s in all_included}
        module_counts: dict[str, int] = {}
        for s in signals:
            if s.id in existing_ids or s.nguon_module not in critical_modules:
                continue
            cap = 3 if s.nguon_module in {"timeline_node", "drama"} else 2
            if module_counts.get(s.nguon_module, 0) >= cap:
                continue
            all_included.append(s)
            existing_ids.add(s.id)
            module_counts[s.nguon_module] = module_counts.get(s.nguon_module, 0) + 1

    # Lấy thông tin universe
    from models.universe import Universe
    universe = db.query(Universe).filter(Universe.id == universe_id).first()
    if not episode_ref:
        next_episode = (getattr(universe, "episode_count", 0) or 0) + 1
        episode_ref = f"Tập {next_episode}"
    uni_name = universe.name if universe else f"Universe #{universe_id}"
    uni_phase = getattr(universe, 'phase', 'unknown') if universe else 'unknown'

    all_included, curator_notes = await _curate_signals_for_master_prompt(
        signals, grouped, episode_ref, generate_text
    )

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

    synthesis_prompt = f"""Bạn là AI tổng hợp ngữ cảnh của hệ thống NOVIVO GENESIS.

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
        synthesis_notes=curator_notes or grouped.get("summary", ""),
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

_TITLE_FALLBACKS = {
    "Concept": "Ý tưởng kịch bản mới",
    "Trend": "Góc trend mới cho vũ trụ",
    "Character": "Cú lật nhân vật mới",
}

_GENERIC_TITLE_MARKERS = (
    "kết quả tổng hợp cuối",
    "ket qua tong hop cuoi",
    "output từ 3 agents",
    "output tu 3 agents",
    "script concepter",
    "trend researcher",
    "opportunity analyzer",
    "nhiệm vụ tổng hợp",
    "nhiem vu tong hop",
)


def _clean_idea_title(value: str, fallback: str) -> str:
    if not value:
        return fallback

    title = re.sub(r"^[\s#>*_`\-•]+", "", str(value)).strip()
    title = re.sub(r"^\*+|\*+$", "", title).strip()
    title = re.sub(
        r"^(?:tiêu đề|tieu de|tên trend|ten trend|title|concept\s*[abc]?|trend\s*\d+|format)\s*[:：\-–—]\s*",
        "",
        title,
        flags=re.IGNORECASE,
    )
    title = title.strip().strip("'\"“”‘’[](){}*")
    title = re.sub(r"\s+", " ", title).strip()
    title = re.sub(r"\s*[—–-]\s*(?:lý do|ly do|vì sao|vi sao)\s*:.*$", "", title, flags=re.IGNORECASE).strip()
    title = title.rstrip(".,;:，。、)）]")

    lowered = title.lower()
    if not title or any(marker in lowered for marker in _GENERIC_TITLE_MARKERS):
        return fallback
    if lowered in {"concept", "trend", "final", "ý tưởng cuối", "y tuong cuoi"}:
        return fallback
    if title.startswith("[Agent error:"):
        return fallback

    if len(title) > 120:
        title = title[:117].rsplit(" ", 1)[0].rstrip(" ,.;:—–-") + "..."
    return title or fallback


def _extract_idea_title(body: str, label: str) -> str:
    fallback = _TITLE_FALLBACKS.get(label, "Ý tưởng mới")
    if not body or str(body).strip().startswith("[Agent error:"):
        return fallback

    text = str(body)
    patterns_by_label = {
        "Concept": [
            r"^\s*#{1,6}\s*Concept\s*[A-C]?\s*[:：\-–—]\s*(.+)$",
            r"^\s*\**\s*Tiêu đề\s*\**\s*[:：\-–—]\s*(.+)$",
            r"^\s*\**\s*Tieu de\s*\**\s*[:：\-–—]\s*(.+)$",
        ],
        "Trend": [
            r"^\s*#{1,6}\s*Trend\s*\d+\s*[:：\-–—]\s*(.+)$",
            r"^\s*\**\s*Tên trend\s*\**\s*[:：\-–—]\s*(.+)$",
            r"^\s*\**\s*Ten trend\s*\**\s*[:：\-–—]\s*(.+)$",
            r"^\s*\**\s*Format\s*\**\s*[:：\-–—]\s*(.+)$",
        ],
        "Character": [
            r"^\s*#{1,6}\s*Character\s+Twist\s*[:：\-–—]\s*(.+)$",
            r"^\s*\**\s*Tiêu đề\s*\**\s*[:：\-–—]\s*(.+)$",
            r"^\s*\**\s*Tieu de\s*\**\s*[:：\-–—]\s*(.+)$",
        ],
    }

    for pattern in patterns_by_label.get(label, []):
        match = re.search(pattern, text, flags=re.IGNORECASE | re.MULTILINE)
        if match:
            title = _clean_idea_title(match.group(1), fallback)
            if title != fallback:
                return title

    for line in text.splitlines():
        line = line.strip()
        if not line.startswith("#"):
            continue
        title = _clean_idea_title(line, fallback)
        if title != fallback:
            return title

    return fallback


def _format_source_signals_for_idea(signals: list[PoolSignal]) -> tuple[str, dict[str, int]]:
    """Build the exact source-signal block used by idea agents."""
    if not signals:
        return "", {}

    pool_id_to_db_id: dict[str, int] = {}
    lines = []
    for s in signals:
        pool_id = str(s.pool_id or f"POOL_DB_{s.id}").strip()
        pool_id_to_db_id[pool_id.upper()] = s.id
        urgency = s.do_khan_cap.value if hasattr(s.do_khan_cap, "value") else str(s.do_khan_cap or "")
        signal_type = s.loai_tin_hieu.value if hasattr(s.loai_tin_hieu, "value") else str(s.loai_tin_hieu or "")
        module_display = MODULE_LABELS.get(s.nguon_module, s.nguon_module)
        support = ""
        if s.du_lieu_ho_tro:
            support = f"\n  Data: {json.dumps(s.du_lieu_ho_tro, ensure_ascii=False)}"
        action = f"\n  Suggested action: {s.de_xuat_hanh_dong}" if s.de_xuat_hanh_dong else ""
        lines.append(
            f"- {pool_id} | {module_display} | {signal_type} | {urgency}\n"
            f"  Signal: {s.noi_dung}{action}{support}"
        )

    block = """

=== SOURCE POOL SIGNALS - USE AS GROUND TRUTH ===
You must ground the idea in the concrete signals below.
- Cite the Pool IDs you actually use, for example: POOL_0001, POOL_0007.
- Do not claim a signal was used if it does not shape the idea.
- Prefer 2-5 strongest signals; it is acceptable to use only 1 if it is clearly dominant.

{signals}

Required output line in every idea:
Signals used: POOL_XXXX, POOL_YYYY
""".format(signals="\n".join(lines))
    return block, pool_id_to_db_id

def _extract_signal_ids_used(body: str, pool_id_to_db_id: dict[str, int], fallback_ids: list[int]) -> list[int]:
    """Parse cited Pool IDs from an agent output and map them to DB ids."""
    if not body or not pool_id_to_db_id:
        return fallback_ids

    used: list[int] = []
    seen: set[int] = set()
    for match in re.findall(r"\bPOOL[_\- ]?(\d{1,8})\b", str(body), flags=re.IGNORECASE):
        normalized = f"POOL_{int(match):04d}"
        db_id = pool_id_to_db_id.get(normalized.upper())
        if db_id and db_id not in seen:
            used.append(db_id)
            seen.add(db_id)

    return used or fallback_ids

async def generate_ideas(db: Session, master_prompt_id: int) -> list[IdeaResult]:
    """
    Từ 1 MasterPrompt đã gắn tập, sinh các idea brief cho tập đó:
    Concept chính, Trend angle, Character twist.
    """
    from services.gemini_service import generate_text
    import asyncio

    mp = db.query(MasterPrompt).filter(MasterPrompt.id == master_prompt_id).first()
    if not mp:
        raise ValueError(f"MasterPrompt #{master_prompt_id} không tồn tại")

    mp_id = mp.id
    mp_universe_id = mp.universe_id
    mp_signal_ids = list(mp.signal_ids or [])
    mp_ideas_generated = mp.ideas_generated or 0
    mp_body = mp.body or ""
    source_signals = []
    if mp_signal_ids:
        source_signals = (
            db.query(PoolSignal)
            .filter(PoolSignal.id.in_(mp_signal_ids))
            .order_by(PoolSignal.do_khan_cap.asc(), PoolSignal.created_at.desc())
            .all()
        )
    source_signal_block, pool_id_to_db_id = _format_source_signals_for_idea(source_signals)
    episode_ref = mp.episode_ref or "Tập chưa xác định"
    localization_block = ""
    if mp_universe_id:
        try:
            from services import audience_service as _aud_svc
            localization_block = _aud_svc.get_localization_block(db, mp_universe_id)
        except Exception:
            localization_block = ""
    context = mp_body + source_signal_block + (f"\n\n{localization_block}\n" if localization_block else "")
    scope = f"\n\n=== PHẠM VI BẮT BUỘC ===\nChỉ chuẩn bị nguyên liệu sáng tạo cho {episode_ref}. Concept/Trend/Character chỉ là brief để người dùng chọn phát triển sau. Không viết Full Story, không viết kịch bản quay dựng, không viết hook/segments/voiceover/visual prompt.\n"

    async def run_concept_agent():
        prompt = f"""{context}{scope}

NHIỆM VỤ (Concept chính):
Đề xuất 1 idea brief mạnh nhất cho {episode_ref}, tập trung vào drama core và mâu thuẫn trung tâm.
Bắt buộc gồm:
- Tiêu đề idea
- Hook 3 giây
- Mâu thuẫn chính
- Cú lật/đòn bẩy chính
- Tín hiệu Pool được khai thác
- Vì sao phù hợp đúng {episode_ref}

Format:
## Concept: [Tiêu đề]
Hook: ...
Mâu thuẫn chính: ...
Cú lật: ...
Tín hiệu Pool: ...
Lý do hợp tập: ..."""
        return await generate_text(prompt, temperature=0.8)

    async def run_trend_agent():
        prompt = f"""{context}{scope}

NHIỆM VỤ (Trend angle / POV):
Đề xuất 1 idea brief cho {episode_ref} dựa trên trend, POV, format viral hoặc social hook.
Không viết script. Chỉ mô tả angle để biến thành tập sau.

Format:
## Trend: [Tên angle]
Format viral: ...
Tại sao dễ viral: ...
Áp dụng vào {episode_ref}: ...
Rủi ro cần tránh: ..."""
        return await generate_text(prompt, temperature=0.75)

    async def run_character_agent():
        prompt = f"""{context}{scope}

NHIỆM VỤ (Character twist):
Đề xuất 1 idea brief cho {episode_ref} xoáy vào nhân vật: bí mật, phản bội, đổi vị thế, quan hệ quyền lực hoặc cú lật tâm lý.
Không viết script. Chỉ đưa ra twist và tác động lên tuyến truyện.

Format:
## Character Twist: [Tên cú lật]
Nhân vật trung tâm: ...
Bí mật/cú lật: ...
Tác động lên quan hệ: ...
Tín hiệu Pool khai thác: ...
Vì sao hợp {episode_ref}: ..."""
        return await generate_text(prompt, temperature=0.8)

    try:
        concept_raw, trend_raw, character_raw = await asyncio.gather(
            run_concept_agent(), run_trend_agent(), run_character_agent(),
            return_exceptions=True,
        )
    except Exception as e:
        logger.error("[Pool] Multi-agent idea generation failed: %s", e)
        concept_raw = trend_raw = character_raw = ""

    def _safe(r):
        return r if isinstance(r, str) else f"[Agent error: {r}]"

    concept_raw = _safe(concept_raw)
    trend_raw = _safe(trend_raw)
    character_raw = _safe(character_raw)

    ideas = []
    for label, agent_role, body in [
        ("Concept", "Concept chính (Flash)", concept_raw),
        ("Trend", "Trend angle (Flash)", trend_raw),
        ("Character", "Character twist (Flash)", character_raw),
    ]:
        idea = IdeaResult(
            master_prompt_id=mp_id,
            universe_id=mp_universe_id,
            concept_label=label,
            agent_role=agent_role,
            title=_extract_idea_title(body, label),
            body=body,
            signals_addressed=_extract_signal_ids_used(body, pool_id_to_db_id, mp_signal_ids),
            qc_notes=None,
            qc_passed=None,
            status=IdeaStatus.draft,
        )
        db.add(idea)
        ideas.append(idea)

    db.query(MasterPrompt).filter(MasterPrompt.id == mp_id).update(
        {MasterPrompt.ideas_generated: mp_ideas_generated + len(ideas)},
        synchronize_session=False,
    )
    db.commit()
    for i in ideas:
        db.refresh(i)

    logger.info("[Pool] Generated %d episode ideas from MasterPrompt #%d (%s)", len(ideas), mp_id, episode_ref)
    return ideas

def _parse_episode_number(value: Optional[str]) -> Optional[int]:
    if not value:
        return None
    match = re.search(r"(?:tập|tap|ep|episode)\s*#?\s*(\d+)", str(value), re.IGNORECASE)
    if match:
        return int(match.group(1))
    fallback = re.search(r"\d+", str(value))
    return int(fallback.group(0)) if fallback else None


_DIALOGUE_PREFIX_RE = re.compile(r"^[\s]*[A-ZÀ-Ỹ][\wÀ-ỹ\s]{0,30}?(?:[\[\(][^\]\)]*[\]\)])*\s*[:\-–]\s*")
_CUE_RE = re.compile(r"[\[\(].*?(?:giọng|tiếng|sound|music|sfx|voice|camera|shot|close-up|dolly|tracking).*?[\]\)]", re.IGNORECASE)


def _is_dialogue_like(text: str) -> bool:
    if not text:
        return False
    lines = [ln.strip() for ln in str(text).splitlines() if ln.strip()]
    if len(lines) >= 2 and sum(1 for ln in lines if _DIALOGUE_PREFIX_RE.match(ln)) >= 2:
        return True
    return bool(_DIALOGUE_PREFIX_RE.match(lines[0])) if lines else False


def _summary_from_script_data(script_data: dict, scenes: list[dict]) -> str:
    summary = str(script_data.get("episode_summary") or "").strip()
    if summary and not _is_dialogue_like(summary):
        return summary[:1000]
    title = str(script_data.get("title") or "").strip()
    hook = str(script_data.get("hook") or "").strip()
    full_story = str(script_data.get("full_story") or "").strip()

    story_lines = []
    for line in full_story.splitlines():
        line = _CUE_RE.sub("", line).strip()
        if line and not _is_dialogue_like(line):
            story_lines.append(line)
    story_text = re.sub(r"\s{2,}", " ", " ".join(story_lines)).strip()
    if story_text:
        sentences = [s.strip() for s in re.split(r"(?<=[.!?…])\s+", story_text) if s.strip()]
        if sentences:
            selected = " ".join(sentences[:5])
            if len(selected) >= 280:
                return selected[:1000]

    beats: list[str] = []
    for scene in scenes[:6]:
        visual = str(scene.get("visual_prompt") or scene.get("text_overlay") or "")
        visual = _CUE_RE.sub("", visual)
        visual = re.sub(r"['\"“”‘’]", "", visual)
        visual = re.sub(r"\s{2,}", " ", visual).strip(" .,-:–")
        if visual and visual.lower() not in {b.lower() for b in beats}:
            beats.append(visual[:120])
    if beats:
        prefix = f"Tập {title}" if title else "Tập này"
        sentences = [f"{prefix} mở ra với {beats[0].lower()}."]
        if len(beats) > 2:
            sentences.append(f"Mâu thuẫn leo thang khi {beats[1].lower()} và {beats[2].lower()}.")
        elif len(beats) > 1:
            sentences.append(f"Mâu thuẫn bắt đầu rõ nét qua {beats[1].lower()}.")
        if len(beats) > 4:
            sentences.append(f"Các diễn biến sau đó đẩy nhân vật vào thế đối đầu trực diện qua {beats[3].lower()} và {beats[4].lower()}.")
        if hook and not _is_dialogue_like(hook):
            sentences.append(f"Trọng tâm cảm xúc của tập là {hook.strip().rstrip('.').lower()}.")
        sentences.append("Tập kết lại bằng một điểm căng mới, mở đường cho cú lật hoặc quyết định tiếp theo trong mạch truyện.")
        return " ".join(sentences)[:1000]

    if hook and not _is_dialogue_like(hook):
        return f"{title}: {hook}".strip(": ")[:1000]
    if story_text:
        return story_text[:1000]
    return title[:1000]


def _script_data_to_episode_payload(script_data: dict, duration_seconds: int) -> tuple[list[dict], list[dict], str]:
    scenes = []
    voiceover = script_data.get("voiceover_script") or ""
    shots = script_data.get("shot_list") or []
    segments = script_data.get("segments") or []
    source = shots if isinstance(shots, list) and shots else segments if isinstance(segments, list) else []

    if source:
        for idx, item in enumerate(source):
            if not isinstance(item, dict):
                continue
            dur = item.get("duration") or item.get("duration_seconds") or max(3, int(duration_seconds / max(1, len(source))))
            try:
                dur_ms = int(float(dur) * 1000)
            except Exception:
                dur_ms = max(3000, int(duration_seconds * 1000 / max(1, len(source))))
            scenes.append({
                "scene_index": idx,
                "duration_ms": dur_ms,
                "dialogue": item.get("dialogue") or item.get("voiceover") or "",
                "visual_prompt": item.get("visual") or item.get("visual_prompt") or script_data.get("video_prompt") or "",
                "camera": item.get("camera") or item.get("camera_prompt") or "",
                "motion": item.get("motion") or item.get("action") or "",
                "shot_type": item.get("shot_type") or item.get("composition") or "",
                "audio": item.get("audio") or item.get("sound") or "",
                "text_overlay": item.get("on_screen_text") or "",
                "transition_to_next": item.get("transition") or "cut",
            })
    else:
        scenes.append({
            "scene_index": 0,
            "duration_ms": int(duration_seconds * 1000),
            "dialogue": voiceover,
            "visual_prompt": script_data.get("video_prompt") or script_data.get("visual_style") or "",
            "text_overlay": script_data.get("hook") or "",
            "transition_to_next": "cut",
        })

    start = 0
    timeline = []
    for scene in scenes:
        dur = max(500, int(scene.get("duration_ms") or 3000))
        scene["duration_ms"] = dur
        timeline.append({
            "scene_index": scene["scene_index"],
            "start_ms": start,
            "end_ms": start + dur,
            "assets": {
                "video": f"asset://scene_{scene['scene_index']}_visual",
                "audio_dialogue": f"asset://scene_{scene['scene_index']}_voice" if scene.get("dialogue") else None,
                "music": "asset://background_music",
            },
        })
        start += dur

    narrative = _summary_from_script_data(script_data, scenes)
    return scenes, timeline, narrative


async def create_episode_from_idea(
    db: Session,
    idea_id: int,
    duration_seconds: int = 60,
    channel: str = "",
    target_model: str = "",
    style_notes: str = "",
    target_episode_number: int | None = None,
):
    idea = db.query(IdeaResult).filter(IdeaResult.id == idea_id).first()
    if not idea:
        raise ValueError("Không tìm thấy ý tưởng")

    mp = idea.master_prompt
    episode_ref = mp.episode_ref if mp else None
    duration_seconds = max(15, min(180, int(duration_seconds or 60)))
    topic = idea.title or (f"Tập {episode_ref}" if episode_ref else f"Ý tưởng #{idea.id}")
    angle_parts = [
        f"Nguồn: Pool Idea #{idea.id}",
        f"Universe ID: {idea.universe_id}",
        f"Tập mục tiêu: {episode_ref}" if episode_ref else "Tập mục tiêu: CHƯA XÁC ĐỊNH",
        f"Concept label: {idea.concept_label or ''}",
        f"Vai trò agent: {idea.agent_role or ''}",
        "MASTER PROMPT:",
        mp.body if mp else "",
        "Ý TƯỞNG ĐƯỢC DUYỆT:",
        idea.body or "",
        "YÊU CẦU NGỮ NGHĨA:",
        "Biến ý tưởng này thành FULL STORY đúng nghĩa cho một tập trong series dài hạn của Universe. Trục chính phải là câu chuyện drama hoàn chỉnh có văn xuôi, lời thoại trực tiếp, mâu thuẫn leo thang, cú lật dark trust/viral tense khi phù hợp và cliffhanger/vết nứt còn lại. Production prompt chỉ là phần phụ bám theo full_story; không được biến Full Story thành hook/segments/voiceover/shot list.",
        "FORMAT FULL STORY BẮT BUỘC:",
        "Mở bằng logline ngắn, sau đó viết câu chuyện đầy đủ nhiều đoạn có lời thoại tự nhiên giữa nhân vật, rồi kết bằng twist/cliffhanger. Không chỉ tóm tắt ý tưởng.",
    ]
    angle = "\n\n".join(part for part in angle_parts if part)
    series_style = " | ".join(part for part in [
        style_notes,
        f"Tạo đúng {duration_seconds}s",
        f"Episode ref: {episode_ref}" if episode_ref else "",
        "Pool tạo bản nháp tập series để Bộ Não Điều Phối duyệt trước khi vào Kanban.",
    ] if part)

    from models.universe import Episode, EpisodeStatus, Universe
    parsed_episode_ref = _parse_episode_number(episode_ref)
    if target_episode_number and parsed_episode_ref and int(target_episode_number) != int(parsed_episode_ref):
        raise ValueError(f"Số tập gửi lên ({target_episode_number}) không khớp tập tham chiếu ({episode_ref})")
    episode_number = target_episode_number or parsed_episode_ref
    if episode_number is None:
        raise ValueError("Idea này không có tập tham chiếu từ Master Prompt. Hãy tạo/chọn Master Prompt có episode_ref trước khi tạo tập từ Pool.")
    episode_number = int(episode_number)
    existing_episode = db.query(Episode).filter(
        Episode.universe_id == idea.universe_id,
        Episode.episode_number == episode_number,
    ).first()
    if existing_episode:
        raise ValueError(f"Tập {episode_number} đã tồn tại trong Bộ Não Điều Phối")

    from services.agent_service import write_script
    script_data = await write_script(
        topic=topic,
        angle=angle,
        duration_seconds=duration_seconds,
        channel=channel,
        target_model=target_model,
        style_notes=series_style,
        db=db,
        universe_id=idea.universe_id,
    )

    scenes, timeline, narrative = _script_data_to_episode_payload(script_data, duration_seconds)
    from services.orchestrator_service import _sanitize_episode_for_video_ai
    sanitized = _sanitize_episode_for_video_ai({
        "episode_title": script_data.get("title") or topic,
        "hook_text": script_data.get("hook") or "",
        "narrative_summary": narrative,
        "scenes": scenes,
    })
    scenes = sanitized.get("scenes") or scenes
    narrative = sanitized.get("narrative_summary") or narrative
    episode = Episode(
        universe_id=idea.universe_id,
        episode_number=episode_number,
        title=script_data.get("title") or topic,
        hook_text=script_data.get("hook") or "",
        narrative=narrative,
        script_json={
            "source": "pool",
            "pool_idea_id": idea.id,
            "channel": channel,
            "target_model": target_model,
            "duration_seconds": duration_seconds,
            "saved_script_id": None,
            "scenes": scenes,
            "full_story": script_data.get("full_story"),
            "video_prompt": script_data.get("video_prompt"),
            "shot_list": script_data.get("shot_list"),
            "voiceover_script": script_data.get("voiceover_script"),
            "visual_style": script_data.get("visual_style"),
            "negative_prompt": script_data.get("negative_prompt"),
            "background_music": script_data.get("background_music"),
            "hashtags": script_data.get("hashtags", []),
            "ai_tools": script_data.get("ai_tools"),
            "draft_script_data": script_data,
        },
        timeline_json=timeline,
        voice_speed=1.0,
        conflict_delta=0,
        status=EpisodeStatus.scripted,
    )
    db.add(episode)
    universe = db.query(Universe).filter(Universe.id == idea.universe_id).first()
    if universe and narrative:
        prev = universe.lore_summary or ""
        universe.lore_summary = (prev + f"\n[Tập {episode_number}] " + narrative[:600]).strip()[-4000:]
    idea.status = IdeaStatus.used
    idea.why_chosen = idea.why_chosen or f"Tạo bản nháp tập {episode_number} để Bộ Não Điều Phối duyệt"
    db.commit()
    db.refresh(episode)
    db.refresh(idea)
    return episode


def create_kanban_script_from_episode(
    db: Session,
    episode_id: int,
    owner_id: int,
    status: str = "Ý tưởng",
    allow_non_pool: bool = False,
) -> Script:
    from models.universe import Episode
    episode = db.query(Episode).filter(Episode.id == episode_id).first()
    if not episode:
        raise ValueError("Không tìm thấy tập")
    meta = episode.script_json or {}
    existing_id = meta.get("saved_script_id")
    if existing_id:
        existing = db.query(Script).filter(Script.id == existing_id).first()
        if existing:
            existing.status = status
            db.commit()
            db.refresh(existing)
            return existing
    if not allow_non_pool and meta.get("source") != "pool":
        raise ValueError("Chỉ tập tạo từ Pool mới tự đẩy Kanban khi duyệt")

    script_data = meta.get("draft_script_data") or {
        "title": episode.title,
        "total_duration": meta.get("duration_seconds"),
        "target_model": meta.get("target_model"),
        "hook": episode.hook_text,
        "full_story": meta.get("full_story") or episode.narrative,
        "video_prompt": meta.get("video_prompt"),
        "shot_list": meta.get("shot_list") or [],
        "voiceover_script": meta.get("voiceover_script"),
        "visual_style": meta.get("visual_style"),
        "negative_prompt": meta.get("negative_prompt"),
        "background_music": meta.get("background_music"),
        "hashtags": meta.get("hashtags", []),
        "ai_tools": meta.get("ai_tools"),
    }
    script = Script(
        title=script_data.get("title") or episode.title or f"Tập {episode.episode_number}",
        topic=episode.title or f"Tập {episode.episode_number}",
        script_data=script_data,
        raw_script=json.dumps(script_data, ensure_ascii=False),
        duration_seconds=meta.get("duration_seconds"),
        status=status,
        channel=meta.get("channel"),
        tags=script_data.get("hashtags", []),
        universe_id=episode.universe_id,
        episode_ref=str(episode.episode_number),
        pool_idea_id=meta.get("pool_idea_id"),
        owner_id=owner_id,
    )
    db.add(script)
    db.flush()
    meta["saved_script_id"] = script.id
    episode.script_json = meta
    db.commit()
    db.refresh(script)
    return script


# ──────────────────────────────────────────────────────────────────────────────
# FULL ENGINE RUN — Chạy toàn bộ 4 bước trong 1 lần
# ──────────────────────────────────────────────────────────────────────────────


def _format_episode_ref(number: int) -> str:
    return f"Tập {int(number)}"

def _episode_ref_matches(value: Optional[str], target_number: int) -> bool:
    return _parse_episode_number(value) == int(target_number)


def _latest_reusable_master_prompt(db: Session, universe_id: int, target_episode_number: Optional[int] = None) -> Optional[MasterPrompt]:
    q = db.query(MasterPrompt).filter(MasterPrompt.universe_id == universe_id)
    prompts = q.order_by(MasterPrompt.created_at.desc()).limit(50).all()
    if target_episode_number:
        for mp in prompts:
            if _episode_ref_matches(mp.episode_ref, target_episode_number):
                return mp
    return prompts[0] if prompts else None

def resolve_next_episode_ref(db: Session, universe_id: int) -> dict:
    from models.universe import Episode, Universe

    universe = db.query(Universe).filter(Universe.id == universe_id).first()
    if not universe:
        raise ValueError("Không tìm thấy Universe")

    max_episode = db.query(func.max(Episode.episode_number)).filter(
        Episode.universe_id == universe_id
    ).scalar()
    target_number = int(max_episode or 0) + 1
    target_ref = _format_episode_ref(target_number)

    existing_ideas = (
        db.query(IdeaResult)
        .join(MasterPrompt, IdeaResult.master_prompt_id == MasterPrompt.id)
        .filter(IdeaResult.universe_id == universe_id)
        .filter(MasterPrompt.episode_ref.isnot(None))
        .filter(IdeaResult.status.notin_([IdeaStatus.used, IdeaStatus.rejected]))
        .order_by(IdeaResult.created_at.desc())
        .all()
    )
    target_ideas = [
        idea for idea in existing_ideas
        if _episode_ref_matches(idea.master_prompt.episode_ref, target_number)
    ]
    mp = target_ideas[0].master_prompt if target_ideas else None

    return {
        "target_episode_number": target_number,
        "episode_ref": target_ref,
        "already_prepared": bool(target_ideas),
        "ideas": target_ideas,
        "master_prompt": mp,
    }

async def run_full_engine(
    db: Session,
    universe_id: int,
    episode_ref: Optional[str] = None,
    signal_ids: Optional[list[int]] = None,
) -> dict:
    """
    Chuẩn bị ý tưởng theo tập: tự thu thập signal, resolve tập mục tiêu,
    tạo MasterPrompt gắn episode_ref, rồi sinh 4 idea. Không tạo script.
    """
    resolved = resolve_next_episode_ref(db, universe_id)
    target_episode_number = resolved["target_episode_number"]
    target_episode_ref = str(episode_ref).strip() if episode_ref else resolved["episode_ref"]
    manual_episode_number = _parse_episode_number(target_episode_ref)
    if manual_episode_number:
        target_episode_number = manual_episode_number
        target_episode_ref = _format_episode_ref(target_episode_number)

        existing = (
            db.query(IdeaResult)
            .join(MasterPrompt, IdeaResult.master_prompt_id == MasterPrompt.id)
            .filter(IdeaResult.universe_id == universe_id)
            .filter(MasterPrompt.episode_ref.isnot(None))
            .filter(IdeaResult.status.notin_([IdeaStatus.used, IdeaStatus.rejected]))
            .order_by(IdeaResult.created_at.desc())
            .all()
        )
        existing_for_target = [
            idea for idea in existing
            if _episode_ref_matches(idea.master_prompt.episode_ref, target_episode_number)
        ]
        if existing_for_target:
            mp = existing_for_target[0].master_prompt
            return {
                "episode_ref": target_episode_ref,
                "target_episode_number": target_episode_number,
                "already_prepared": True,
                "message": f"{target_episode_ref} đã có ý tưởng chưa dùng. Hãy chọn ý tưởng hoặc từ chối/tạo lại.",
                "master_prompt": _mp_out(mp) if mp else None,
                "ideas": [_idea_out(i) for i in existing_for_target],
                "collected": None,
            }
    elif resolved["already_prepared"]:
        return {
            "episode_ref": target_episode_ref,
            "target_episode_number": target_episode_number,
            "already_prepared": True,
            "message": f"{target_episode_ref} đã có ý tưởng chưa dùng. Hãy chọn ý tưởng hoặc từ chối/tạo lại.",
            "master_prompt": _mp_out(resolved["master_prompt"]) if resolved["master_prompt"] else None,
            "ideas": [_idea_out(i) for i in resolved["ideas"]],
            "collected": None,
        }

    collected_summary = None
    if not signal_ids:
        try:
            collected_summary = collect_signals(db, universe_id)
        except Exception as exc:
            logger.warning("[Pool] run_full_engine collect step failed (non-fatal): %s", exc)

    try:
        mp = await synthesize_master_prompt(db, universe_id, signal_ids=signal_ids, episode_ref=target_episode_ref)
    except ValueError as exc:
        if str(exc) != "Không có tín hiệu pending nào để tổng hợp":
            raise
        mp = _latest_reusable_master_prompt(db, universe_id, target_episode_number)
        if not mp:
            return {
                "episode_ref": target_episode_ref,
                "target_episode_number": target_episode_number,
                "already_prepared": False,
                "message": "Không có tín hiệu mới và chưa có Master Prompt cũ để tái dùng.",
                "master_prompt": None,
                "ideas": [],
                "collected": collected_summary,
            }
        logger.info("[Pool] Reusing MasterPrompt #%d to regenerate ideas for %s", mp.id, target_episode_ref)

    ideas = await generate_ideas(db, mp.id)

    return {
        "episode_ref": target_episode_ref,
        "target_episode_number": target_episode_number,
        "already_prepared": False,
        "message": f"Đã chuẩn bị {len(ideas)} ý tưởng cho {target_episode_ref}.",
        "master_prompt": _mp_out(mp),
        "ideas": [_idea_out(i) for i in ideas],
        "collected": collected_summary,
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
    episode_ref = None
    try:
        episode_ref = i.master_prompt.episode_ref if i.master_prompt else None
    except Exception:
        episode_ref = None
    return {
        "id": i.id,
        "master_prompt_id": i.master_prompt_id,
        "episode_ref": episode_ref,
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
