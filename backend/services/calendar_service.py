"""
NOVIVO GENESIS — Lịch Vũ Trụ Service

Xử lý toàn bộ logic cho Universe Calendar:
  - ensure_calendar: auto-create empty calendar on first access
  - get_calendar_context: context dict cho Agent đọc mỗi sáng
  - upsert_calendar: cập nhật Khai Sinh + Đích Đến
  - milestone CRUD + auto-status detection
  - weekly_plan CRUD
  - special_event CRUD
  - push_approaching_to_pool: đẩy signals vào Pooling Idea khi milestone/event sắp đến
  - get_calendar_block: text block cho Orchestrator
"""
import logging
from datetime import date, datetime, timezone
from typing import Optional, List
from sqlalchemy.orm import Session

from models.calendar import (
    UniverseCalendar, CalendarMilestone, WeeklyPlan, SpecialEvent,
    MilestoneStatus, SpecialEventType,
)

logger = logging.getLogger(__name__)


# ─── Internal helpers ─────────────────────────────────────────────────────────

def _cal_out(c: UniverseCalendar) -> dict:
    return {
        "id":           c.id,
        "universe_id":  c.universe_id,
        # Tầng 1
        "ngay_khai_sinh":  c.ngay_khai_sinh.isoformat() if c.ngay_khai_sinh else None,
        "tap_dau_tien":    c.tap_dau_tien,
        "trang_thai_ban_dau": c.trang_thai_ban_dau or {},
        "cam_xuc_khan_gia_mo_dau": c.cam_xuc_khan_gia_mo_dau,
        "chan_ly_mo_dau":  c.chan_ly_mo_dau,
        "ly_do_khai_sinh": c.ly_do_khai_sinh,
        # Tầng 2
        "tap_den_dich":    c.tap_den_dich,
        "ngay_den_dich":   c.ngay_den_dich.isoformat() if c.ngay_den_dich else None,
        "mo_ta_dich_den":  c.mo_ta_dich_den,
        "cam_xuc_khan_gia_khi_den": c.cam_xuc_khan_gia_khi_den,
        "chan_ly_cuoi_cung": c.chan_ly_cuoi_cung,
        "dieu_kien_den_dich": c.dieu_kien_den_dich or [],
        "is_published":    c.is_published,
        "created_at":      c.created_at.isoformat() if c.created_at else None,
        "updated_at":      c.updated_at.isoformat() if c.updated_at else None,
    }


def _ms_out(m: CalendarMilestone) -> dict:
    return {
        "id":              m.id,
        "calendar_id":     m.calendar_id,
        "universe_id":     m.universe_id,
        "ten_moc":         m.ten_moc,
        "tap_moc":         m.tap_moc,
        "mo_ta":           m.mo_ta,
        "su_kien_chinh":   m.su_kien_chinh,
        "tac_dong_cam_xuc": m.tac_dong_cam_xuc,
        "hat_gieo_truoc":  m.hat_gieo_truoc,
        "chan_ly_moc":     m.chan_ly_moc,
        "tap_moc_min":     m.tap_moc_min,
        "tap_moc_max":     m.tap_moc_max,
        "status":          m.status.value if m.status else "upcoming",
        "dat_duoc_o_tap":  m.dat_duoc_o_tap,
        "ghi_chu":         m.ghi_chu,
        "da_push_pool":    m.da_push_pool,
        "created_at":      m.created_at.isoformat() if m.created_at else None,
    }


def _wp_out(w: WeeklyPlan) -> dict:
    return {
        "id":              w.id,
        "calendar_id":     w.calendar_id,
        "universe_id":     w.universe_id,
        "tuan_so":         w.tuan_so,
        "thang":           w.thang,
        "tap_bat_dau":     w.tap_bat_dau,
        "tap_ket_thuc":    w.tap_ket_thuc,
        "chu_de":          w.chu_de,
        "muc_tieu_cam_xuc": w.muc_tieu_cam_xuc,
        "su_kien_chinh":   w.su_kien_chinh,
        "hat_gieo":        w.hat_gieo,
        "chan_ly_tuan":    w.chan_ly_tuan,
        "ghi_chu_san_xuat": w.ghi_chu_san_xuat,
        "is_complete":     w.is_complete,
    }


def _se_out(e: SpecialEvent) -> dict:
    return {
        "id":              e.id,
        "calendar_id":     e.calendar_id,
        "universe_id":     e.universe_id,
        "ten":             e.ten,
        "tap":             e.tap,
        "loai":            e.loai.value if e.loai else "custom",
        "mo_ta":           e.mo_ta,
        "muc_tieu":        e.muc_tieu,
        "yeu_cau_san_xuat": e.yeu_cau_san_xuat,
        "chuan_bi_truoc_bao_nhieu_tap": e.chuan_bi_truoc_bao_nhieu_tap,
        "is_complete":     e.is_complete,
        "ket_qua_thuc_te": e.ket_qua_thuc_te,
        "da_push_pool":    e.da_push_pool,
    }


def _compute_milestone_status(m: CalendarMilestone, current_ep: int) -> MilestoneStatus:
    if m.dat_duoc_o_tap:
        return MilestoneStatus.reached
    if current_ep > (m.tap_moc_max or m.tap_moc + 10):
        return MilestoneStatus.overdue
    if m.tap_moc - current_ep <= 10:
        return MilestoneStatus.approaching
    return MilestoneStatus.upcoming


# ─── Core CRUD ────────────────────────────────────────────────────────────────

def ensure_calendar(db: Session, universe_id: int) -> UniverseCalendar:
    """Get or auto-create an empty UniverseCalendar for the given universe."""
    cal = db.query(UniverseCalendar).filter(
        UniverseCalendar.universe_id == universe_id
    ).first()
    if not cal:
        cal = UniverseCalendar(universe_id=universe_id)
        db.add(cal)
        db.commit()
        db.refresh(cal)
        logger.info(f"[Calendar] Auto-created empty calendar for universe {universe_id}")
    return cal


def upsert_calendar(db: Session, universe_id: int, commit: bool = True, **kwargs) -> UniverseCalendar:
    """
    Update Khai Sinh + Đích Đến fields. Creates calendar if missing.

    commit=False lets a caller (e.g. apply_template) batch this write together
    with other writes in a single outer transaction for real atomicity — the
    caller is then responsible for calling db.commit() (or db.rollback()).
    """
    cal = ensure_calendar(db, universe_id)
    allowed = {
        "ngay_khai_sinh", "tap_dau_tien", "trang_thai_ban_dau",
        "cam_xuc_khan_gia_mo_dau", "chan_ly_mo_dau", "ly_do_khai_sinh",
        "tap_den_dich", "ngay_den_dich", "mo_ta_dich_den",
        "cam_xuc_khan_gia_khi_den", "chan_ly_cuoi_cung", "dieu_kien_den_dich",
        "is_published",
    }
    for k, v in kwargs.items():
        if k in allowed and v is not None:
            setattr(cal, k, v)
    cal.updated_at = datetime.now(timezone.utc)
    if commit:
        db.commit()
        db.refresh(cal)
    return cal


def get_full_calendar(db: Session, universe_id: int, current_ep: Optional[int] = None) -> dict:
    """Returns full calendar with auto-updated milestone statuses."""
    cal = ensure_calendar(db, universe_id)

    # Get universe episode_count as current_ep fallback
    if current_ep is None:
        from models.universe import Universe
        u = db.query(Universe).filter(Universe.id == universe_id).first()
        current_ep = (u.episode_count or 1) if u else 1

    # Auto-update milestone statuses
    for m in cal.milestones:
        new_status = _compute_milestone_status(m, current_ep)
        if m.status != new_status:
            m.status = new_status
    db.commit()

    return {
        "calendar":       _cal_out(cal),
        "milestones":     [_ms_out(m) for m in cal.milestones],
        "weekly_plans":   [_wp_out(w) for w in cal.weekly_plans],
        "special_events": [_se_out(e) for e in cal.special_events],
        "current_ep":     current_ep,
    }


# ─── Milestone CRUD ───────────────────────────────────────────────────────────

def create_milestone(db: Session, universe_id: int, calendar_id: int, commit: bool = True, **kwargs) -> CalendarMilestone:
    """commit=False lets a caller (e.g. apply_template) batch this into one outer transaction."""
    tap = kwargs.get("tap_moc", 0)
    m = CalendarMilestone(
        calendar_id=calendar_id,
        universe_id=universe_id,
        ten_moc=kwargs.get("ten_moc", "Mốc mới"),
        tap_moc=tap,
        mo_ta=kwargs.get("mo_ta"),
        su_kien_chinh=kwargs.get("su_kien_chinh"),
        tac_dong_cam_xuc=kwargs.get("tac_dong_cam_xuc"),
        hat_gieo_truoc=kwargs.get("hat_gieo_truoc"),
        chan_ly_moc=kwargs.get("chan_ly_moc"),
        tap_moc_min=kwargs.get("tap_moc_min", max(1, tap - 10)),
        tap_moc_max=kwargs.get("tap_moc_max", tap + 10),
        ghi_chu=kwargs.get("ghi_chu"),
    )
    db.add(m)
    if commit:
        db.commit()
        db.refresh(m)
    return m


def update_milestone(db: Session, milestone_id: int, **kwargs) -> Optional[CalendarMilestone]:
    m = db.query(CalendarMilestone).filter(CalendarMilestone.id == milestone_id).first()
    if not m:
        return None
    allowed = {
        "ten_moc", "tap_moc", "mo_ta", "su_kien_chinh", "tac_dong_cam_xuc",
        "hat_gieo_truoc", "chan_ly_moc", "tap_moc_min", "tap_moc_max",
        "status", "dat_duoc_o_tap", "ghi_chu",
    }
    for k, v in kwargs.items():
        if k in allowed and v is not None:
            setattr(m, k, v)
    m.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(m)
    return m


def delete_milestone(db: Session, milestone_id: int) -> bool:
    m = db.query(CalendarMilestone).filter(CalendarMilestone.id == milestone_id).first()
    if not m:
        return False
    db.delete(m)
    db.commit()
    return True


# ─── Weekly Plan CRUD ─────────────────────────────────────────────────────────

def create_weekly_plan(db: Session, universe_id: int, calendar_id: int, commit: bool = True, **kwargs) -> WeeklyPlan:
    """commit=False lets a caller (e.g. apply_template) batch this into one outer transaction."""
    w = WeeklyPlan(
        calendar_id=calendar_id,
        universe_id=universe_id,
        tuan_so=kwargs.get("tuan_so", 1),
        thang=kwargs.get("thang"),
        tap_bat_dau=kwargs.get("tap_bat_dau", 1),
        tap_ket_thuc=kwargs.get("tap_ket_thuc", 3),
        chu_de=kwargs.get("chu_de", ""),
        muc_tieu_cam_xuc=kwargs.get("muc_tieu_cam_xuc"),
        su_kien_chinh=kwargs.get("su_kien_chinh"),
        hat_gieo=kwargs.get("hat_gieo"),
        chan_ly_tuan=kwargs.get("chan_ly_tuan"),
        ghi_chu_san_xuat=kwargs.get("ghi_chu_san_xuat"),
    )
    db.add(w)
    if commit:
        db.commit()
        db.refresh(w)
    return w


def update_weekly_plan(db: Session, plan_id: int, **kwargs) -> Optional[WeeklyPlan]:
    w = db.query(WeeklyPlan).filter(WeeklyPlan.id == plan_id).first()
    if not w:
        return None
    allowed = {
        "tuan_so", "thang", "tap_bat_dau", "tap_ket_thuc", "chu_de",
        "muc_tieu_cam_xuc", "su_kien_chinh", "hat_gieo", "chan_ly_tuan",
        "ghi_chu_san_xuat", "is_complete",
    }
    for k, v in kwargs.items():
        if k in allowed and v is not None:
            setattr(w, k, v)
    db.commit()
    db.refresh(w)
    return w


def delete_weekly_plan(db: Session, plan_id: int) -> bool:
    w = db.query(WeeklyPlan).filter(WeeklyPlan.id == plan_id).first()
    if not w:
        return False
    db.delete(w)
    db.commit()
    return True


# ─── Special Event CRUD ───────────────────────────────────────────────────────

def create_special_event(db: Session, universe_id: int, calendar_id: int, commit: bool = True, **kwargs) -> SpecialEvent:
    """commit=False lets a caller (e.g. apply_template) batch this into one outer transaction."""
    e = SpecialEvent(
        calendar_id=calendar_id,
        universe_id=universe_id,
        ten=kwargs.get("ten", "Sự kiện đặc biệt"),
        tap=kwargs.get("tap", 0),
        loai=kwargs.get("loai", SpecialEventType.custom),
        mo_ta=kwargs.get("mo_ta"),
        muc_tieu=kwargs.get("muc_tieu"),
        yeu_cau_san_xuat=kwargs.get("yeu_cau_san_xuat"),
        chuan_bi_truoc_bao_nhieu_tap=kwargs.get("chuan_bi_truoc_bao_nhieu_tap", 5),
    )
    db.add(e)
    if commit:
        db.commit()
        db.refresh(e)
    return e


def update_special_event(db: Session, event_id: int, **kwargs) -> Optional[SpecialEvent]:
    e = db.query(SpecialEvent).filter(SpecialEvent.id == event_id).first()
    if not e:
        return None
    allowed = {
        "ten", "tap", "loai", "mo_ta", "muc_tieu", "yeu_cau_san_xuat",
        "chuan_bi_truoc_bao_nhieu_tap", "is_complete", "ket_qua_thuc_te",
    }
    for k, v in kwargs.items():
        if k in allowed and v is not None:
            setattr(e, k, v)
    db.commit()
    db.refresh(e)
    return e


def delete_special_event(db: Session, event_id: int) -> bool:
    e = db.query(SpecialEvent).filter(SpecialEvent.id == event_id).first()
    if not e:
        return False
    db.delete(e)
    db.commit()
    return True


# ─── Agent Context Block ──────────────────────────────────────────────────────

def get_calendar_context(db: Session, universe_id: int) -> dict:
    """
    Returns the structured context dict that the Agent reads every morning
    before generating a script. Equivalent to doc_lich_vu_tru() in the spec.
    """
    from models.universe import Universe
    u = db.query(Universe).filter(Universe.id == universe_id).first()
    current_ep = (u.episode_count or 1) if u else 1

    cal = ensure_calendar(db, universe_id)
    if not cal.tap_den_dich or not cal.ngay_khai_sinh:
        return {
            "universe_id":    universe_id,
            "has_calendar":   False,
            "message":        "Lịch Vũ Trụ chưa được thiết lập. Hãy vào tab Lịch Vũ Trụ để cấu hình Khai Sinh và Đích Đến.",
        }

    tap_den_dich = cal.tap_den_dich
    pct = round(current_ep / tap_den_dich * 100, 1) if tap_den_dich > 0 else 0.0

    # Milestones: auto-update statuses
    milestones = sorted(cal.milestones, key=lambda m: m.tap_moc)
    for m in milestones:
        new_st = _compute_milestone_status(m, current_ep)
        if m.status != new_st:
            m.status = new_st
    db.commit()

    reached = [m for m in milestones if m.status == MilestoneStatus.reached]
    upcoming = [m for m in milestones if m.status in (MilestoneStatus.upcoming, MilestoneStatus.approaching)]

    moc_truoc = reached[-1] if reached else None
    moc_tiep_theo = upcoming[0] if upcoming else None

    # Weekly plan: find the plan covering current_ep
    current_plan = None
    for wp in cal.weekly_plans:
        if wp.tap_bat_dau <= current_ep <= wp.tap_ket_thuc:
            current_plan = wp
            break

    # Special events: find events within 10 eps of current
    approaching_events = [
        e for e in cal.special_events
        if not e.is_complete
        and e.tap > current_ep
        and (e.tap - current_ep) <= 10
    ]
    approaching_events.sort(key=lambda e: e.tap)

    # Overdue milestones
    overdue = [m for m in milestones if m.status == MilestoneStatus.overdue]

    return {
        "universe_id":     universe_id,
        "has_calendar":    True,
        "hom_nay_la_ngay": f"Tập {current_ep} của hành trình",
        "tap_hien_tai":    current_ep,
        "tap_den_dich":    tap_den_dich,
        "phan_tram_hanh_trinh": f"{pct}%",
        "con_bao_nhieu_tap_nua": tap_den_dich - current_ep,

        "moc_da_qua":      _ms_out(moc_truoc) if moc_truoc else None,
        "moc_tiep_theo":   _ms_out(moc_tiep_theo) if moc_tiep_theo else None,
        "con_bao_nhieu_tap_den_moc": (moc_tiep_theo.tap_moc - current_ep) if moc_tiep_theo else None,

        "su_kien_dac_biet_sap_den": [_se_out(e) for e in approaching_events],
        "moc_qua_han":     [_ms_out(m) for m in overdue],

        "chu_de_tuan_nay":    current_plan.chu_de if current_plan else None,
        "muc_tieu_cam_xuc_tuan": current_plan.muc_tieu_cam_xuc if current_plan else None,
        "hat_gieo_tuan_nay":  current_plan.hat_gieo if current_plan else None,
        "chan_ly_tuan_nay":   current_plan.chan_ly_tuan if current_plan else None,
        "su_kien_chinh_tuan": current_plan.su_kien_chinh if current_plan else None,

        "dich_den": {
            "tap":             tap_den_dich,
            "mo_ta":           cal.mo_ta_dich_den,
            "chan_ly_cuoi_cung": cal.chan_ly_cuoi_cung,
            "cam_xuc_khan_gia_khi_den": cal.cam_xuc_khan_gia_khi_den,
        },
    }


def get_calendar_block(db: Session, universe_id: int) -> str:
    """
    Returns the text block injected into the Orchestrator's user message.
    Concise and action-oriented for the AI agent.
    """
    ctx = get_calendar_context(db, universe_id)
    if not ctx.get("has_calendar"):
        return "[Lịch Vũ Trụ chưa được thiết lập]"

    lines = [
        f"=== LỊCH VŨ TRỤ ===",
        f"Hôm nay: {ctx['hom_nay_la_ngay']} | Tiến độ: {ctx['phan_tram_hanh_trinh']}",
        f"Còn {ctx['con_bao_nhieu_tap_nua']} tập đến đích",
    ]

    if ctx.get("moc_tiep_theo"):
        mn = ctx["moc_tiep_theo"]
        lines.append(f"Mốc tiếp theo: {mn['ten_moc']} (Tập {mn['tap_moc']}) — còn {ctx['con_bao_nhieu_tap_den_moc']} tập")
        if mn.get("hat_gieo_truoc"):
            lines.append(f"Hạt gieo cần trồng trước mốc: {mn['hat_gieo_truoc']}")

    if ctx.get("chu_de_tuan_nay"):
        lines.append(f"Chủ đề tuần này: {ctx['chu_de_tuan_nay']}")
    if ctx.get("hat_gieo_tuan_nay"):
        lines.append(f"Hạt gieo tuần này: {ctx['hat_gieo_tuan_nay']}")
    if ctx.get("chan_ly_tuan_nay"):
        lines.append(f"Chân lý tuần này: {ctx['chan_ly_tuan_nay']}")

    if ctx.get("su_kien_dac_biet_sap_den"):
        for ev in ctx["su_kien_dac_biet_sap_den"]:
            lines.append(f"⚡ SỰ KIỆN SẮP ĐẾN: {ev['ten']} (Tập {ev['tap']}) — {ev['muc_tieu']}")

    if ctx.get("moc_qua_han"):
        for m in ctx["moc_qua_han"]:
            lines.append(f"⚠️ MỐC QUÁ HẠN: {m['ten_moc']} (nên đạt ở Tập {m['tap_moc']})")

    return "\n".join(lines)


# ─── Pooling Integration ──────────────────────────────────────────────────────

def push_approaching_to_pool(db: Session, universe_id: int) -> list:
    """
    Scan milestones and special events approaching within 10 eps.
    Push signals to Pooling Idea pool for those not yet pushed.
    Returns list of pushed signal IDs.
    """
    from models.universe import Universe
    u = db.query(Universe).filter(Universe.id == universe_id).first()
    if not u:
        return []
    current_ep = u.episode_count or 1

    cal = ensure_calendar(db, universe_id)
    pushed = []

    try:
        from services.pool_service import push_signal

        # Milestones approaching
        for m in cal.milestones:
            if m.da_push_pool:
                continue
            dist = m.tap_moc - current_ep
            if 0 < dist <= 10 and m.status != MilestoneStatus.reached:
                desc = (
                    f"Còn {dist} tập nữa đến {m.ten_moc} (Tập {m.tap_moc}). "
                    f"Đây là mốc quan trọng: {m.mo_ta or m.su_kien_chinh or 'xem chi tiết mốc'}. "
                    f"Các tập trước mốc cần chuẩn bị tâm lý và gieo hạt đúng cách."
                )
                de_xuat = (
                    f"Tập {current_ep} đến {m.tap_moc - 1} cần: "
                    f"tăng dần cảm xúc {m.tac_dong_cam_xuc or 'hồi hộp'}, "
                    f"gợi lại các chi tiết liên quan, "
                    f"chuẩn bị tâm lý khán giả cho tiết lộ ở Tập {m.tap_moc}."
                )
                if m.hat_gieo_truoc:
                    de_xuat += f" Hạt gieo cần trồng: {m.hat_gieo_truoc}"

                sig = push_signal(
                    db=db,
                    universe_id=universe_id,
                    nguon_module="lich_vu_tru",
                    loai_tin_hieu="yeu_cau",
                    noi_dung=desc,
                    de_xuat_hanh_dong=de_xuat,
                    do_khan_cap="khan_cap" if dist <= 3 else "quan_trong",
                    tags=["lich_vu_tru", "milestone", m.ten_moc[:30]],
                    is_real_time=True,
                )
                m.da_push_pool = True
                pushed.append(sig.pool_id)

        # Special events approaching
        for ev in cal.special_events:
            if ev.da_push_pool or ev.is_complete:
                continue
            dist = ev.tap - current_ep
            if 0 < dist <= ev.chuan_bi_truoc_bao_nhieu_tap:
                desc = (
                    f"SỰ KIỆN ĐẶC BIỆT sắp đến: {ev.ten} (Tập {ev.tap}) — còn {dist} tập. "
                    f"{ev.mo_ta or ''}. Mục tiêu: {ev.muc_tieu or 'Tạo impact lớn nhất có thể'}."
                )
                de_xuat = ev.yeu_cau_san_xuat or (
                    f"Chuẩn bị {dist} tập trước sự kiện: xây dựng tension, gieo hạt, "
                    f"đảm bảo tập {ev.tap} là đỉnh điểm đáng nhớ."
                )
                sig = push_signal(
                    db=db,
                    universe_id=universe_id,
                    nguon_module="lich_vu_tru",
                    loai_tin_hieu="yeu_cau",
                    noi_dung=desc,
                    de_xuat_hanh_dong=de_xuat,
                    do_khan_cap="khan_cap" if dist <= 3 else "quan_trong",
                    tags=["lich_vu_tru", "special_event", ev.loai.value],
                    is_real_time=True,
                )
                ev.da_push_pool = True
                pushed.append(sig.pool_id)

        if pushed:
            db.commit()

    except Exception as e:
        logger.warning(f"[Calendar] Pool push failed: {e}")

    return pushed


# ─── AI Template Generator ────────────────────────────────────────────────────

_GENERATE_TEMPLATE_PROMPT = """
Bạn là chuyên gia thiết kế Lịch Vũ Trụ cho series nội dung short video dài hơi (YouTube Shorts / TikTok).

Vũ Trụ cần lên lịch:
  Tên: {name}
  Thể loại: {genre}
  Mô tả: {description}
  Số tập dự kiến hiện tại: {episode_count}

Nhiệm vụ: Tạo Lịch Vũ Trụ đầy đủ cho vũ trụ này, bao gồm:
1. Khai Sinh (điểm bắt đầu)
2. Đích Đến (điểm kết thúc xứng đáng với toàn bộ hành trình)
3. 5-7 Mốc quan trọng (milestones) giữa đầu và cuối
4. 4 Tuần đầu tiên của Lịch chi tiết
5. 4-5 Sự kiện đặc biệt (đỉnh điểm)

Quy tắc vàng:
- Đích Đến PHẢI xứng đáng — không thể là kết thúc nhạt
- Mỗi Mốc PHẢI có sự kiện thay đổi không thể đảo ngược
- Mỗi Sự kiện đặc biệt PHẢI tạo spike view / viral / kỷ niệm
- Hạt gieo PHẢI có ngày thu hoạch cụ thể (ở mốc nào, tập nào)

Trả về JSON THUẦN (không có code fence):
{{
  "khai_sinh": {{
    "tap_dau_tien": 1,
    "trang_thai_ban_dau": {{
      "the_gioi": "...",
      "can_bang_quyen_luc": "...",
      "bi_an_chua_giai": "...",
      "cam_xuc_khan_gia_muc_tieu": "..."
    }},
    "cam_xuc_khan_gia_mo_dau": "...",
    "chan_ly_mo_dau": "...",
    "ly_do_khai_sinh": "..."
  }},
  "dich_den": {{
    "tap_den_dich": 200,
    "mo_ta_dich_den": "...",
    "cam_xuc_khan_gia_khi_den": "...",
    "chan_ly_cuoi_cung": "...",
    "dieu_kien_den_dich": ["...", "...", "..."]
  }},
  "milestones": [
    {{
      "ten_moc": "Mốc 1 — ...",
      "tap_moc": 20,
      "mo_ta": "...",
      "su_kien_chinh": "Sự kiện THAY ĐỔI KHÔNG THỂ ĐẢO NGƯỢC...",
      "tac_dong_cam_xuc": "...",
      "hat_gieo_truoc": "...",
      "chan_ly_moc": "..."
    }}
  ],
  "weekly_plans": [
    {{
      "tuan_so": 1,
      "thang": "01/2025",
      "tap_bat_dau": 1,
      "tap_ket_thuc": 3,
      "chu_de": "...",
      "muc_tieu_cam_xuc": "...",
      "su_kien_chinh": "...",
      "hat_gieo": "...",
      "chan_ly_tuan": "..."
    }}
  ],
  "special_events": [
    {{
      "ten": "...",
      "tap": 1,
      "loai": "le_khai_mac",
      "mo_ta": "...",
      "muc_tieu": "...",
      "chuan_bi_truoc_bao_nhieu_tap": 0
    }},
    {{
      "ten": "Tập 50 — Dấu Mốc Vàng",
      "tap": 50,
      "loai": "ky_niem",
      "mo_ta": "...",
      "muc_tieu": "...",
      "chuan_bi_truoc_bao_nhieu_tap": 7
    }}
  ]
}}
"""


async def generate_calendar_template(db: Session, universe_id: int) -> dict:
    """
    AI generates a complete calendar template for a universe.
    Does NOT save — frontend shows preview, Founder confirms.
    """
    from models.universe import Universe
    from services.gemini_service import generate_text
    from utils.json_helpers import extract_json_object

    u = db.query(Universe).filter(Universe.id == universe_id).first()
    if not u:
        raise ValueError(f"Universe {universe_id} not found")

    prompt = _GENERATE_TEMPLATE_PROMPT.format(
        name=u.name,
        genre=u.genre or "Chưa xác định",
        description=u.description or "Chưa có mô tả",
        episode_count=u.episode_count or 0,
    )

    data = extract_json_object(await generate_text(prompt, temperature=0.8))
    if not data:
        raise ValueError("AI returned invalid JSON")
    return data
