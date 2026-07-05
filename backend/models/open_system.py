"""
Module 16 — Hệ thống Mở (Open System)

"Hệ thống đóng tối ưu hóa. Hệ thống mở sáng tạo."

5 nguồn ý tưởng mới thật sự:
  1. Va chạm ngành     (CROSS_INDUSTRY)    — lấy công thức ngành khác áp vào content
  2. Nghịch lý         (PARADOX)           — đảo ngược hoàn toàn thứ đang làm
  3. Kết hợp không tưởng (COMBINATION)    — 2 thứ không liên quan → kết hợp
  4. Vùng ngoại vi     (PERIPHERAL)        — chỗ không có content = cơ hội
  5. Tương lai ngược   (FUTURE_BACKWARD)   — nhìn hiện tại từ năm 2034

Creative loop: ABSORBED → INCUBATING → EXPLODED → TESTING → EVOLVED
                                                        ↘ DISCARDED (verdict KHONG_HAY)
"""

import datetime
from database import Base
from sqlalchemy import (
    Column, Integer, String, Text, Boolean,
    DateTime, ForeignKey, JSON,
)

SOURCE_TYPES = (
    "CROSS_INDUSTRY",    # Nguồn 1 — Va chạm ngành
    "PARADOX",           # Nguồn 2 — Nghịch lý có chủ đích
    "COMBINATION",       # Nguồn 3 — Kết hợp không tưởng
    "PERIPHERAL",        # Nguồn 4 — Lắng nghe vùng ngoại vi
    "FUTURE_BACKWARD",   # Nguồn 5 — Tương lai ngược
)

VERDICTS = ("PENDING", "HAY", "KHONG_HAY", "CHUA_PHAI_LUC")

SIGNAL_STATUSES = ("ABSORBED", "INCUBATING", "EXPLODED", "TESTING", "EVOLVED", "DISCARDED")


class IdeaSignal(Base):
    """
    An external/internal signal absorbed into the Open System.
    A signal can be: a trend from another industry, a subculture observation,
    a peripheral market gap, a paradox discovered, a tech development, etc.

    lifecycle:
      ABSORBED    — just entered the system
      INCUBATING  — letting it sit, waiting for collision
      EXPLODED    — has combined with something → generated a proposal
      TESTING     — Founder said HAY, now being tested
      EVOLVED     — became a universe / content series
      DISCARDED   — Founder said KHONG_HAY definitively
    """
    __tablename__ = "idea_signals"

    id              = Column(Integer, primary_key=True)
    universe_id     = Column(Integer, ForeignKey("universes.id"), nullable=True, index=True)  # None = global
    source_type     = Column(String, nullable=False, default="CROSS_INDUSTRY")
    source_domain   = Column(String, nullable=True)   # e.g., "game_theory", "architecture", "Japan"
    title           = Column(String, nullable=False)
    content         = Column(Text, nullable=False)    # full signal description
    tags            = Column(JSON, default=list)
    status          = Column(String, nullable=False, default="ABSORBED")
    relevance_score = Column(Integer, default=5)      # 0-10
    origin          = Column(String, nullable=True)   # "manual"|"tech_scan"|"community"|"ai_generated"
    created_at      = Column(DateTime, default=datetime.datetime.utcnow)
    updated_at      = Column(DateTime, default=datetime.datetime.utcnow,
                             onupdate=datetime.datetime.utcnow)


class IdeaProposal(Base):
    """
    An AI-generated creative proposal awaiting Founder verdict.
    Produced by combining signals with existing system knowledge.

    founder_verdict:
      PENDING       — waiting for Founder judgment
      HAY           — approved for testing
      KHONG_HAY     — rejected definitively
      CHUA_PHAI_LUC — interesting but not the right moment (stays INCUBATING)
    """
    __tablename__ = "idea_proposals"

    id                   = Column(Integer, primary_key=True)
    universe_id          = Column(Integer, ForeignKey("universes.id"), nullable=True, index=True)
    signal_id            = Column(Integer, ForeignKey("idea_signals.id"), nullable=True)
    source_type          = Column(String, nullable=False, default="COMBINATION")
    title                = Column(String, nullable=False)
    description          = Column(Text, nullable=False)
    combination_elements = Column(JSON, nullable=True)   # ["sociology.inequality", "architecture"]
    inspiration_chain    = Column(Text, nullable=True)   # AI reasoning chain
    potential_angle      = Column(String, nullable=True) # what content this could become
    founder_verdict      = Column(String, nullable=False, default="PENDING")
    verdict_note         = Column(Text, nullable=True)
    ai_confidence        = Column(Integer, default=5)    # 0-10
    linked_universe_id   = Column(Integer, ForeignKey("universes.id"), nullable=True)
    created_at           = Column(DateTime, default=datetime.datetime.utcnow)
    updated_at           = Column(DateTime, default=datetime.datetime.utcnow,
                                  onupdate=datetime.datetime.utcnow)
