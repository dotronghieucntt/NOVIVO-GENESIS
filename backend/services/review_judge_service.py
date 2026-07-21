"""
NOVIVO GENESIS — Tầng 3: Review Judge Service

Judge LLM (Claude Opus theo spec) — chạy sau Aggregator.
Phân tích sâu, ưu tiên hoá vấn đề, tạo UpgradeProposal,
gửi thông báo Telegram cho Founder.

Kết quả cuối:
  - ReviewVerdict record
  - N UpgradeProposal records (dùng existing approval workflow)
  - Telegram notification
"""
import json
import logging
import re
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy.orm import Session

from models.review import (
    ReviewCycle, ReviewSummary, ReviewVerdict,
    CycleStatus, ReviewLearning,
)
from models.upgrade_proposal import (
    UpgradeProposal, ProposalPriority, ProposalStatus, ProposalSource,
)
from services.claude_service import generate_text_with_usage
from services import telegram_service
from config import settings

logger = logging.getLogger(__name__)


def _get_judge_model() -> str:
    """Lay review_judge_model tu DB, fallback config."""
    try:
        from database import SessionLocal
        from models.setting import SystemSetting
        _db = SessionLocal()
        try:
            row = _db.query(SystemSetting).filter(SystemSetting.key == "review_judge_model").first()
            if row and row.value:
                return row.value
        finally:
            _db.close()
    except Exception:
        pass
    return settings.REVIEW_JUDGE_MODEL


_JUDGE_SYSTEM = """
Mày là senior architect review hệ thống AI production (NOVIVO GENESIS Universe Engine).
Stack: FastAPI + SQLAlchemy + SQLite + Gemini AI + ChromaDB.

Mày nhận bản tổng hợp từ automated code review.

Nhiệm vụ:
1. Đánh giá mức độ nghiêm trọng THỰC SỰ (không phải mọi warning đều quan trọng)
2. Ưu tiên hoá — cái nào làm trước, cái nào có thể bỏ qua
3. Ước tính effort sửa thực tế
4. Kết luận rõ ràng — không mơ hồ
5. Chỉ escalate những gì thực sự cần Founder xem xét

Founder là 1 người — thời gian của họ có giá. Filter nghiêm khắc.
Mỗi proposal phải có: vấn đề cụ thể + cách sửa cụ thể + effort ước tính.

Trả về JSON THUẦN TÚY:
{
  "overall_health": "healthy|warning|critical",
  "executive_summary": "2-3 câu tóm tắt cho Founder",
  "critical": [
    {
      "title": "Tiêu đề ngắn (< 60 chars)",
      "problem": "Vấn đề gì, ở đâu",
      "root_cause": "Tại sao xảy ra",
      "fix": "Cách sửa cụ thể",
      "module_affected": "tên service/router",
      "function_affected": "tên function (nếu biết)",
      "effort": "X phút/giờ",
      "estimated_saving_usd_month": 0.0,
      "estimated_speedup_pct": 0,
      "estimated_token_saving_pct": 0
    }
  ],
  "warning": [ ... cùng format ],
  "info": [
    {
      "title": "...",
      "description": "..."
    }
  ]
}
""".strip()


async def run_judge(db: Session, cycle_id: int) -> Optional[int]:
    """
    Chạy Judge cho 1 chu trình.
    Tạo ReviewVerdict + UpgradeProposal records + Telegram notification.
    Returns: verdict_id hoặc None nếu lỗi.
    """
    if not settings.REVIEW_ENABLED:
        return None

    cycle = db.query(ReviewCycle).filter(ReviewCycle.id == cycle_id).first()
    if not cycle or not cycle.summary_id:
        logger.error(f"[Judge] Cycle {cycle_id} không có summary")
        return None

    summary = db.query(ReviewSummary).filter(ReviewSummary.id == cycle.summary_id).first()
    if not summary:
        logger.error(f"[Judge] Summary {cycle.summary_id} không tìm thấy")
        return None

    logger.info(f"[Judge] Bắt đầu phán quyết cho chu trình #{cycle.cycle_number}")

    # Chuẩn bị context cho Judge
    learning_context = _build_learning_context(db)
    prompt = (
        f"Bản tổng hợp từ automated review (chu trình #{cycle.cycle_number}):\n\n"
        f"{summary.summary_for_judge}\n\n"
        f"Lịch sử phê duyệt/từ chối của Founder (để tránh false alarm):\n"
        f"{learning_context}"
    )

    try:
        raw, input_tok, output_tok = await generate_text_with_usage(
            prompt,
            _get_judge_model(),
            system_instruction=_JUDGE_SYSTEM,
            temperature=0.2,
        )
    except Exception as e:
        logger.error(f"[Judge] Claude call failed: {e}")
        cycle.status = CycleStatus.failed
        cycle.error_msg = f"Judge LLM failed: {e}"
        db.commit()
        return None

    # Parse verdict
    verdict_data = _safe_parse_json(raw) or {}
    overall_health = verdict_data.get("overall_health", "warning")
    critical_items = verdict_data.get("critical", [])
    warning_items  = verdict_data.get("warning", [])
    info_items     = verdict_data.get("info", [])

    # Tạo ReviewVerdict
    verdict = ReviewVerdict(
        cycle_id=cycle_id,
        cycle_number=cycle.cycle_number,
        overall_health=overall_health,
        critical_count=len(critical_items),
        warning_count=len(warning_items),
        info_count=len(info_items),
        verdict_json=raw[:10000],
        input_tokens=input_tok,
        output_tokens=output_tok,
    )
    db.add(verdict)
    db.commit()
    db.refresh(verdict)

    # Tạo UpgradeProposal cho critical + warning items
    proposals_created = _create_proposals(db, cycle_id, critical_items, warning_items)
    verdict.proposals_created = proposals_created
    db.commit()

    # Format + gửi Telegram
    telegram_msg = telegram_service.format_review_notification(cycle.cycle_number, verdict_data)
    verdict.telegram_message = telegram_msg

    telegram_sent = await telegram_service.send_message(telegram_msg)
    if telegram_sent:
        verdict.telegram_sent_at = datetime.now(timezone.utc)

    db.commit()

    # Cập nhật cycle
    cycle.verdict_id = verdict.id
    cycle.judged_at = datetime.now(timezone.utc)
    cycle.completed_at = datetime.now(timezone.utc)
    cycle.status = CycleStatus.done
    cycle.telegram_sent = telegram_sent
    db.commit()

    logger.info(
        f"[Judge] Chu trình #{cycle.cycle_number} hoàn tất: "
        f"health={overall_health}, proposals={proposals_created}, "
        f"telegram={'OK' if telegram_sent else 'SKIP (not configured)'}"
    )
    return verdict.id


def _create_proposals(
    db: Session,
    cycle_id: int,
    critical_items: list,
    warning_items: list,
) -> int:
    """Tạo UpgradeProposal từ Judge verdict. Dùng dedup_key để tránh trùng."""
    count = 0

    def _create_one(item: dict, priority: ProposalPriority):
        nonlocal count
        title = item.get("title", "Unnamed issue")
        dedup = _make_dedup_key_local(title)

        # Kiểm tra trùng
        existing = db.query(UpgradeProposal).filter(
            UpgradeProposal.dedup_key == dedup,
            UpgradeProposal.status.in_([ProposalStatus.pending, ProposalStatus.approved]),
        ).first()
        if existing:
            return  # Đã có proposal tương tự

        evidence = {
            "cycle_id": cycle_id,
            "source": "ai_review_judge",
            "affected_files": item.get("affected_files", []),
        }

        proposal = UpgradeProposal(
            title=title,
            problem=item.get("problem", item.get("description", "")),
            root_cause=item.get("root_cause", ""),
            proposal=item.get("fix", item.get("suggested_action", "")),
            priority=priority,
            status=ProposalStatus.pending,
            source=ProposalSource.monitoring,
            module_affected=item.get("module_affected", ""),
            function_affected=item.get("function_affected", ""),
            category="ai_review",
            estimated_saving_usd_month=float(item.get("estimated_saving_usd_month", 0)),
            estimated_speedup_pct=float(item.get("estimated_speedup_pct", 0)),
            estimated_token_saving_pct=float(item.get("estimated_token_saving_pct", 0)),
            estimated_effort_hours=_parse_effort_hours(item.get("effort", "")),
            evidence=json.dumps(evidence, ensure_ascii=False),
            author=f"AI Review Judge — Cycle #{cycle_id}",
            dedup_key=dedup,
        )
        db.add(proposal)
        db.commit()
        count += 1

    for item in critical_items:
        _create_one(item, ProposalPriority.critical)
    for item in warning_items:
        _create_one(item, ProposalPriority.high)

    return count


def _make_dedup_key_local(title: str) -> str:
    """Slug đơn giản cho dedup — tránh import circular."""
    import unicodedata
    s = unicodedata.normalize("NFD", title.lower())
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    s = re.sub(r"[^a-z0-9]+", "-", s)
    return s.strip("-")[:120]


def _parse_effort_hours(effort_str: str) -> float:
    """Parse '30 phút' → 0.5, '2 giờ' → 2.0, '1 hour' → 1.0"""
    effort_str = effort_str.lower()
    m = re.search(r"(\d+(?:\.\d+)?)\s*(phút|min|minute)", effort_str)
    if m:
        return float(m.group(1)) / 60
    m = re.search(r"(\d+(?:\.\d+)?)\s*(giờ|hour|h)", effort_str)
    if m:
        return float(m.group(1))
    # Default
    return 1.0


def _build_learning_context(db: Session) -> str:
    """
    Lấy 20 learning records gần nhất để Judge tránh false alarm.
    Format: danh sách pattern đã từ chối trước.
    """
    try:
        learnings = db.query(ReviewLearning).filter(
            ReviewLearning.false_positive == True  # noqa: E712
        ).order_by(ReviewLearning.created_at.desc()).limit(20).all()

        if not learnings:
            return "Chưa có lịch sử từ chối."

        lines = ["Các pattern đã bị Founder từ chối (false positive — không cần escalate nữa):"]
        for l in learnings:
            lines.append(f"  • [{l.pattern_tag}] {l.finding_summary} — Lý do: {l.rejection_reason or '?'}")
        return "\n".join(lines)
    except Exception:
        return "Chưa có lịch sử."


def _safe_parse_json(text: str) -> Optional[dict]:
    text = text.strip()
    text = re.sub(r"^```(?:json)?\s*", "", text)
    text = re.sub(r"\s*```$", "", text)
    try:
        return json.loads(text)
    except Exception:
        m = re.search(r"\{.*\}", text, re.DOTALL)
        if m:
            try:
                return json.loads(m.group())
            except Exception:
                pass
    return None


async def record_learning(
    db: Session,
    proposal_id: int,
    outcome: str,          # "approved_fixed" | "rejected"
    rejection_reason: str = "",
) -> ReviewLearning:
    """
    Lưu kết quả phê duyệt/từ chối vào learning table.
    Gọi từ proposal approval/rejection workflow.
    """
    from models.upgrade_proposal import UpgradeProposal as UP

    proposal = db.query(UP).filter(UP.id == proposal_id).first()
    is_fp = outcome == "rejected"

    learning = ReviewLearning(
        proposal_id=proposal_id,
        outcome=outcome,
        rejection_reason=rejection_reason,
        false_positive=is_fp,
        finding_summary=proposal.title if proposal else "",
        pattern_tag=_make_dedup_key_local(proposal.title if proposal else ""),
    )
    db.add(learning)
    db.commit()
    db.refresh(learning)
    return learning
