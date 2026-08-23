"""
NOVIVO GENESIS — Active Learning Loop Models (Module 12)

"Không có câu hỏi = không có bài học = chỉ thu thập số liệu chứ không khôn lên."

Vòng lặp hoàn chỉnh:
  Đăng video
    → Hệ thống CHỦ ĐỘNG HỎI (T+0, T+24h, T+7d)
    → Nhân viên trả lời
    → AI rút ra bài học có cấu trúc
    → Bài học tích lũy → tự thành Rule
    → Rule ảnh hưởng kịch bản hôm sau

Confidence ladder:
  1 lần  → hypothesis   (ghi nhận, chưa chắc đúng)
  3 lần  → emerging     (bắt đầu tin)
  5 lần  → rule         (thành Rule → tạo ViralRule draft)
  10 lần → law          (ViralRule bất biến, is_mandatory=True)
"""

import enum
from datetime import datetime, timezone, timedelta
from sqlalchemy import (
    Column, Integer, String, Text, Boolean, Float, DateTime,
    ForeignKey, JSON, Enum as SAEnum,
)
from sqlalchemy.orm import relationship
from database import Base


# ─── Enums ────────────────────────────────────────────────────────────────────

class CheckInTiming(str, enum.Enum):
    post  = "post"    # T+0: ngay sau đăng
    day_1 = "day_1"  # T+24h
    day_7 = "day_7"  # T+7 ngày


class CheckInStatus(str, enum.Enum):
    pending  = "pending"   # Chờ nhân viên trả lời
    answered = "answered"  # Đã trả lời → lesson extracted
    expired  = "expired"   # Quá hạn mà không ai trả lời
    skipped  = "skipped"   # Nhân viên bỏ qua


class LessonStatus(str, enum.Enum):
    hypothesis = "hypothesis"  # 1 lần — ghi nhận, chưa chắc đúng
    emerging   = "emerging"    # 3+ lần — bắt đầu tin
    rule       = "rule"        # 5+ lần — thành ViralRule draft
    law        = "law"         # 10+ lần — ViralRule bất biến


class LessonCategory(str, enum.Enum):
    hook        = "hook"        # 3 giây đầu
    retention   = "retention"   # Giữ chân khán giả
    thumbnail   = "thumbnail"   # Lựa chọn thumbnail
    timing      = "timing"      # Thời điểm đăng
    emotion     = "emotion"     # Cảm xúc / phản ứng
    cliffhanger = "cliffhanger" # Cliff hanger / tập tiếp
    structure   = "structure"   # Cấu trúc kịch bản
    platform    = "platform"    # Tín hiệu thuật toán
    other       = "other"


# ─── EpisodeCheckIn ──────────────────────────────────────────────────────────

class EpisodeCheckIn(Base):
    """
    Lịch hỏi tự động sau mỗi tập được đăng.

    3 check-in được tạo mỗi khi 1 tập published:
      - post  (T+0)  : Ngay sau đăng — quy trình, thumbnail, reaction đầu
      - day_1 (T+24h): View 24h đầu, comment, anomalies
      - day_7 (T+7d) : So sánh, quay lại, rút ra gì

    Câu hỏi KHÔNG random — được sinh dựa theo:
      - Failure Library đang thiếu data gì
      - Công thức nào đang test lần đầu
      - Universe đang ở giai đoạn arc nào
    """
    __tablename__ = "episode_checkins"

    id           = Column(Integer, primary_key=True, index=True)
    episode_id   = Column(Integer, ForeignKey("episodes.id"), nullable=False, index=True)
    universe_id  = Column(Integer, ForeignKey("universes.id"), nullable=False, index=True)

    timing       = Column(SAEnum(CheckInTiming), nullable=False)
    status       = Column(SAEnum(CheckInStatus), default=CheckInStatus.pending, index=True)

    # Generated questions (list of strings)
    questions    = Column(JSON, nullable=False, default=list)
    # Why these specific questions were chosen (for transparency)
    question_context = Column(JSON, nullable=True)  # {"formula_tested": "F003", "arc_stage": "rising"}

    # Staff answers: {question_index: answer_text}
    answers      = Column(JSON, nullable=True)

    # Scheduling
    due_at       = Column(DateTime, nullable=False)    # When to notify staff
    answered_by  = Column(Integer, ForeignKey("users.id"), nullable=True)
    answered_at  = Column(DateTime, nullable=True)

    created_at   = Column(DateTime, default=lambda: datetime.now(timezone.utc))


# ─── StructuredLesson ────────────────────────────────────────────────────────

class StructuredLesson(Base):
    """
    Bài học có cấu trúc — được AI rút ra từ câu trả lời của nhân viên.

    Không lưu nguyên xi câu trả lời — mà parse thành ký ức dùng được.

    Lifecycle:
      hypothesis (1x) → emerging (3x) → rule (5x) → law (10x)
      Khi đủ ngưỡng → tự động tạo/kích hoạt ViralRule.

    Deduplication: nếu lesson mới semantically trùng lesson cũ
    → increment do_tin_cay của lesson cũ (không tạo thêm bản)
    → ChromaDB similarity check trước khi save
    """
    __tablename__ = "structured_lessons"

    id          = Column(Integer, primary_key=True, index=True)
    universe_id = Column(Integer, ForeignKey("universes.id"), nullable=True, index=True)

    # ── Nội dung bài học ──────────────────────────────────────────────────────
    bai_hoc     = Column(Text, nullable=False)       # "Cliffhanger tốt nhưng hook yếu"
    chung_minh  = Column(Text, nullable=False)       # "Comment cao + View thấp"
    hanh_dong   = Column(Text, nullable=False)       # "Giữ cliffhanger, tăng hook 3s"
    ap_dung_cho = Column(JSON, nullable=True)        # ["universe_id:3", "format:drama"]

    # ── Phân loại ─────────────────────────────────────────────────────────────
    category    = Column(SAEnum(LessonCategory), default=LessonCategory.other)

    # ── Độ tin cậy ────────────────────────────────────────────────────────────
    do_tin_cay  = Column(Integer, default=1)                             # Số lần được xác nhận
    status      = Column(SAEnum(LessonStatus), default=LessonStatus.hypothesis, index=True)

    # ── Nguồn gốc ─────────────────────────────────────────────────────────────
    episode_ids  = Column(JSON, nullable=True)   # List[int] — tập nào đã xác nhận
    checkin_ids  = Column(JSON, nullable=True)   # List[int] — check-in nào sinh ra bài học

    # ── Thăng cấp ─────────────────────────────────────────────────────────────
    promoted_to_rule_id = Column(Integer, ForeignKey("viral_rules.id"), nullable=True)
    promoted_at  = Column(DateTime, nullable=True)

    # ── RAG ───────────────────────────────────────────────────────────────────
    chroma_id   = Column(String(128), unique=True, nullable=True)  # Vector ID for deduplication

    created_at  = Column(DateTime, default=lambda: datetime.now(timezone.utc), index=True)
    updated_at  = Column(DateTime, onupdate=lambda: datetime.now(timezone.utc))
