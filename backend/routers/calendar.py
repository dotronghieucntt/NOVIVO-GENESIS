"""
NOVIVO GENESIS — Lịch Vũ Trụ Router
Prefix: /api/calendar
"""
import logging
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from core.deps import get_db, get_current_user
import services.calendar_service as svc

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/calendar", tags=["calendar"])

ADMIN_ROLES = {"admin", "superadmin", "manager"}


# ─── Request Schemas ──────────────────────────────────────────────────────────

class CalendarUpsertBody(BaseModel):
    # Tầng 1 — Khai Sinh
    ngay_khai_sinh:          Optional[str] = None    # ISO date string "YYYY-MM-DD"
    tap_dau_tien:            Optional[int] = None
    trang_thai_ban_dau:      Optional[dict] = None
    cam_xuc_khan_gia_mo_dau: Optional[str] = None
    chan_ly_mo_dau:          Optional[str] = None
    ly_do_khai_sinh:         Optional[str] = None
    # Tầng 2 — Đích Đến
    tap_den_dich:            Optional[int] = None
    ngay_den_dich:           Optional[str] = None
    mo_ta_dich_den:          Optional[str] = None
    cam_xuc_khan_gia_khi_den: Optional[str] = None
    chan_ly_cuoi_cung:       Optional[str] = None
    dieu_kien_den_dich:      Optional[list] = None
    is_published:            Optional[bool] = None


class MilestoneBody(BaseModel):
    ten_moc:          str
    tap_moc:          int
    mo_ta:            Optional[str] = None
    su_kien_chinh:    Optional[str] = None
    tac_dong_cam_xuc: Optional[str] = None
    hat_gieo_truoc:   Optional[str] = None
    chan_ly_moc:      Optional[str] = None
    tap_moc_min:      Optional[int] = None
    tap_moc_max:      Optional[int] = None
    ghi_chu:          Optional[str] = None


class MilestonePatchBody(BaseModel):
    ten_moc:          Optional[str] = None
    tap_moc:          Optional[int] = None
    mo_ta:            Optional[str] = None
    su_kien_chinh:    Optional[str] = None
    tac_dong_cam_xuc: Optional[str] = None
    hat_gieo_truoc:   Optional[str] = None
    chan_ly_moc:      Optional[str] = None
    tap_moc_min:      Optional[int] = None
    tap_moc_max:      Optional[int] = None
    ghi_chu:          Optional[str] = None


class MilestoneReachBody(BaseModel):
    dat_duoc_o_tap:   int
    ghi_chu:          Optional[str] = None


class WeeklyPlanBody(BaseModel):
    tuan_so:          int
    thang:            Optional[str] = None
    tap_bat_dau:      int
    tap_ket_thuc:     int
    chu_de:           str
    muc_tieu_cam_xuc: Optional[str] = None
    su_kien_chinh:    Optional[str] = None
    hat_gieo:         Optional[str] = None
    chan_ly_tuan:     Optional[str] = None
    ghi_chu_san_xuat: Optional[str] = None


class WeeklyPlanPatchBody(BaseModel):
    tuan_so:          Optional[int] = None
    thang:            Optional[str] = None
    tap_bat_dau:      Optional[int] = None
    tap_ket_thuc:     Optional[int] = None
    chu_de:           Optional[str] = None
    muc_tieu_cam_xuc: Optional[str] = None
    su_kien_chinh:    Optional[str] = None
    hat_gieo:         Optional[str] = None
    chan_ly_tuan:     Optional[str] = None
    ghi_chu_san_xuat: Optional[str] = None
    is_complete:      Optional[bool] = None


class SpecialEventBody(BaseModel):
    ten:              str
    tap:              int
    loai:             Optional[str] = "custom"
    mo_ta:            Optional[str] = None
    muc_tieu:         Optional[str] = None
    yeu_cau_san_xuat: Optional[str] = None
    chuan_bi_truoc_bao_nhieu_tap: Optional[int] = 5


class SpecialEventPatchBody(BaseModel):
    ten:              Optional[str] = None
    tap:              Optional[int] = None
    loai:             Optional[str] = None
    mo_ta:            Optional[str] = None
    muc_tieu:         Optional[str] = None
    yeu_cau_san_xuat: Optional[str] = None
    chuan_bi_truoc_bao_nhieu_tap: Optional[int] = None
    is_complete:      Optional[bool] = None
    ket_qua_thuc_te:  Optional[str] = None


# ─── Calendar (Khai Sinh + Đích Đến) ─────────────────────────────────────────

@router.get("/{universe_id}")
async def get_calendar(
    universe_id: int,
    db: Session = Depends(get_db),
    current_user = Depends(get_current_user),
):
    """Get full calendar state: overview + milestones + weekly_plans + special_events."""
    return svc.get_full_calendar(db, universe_id)


@router.put("/{universe_id}")
async def upsert_calendar(
    universe_id: int,
    body: CalendarUpsertBody,
    db: Session = Depends(get_db),
    current_user = Depends(get_current_user),
):
    """Create or update Khai Sinh + Đích Đến for a universe."""
    from datetime import date as date_type
    import re

    kwargs = body.dict(exclude_none=True)

    # Convert date strings to date objects
    for date_field in ("ngay_khai_sinh", "ngay_den_dich"):
        if date_field in kwargs and isinstance(kwargs[date_field], str):
            try:
                kwargs[date_field] = date_type.fromisoformat(kwargs[date_field])
            except ValueError:
                raise HTTPException(status_code=422, detail=f"Invalid date format for {date_field}")

    cal = svc.upsert_calendar(db, universe_id, **kwargs)
    return svc._cal_out(cal)


@router.get("/{universe_id}/context")
async def get_context(
    universe_id: int,
    db: Session = Depends(get_db),
    current_user = Depends(get_current_user),
):
    """Get the agent-readable context block (doc_lich_vu_tru equivalent)."""
    return svc.get_calendar_context(db, universe_id)


@router.get("/{universe_id}/block")
async def get_block(
    universe_id: int,
    db: Session = Depends(get_db),
    current_user = Depends(get_current_user),
):
    """Get the plain-text calendar block for Orchestrator injection."""
    block = svc.get_calendar_block(db, universe_id)
    return {"block": block}


# ─── Milestones ───────────────────────────────────────────────────────────────

@router.get("/{universe_id}/milestones")
async def list_milestones(
    universe_id: int,
    db: Session = Depends(get_db),
    current_user = Depends(get_current_user),
):
    cal = svc.ensure_calendar(db, universe_id)
    return [svc._ms_out(m) for m in sorted(cal.milestones, key=lambda m: m.tap_moc)]


@router.post("/{universe_id}/milestones")
async def add_milestone(
    universe_id: int,
    body: MilestoneBody,
    db: Session = Depends(get_db),
    current_user = Depends(get_current_user),
):
    cal = svc.ensure_calendar(db, universe_id)
    m = svc.create_milestone(db, universe_id, cal.id, **body.dict(exclude_none=True))
    return svc._ms_out(m)


@router.patch("/{universe_id}/milestones/{milestone_id}")
async def update_milestone(
    universe_id: int,
    milestone_id: int,
    body: MilestonePatchBody,
    db: Session = Depends(get_db),
    current_user = Depends(get_current_user),
):
    m = svc.update_milestone(db, milestone_id, **body.dict(exclude_none=True))
    if not m:
        raise HTTPException(status_code=404, detail="Milestone not found")
    return svc._ms_out(m)


@router.delete("/{universe_id}/milestones/{milestone_id}")
async def delete_milestone(
    universe_id: int,
    milestone_id: int,
    db: Session = Depends(get_db),
    current_user = Depends(get_current_user),
):
    ok = svc.delete_milestone(db, milestone_id)
    if not ok:
        raise HTTPException(status_code=404, detail="Milestone not found")
    return {"ok": True}


@router.post("/{universe_id}/milestones/{milestone_id}/reach")
async def reach_milestone(
    universe_id: int,
    milestone_id: int,
    body: MilestoneReachBody,
    db: Session = Depends(get_db),
    current_user = Depends(get_current_user),
):
    """Mark a milestone as reached at a specific episode."""
    from models.calendar import MilestoneStatus
    m = svc.update_milestone(
        db, milestone_id,
        dat_duoc_o_tap=body.dat_duoc_o_tap,
        status=MilestoneStatus.reached,
        ghi_chu=body.ghi_chu or "",
    )
    if not m:
        raise HTTPException(status_code=404, detail="Milestone not found")
    return svc._ms_out(m)


# ─── Weekly Plans ─────────────────────────────────────────────────────────────

@router.get("/{universe_id}/weekly")
async def list_weekly(
    universe_id: int,
    db: Session = Depends(get_db),
    current_user = Depends(get_current_user),
):
    cal = svc.ensure_calendar(db, universe_id)
    return [svc._wp_out(w) for w in sorted(cal.weekly_plans, key=lambda w: w.tap_bat_dau)]


@router.post("/{universe_id}/weekly")
async def add_weekly(
    universe_id: int,
    body: WeeklyPlanBody,
    db: Session = Depends(get_db),
    current_user = Depends(get_current_user),
):
    cal = svc.ensure_calendar(db, universe_id)
    w = svc.create_weekly_plan(db, universe_id, cal.id, **body.dict(exclude_none=True))
    return svc._wp_out(w)


@router.patch("/{universe_id}/weekly/{plan_id}")
async def update_weekly(
    universe_id: int,
    plan_id: int,
    body: WeeklyPlanPatchBody,
    db: Session = Depends(get_db),
    current_user = Depends(get_current_user),
):
    w = svc.update_weekly_plan(db, plan_id, **body.dict(exclude_none=True))
    if not w:
        raise HTTPException(status_code=404, detail="Weekly plan not found")
    return svc._wp_out(w)


@router.delete("/{universe_id}/weekly/{plan_id}")
async def delete_weekly(
    universe_id: int,
    plan_id: int,
    db: Session = Depends(get_db),
    current_user = Depends(get_current_user),
):
    ok = svc.delete_weekly_plan(db, plan_id)
    if not ok:
        raise HTTPException(status_code=404, detail="Weekly plan not found")
    return {"ok": True}


# ─── Special Events ───────────────────────────────────────────────────────────

@router.get("/{universe_id}/events")
async def list_events(
    universe_id: int,
    db: Session = Depends(get_db),
    current_user = Depends(get_current_user),
):
    cal = svc.ensure_calendar(db, universe_id)
    return [svc._se_out(e) for e in sorted(cal.special_events, key=lambda e: e.tap)]


@router.post("/{universe_id}/events")
async def add_event(
    universe_id: int,
    body: SpecialEventBody,
    db: Session = Depends(get_db),
    current_user = Depends(get_current_user),
):
    from models.calendar import SpecialEventType
    cal = svc.ensure_calendar(db, universe_id)
    data = body.dict(exclude_none=True)
    if "loai" in data:
        try:
            data["loai"] = SpecialEventType(data["loai"])
        except ValueError:
            data["loai"] = SpecialEventType.custom
    e = svc.create_special_event(db, universe_id, cal.id, **data)
    return svc._se_out(e)


@router.patch("/{universe_id}/events/{event_id}")
async def update_event(
    universe_id: int,
    event_id: int,
    body: SpecialEventPatchBody,
    db: Session = Depends(get_db),
    current_user = Depends(get_current_user),
):
    from models.calendar import SpecialEventType
    data = body.dict(exclude_none=True)
    if "loai" in data:
        try:
            data["loai"] = SpecialEventType(data["loai"])
        except ValueError:
            data.pop("loai")
    e = svc.update_special_event(db, event_id, **data)
    if not e:
        raise HTTPException(status_code=404, detail="Event not found")
    return svc._se_out(e)


@router.delete("/{universe_id}/events/{event_id}")
async def delete_event(
    universe_id: int,
    event_id: int,
    db: Session = Depends(get_db),
    current_user = Depends(get_current_user),
):
    ok = svc.delete_special_event(db, event_id)
    if not ok:
        raise HTTPException(status_code=404, detail="Event not found")
    return {"ok": True}


# ─── AI Generation ────────────────────────────────────────────────────────────

@router.post("/{universe_id}/generate")
async def generate_calendar(
    universe_id: int,
    db: Session = Depends(get_db),
    current_user = Depends(get_current_user),
):
    """
    AI generates a complete calendar template (preview only — does NOT save).
    Frontend shows the result; Founder clicks Confirm to save.
    """
    try:
        result = await svc.generate_calendar_template(db, universe_id)
        return {"ok": True, "template": result}
    except RuntimeError as e:
        logger.error(f"[Calendar] generate failed (AI provider): {e}")
        raise HTTPException(status_code=502, detail=f"Lỗi AI provider: {e}")
    except (ValueError, KeyError) as e:
        logger.error(f"[Calendar] generate failed (parse): {e}")
        raise HTTPException(status_code=422, detail=f"AI trả về dữ liệu không hợp lệ: {e}")
    except Exception as e:
        logger.error(f"[Calendar] generate failed: {e}")
        raise HTTPException(status_code=502, detail=f"Lỗi gọi AI: {e}")


@router.post("/{universe_id}/apply-template")
async def apply_template(
    universe_id: int,
    body: dict,
    db: Session = Depends(get_db),
    current_user = Depends(get_current_user),
):
    """
    Apply a generated template (from /generate) to the database.
    Overwrites all existing milestones, weekly plans, special events.

    Batched into a single DB transaction (commit=False on the inner writes,
    one db.commit() here) — if any write fails partway, everything (including
    the delete of the old sub-records) is rolled back and nothing is persisted,
    instead of leaving old data deleted but only part of the new template saved.
    """
    from models.calendar import SpecialEventType, CalendarMilestone, WeeklyPlan, SpecialEvent

    cal = svc.ensure_calendar(db, universe_id)

    try:
        # Delete old sub-records
        db.query(CalendarMilestone).filter(CalendarMilestone.calendar_id == cal.id).delete()
        db.query(WeeklyPlan).filter(WeeklyPlan.calendar_id == cal.id).delete()
        db.query(SpecialEvent).filter(SpecialEvent.calendar_id == cal.id).delete()

        # Apply Khai Sinh
        ks = body.get("khai_sinh", {})
        dich_den = body.get("dich_den", {})
        svc.upsert_calendar(db, universe_id, commit=False,
            tap_dau_tien=ks.get("tap_dau_tien", 1),
            trang_thai_ban_dau=ks.get("trang_thai_ban_dau"),
            cam_xuc_khan_gia_mo_dau=ks.get("cam_xuc_khan_gia_mo_dau"),
            chan_ly_mo_dau=ks.get("chan_ly_mo_dau"),
            ly_do_khai_sinh=ks.get("ly_do_khai_sinh"),
            tap_den_dich=dich_den.get("tap_den_dich"),
            mo_ta_dich_den=dich_den.get("mo_ta_dich_den"),
            cam_xuc_khan_gia_khi_den=dich_den.get("cam_xuc_khan_gia_khi_den"),
            chan_ly_cuoi_cung=dich_den.get("chan_ly_cuoi_cung"),
            dieu_kien_den_dich=dich_den.get("dieu_kien_den_dich", []),
        )

        # Apply milestones
        for ms in body.get("milestones", []):
            svc.create_milestone(db, universe_id, cal.id, commit=False,
                ten_moc=ms.get("ten_moc", "Mốc"),
                tap_moc=ms.get("tap_moc", 0),
                mo_ta=ms.get("mo_ta"),
                su_kien_chinh=ms.get("su_kien_chinh"),
                tac_dong_cam_xuc=ms.get("tac_dong_cam_xuc"),
                hat_gieo_truoc=ms.get("hat_gieo_truoc"),
                chan_ly_moc=ms.get("chan_ly_moc"),
            )

        # Apply weekly plans
        for wp in body.get("weekly_plans", []):
            svc.create_weekly_plan(db, universe_id, cal.id, commit=False,
                tuan_so=wp.get("tuan_so", 1),
                thang=wp.get("thang"),
                tap_bat_dau=wp.get("tap_bat_dau", 1),
                tap_ket_thuc=wp.get("tap_ket_thuc", 3),
                chu_de=wp.get("chu_de", ""),
                muc_tieu_cam_xuc=wp.get("muc_tieu_cam_xuc"),
                su_kien_chinh=wp.get("su_kien_chinh"),
                hat_gieo=wp.get("hat_gieo"),
                chan_ly_tuan=wp.get("chan_ly_tuan"),
            )

        # Apply special events
        for ev in body.get("special_events", []):
            try:
                loai = SpecialEventType(ev.get("loai", "custom"))
            except ValueError:
                loai = SpecialEventType.custom
            svc.create_special_event(db, universe_id, cal.id, commit=False,
                ten=ev.get("ten", "Sự kiện"),
                tap=ev.get("tap", 0),
                loai=loai,
                mo_ta=ev.get("mo_ta"),
                muc_tieu=ev.get("muc_tieu"),
                chuan_bi_truoc_bao_nhieu_tap=ev.get("chuan_bi_truoc_bao_nhieu_tap", 5),
            )

        db.commit()
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=422, detail=f"Áp dụng template thất bại — không có gì được lưu: {e}")

    db.refresh(cal)
    return {"ok": True, "calendar_id": cal.id}


# ─── Pool Push ────────────────────────────────────────────────────────────────

@router.post("/{universe_id}/push-pool")
async def push_pool(
    universe_id: int,
    db: Session = Depends(get_db),
    current_user = Depends(get_current_user),
):
    """Manually scan approaching milestones/events and push signals to the pool."""
    pushed = svc.push_approaching_to_pool(db, universe_id)
    return {"ok": True, "pushed_count": len(pushed), "signal_ids": pushed}
