"""
NOVIVO GENESIS — 3-Tầng AI Code Review Models

Tầng 1 — Worker   : ReviewFinding  — raw findings mỗi file/log/metric
Tầng 2 — Aggregator: ReviewSummary — bản tổng hợp 1 chu trình
Tầng 3 — Judge    : ReviewVerdict  — kết luận cuối + proposals → UpgradeProposal

Chu trình:
  ReviewCycle (running) → nhiều ReviewFinding
                       → 1 ReviewSummary (Aggregator)
                       → 1 ReviewVerdict (Judge)
                       → N UpgradeProposal (existing table, workflow)
"""
import enum
from datetime import datetime
from sqlalchemy import Column, Integer, String, Text, DateTime, Boolean, Float, Enum as SAEnum
from database import Base


class CycleStatus(str, enum.Enum):
    running     = "running"       # Worker đang thu thập
    aggregating = "aggregating"   # Aggregator đang tổng hợp
    judging     = "judging"       # Judge đang kết luận
    done        = "done"          # Hoàn tất — Founder đã được thông báo
    failed      = "failed"        # Lỗi nghiêm trọng


class FindingType(str, enum.Enum):
    code    = "code"     # Review file .py
    log     = "log"      # Review log files
    metric  = "metric"   # Review monitoring metrics
    prompt  = "prompt"   # Review prompt templates
    schema  = "schema"   # Review DB schema
    config  = "config"   # Review config files


class FindingSeverity(str, enum.Enum):
    critical = "critical"
    warning  = "warning"
    info     = "info"
    ok       = "ok"      # File OK — không có vấn đề


class ReviewCycle(Base):
    """Một chu trình review — Worker chạy xong toàn bộ codebase."""
    __tablename__ = "review_cycles"

    id          = Column(Integer, primary_key=True)
    cycle_number = Column(Integer, nullable=False)              # số thứ tự chu trình
    status      = Column(SAEnum(CycleStatus), default=CycleStatus.running, nullable=False)

    # Thống kê
    files_scanned  = Column(Integer, default=0)
    findings_count = Column(Integer, default=0)
    critical_count = Column(Integer, default=0)
    warning_count  = Column(Integer, default=0)

    # Thời gian
    started_at    = Column(DateTime, default=datetime.utcnow)
    aggregated_at = Column(DateTime, nullable=True)
    judged_at     = Column(DateTime, nullable=True)
    completed_at  = Column(DateTime, nullable=True)

    # Kết quả
    summary_id   = Column(Integer, nullable=True)   # FK: review_summaries.id
    verdict_id   = Column(Integer, nullable=True)   # FK: review_verdicts.id
    telegram_sent = Column(Boolean, default=False)
    error_msg    = Column(Text, nullable=True)


class ReviewFinding(Base):
    """
    Raw finding từ Worker LLM (Gemini Flash) khi đọc 1 file/log/metric.
    1 chu trình → nhiều ReviewFinding.
    """
    __tablename__ = "review_findings"

    id         = Column(Integer, primary_key=True)
    cycle_id   = Column(Integer, nullable=False)    # FK: review_cycles.id
    cycle_number = Column(Integer, nullable=False)

    # Nguồn
    source_path = Column(String(512), nullable=False)   # relative path
    item_type   = Column(SAEnum(FindingType), nullable=False)

    # Kết quả Worker LLM
    severity    = Column(SAEnum(FindingSeverity), default=FindingSeverity.info)
    has_issues  = Column(Boolean, default=False)        # False = OK, không cần Aggregator focus
    findings_json = Column(Text, nullable=True)         # JSON string từ LLM: [{risk, suggestion, severity}]
    summary_text  = Column(Text, nullable=True)         # Tóm tắt 1 câu ngắn (từ LLM)

    # Token usage
    input_tokens  = Column(Integer, nullable=True)
    output_tokens = Column(Integer, nullable=True)

    created_at = Column(DateTime, default=datetime.utcnow)


class ReviewSummary(Base):
    """
    Bản tổng hợp của Aggregator LLM — gộp tất cả findings 1 chu trình.
    1 chu trình → 1 ReviewSummary.
    """
    __tablename__ = "review_summaries"

    id           = Column(Integer, primary_key=True)
    cycle_id     = Column(Integer, nullable=False)
    cycle_number = Column(Integer, nullable=False)

    # Tổng hợp patterns
    total_findings    = Column(Integer, default=0)
    unique_issues     = Column(Integer, default=0)
    top_patterns_json = Column(Text, nullable=True)   # JSON: [{pattern, count, severity, files}]

    # Content cho Judge đọc
    summary_for_judge = Column(Text, nullable=True)   # Text/JSON tổng hợp gửi sang Judge

    # Token usage
    input_tokens  = Column(Integer, nullable=True)
    output_tokens = Column(Integer, nullable=True)

    created_at = Column(DateTime, default=datetime.utcnow)


class ReviewVerdict(Base):
    """
    Kết luận cuối của Judge LLM — ưu tiên hoá và đề xuất hành động.
    1 chu trình → 1 ReviewVerdict → N UpgradeProposal records.
    """
    __tablename__ = "review_verdicts"

    id           = Column(Integer, primary_key=True)
    cycle_id     = Column(Integer, nullable=False)
    cycle_number = Column(Integer, nullable=False)

    # Kết luận
    overall_health  = Column(String(32), nullable=True)  # healthy / warning / critical
    critical_count  = Column(Integer, default=0)
    warning_count   = Column(Integer, default=0)
    info_count      = Column(Integer, default=0)

    # Raw JSON từ Judge LLM
    verdict_json    = Column(Text, nullable=True)

    # Proposals đã tạo
    proposals_created = Column(Integer, default=0)

    # Token usage
    input_tokens  = Column(Integer, nullable=True)
    output_tokens = Column(Integer, nullable=True)

    # Thông báo Telegram
    telegram_message = Column(Text, nullable=True)
    telegram_sent_at = Column(DateTime, nullable=True)

    created_at = Column(DateTime, default=datetime.utcnow)


class ReviewLearning(Base):
    """
    Vòng lặp học tập — lưu kết quả phê duyệt/từ chối của Founder.
    Worker LLM dùng để cải thiện accuracy qua thời gian.
    """
    __tablename__ = "review_learnings"

    id              = Column(Integer, primary_key=True)
    proposal_id     = Column(Integer, nullable=True)  # FK: upgrade_proposals.id
    cycle_id        = Column(Integer, nullable=True)

    # Pattern học
    source_path     = Column(String(512), nullable=True)  # file gây ra finding
    finding_summary = Column(Text, nullable=True)         # tóm tắt finding
    outcome         = Column(String(32), nullable=False)  # "approved_fixed" / "rejected"
    rejection_reason = Column(Text, nullable=True)        # nếu từ chối — tại sao

    # Để Worker LLM tránh false positive lần sau
    false_positive  = Column(Boolean, default=False)
    pattern_tag     = Column(String(128), nullable=True)  # tag pattern e.g. "no_timeout_rag"

    created_at = Column(DateTime, default=datetime.utcnow)
