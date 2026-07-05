"""
Module 13 — Drama & Ý Kiến Trái Chiều (Conflict Engine)

"Não không thể nhìn đi chỗ khác khi thấy drama — đây là cortisol."

3 tầng:
  Tầng 1 — DRAMA: 4-bước công thức drama bền vững
  Tầng 2 — VẤN ĐỀ NHỨC NHỐI: chạm vào nỗi đau thật của khán giả
  Tầng 3 — Ý KIẾN TRÁI CHIỀU: chia phe có kiểm soát — không có đáp án đúng tuyệt đối

Ranh giới đỏ: chính trị thật / tôn giáo thật / cá nhân thật / nội dung cực kỳ nhạy cảm
→ Hệ thống tự động chặn

Mỗi Universe có 1 DramaConfig riêng.
"""

import datetime
from database import Base
from sqlalchemy import (
    Column, Integer, String, Text, Boolean,
    DateTime, ForeignKey, JSON,
)


class DramaConfig(Base):
    """
    Drama configuration for a Universe.
    One record per Universe (upsert pattern).

    Tracks all 3 tầng:
      pain_points         — nỗi đau thật phù hợp với nhân khẩu học
      controversy_setup   — 4-step drama formula config for this universe
      controversy_questions — generated controversy questions (4 types)
      active_topics       — currently seeded tension topics
      red_line_log        — violations detected & blocked
      evaluation_log      — AI self-evaluation history per episode
    """
    __tablename__ = "drama_configs"

    id           = Column(Integer, primary_key=True)
    universe_id  = Column(Integer, ForeignKey("universes.id"), unique=True, nullable=False, index=True)

    # ── TẦNG 2: VẤN ĐỀ NHỨC NHỐI ────────────────────────────────────────────
    # Pain points selected from catalog and matched to this universe's audience
    pain_points  = Column(JSON, nullable=True)
    # [
    #   {
    #     "id": str,
    #     "demographic_group": "16-25|25-35|35-50|universal",
    #     "pain": "mô tả ngắn nỗi đau",
    #     "universe_expression": "cách Vũ trụ này phản chiếu nỗi đau đó",
    #     "active": bool,
    #   }
    # ]

    # ── TẦNG 1: DRAMA FORMULA CONFIG ────────────────────────────────────────
    # How this universe applies the 4-step drama formula
    drama_formula = Column(JSON, nullable=True)
    # {
    #   "step1_lovable": "thứ khán giả yêu trước — nhân vật / mối quan hệ / trật tự",
    #   "step2_threat": "mối đe dọa đến từ đâu — logic tự nhiên của Vũ trụ",
    #   "step3_duration": "kéo dài bao nhiêu tập — không quá ngắn / không quá dài",
    #   "step4_loss": "cái gì sẽ mất đi vĩnh viễn sau khi giải quyết",
    #   "seed_drama_for_next": "mầm drama gieo vào kết thúc để kéo tập sau",
    # }

    # ── TẦNG 3: Ý KIẾN TRÁI CHIỀU ──────────────────────────────────────────
    # AI-generated controversy questions for this universe (4 types)
    controversy_questions = Column(JSON, nullable=True)
    # [
    #   {
    #     "type": "no_right_wrong|ethics_vs_reality|loyalty_vs_principle|generation_gap",
    #     "question": "câu hỏi gây chia phe",
    #     "side_a": "phe ủng hộ — lý do",
    #     "side_b": "phe phản đối — lý do",
    #     "why_both_right": "tại sao cả 2 phe đều có lý",
    #     "episode_to_seed": int or null,  # tập nào nên gieo câu hỏi này
    #     "active": bool,
    #   }
    # ]

    # Active tension topics being seeded
    active_topics = Column(JSON, nullable=True)
    # [{"topic": str, "intensity": 1-10, "seeded_in_episodes": [int], "resolved": bool}]

    # ── RED LINE LOG ─────────────────────────────────────────────────────────
    # Log of violations detected and blocked
    red_line_log  = Column(JSON, nullable=True)
    # [{"episode_num": int, "violation_type": str, "detail": str, "blocked_at": str}]

    # ── AI EVALUATION LOG ────────────────────────────────────────────────────
    # Per-episode drama quality self-evaluation by Agent
    evaluation_log = Column(JSON, nullable=True)
    # [
    #   {
    #     "episode_num": int,
    #     "has_logic": bool,        — drama có logic trong Vũ trụ không?
    #     "pain_universal": bool,   — vấn đề nhức nhối có phổ quát không?
    #     "both_sides_valid": bool, — tranh cãi có 2 phe đều có lý không?
    #     "red_line_clear": bool,   — có vi phạm ranh giới đỏ không?
    #     "emotion_aligned": bool,  — cảm xúc được thiết kế có phù hợp không?
    #     "pass": bool,             — tổng hợp: pass hay fail?
    #     "notes": str,
    #     "evaluated_at": str,
    #   }
    # ]

    # ── META ─────────────────────────────────────────────────────────────────
    confidence_score = Column(Integer, default=0)  # 0-100
    created_at       = Column(DateTime, default=datetime.datetime.utcnow)
    updated_at       = Column(DateTime, default=datetime.datetime.utcnow, onupdate=datetime.datetime.utcnow)
