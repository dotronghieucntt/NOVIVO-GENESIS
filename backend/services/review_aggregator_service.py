"""
NOVIVO GENESIS — Tầng 2: Review Aggregator Service

Aggregator LLM (Claude Sonnet theo spec) — chạy sau mỗi chu trình Worker.
Gộp tất cả raw findings, tìm patterns, loại bỏ trùng lặp,
tạo ReviewSummary cho Judge đọc.
"""
import json
import logging
import re
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy.orm import Session

from models.review import (
    ReviewCycle, ReviewFinding, ReviewSummary,
    CycleStatus, FindingSeverity,
)
from services.claude_service import generate_text_with_usage
from config import settings

logger = logging.getLogger(__name__)


def _get_aggregator_model() -> str:
    """Lay review_aggregator_model tu DB, fallback config."""
    try:
        from database import SessionLocal
        from models.setting import SystemSetting
        _db = SessionLocal()
        try:
            row = _db.query(SystemSetting).filter(SystemSetting.key == "review_aggregator_model").first()
            if row and row.value:
                return row.value
        finally:
            _db.close()
    except Exception:
        pass
    return settings.REVIEW_AGGREGATOR_MODEL


_AGGREGATOR_SYSTEM = """
Mày là technical lead nhận findings từ automated code review của hệ thống AI production.

Nhiệm vụ:
1. Gộp các findings trùng lặp (cùng vấn đề, nhiều file)
2. Nhóm theo chủ đề: security / performance / reliability / code_quality / cost_optimization
3. Tìm patterns — vấn đề nào xuất hiện ở nhiều chỗ
4. Loại bỏ noise — những info không đáng escalate
5. Tạo bản tổng hợp ngắn gọn cho Judge LLM đọc (không quá 2000 words)

Ngữ cảnh hệ thống:
- FastAPI + SQLAlchemy + SQLite + Gemini AI + ChromaDB
- Production system cho AI content generation (video)
- Founder là 1 người — chỉ escalate những gì thực sự cần hành động

Trả về JSON THUẦN TÚY:
{
  "total_unique_issues": 5,
  "top_patterns": [
    {
      "pattern_id": "missing_timeout",
      "theme": "reliability",
      "severity": "warning",
      "title": "Thiếu timeout ở nhiều chỗ",
      "description": "3 service files không set timeout cho HTTP calls",
      "affected_files": ["services/crawler_service.py", "services/web_search_service.py"],
      "frequency": 3,
      "suggested_action": "Thêm timeout=30 vào tất cả httpx calls"
    }
  ],
  "critical_items": [
    {
      "title": "...",
      "source": "services/xxx.py",
      "description": "...",
      "suggested_fix": "...",
      "estimated_effort": "30 phút"
    }
  ],
  "summary_for_judge": "Tóm tắt tổng thể 2-3 câu cho Judge"
}
""".strip()


def _format_findings_for_aggregator(findings: list[ReviewFinding]) -> str:
    """Format danh sách findings thành text cho Aggregator đọc."""
    lines = [f"Tổng số findings: {len(findings)}\n"]

    # Chỉ đưa findings có issues (bỏ "ok") để giảm token
    issue_findings = [f for f in findings if f.has_issues]
    lines.append(f"Findings có vấn đề: {len(issue_findings)}/{len(findings)}\n")

    for f in issue_findings:
        lines.append(f"=== {f.source_path} [{f.severity.value.upper()}] ===")
        lines.append(f"Summary: {f.summary_text}")
        if f.findings_json:
            try:
                items = json.loads(f.findings_json)
                for item in items[:3]:  # max 3 findings per file
                    lines.append(f"  • [{item.get('severity','?')}] {item.get('title','?')}")
                    if item.get("description"):
                        lines.append(f"    {item['description'][:200]}")
            except Exception:
                pass
        lines.append("")

    return "\n".join(lines)


async def run_aggregator(db: Session, cycle_id: int) -> Optional[int]:
    """
    Chạy Aggregator cho 1 chu trình.
    Returns: summary_id hoặc None nếu lỗi.
    """
    if not settings.REVIEW_ENABLED:
        return None

    cycle = db.query(ReviewCycle).filter(ReviewCycle.id == cycle_id).first()
    if not cycle:
        logger.error(f"[Aggregator] Cycle {cycle_id} không tìm thấy")
        return None
    if cycle.status == CycleStatus.failed:
        # Worker already marked this cycle failed (e.g. every Claude call errored) —
        # don't overwrite that with a fake "0 issues" summary/status.
        logger.info(f"[Aggregator] Cycle {cycle_id} đã failed ở Worker — skip aggregation")
        return None

    # Lấy findings của chu trình này
    findings = db.query(ReviewFinding).filter(ReviewFinding.cycle_id == cycle_id).all()
    issue_findings = [f for f in findings if f.has_issues]

    if not issue_findings:
        # Không có vấn đề → tạo summary rỗng
        logger.info(f"[Aggregator] Chu trình #{cycle.cycle_number}: không có findings — skip aggregation")
        summary = ReviewSummary(
            cycle_id=cycle_id,
            cycle_number=cycle.cycle_number,
            total_findings=len(findings),
            unique_issues=0,
            top_patterns_json=json.dumps([]),
            summary_for_judge=json.dumps({
                "total_unique_issues": 0,
                "top_patterns": [],
                "critical_items": [],
                "summary_for_judge": "Không có vấn đề nào được phát hiện trong chu trình này.",
            }),
        )
        db.add(summary)
        db.commit()
        db.refresh(summary)
        cycle.summary_id = summary.id
        cycle.aggregated_at = datetime.now(timezone.utc)
        cycle.status = CycleStatus.judging
        db.commit()
        return summary.id

    # Format findings
    findings_text = _format_findings_for_aggregator(findings)
    prompt = f"Đây là danh sách findings từ automated code review:\n\n{findings_text}"

    logger.info(f"[Aggregator] Tổng hợp {len(issue_findings)} findings cho chu trình #{cycle.cycle_number}")
    model = _get_aggregator_model()

    try:
        raw, input_tok, output_tok = await generate_text_with_usage(
            prompt,
            model,
            system_instruction=_AGGREGATOR_SYSTEM,
            temperature=0.3,
        )
    except Exception as e:
        logger.error(f"[Aggregator] Claude call failed: {e}")
        cycle.status = CycleStatus.failed
        cycle.error_msg = f"Aggregator LLM failed: {e}"
        db.commit()
        return None

    # Parse result
    result = _safe_parse_json(raw) or {}
    top_patterns = result.get("top_patterns", [])

    summary = ReviewSummary(
        cycle_id=cycle_id,
        cycle_number=cycle.cycle_number,
        total_findings=len(findings),
        unique_issues=result.get("total_unique_issues", len(issue_findings)),
        top_patterns_json=json.dumps(top_patterns, ensure_ascii=False),
        summary_for_judge=raw[:8000],   # raw JSON string để Judge đọc
        input_tokens=input_tok,
        output_tokens=output_tok,
    )
    db.add(summary)
    db.commit()
    db.refresh(summary)

    # Cập nhật cycle
    cycle.summary_id = summary.id
    cycle.aggregated_at = datetime.now(timezone.utc)
    cycle.status = CycleStatus.judging
    db.commit()

    logger.info(
        f"[Aggregator] Chu trình #{cycle.cycle_number} aggregated: "
        f"{result.get('total_unique_issues', 0)} unique issues, "
        f"{len(top_patterns)} patterns"
    )
    return summary.id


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
