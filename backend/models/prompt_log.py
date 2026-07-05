"""
PromptLog — Tầng 5: Token Usage Logging for Self-Optimization

Records every Orchestrator generation call so the system can learn
which prompt sections consume tokens without improving output quality.
Over time, the optimization report reveals which sections to shrink.
"""
from datetime import datetime
from sqlalchemy import Column, Integer, Boolean, DateTime, JSON, String
from database import Base


class PromptLog(Base):
    __tablename__ = "prompt_logs"

    id = Column(Integer, primary_key=True, index=True)
    universe_id = Column(Integer, nullable=True, index=True)
    episode_number = Column(Integer, nullable=True)

    # Token counts (estimated: len // 4)
    estimated_input_tokens = Column(Integer, default=0)
    estimated_output_tokens = Column(Integer, default=0)

    # Actual token counts from Gemini usage_metadata (when available)
    actual_input_tokens = Column(Integer, nullable=True)
    actual_output_tokens = Column(Integer, nullable=True)

    # Section breakdown: {section_name: char_count}
    # Lets the optimization report find which sections are the biggest token consumers
    section_sizes = Column(JSON, default=dict)

    # Output quality signals
    schema_valid = Column(Boolean, default=True)    # all required fields present?
    retry_count = Column(Integer, default=0)         # 0 = no retry needed
    parse_failed = Column(Boolean, default=False)    # JSON parse failed entirely?

    # Which model was used
    model_name = Column(String(64), nullable=True)

    # API response time in milliseconds (optional — set by orchestrator when available)
    duration_ms = Column(Integer, nullable=True)

    created_at = Column(DateTime, default=datetime.utcnow)
