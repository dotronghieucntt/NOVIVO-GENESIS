"""
Module 14 — Nghiên Cứu Công Nghệ (Technology Research)

"Sáng tạo không phải từ hư không — sáng tạo là kết hợp những thứ chưa ai kết hợp trước mày."

4 lĩnh vực liên tục nghiên cứu:
  1. Công nghệ sản xuất   — AI image/video/voice/music
  2. Công nghệ platform   — algorithm thay đổi, tính năng mới
  3. Công nghệ storytelling — narrative technique, behavior science
  4. Công nghệ phân tích  — analytics tool, competitor intel

Workflow:
  Quét → Lọc & Đánh giá → Thử nghiệm có kiểm soát → Tích hợp vào module khác

2 models:
  TechEntry   — mỗi công nghệ / tool / technique được phát hiện
  TechScan    — log các lần quét (chatbot conversation lưu lại)
"""

import datetime
from database import Base
from sqlalchemy import Column, Integer, String, Text, Boolean, DateTime, ForeignKey, JSON


# ── Enums (string constants — tránh SQLAlchemy Enum migration headaches) ──────
# domain: production | platform | storytelling | analytics
# status: discovered | evaluating | sandbox_testing | integrated | rejected | watching
# source: chatbot | auto_scan | manual | crawl


class TechEntry(Base):
    """
    Một công nghệ / tool / technique được ghi nhận vào thư viện.

    Lifecycle:
      discovered → evaluating → sandbox_testing → integrated (hoặc rejected)
      discovered → watching   (theo dõi, chưa test)

    Được tạo qua 2 con đường:
      1. Chatbot: user nói "tao thấy tool X..." → AI parse → confirm
      2. Manual: user điền thẳng form
    """
    __tablename__ = "tech_entries"

    id           = Column(Integer, primary_key=True)

    # ── Core ────────────────────────────────────────────────────────────────
    name         = Column(String(200), nullable=False)
    domain       = Column(String(50), nullable=False)     # production|platform|storytelling|analytics
    status       = Column(String(50), default="discovered", nullable=False)
    source       = Column(String(50), default="manual")   # chatbot|manual|auto_scan|crawl

    # ── Description ─────────────────────────────────────────────────────────
    description  = Column(Text, nullable=True)
    url          = Column(String(500), nullable=True)     # product page / paper / tweet
    why_interesting = Column(Text, nullable=True)         # tại sao đáng chú ý
    potential_use   = Column(Text, nullable=True)         # áp dụng vào phần nào của NOVIVO GENESIS

    # ── Evaluation ──────────────────────────────────────────────────────────
    # AI or manual answers to 4 evaluation questions
    evaluation   = Column(JSON, nullable=True)
    # {
    #   "applicable": true/false,          — có thể áp vào NOVIVO GENESIS không?
    #   "applicable_reason": str,
    #   "output_better": true/false/null,  — output tốt hơn không?
    #   "output_reason": str,
    #   "cost_worthy": true/false/null,    — chi phí học & deploy có xứng không?
    #   "cost_reason": str,
    #   "competitor_used": true/false/null,— đối thủ đã dùng chưa?
    #   "competitor_note": str,
    #   "recommendation": "test_now|watch|skip|integrate",
    #   "confidence": 1-10,
    # }

    # ── Sandbox Test ─────────────────────────────────────────────────────────
    test_plan    = Column(JSON, nullable=True)
    # {
    #   "step1_sandbox": "thử trên video nào / test case nào",
    #   "baseline_metric": "metric so sánh",
    #   "success_threshold_pct": 20,  — tốt hơn 20%+ → test tiếp
    #   "step3_videos": 3,             — số video test tiếp nếu pass
    #   "assigned_to": str,
    # }

    test_results = Column(JSON, nullable=True)
    # [
    #   {
    #     "round": 1,
    #     "video_id": str,
    #     "metric": "metric name",
    #     "baseline": float,
    #     "result": float,
    #     "improvement_pct": float,
    #     "pass": bool,
    #     "notes": str,
    #     "tested_at": str,
    #   }
    # ]

    # ── Integration ───────────────────────────────────────────────────────────
    # Which modules are affected / updated after integration
    affected_modules = Column(JSON, nullable=True)
    # [
    #   {
    #     "module_num": 6,
    #     "module_name": "Kỹ Xảo",
    #     "impact": "thêm kỹ thuật mới: ...",
    #     "action_taken": bool,
    #     "action_note": str,
    #   }
    # ]

    # ── Training ─────────────────────────────────────────────────────────────
    needs_training   = Column(Boolean, default=False)
    training_notes   = Column(Text, nullable=True)

    # ── Meta ─────────────────────────────────────────────────────────────────
    discovered_by    = Column(Integer, ForeignKey("users.id"), nullable=True)
    is_active        = Column(Boolean, default=True)
    priority         = Column(Integer, default=5)   # 1 (highest) - 10 (lowest)
    tags             = Column(JSON, nullable=True)   # ["AI", "video", "TikTok", ...]
    created_at       = Column(DateTime, default=datetime.datetime.utcnow)
    updated_at       = Column(DateTime, default=datetime.datetime.utcnow, onupdate=datetime.datetime.utcnow)
    integrated_at    = Column(DateTime, nullable=True)


class TechScan(Base):
    """
    Log of a research scanning session.
    Created when user submits a chatbot discovery or when a scheduled scan runs.

    Stores the raw conversation + AI analysis for traceability.
    """
    __tablename__ = "tech_scans"

    id           = Column(Integer, primary_key=True)
    scan_type    = Column(String(50), default="chatbot")  # chatbot|daily|weekly|monthly
    raw_input    = Column(Text, nullable=True)            # user's original text
    ai_analysis  = Column(JSON, nullable=True)            # structured AI parse result
    entries_created = Column(JSON, nullable=True)         # [entry_id, ...]
    initiated_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    created_at   = Column(DateTime, default=datetime.datetime.utcnow)
