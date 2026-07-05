"""
Module 14 — Activity Trail (Dấu vết hoạt động)

"Hệ thống nhớ tất cả — không bao giờ quên."

Ghi lại mọi hành động của mọi người trong hệ thống,
rồi đối chiếu kết quả để biết ai đang thực sự đóng góp giá trị.

Đặc điểm quan trọng nhất:
  - Mọi hành động đều tạo một TrailEvent
  - Sau khi có kết quả (view, retention...) → link ngược lại → outcome_rating
  - Qua thời gian → lộ rõ ai override đúng, ai đang nạp rác vào hệ thống
"""

import enum
import json
from datetime import datetime, timezone
from database import Base
from sqlalchemy import Column, Integer, String, Text, DateTime, Enum as SAEnum, ForeignKey


# ─── Enums ────────────────────────────────────────────────────────────────────

class ActorRole(str, enum.Enum):
    founder = "founder"   # Người sáng lập
    trainer = "trainer"   # Người huấn luyện / nạp ý tưởng
    staff   = "staff"     # Nhân viên cấp thấp
    system  = "system"    # Hệ thống tự động


class ActionType(str, enum.Enum):
    # Founder / Trainer actions
    training_session = "training_session"   # Huấn luyện chatbot
    ai_override      = "ai_override"        # Override quyết định AI
    idea_submitted   = "idea_submitted"     # Nạp ý tưởng / Universe mới
    founder_note     = "founder_note"       # Nạp voice note vào Founder Library
    failure_entry    = "failure_entry"      # Ghi nhận thất bại vào Failure Library
    system_edit      = "system_edit"        # Chỉnh cài đặt hệ thống
    # Staff actions
    staff_confirm    = "staff_confirm"      # Xác nhận đăng tập (Canvas)
    checkin_answer   = "checkin_answer"     # Trả lời check-in học tập
    exercise_submit  = "exercise_submit"    # Nộp bài tập Academy
    error_report     = "error_report"       # Báo lỗi
    # System auto-actions
    lesson_promoted  = "lesson_promoted"    # Bài học tự động lên ViralRule
    canvas_piece     = "canvas_piece"       # Canvas được cập nhật
    # Module-level governance actions (Tầng 2 — Luật chính trị nội bộ)
    script_generated = "script_generated"   # AI sinh kịch bản (Orchestrator run)
    module_edit      = "module_edit"        # Chỉnh Power Map / Audience / RealWorld / Evolution
    event_approved   = "event_approved"     # Phê duyệt sự kiện thực tế
    event_rejected   = "event_rejected"     # Từ chối sự kiện thực tế
    audience_trained = "audience_trained"   # Founder train nhân khẩu học qua text


class OutcomeRating(str, enum.Enum):
    pending = "pending"  # Chưa có đủ dữ liệu
    good    = "good"     # Kết quả tốt hơn trung bình
    neutral = "neutral"  # Kết quả trung bình
    bad     = "bad"      # Kết quả xấu hơn trung bình


# ─── ActionType display config ─────────────────────────────────────────────────
ACTION_META = {
    ActionType.training_session: {"label": "Huấn luyện chatbot",     "emoji": "🧠", "group": "founder"},
    ActionType.ai_override:      {"label": "Override AI",             "emoji": "⚡", "group": "founder"},
    ActionType.idea_submitted:   {"label": "Nạp ý tưởng",            "emoji": "💡", "group": "founder"},
    ActionType.founder_note:     {"label": "Nạp voice note",          "emoji": "🎤", "group": "founder"},
    ActionType.failure_entry:    {"label": "Ghi nhận thất bại",       "emoji": "📕", "group": "trainer"},
    ActionType.system_edit:      {"label": "Chỉnh hệ thống",          "emoji": "⚙️", "group": "founder"},
    ActionType.staff_confirm:    {"label": "Xác nhận đăng tập",       "emoji": "✅", "group": "staff"},
    ActionType.checkin_answer:   {"label": "Trả lời check-in",        "emoji": "💬", "group": "staff"},
    ActionType.exercise_submit:  {"label": "Nộp bài tập",             "emoji": "📝", "group": "staff"},
    ActionType.error_report:     {"label": "Báo lỗi",                 "emoji": "🚨", "group": "staff"},
    ActionType.lesson_promoted:  {"label": "Bài học lên Rule",        "emoji": "🏆", "group": "system"},
    ActionType.canvas_piece:     {"label": "Cập nhật Canvas",         "emoji": "🎨", "group": "system"},
    ActionType.script_generated: {"label": "Sinh kịch bản AI",        "emoji": "🎬", "group": "founder"},
    ActionType.module_edit:      {"label": "Chỉnh module hệ thống",    "emoji": "🗺️", "group": "founder"},
    ActionType.event_approved:   {"label": "Duyệt sự kiện",           "emoji": "✅", "group": "founder"},
    ActionType.event_rejected:   {"label": "Từ chối sự kiện",         "emoji": "❌", "group": "founder"},
    ActionType.audience_trained: {"label": "Train nhân khẩu học",     "emoji": "👥", "group": "founder"},
}


# ─── TrailEvent — mỗi dòng ghi chép ──────────────────────────────────────────

class TrailEvent(Base):
    """
    Mỗi hành động quan trọng trong hệ thống tạo ra 1 TrailEvent.

    action_detail (JSON): context của hành động — khác nhau theo action_type
    outcome_data  (JSON): dữ liệu kết quả — được điền vào sau (có thể sau nhiều ngày)
    outcome_rating: pending → sau khi đối chiếu → good / neutral / bad
    """
    __tablename__ = "trail_events"

    id          = Column(Integer, primary_key=True, index=True)
    actor_id    = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    actor_role  = Column(SAEnum(ActorRole), nullable=False)
    action_type = Column(SAEnum(ActionType), nullable=False, index=True)

    # Rich context stored as JSON
    action_detail = Column(Text, default="{}")   # what happened exactly
    summary       = Column(String(512), nullable=True)  # human-readable 1-liner

    # Links to subjects
    universe_id = Column(Integer, ForeignKey("universes.id"), nullable=True, index=True)
    episode_id  = Column(Integer, nullable=True, index=True)

    # Outcome — filled in retrospectively
    outcome_data      = Column(Text, nullable=True)           # JSON
    outcome_rating    = Column(SAEnum(OutcomeRating), default=OutcomeRating.pending)
    outcome_linked_at = Column(DateTime, nullable=True)

    created_at  = Column(DateTime, default=lambda: datetime.now(timezone.utc), index=True)
