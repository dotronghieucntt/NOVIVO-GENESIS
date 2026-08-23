"""
NOVIVO GENESIS — Lịch Vũ Trụ (Universe Calendar) Models

Xương sống của toàn bộ Vũ trụ — định nghĩa điểm bắt đầu, điểm kết thúc,
các cột mốc quan trọng, lịch tuần chi tiết và sự kiện đặc biệt.

5 tầng:
  Tầng 1 — KHAI SINH      : Điểm bắt đầu + trạng thái ban đầu
  Tầng 2 — ĐÍCH ĐẾN       : Điểm kết thúc + điều kiện hoàn thành
  Tầng 3 — CÁC MỐC        : Milestones giữa khai sinh và đích đến
  Tầng 4 — LỊCH TUẦN      : Chi tiết tuần / tháng (hạt gieo, chân lý, cảm xúc)
  Tầng 5 — SỰ KIỆN ĐẶC BIỆT: Các đỉnh điểm được lên kế hoạch trước
"""
from database import Base
from sqlalchemy import (
    Column, Integer, String, Text, Float, Boolean,
    DateTime, Date, ForeignKey, JSON, Enum as SAEnum
)
from sqlalchemy.orm import relationship
from datetime import datetime, timezone
import enum


class MilestoneStatus(str, enum.Enum):
    upcoming    = "upcoming"    # Chưa đến
    approaching = "approaching" # Trong vòng 10 tập
    reached     = "reached"     # Đã đạt
    overdue     = "overdue"     # Qua hạn chưa đạt


class SpecialEventType(str, enum.Enum):
    le_khai_mac       = "le_khai_mac"       # Ngày Khai Sinh
    ky_niem           = "ky_niem"           # Kỷ niệm (Tap 50 Vàng...)
    bien_co_lon       = "bien_co_lon"       # Biến cố lớn — reset nhận thức
    tiet_lo_bi_mat    = "tiet_lo_bi_mat"    # Tiết lộ bí mật
    ket_thuc_va_tai_sinh = "ket_thuc_va_tai_sinh" # Kết thúc + tái sinh
    viral_spike       = "viral_spike"       # Sự kiện tạo spike view
    custom            = "custom"            # Tuỳ chỉnh


# ─── TẦNG 1+2: UniverseCalendar (Khai Sinh + Đích Đến) ─────────────────────────

class UniverseCalendar(Base):
    """
    One record per Universe. Stores the birth point (Khai Sinh)
    and the destination (Đích Đến). Auto-created empty on first access.

    Tầng 1 — Khai Sinh (điểm bắt đầu):
      ngay_khai_sinh, tap_dau_tien, trang_thai_ban_dau, ly_do_khai_sinh
      cam_xuc_khan_gia_muc_tieu, chan_ly_mo_dau

    Tầng 2 — Đích Đến (điểm kết thúc):
      tap_den_dich, ngay_den_dich, mo_ta_dich_den
      cam_xuc_khan_gia_khi_den, chan_ly_cuoi_cung, dieu_kien_den_dich
    """
    __tablename__ = "universe_calendars"

    id              = Column(Integer, primary_key=True, index=True)
    universe_id     = Column(Integer, ForeignKey("universes.id"), nullable=False, unique=True)

    # ── Tầng 1: Khai Sinh ────────────────────────────────────────────────────
    ngay_khai_sinh         = Column(Date, nullable=True)          # Ngày bắt đầu thực tế
    tap_dau_tien           = Column(Integer, default=1)           # Tập số mấy (thường = 1)
    trang_thai_ban_dau     = Column(JSON, nullable=True)          # {"the_gioi": ..., "can_bang_quyen_luc": ..., ...}
    cam_xuc_khan_gia_mo_dau = Column(String(256), nullable=True)  # to_mo_va_kinh_ngac
    chan_ly_mo_dau         = Column(Text, nullable=True)          # "Mọi cái chết đều để lại dấu vết"
    ly_do_khai_sinh        = Column(Text, nullable=True)          # Trend insight, why this universe now

    # ── Tầng 2: Đích Đến ─────────────────────────────────────────────────────
    tap_den_dich           = Column(Integer, nullable=True)       # Tập đích (e.g. 200)
    ngay_den_dich          = Column(Date, nullable=True)          # Ngày dự kiến đến đích
    mo_ta_dich_den         = Column(Text, nullable=True)          # Mô tả kết thúc lý tưởng
    cam_xuc_khan_gia_khi_den = Column(String(256), nullable=True) # man_nguyen_va_truyen_cam_hung
    chan_ly_cuoi_cung      = Column(Text, nullable=True)          # Chân lý cuối cùng được trao
    dieu_kien_den_dich     = Column(JSON, default=list)           # ["Bí ẩn được giải đáp", ...]

    # ── Meta ─────────────────────────────────────────────────────────────────
    is_published           = Column(Boolean, default=False)       # Đã công bố với khán giả chưa
    created_at             = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at             = Column(DateTime, onupdate=lambda: datetime.now(timezone.utc))

    universe    = relationship("Universe", foreign_keys=[universe_id])
    milestones  = relationship("CalendarMilestone", back_populates="calendar",
                               cascade="all, delete-orphan", order_by="CalendarMilestone.tap_moc")
    weekly_plans = relationship("WeeklyPlan", back_populates="calendar",
                                cascade="all, delete-orphan",
                                order_by="WeeklyPlan.tap_bat_dau")
    special_events = relationship("SpecialEvent", back_populates="calendar",
                                  cascade="all, delete-orphan",
                                  order_by="SpecialEvent.tap")


# ─── TẦNG 3: CalendarMilestone ────────────────────────────────────────────────

class CalendarMilestone(Base):
    """
    Tầng 3 — Các mốc quan trọng trên hành trình.
    Giữa KHAI SINH và ĐÍCH ĐẾN là các cột mốc bắt buộc (không thể bỏ qua).
    Mỗi mốc phải có sự kiện THAY ĐỔI KHÔNG THỂ ĐẢO NGƯỢC.
    """
    __tablename__ = "calendar_milestones"

    id              = Column(Integer, primary_key=True, index=True)
    calendar_id     = Column(Integer, ForeignKey("universe_calendars.id"), nullable=False)
    universe_id     = Column(Integer, ForeignKey("universes.id"), nullable=False, index=True)

    ten_moc         = Column(String(256), nullable=False)         # "Mốc 1 — Bí mật đầu tiên lộ diện"
    tap_moc         = Column(Integer, nullable=False)             # Tập số mấy
    mo_ta           = Column(Text, nullable=True)                 # Chi tiết chuyện gì xảy ra
    su_kien_chinh   = Column(Text, nullable=True)                 # Sự kiện THAY ĐỔI KHÔNG ĐẢO NGƯỢC
    tac_dong_cam_xuc = Column(String(256), nullable=True)         # "Tất cả tưởng đã biết — nhưng sai hoàn toàn"
    hat_gieo_truoc  = Column(Text, nullable=True)                 # Hạt gieo cần được gieo trước mốc này
    chan_ly_moc     = Column(Text, nullable=True)                 # Chân lý được tiết lộ tại mốc này

    # Flexibily rule: mốc có thể dịch chuyển ±10 tập
    tap_moc_min     = Column(Integer, nullable=True)              # tap_moc - 10
    tap_moc_max     = Column(Integer, nullable=True)              # tap_moc + 10

    status          = Column(SAEnum(MilestoneStatus), default=MilestoneStatus.upcoming)
    dat_duoc_o_tap  = Column(Integer, nullable=True)              # Tập thực tế đã đạt được (if reached)
    ghi_chu         = Column(Text, nullable=True)                 # Ghi chú sau khi đạt

    # Pooling integration — tự động đẩy signal vào pool khi approaching
    da_push_pool    = Column(Boolean, default=False)

    created_at      = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at      = Column(DateTime, onupdate=lambda: datetime.now(timezone.utc))

    calendar        = relationship("UniverseCalendar", back_populates="milestones")


# ─── TẦNG 4: WeeklyPlan ─────────────────────────────────────────────────────────

class WeeklyPlan(Base):
    """
    Tầng 4 — Lịch tuần chi tiết.
    Mỗi tuần có: chủ đề, tập cần sản xuất, mục tiêu cảm xúc,
    sự kiện chính, hạt gieo cần trồng, chân lý tuần.

    Agent đọc WeeklyPlan của tuần hiện tại khi sinh kịch bản.
    """
    __tablename__ = "weekly_plans"

    id              = Column(Integer, primary_key=True, index=True)
    calendar_id     = Column(Integer, ForeignKey("universe_calendars.id"), nullable=False)
    universe_id     = Column(Integer, ForeignKey("universes.id"), nullable=False, index=True)

    tuan_so         = Column(Integer, nullable=False)             # Tuần thứ mấy của hành trình
    thang           = Column(String(7), nullable=True)            # "02/2024"
    tap_bat_dau     = Column(Integer, nullable=False)             # Tập đầu tuần (e.g. 1)
    tap_ket_thuc    = Column(Integer, nullable=False)             # Tập cuối tuần (e.g. 3)

    chu_de          = Column(String(512), nullable=False)         # "Giới thiệu thế giới"
    muc_tieu_cam_xuc = Column(String(256), nullable=True)         # "to_mo" / "hoi_hop" / "kinh_hoang"
    su_kien_chinh   = Column(Text, nullable=True)                 # Sự kiện chính của tuần
    hat_gieo        = Column(Text, nullable=True)                 # "Chi tiết nhỏ ở tap 2 sẽ quan trọng ở tập 45"
    chan_ly_tuan    = Column(Text, nullable=True)                 # Chân lý được xây dựng trong tuần
    ghi_chu_san_xuat = Column(Text, nullable=True)               # Notes cho production team

    is_complete     = Column(Boolean, default=False)
    created_at      = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    calendar        = relationship("UniverseCalendar", back_populates="weekly_plans")


# ─── TẦNG 5: SpecialEvent ─────────────────────────────────────────────────────

class SpecialEvent(Base):
    """
    Tầng 5 — Sự kiện đặc biệt (đỉnh điểm được lên kế hoạch trước).
    Những tập được thiết kế đặc biệt để tạo spike view, kỷ niệm, viral moment.

    Quy tắc: Không sự kiện nào chỉ là "tập bình thường hơn".
    Mỗi sự kiện phải có điều gì đó THAY ĐỔI KHÔNG THỂ ĐẢO NGƯỢC.
    """
    __tablename__ = "special_events"

    id              = Column(Integer, primary_key=True, index=True)
    calendar_id     = Column(Integer, ForeignKey("universe_calendars.id"), nullable=False)
    universe_id     = Column(Integer, ForeignKey("universes.id"), nullable=False, index=True)

    ten             = Column(String(512), nullable=False)         # "Tập 50 — Dấu Mốc Vàng"
    tap             = Column(Integer, nullable=False)             # Tập số mấy
    loai            = Column(SAEnum(SpecialEventType), default=SpecialEventType.custom)
    mo_ta           = Column(Text, nullable=True)                 # Mô tả chi tiết
    muc_tieu        = Column(Text, nullable=True)                 # "Spike view + bão bình luận"
    yeu_cau_san_xuat = Column(Text, nullable=True)               # Yêu cầu đặc biệt (extra time, collab...)

    # Khi nào cần chuẩn bị: special_event.tap - chuan_bi_truoc_bao_nhieu_tap
    chuan_bi_truoc_bao_nhieu_tap = Column(Integer, default=5)

    is_complete     = Column(Boolean, default=False)
    ket_qua_thuc_te = Column(Text, nullable=True)                # Ghi chú sau khi xảy ra

    # Pooling integration
    da_push_pool    = Column(Boolean, default=False)

    created_at      = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    calendar        = relationship("UniverseCalendar", back_populates="special_events")
