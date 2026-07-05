"""
Prompt Optimizer Service — 5-Tầng AI Prompt Optimization

Tầng 1: Data compression helpers — compress_section(), sections_within_budget()
Tầng 5: Token usage logging  — log_prompt_call(), get_optimization_report()

Philosophy:
  24 module = Não của hệ thống (biết mọi thứ, nhưng không nói hết ra lúc nào)
  Prompt   = Miệng của hệ thống (chỉ nói đúng thứ cần thiết, vào đúng lúc cần nói)
  Service này = Khoảng cách giữa não và miệng — nơi hệ thống tự tối ưu
"""
from __future__ import annotations

import logging
from datetime import datetime, timedelta
from typing import Dict, List, Optional

from sqlalchemy.orm import Session

from models.prompt_log import PromptLog

logger = logging.getLogger(__name__)


# ─────────────────────────────────────────────────────────────────
# Tầng 1 — Data Compression Utilities
# ─────────────────────────────────────────────────────────────────

def estimate_tokens(text: str) -> int:
    """Fast token estimate: 1 token ≈ 4 characters (good enough for logging)."""
    return max(0, len(text) // 4)


def compress_section(text: str, max_chars: int) -> str:
    """
    Trim a section to max_chars, preserving whole lines.
    Appends a truncation marker if content was cut.
    Used when the orchestrator detects a section is bloating the prompt.
    """
    if len(text) <= max_chars:
        return text
    trimmed = text[:max_chars]
    # Prefer cutting at a newline boundary for readability
    last_newline = trimmed.rfind("\n")
    if last_newline > max_chars // 2:
        trimmed = trimmed[:last_newline]
    return trimmed + "\n[... nén bớt để tối ưu token ...]"


def sections_within_budget(
    sections: Dict[str, str],
    budget_chars: int,
    priority_order: Optional[List[str]] = None,
) -> Dict[str, str]:
    """
    Given {section_name: section_text}, trim sections until total fits
    within budget_chars. Lower-priority sections are trimmed first.

    priority_order: list of section names from MOST to LEAST important.
    Sections not in priority_order are treated as lowest priority.

    Used by orchestrator when prompt exceeds the configured token budget.
    """
    if priority_order is None:
        priority_order = list(sections.keys())

    # Full ordered list: priority first, then the rest
    ordered = priority_order + [k for k in sections if k not in priority_order]

    total = sum(len(v) for v in sections.values())
    if total <= budget_chars:
        return dict(sections)  # nothing to trim

    result: Dict[str, str] = {}
    remaining = budget_chars

    for name in ordered:
        if name not in sections:
            continue
        text = sections[name]
        if remaining <= 0:
            result[name] = ""  # drop entirely — out of budget
        elif len(text) <= remaining:
            result[name] = text
            remaining -= len(text)
        else:
            result[name] = compress_section(text, remaining)
            remaining = 0

    return result


# ─────────────────────────────────────────────────────────────────
# Tầng 5 — Token Usage Logging & Self-Learning
# ─────────────────────────────────────────────────────────────────

def log_prompt_call(
    db: Session,
    *,
    universe_id: Optional[int] = None,
    episode_number: Optional[int] = None,
    system_text: str = "",
    user_text: str = "",
    output_text: str = "",
    section_sizes: Optional[Dict[str, int]] = None,
    schema_valid: bool = True,
    retry_count: int = 0,
    parse_failed: bool = False,
    model_name: Optional[str] = None,
    actual_input_tokens: Optional[int] = None,
    actual_output_tokens: Optional[int] = None,
    duration_ms: Optional[int] = None,
) -> Optional[PromptLog]:
    """
    Record a single orchestrator generation call into PromptLog.
    Non-blocking: any DB error is swallowed with a warning.
    """
    entry = PromptLog(
        universe_id=universe_id,
        episode_number=episode_number,
        estimated_input_tokens=estimate_tokens(system_text + user_text),
        estimated_output_tokens=estimate_tokens(output_text),
        actual_input_tokens=actual_input_tokens,
        actual_output_tokens=actual_output_tokens,
        section_sizes=section_sizes or {},
        schema_valid=schema_valid,
        retry_count=retry_count,
        parse_failed=parse_failed,
        model_name=model_name,
        duration_ms=duration_ms,
    )
    try:
        db.add(entry)
        db.commit()
        db.refresh(entry)
        return entry
    except Exception as e:
        db.rollback()
        logger.warning(f"[PromptOptimizer] Failed to save PromptLog: {e}")
        return None


def get_optimization_report(db: Session, days: int = 30) -> dict:
    """
    Tầng 5 — Self-learning report.
    Analyzes recent PromptLog entries to identify:
    - Average token usage trend (growing or shrinking over time?)
    - Retry rate (how often does schema validation fail?)
    - Largest sections (prime candidates for compression)
    - Actionable recommendations

    The longer the system runs, the more accurate this report becomes.
    Tháng 1: baseline data | Tháng 3: compression candidates clear |
    Tháng 6: auto-shrink loops possible
    """
    since = datetime.utcnow() - timedelta(days=days)
    logs = db.query(PromptLog).filter(PromptLog.created_at >= since).all()

    if not logs:
        return {
            "message": "Chưa có dữ liệu PromptLog — hệ thống bắt đầu ghi từ bây giờ",
            "days": days,
            "total_calls": 0,
        }

    total = len(logs)
    avg_input = sum(l.estimated_input_tokens for l in logs) / total
    avg_output = sum(l.estimated_output_tokens for l in logs) / total
    retry_rate = sum(1 for l in logs if l.retry_count > 0) / total
    parse_fail_rate = sum(1 for l in logs if l.parse_failed) / total
    schema_fail_rate = sum(1 for l in logs if not l.schema_valid) / total

    # Actual token data (when Gemini usage_metadata is available)
    actual_logs = [l for l in logs if l.actual_input_tokens is not None]
    actual_stats = None
    if actual_logs:
        actual_stats = {
            "sample_count": len(actual_logs),
            "avg_actual_input": round(sum(l.actual_input_tokens for l in actual_logs) / len(actual_logs)),
            "avg_actual_output": round(sum(l.actual_output_tokens or 0 for l in actual_logs) / len(actual_logs)),
        }

    # Section analysis: average chars per section across all logs
    section_totals: Dict[str, list] = {}
    for log in logs:
        for sec_name, char_count in (log.section_sizes or {}).items():
            section_totals.setdefault(sec_name, []).append(char_count)

    section_avg = {
        name: round(sum(vals) / len(vals))
        for name, vals in section_totals.items()
    }
    # Sort descending — biggest sections first (prime candidates for compression)
    section_avg_sorted = dict(sorted(section_avg.items(), key=lambda x: -x[1]))

    # Trend: split into first half vs second half of the period
    mid = total // 2
    if mid > 0:
        first_avg = sum(l.estimated_input_tokens for l in logs[:mid]) / mid
        second_avg = sum(l.estimated_input_tokens for l in logs[mid:]) / (total - mid)
        if second_avg < first_avg * 0.95:
            trend = "shrinking"   # ✅ system is self-optimizing
        elif second_avg > first_avg * 1.05:
            trend = "growing"     # ⚠️ prompts are getting bloated
        else:
            trend = "stable"
    else:
        trend = "insufficient_data"

    return {
        "days": days,
        "total_calls": total,
        "avg_estimated_input_tokens": round(avg_input),
        "avg_estimated_output_tokens": round(avg_output),
        "retry_rate_pct": round(retry_rate * 100, 1),
        "parse_fail_rate_pct": round(parse_fail_rate * 100, 1),
        "schema_fail_rate_pct": round(schema_fail_rate * 100, 1),
        "token_trend": trend,
        "actual_token_stats": actual_stats,
        "section_avg_chars": section_avg_sorted,
        "recommendations": _make_recommendations(section_avg_sorted, retry_rate, avg_input),
    }


def _make_recommendations(
    section_avg: Dict[str, int],
    retry_rate: float,
    avg_input_tokens: float,
) -> List[str]:
    """Generate actionable recommendations from optimization data."""
    recs = []

    if avg_input_tokens > 8000:
        recs.append(
            f"⚠️ Prompt trung bình {round(avg_input_tokens):,} token — cần nén gấp "
            f"(mục tiêu: <4,000 token)"
        )
    elif avg_input_tokens > 4000:
        recs.append(
            f"📊 Prompt trung bình {round(avg_input_tokens):,} token — đang trong vùng cần theo dõi"
        )

    if retry_rate > 0.2:
        recs.append(
            f"🔄 Tỷ lệ retry {round(retry_rate * 100)}% — schema AI output chưa ổn định, "
            f"cần kiểm tra lại system prompt schema requirements"
        )

    if section_avg:
        biggest_name, biggest_chars = list(section_avg.items())[0]
        if biggest_chars > 3000:
            recs.append(
                f"📦 Section '{biggest_name}' lớn nhất ({biggest_chars:,} chars) — "
                f"ưu tiên compress section này để giảm token đáng kể"
            )

    if not recs:
        recs.append("✅ Hệ thống prompt đang hoạt động hiệu quả — tiếp tục theo dõi hàng tháng")

    return recs
