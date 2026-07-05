"""
KHO TƯ LIỆU THỰC TẾ — External Library Models

Lưu trữ 6 loại tài liệu thực tế cho từng Universe:
  1. science      — Tài liệu khoa học / kiến thức nền
  2. competitor   — Phân tích đối thủ (YouTube/FB/TikTok)
  3. image_ref    — Hình ảnh & video tham khảo
  4. sound_ref    — Âm thanh & nhạc tham khảo
  5. research     — Dữ liệu xã hội học & tâm lý học
  6. trend        — Tài liệu trend & văn hóa

Pipeline: RAW → Gemini Flash (tóm tắt + tag) → ChromaDB → Gemini Flash (đánh giá) → Lưu chính thức
"""

import enum
from datetime import datetime, timezone
from database import Base
from sqlalchemy import (
    Column, Integer, String, Text, Float, Boolean,
    DateTime, ForeignKey, JSON, Enum as SAEnum
)
from sqlalchemy.orm import relationship


class ExtDocType(str, enum.Enum):
    science    = "science"       # Tài liệu khoa học / kiến thức nền
    competitor = "competitor"    # Phân tích đối thủ
    image_ref  = "image_ref"     # Hình ảnh & video tham khảo
    sound_ref  = "sound_ref"     # Âm thanh & nhạc tham khảo
    research   = "research"      # Xã hội học & tâm lý học
    trend      = "trend"         # Trend & văn hóa


class ExtItemStatus(str, enum.Enum):
    raw       = "raw"       # Vừa crawl về, chưa xử lý
    processed = "processed" # Gemini đã tóm tắt + gắn tag
    embedded  = "embedded"  # Đã nhúng vào ChromaDB
    rejected  = "rejected"  # Gemini đánh giá không đủ giá trị


class ExtLibraryItem(Base):
    """
    Một tài liệu trong KHO TƯ LIỆU THỰC TẾ.
    Dùng chung cho tất cả 6 loại, phân biệt qua doc_type.
    Chi tiết theo schema của từng loại được lưu trong metadata_json.
    """
    __tablename__ = "ext_library_items"

    id            = Column(Integer, primary_key=True, index=True)
    universe_id   = Column(Integer, ForeignKey("universes.id"), nullable=True, index=True)  # None = global
    doc_type      = Column(SAEnum(ExtDocType), nullable=False, index=True)
    status        = Column(SAEnum(ExtItemStatus), default=ExtItemStatus.raw, nullable=False)

    # ── Nội dung ────────────────────────────────────────────────────────────
    title         = Column(String(512), nullable=False)
    source_url    = Column(Text, nullable=True)       # URL gốc
    raw_content   = Column(Text, nullable=True)       # Nội dung thô từ crawl
    summary       = Column(Text, nullable=True)       # Gemini Flash tóm tắt
    tags          = Column(JSON, default=list)         # ["tag1", "tag2"]
    relevance_score = Column(Float, nullable=True)    # 0.0–1.0 — Gemini đánh giá mức độ phù hợp

    # ── Schema chi tiết theo từng loại (xem bên dưới) ──────────────────────
    # competitor: platform, channel, video_id, view, hook_type, format, ...
    # image_ref:  style_tags, mau_chinh, cam_xuc, midjourney_prompt, ...
    # sound_ref:  bpm, cam_xuc, phu_hop_canh, khong_dung_canh, da_dung_o_tap, ...
    # research:   nguon, ket_luan_chinh, ap_dung_vao, module_lien_quan, ...
    # trend:      nhan_khau_hoc, platform_manh, ngon_ngu_dac_trung, con_hieu_qua_den, ...
    metadata_json = Column(JSON, default=dict)        # Schema chi tiết theo từng loại

    # ── AI Universe Fit ──────────────────────────────────────────────────────
    universe_fit_json = Column(JSON, default=list)    # ["U_001", "U_003"] — Gemini gợi ý
    priority          = Column(String(10), default="medium")  # high / medium / low

    # ── Chroma embed ────────────────────────────────────────────────────────
    chroma_id     = Column(String(128), nullable=True, unique=True)  # ID trong ChromaDB

    # ── Crawl metadata ──────────────────────────────────────────────────────
    crawl_source  = Column(String(256), nullable=True)  # "tavily", "manual", "api"
    crawl_job_id  = Column(Integer, ForeignKey("ext_crawl_jobs.id"), nullable=True)

    created_at    = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at    = Column(DateTime, default=lambda: datetime.now(timezone.utc),
                           onupdate=lambda: datetime.now(timezone.utc))

    crawl_job = relationship("ExtCrawlJob", back_populates="items")


class ExtCrawlConfig(Base):
    """
    Cấu hình crawl tự động cho từng Universe.
    Mỗi Universe có 1 config (upsert theo universe_id).
    """
    __tablename__ = "ext_crawl_configs"

    id          = Column(Integer, primary_key=True, index=True)
    universe_id = Column(Integer, ForeignKey("universes.id"), nullable=False, unique=True)

    # Sources per type: { "science": [...], "competitor": [...], "image_ref": [...], "trend": [...] }
    sources_json  = Column(JSON, default=dict)

    # Schedule per type: { "science": "monthly", "competitor": "weekly", ... }
    schedule_json = Column(JSON, default=dict)

    # Last crawl timestamps per type
    last_crawl_json = Column(JSON, default=dict)  # { "science": "2025-01-01T00:00:00", ... }

    is_active   = Column(Boolean, default=True)
    created_at  = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at  = Column(DateTime, default=lambda: datetime.now(timezone.utc),
                         onupdate=lambda: datetime.now(timezone.utc))


class ExtCrawlJobStatus(str, enum.Enum):
    running   = "running"
    done      = "done"
    failed    = "failed"
    partial   = "partial"


class ExtCrawlJob(Base):
    """
    Log từng lần crawl — theo dõi tiến độ và lỗi.
    """
    __tablename__ = "ext_crawl_jobs"

    id          = Column(Integer, primary_key=True, index=True)
    universe_id = Column(Integer, ForeignKey("universes.id"), nullable=True)
    doc_type    = Column(SAEnum(ExtDocType), nullable=False)
    status      = Column(SAEnum(ExtCrawlJobStatus), default=ExtCrawlJobStatus.running)

    source_query = Column(Text, nullable=True)        # Query string / URL đã crawl
    items_found  = Column(Integer, default=0)         # Số items tìm được
    items_saved  = Column(Integer, default=0)         # Số items đã lưu
    error_msg    = Column(Text, nullable=True)        # Lỗi nếu có

    started_at  = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    finished_at = Column(DateTime, nullable=True)

    items = relationship("ExtLibraryItem", back_populates="crawl_job")
