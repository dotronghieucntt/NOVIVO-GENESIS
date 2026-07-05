"""
Module 15 — Xã hội học (Sociology Layer)

"Nội dung chỉ giải trí → Người ta xem rồi quên
 Nội dung phản chiếu xã hội thật của họ → Người ta nhớ cả đời
 và chia sẻ cho người khác vì cảm thấy 'thứ này nói thay tao'"

7 vấn đề bất biến của xã hội học:
  1. Bất bình đẳng
  2. Quyền lực và sự tham nhũng
  3. Bản sắc và thuộc về
  4. Tiến bộ và truyền thống
  5. Sinh tồn và đạo đức
  6. Ký ức và lãng quên
  7. Ý nghĩa và hư vô

Per-Universe config:
  SociologyConfig — maps 7 issues to this specific universe,
                    stores depth scores, audience recognition,
                    and the 4 reflection questions AI must answer
                    before generating each episode.
"""

import datetime
from database import Base
from sqlalchemy import Column, Integer, String, Text, JSON, DateTime, ForeignKey, Boolean


class SociologyConfig(Base):
    """
    One row per Universe.
    Stores how each of the 7 sociological issues maps to this universe.

    Lifecycle:
      1. AI suggests mapping based on universe description (POST /api/sociology/{id}/analyze)
      2. Founder reviews & adjusts (PUT /api/sociology/{id})
      3. Orchestrator reads get_sociology_block() and injects it
      4. After each episode, post-gen evaluation updates depth scores
    """
    __tablename__ = "sociology_configs"

    id              = Column(Integer, primary_key=True)
    universe_id     = Column(Integer, ForeignKey("universes.id"), unique=True, nullable=False)

    # ── Which issues are active + how they map to this universe ──────────────
    # List of:
    # {
    #   "issue_id":             "inequality",
    #   "label":                "Bất bình đẳng",
    #   "is_active":            true,
    #   "universe_mapping":     "Giai cấp Thợ vs Tướng trong Vũ trụ phản chiếu...",
    #   "current_arc_focus":    "Tập 15-30 đang khai thác bất bình đẳng thế hệ",
    #   "intensity":            8,           # 1-10
    #   "audience_recognition": 9,           # khán giả nhận ra ngay — 1-10
    #   "depth_score":          7,           # AI đánh giá độ sâu thực tế — 1-10
    #   "last_used_episode":    12,
    # }
    active_issues   = Column(JSON, nullable=False, default=list)

    # The one issue that is the spine of this universe
    primary_issue   = Column(String(50), nullable=True)  # e.g. "inequality"

    # How this sociology layer connects to other modules
    # {
    #   "society_layer":   "Giai cấp phản chiếu bất bình đẳng hiện đại",
    #   "timeline_phase":  "Mỗi giai đoạn Biblical khai thác 1 vấn đề khác nhau",
    #   "drama_engine":    "Drama không chỉ cảm xúc — chạm vào sự thật loài người",
    #   "emotion_map":     "Cảm xúc là phản ứng tập thể của cả thế hệ",
    #   "audience_demo":   "Biết chính xác vấn đề nào đang ảnh hưởng nhóm này",
    #   "power_map":       "Quyền lực trong Vũ trụ có cùng cơ chế quyền lực đời thật",
    # }
    cross_connections = Column(JSON, nullable=True)

    # 4 reflection questions the Orchestrator Agent MUST answer before writing
    # Default populated from SOCIOLOGY_REFLECTION_QUESTIONS constant in service
    reflection_questions = Column(JSON, nullable=True)

    # AI evaluation of depth — updated after each episode generation
    # {
    #   "episode_num":    15,
    #   "issues_detected": ["inequality", "identity"],
    #   "depth_avg":       7.2,
    #   "audience_mirror": "Khán giả có khả năng tự nhận ra bản thân",
    #   "improvement":     "Cần thêm 1 cảnh kẻ phản diện có lý do chính đáng",
    #   "verdict":         "DEEP" / "SURFACE" / "ABSENT",
    # }
    last_ai_evaluation = Column(JSON, nullable=True)

    # Overall depth score 1-10 (updated by AI eval)
    depth_score     = Column(Integer, default=0, nullable=False)

    # Log of all AI evaluations
    evaluation_log  = Column(JSON, nullable=False, default=list)

    created_at      = Column(DateTime, default=datetime.datetime.utcnow, nullable=False)
    updated_at      = Column(DateTime, default=datetime.datetime.utcnow, onupdate=datetime.datetime.utcnow, nullable=False)
