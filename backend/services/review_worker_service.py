"""
NOVIVO GENESIS — Tầng 1: Review Worker Service

Worker LLM (Claude Haiku theo spec) — chạy liên tục, đọc từng file code/log/metric
và lưu raw findings vào ReviewFinding table.

Không cần Redis — queue là danh sách file trong filesystem.
Schedule: APScheduler chạy trong asyncio task (xem main.py).
"""
import json
import logging
import os
import re
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from sqlalchemy.orm import Session

from models.review import ReviewCycle, ReviewFinding, CycleStatus, FindingType, FindingSeverity
from services.claude_service import generate_text_with_usage
from config import settings

logger = logging.getLogger(__name__)

# ─── CẤU HÌNH QUEUE ──────────────────────────────────────────────────────────

# Thư mục backend (tương đối với file này)
_BACKEND_DIR = Path(__file__).parent.parent

# File patterns cần review
_SCAN_PATTERNS = {
    FindingType.code:   ["services/*.py", "routers/*.py", "models/*.py", "core/*.py"],
    FindingType.config: ["config.py", "database.py", "main.py"],
}

# Không review các file quá lớn (giới hạn chars) hoặc file generated
_MAX_CHARS   = 15_000   # ~4K token, đủ để Worker hiểu
_SKIP_DIRS   = {"venv", "__pycache__", ".git", "chroma_data", "chroma_test_tmp", "chroma_test2", "media"}
_SKIP_FILES  = {"_syntax_check.py", "seed_rag_udacert.py", "seed_udacert_docs.py", "seed_udacert_news.py", "seed_via_api.py"}
_LOG_PATTERNS= ["uvicorn_out.txt", "uvicorn_err.txt"]


# ─── WORKER SYSTEM PROMPT ────────────────────────────────────────────────────

_WORKER_SYSTEM = """
Mày là senior code reviewer cho hệ thống AI production (NOVIVO GENESIS Universe Engine).
Stack: FastAPI + SQLAlchemy + Gemini AI + ChromaDB + SQLite.

Đọc đoạn code/log/config được cung cấp và phân tích:
1. Rủi ro cụ thể (bug tiềm ẩn, security issue, performance, missing error handling)
2. Đề xuất cải thiện cụ thể (không phải chung chung)
3. Mức độ: critical / warning / info / ok

Quy tắc:
- Nếu file OK, severity = "ok", findings = []
- Chỉ báo critical khi: có thể crash production, data loss, security breach, infinite loop
- Chỉ báo warning khi: performance đáng kể, code smell lặp lại, thiếu timeout/retry
- info: cải tiến nhỏ, style, optional refactor
- Không false alarm — mày đang review hệ thống production thực tế
- Biết ngữ cảnh: hệ thống dùng Gemini (không phải OpenAI), SQLite (không phải Postgres)

Trả về JSON THUẦN TÚY (không có ```json wrapper):
{
  "severity": "critical|warning|info|ok",
  "has_issues": true|false,
  "summary": "1 câu mô tả ngắn về trạng thái file này",
  "findings": [
    {
      "severity": "critical|warning|info",
      "title": "Tiêu đề ngắn (< 60 ký tự)",
      "description": "Mô tả vấn đề cụ thể + vị trí trong code",
      "suggestion": "Cách sửa cụ thể"
    }
  ]
}
""".strip()


# ─── QUEUE BUILDER ───────────────────────────────────────────────────────────

def _build_scan_queue() -> list[dict]:
    """
    Tạo danh sách tất cả items cần Worker review trong 1 chu trình.
    Returns: [{"path": str, "type": FindingType, "content": str}]
    """
    queue = []

    # Code files
    for ftype, patterns in _SCAN_PATTERNS.items():
        for pattern in patterns:
            for fpath in sorted(_BACKEND_DIR.glob(pattern)):
                if fpath.name in _SKIP_FILES:
                    continue
                if any(part in _SKIP_DIRS for part in fpath.parts):
                    continue
                try:
                    content = fpath.read_text(encoding="utf-8", errors="replace")
                    if len(content) > _MAX_CHARS:
                        content = content[:_MAX_CHARS] + "\n\n[... FILE TRUNCATED ...]"
                    rel = str(fpath.relative_to(_BACKEND_DIR))
                    queue.append({"path": rel, "type": ftype, "content": content})
                except Exception as e:
                    logger.debug(f"[ReviewWorker] Skip {fpath}: {e}")

    # Log files
    for log_name in _LOG_PATTERNS:
        log_path = _BACKEND_DIR / log_name
        if log_path.exists():
            try:
                content = log_path.read_text(encoding="utf-8", errors="replace")
                # Chỉ đọc 8000 chars cuối của log
                if len(content) > 8000:
                    content = "[... LOG TRUNCATED — last 8000 chars ...]\n" + content[-8000:]
                queue.append({"path": log_name, "type": FindingType.log, "content": content})
            except Exception as e:
                logger.debug(f"[ReviewWorker] Skip log {log_name}: {e}")

    return queue


# ─── CALL WORKER LLM ─────────────────────────────────────────────────────────

def _get_worker_model() -> str:
    """Lay review_worker_model tu DB, fallback config."""
    try:
        from database import SessionLocal
        from models.setting import SystemSetting
        _db = SessionLocal()
        try:
            row = _db.query(SystemSetting).filter(SystemSetting.key == "review_worker_model").first()
            if row and row.value:
                return row.value
        finally:
            _db.close()
    except Exception:
        pass
    return settings.REVIEW_WORKER_MODEL


def _is_review_enabled() -> bool:
    """Lay review_enabled tu DB (Settings UI có thể override), fallback config."""
    try:
        from database import SessionLocal
        from models.setting import SystemSetting
        _db = SessionLocal()
        try:
            row = _db.query(SystemSetting).filter(SystemSetting.key == "review_enabled").first()
            if row and row.value:
                return row.value.lower() not in ("false", "0", "")
        finally:
            _db.close()
    except Exception:
        pass
    return settings.REVIEW_ENABLED


async def _review_item(item: dict, cycle_id: int, cycle_number: int, db: Session) -> Optional[ReviewFinding]:
    """
    Gọi Claude Haiku để review 1 item và lưu ReviewFinding.
    Returns finding hoặc None nếu lỗi.
    """
    prompt = f"Đây là {item['type']} file: {item['path']}\n\n```python\n{item['content']}\n```"
    model = _get_worker_model()

    try:
        raw, input_tok, output_tok = await generate_text_with_usage(
            prompt,
            model,
            system_instruction=_WORKER_SYSTEM,
            temperature=0.2,   # thấp — cần consistent, không sáng tạo
        )
    except Exception as e:
        logger.warning(f"[ReviewWorker] Claude call failed for {item['path']}: {e}")
        return None

    # Parse JSON
    result = _safe_parse_json(raw)
    if not result:
        # Vẫn lưu finding với raw text
        result = {"severity": "info", "has_issues": False, "summary": raw[:200], "findings": []}

    # Xác định severity tổng
    sev_str = result.get("severity", "info").lower()
    sev_map = {"critical": FindingSeverity.critical, "warning": FindingSeverity.warning,
                "info": FindingSeverity.info, "ok": FindingSeverity.ok}
    severity = sev_map.get(sev_str, FindingSeverity.info)

    finding = ReviewFinding(
        cycle_id=cycle_id,
        cycle_number=cycle_number,
        source_path=item["path"],
        item_type=item["type"],
        severity=severity,
        has_issues=result.get("has_issues", False),
        findings_json=json.dumps(result.get("findings", []), ensure_ascii=False),
        summary_text=result.get("summary", "")[:500],
        input_tokens=input_tok,
        output_tokens=output_tok,
    )
    db.add(finding)
    db.commit()
    db.refresh(finding)
    return finding


def _safe_parse_json(text: str) -> Optional[dict]:
    """Parse JSON từ LLM output — bỏ qua markdown wrapper nếu có."""
    text = text.strip()
    # Remove ```json ... ``` wrapper
    text = re.sub(r"^```(?:json)?\s*", "", text)
    text = re.sub(r"\s*```$", "", text)
    try:
        return json.loads(text)
    except Exception:
        # Try to find JSON object
        m = re.search(r"\{.*\}", text, re.DOTALL)
        if m:
            try:
                return json.loads(m.group())
            except Exception:
                pass
    return None


# ─── MAIN WORKER RUN ─────────────────────────────────────────────────────────

async def run_worker_cycle(db: Session) -> int:
    """
    Chạy 1 chu trình Worker đầy đủ:
    1. Tạo ReviewCycle mới
    2. Scan toàn bộ codebase
    3. Gọi Worker LLM cho từng item (async, có delay nhỏ)
    4. Cập nhật thống kê chu trình
    5. Kick off Aggregator

    Returns: cycle_id
    """
    import asyncio

    if not _is_review_enabled():
        logger.info("[ReviewWorker] Review disabled — skip")
        return -1

    # Tạo chu trình mới
    last_cycle = db.query(ReviewCycle).order_by(ReviewCycle.cycle_number.desc()).first()
    cycle_number = (last_cycle.cycle_number + 1) if last_cycle else 1

    cycle = ReviewCycle(
        cycle_number=cycle_number,
        status=CycleStatus.running,
        started_at=datetime.now(timezone.utc),
    )
    db.add(cycle)
    db.commit()
    db.refresh(cycle)
    logger.info(f"[ReviewWorker] Chu trình #{cycle_number} bắt đầu (id={cycle.id})")

    # Build queue
    queue = _build_scan_queue()
    cycle.files_scanned = len(queue)
    db.commit()

    # Process queue
    critical_count = 0
    warning_count  = 0
    findings_count = 0
    claude_errors  = 0   # items where the Claude call itself failed (_review_item returned None)

    for i, item in enumerate(queue):
        try:
            finding = await _review_item(item, cycle.id, cycle_number, db)
            if finding:
                findings_count += 1
                if finding.severity == FindingSeverity.critical:
                    critical_count += 1
                elif finding.severity == FindingSeverity.warning:
                    warning_count += 1
            else:
                claude_errors += 1

            # Delay nhỏ giữa các lần gọi API để tránh rate limit
            if i < len(queue) - 1:
                await asyncio.sleep(0.5)

        except Exception as e:
            logger.warning(f"[ReviewWorker] Error processing {item.get('path', '?')}: {e}")
            claude_errors += 1
            continue

    # Cập nhật chu trình
    cycle.findings_count = findings_count
    cycle.critical_count = critical_count
    cycle.warning_count  = warning_count

    if queue and claude_errors == len(queue):
        # Every single item failed the Claude call (bad API key, outage, quota) —
        # don't silently hand an empty "0 findings" cycle to Aggregator/Judge,
        # which would otherwise read as a fake "healthy" verdict. Same
        # status/error_msg contract as the Aggregator and Judge failure paths.
        cycle.status = CycleStatus.failed
        cycle.error_msg = (
            f"Worker: tất cả {len(queue)} file đều lỗi khi gọi Claude — "
            f"kiểm tra API key/kết nối. Không có dữ liệu để Aggregator/Judge xử lý."
        )
        logger.error(f"[ReviewWorker] Chu trình #{cycle_number}: toàn bộ {len(queue)} item lỗi Claude call")
    else:
        cycle.status = CycleStatus.aggregating
    db.commit()

    logger.info(
        f"[ReviewWorker] Chu trình #{cycle_number} done: "
        f"{findings_count} findings ({critical_count} critical, {warning_count} warning)"
        + (f", {claude_errors} claude errors" if claude_errors else "")
    )
    return cycle.id


def get_latest_cycle(db: Session) -> Optional[ReviewCycle]:
    return db.query(ReviewCycle).order_by(ReviewCycle.cycle_number.desc()).first()


def get_cycle(db: Session, cycle_id: int) -> Optional[ReviewCycle]:
    return db.query(ReviewCycle).filter(ReviewCycle.id == cycle_id).first()


def get_cycle_findings(db: Session, cycle_id: int, severity: Optional[str] = None) -> list:
    """Lấy danh sách findings của 1 chu trình, filter theo severity nếu có."""
    q = db.query(ReviewFinding).filter(ReviewFinding.cycle_id == cycle_id)
    if severity:
        try:
            sev = FindingSeverity(severity)
            q = q.filter(ReviewFinding.severity == sev)
        except ValueError:
            pass
    return q.order_by(ReviewFinding.severity.desc()).all()
