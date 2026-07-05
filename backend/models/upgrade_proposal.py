"""
Upgrade Proposal — Tầng 4: Đề Xuất Nâng Cấp

Hệ thống không chỉ báo lỗi — mà đề xuất CỤ THỂ cách sửa.

Vòng lặp:
  Monitoring phát hiện vấn đề
    → auto_generate_proposals() tạo UpgradeProposal
    → Founder approve / reject (1 click)
    → Nếu approve → implement
    → Đo lường kết quả (result_before vs result_after)
    → Lưu vào knowledge base "fix này hiệu quả / không"

Status flow:
  pending → approved → implemented → measuring
         ↘ rejected
"""
from enum import Enum as PyEnum
from datetime import datetime, timezone

from sqlalchemy import Column, Integer, String, Text, Float, Boolean, DateTime, Enum as SAEnum

from database import Base


class ProposalPriority(str, PyEnum):
    critical = "critical"   # 🔴 Sửa ngay — đang tốn tiền / gây lỗi
    high     = "high"       # 🟠 Sửa trong tuần này
    medium   = "medium"     # 🟡 Sửa trong tháng này
    low      = "low"        # 🟢 Nice-to-have


class ProposalStatus(str, PyEnum):
    pending     = "pending"      # Đang chờ Founder quyết định
    approved    = "approved"     # Đã phê duyệt — chờ implement
    rejected    = "rejected"     # Bị từ chối
    implemented = "implemented"  # Đã sửa xong
    measuring   = "measuring"    # Đang đo lường kết quả sau sửa


class ProposalSource(str, PyEnum):
    monitoring    = "monitoring"     # Nguồn 1: data thực tế từ hệ thống
    best_practice = "best_practice"  # Nguồn 2: best practice mới nhất
    user_feedback = "user_feedback"  # Nguồn 3: feedback từ nhân viên/founder


class UpgradeProposal(Base):
    __tablename__ = "upgrade_proposals"

    id    = Column(Integer, primary_key=True, index=True)

    # ── Nội dung đề xuất ──────────────────────────────────────────────────────
    title            = Column(String(512), nullable=False)
    problem          = Column(Text, nullable=False)           # VẤN ĐỀ: ...
    root_cause       = Column(Text, nullable=True)            # NGUYÊN NHÂN: ...
    proposal         = Column(Text, nullable=False)           # ĐỀ XUẤT: ...
    proposal_code    = Column(Text, nullable=True)            # Code cụ thể (optional)

    # ── Phân loại ────────────────────────────────────────────────────────────
    priority         = Column(SAEnum(ProposalPriority), default=ProposalPriority.medium, index=True)
    status           = Column(SAEnum(ProposalStatus),   default=ProposalStatus.pending,  index=True)
    source           = Column(SAEnum(ProposalSource),   default=ProposalSource.monitoring)
    module_affected  = Column(String(128), nullable=True)     # e.g. "orchestrator"
    function_affected= Column(String(256), nullable=True)     # e.g. "generate_episode()"
    category         = Column(String(64), nullable=True)      # "cost"|"reliability"|"speed"|"quality"

    # ── Impact estimates ──────────────────────────────────────────────────────
    estimated_saving_usd_month = Column(Float, nullable=True)   # Tiết kiệm $/tháng
    estimated_speedup_pct      = Column(Float, nullable=True)   # Tăng tốc %
    estimated_token_saving_pct = Column(Float, nullable=True)   # Giảm token %
    estimated_effort_hours     = Column(Float, nullable=True)   # Công sức sửa (giờ)

    # ── Evidence (data triggered this) ────────────────────────────────────────
    evidence         = Column(Text, nullable=True)  # JSON string: {"retry_rate": 0.23, ...}

    # ── Workflow ────────────────────────────────────────────────────────────
    author           = Column(String(128), default="system")
    approved_by      = Column(String(128), nullable=True)
    approved_at      = Column(DateTime, nullable=True)
    rejected_reason  = Column(Text, nullable=True)
    implementation_notes = Column(Text, nullable=True)

    # ── Result tracking (đo lường sau khi sửa) ────────────────────────────────
    result_before    = Column(Text, nullable=True)  # JSON: metrics trước khi sửa
    result_after     = Column(Text, nullable=True)  # JSON: metrics sau khi sửa
    effectiveness_score = Column(Float, nullable=True)  # 0.0–1.0

    # ── Timestamps ───────────────────────────────────────────────────────────
    created_at  = Column(DateTime, default=lambda: datetime.now(timezone.utc), index=True)
    updated_at  = Column(DateTime, nullable=True)

    # ── Prevent duplicates ───────────────────────────────────────────────────
    dedup_key   = Column(String(256), nullable=True, index=True)  # slug from title — skip if pending exists
