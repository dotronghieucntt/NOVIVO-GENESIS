"""
NOVIVO GENESIS — AI Code Review Router

Prefix: /api/review

Endpoints:
  POST /api/review/run           — Trigger 1 chu trình thủ công (Worker → Aggregator → Judge)
  GET  /api/review/cycles        — Danh sách chu trình gần đây
  GET  /api/review/cycles/{id}   — Chi tiết 1 chu trình
  GET  /api/review/cycles/{id}/findings   — Raw findings
  GET  /api/review/cycles/{id}/summary    — Aggregator summary
  GET  /api/review/cycles/{id}/verdict    — Judge verdict + proposals
  GET  /api/review/status        — Trạng thái hệ thống review
  POST /api/review/proposals/{id}/learn   — Lưu learning sau approve/reject
  POST /api/review/test-telegram — Test gửi Telegram (admin only)
"""
import asyncio
import logging
from typing import Optional

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from core.deps import get_db, get_current_user, require_admin
from models.review import ReviewCycle, ReviewFinding, ReviewSummary, ReviewVerdict, CycleStatus
from utils.json_helpers import safe_json_loads
from services import review_worker_service as worker
from services import review_aggregator_service as aggregator
from services import review_judge_service as judge
from services import telegram_service
from config import settings

router = APIRouter(prefix="/api/review", tags=["ai-review"])
logger = logging.getLogger(__name__)


class LearnRequest(BaseModel):
    outcome: str = "rejected"          # "approved_fixed" | "rejected"
    rejection_reason: Optional[str] = ""


# ─── FULL PIPELINE ────────────────────────────────────────────────────────────

async def _run_full_pipeline(cycle_id: int, db_factory):
    """
    Chạy đầy đủ pipeline: Aggregator → Judge (Worker đã chạy xong trước đó).
    Background-safe: tạo DB session riêng.
    """
    from database import SessionLocal
    db = SessionLocal()
    try:
        summary_id = await aggregator.run_aggregator(db, cycle_id)
        if summary_id:
            await judge.run_judge(db, cycle_id)
    except Exception as e:
        logger.error(f"[Review Pipeline] Error: {e}")
    finally:
        db.close()


@router.post("/run")
async def trigger_review(
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    _=Depends(require_admin),
):
    """
    Trigger 1 chu trình review đầy đủ (Worker → Aggregator → Judge → Telegram).

    Worker chạy đồng bộ (có thể mất vài phút tùy số file).
    Aggregator + Judge chạy background sau khi Worker xong.
    Returns ngay sau khi Worker bắt đầu — không chờ Judge xong.

    Chạy thủ công hoặc được gọi bởi scheduler mỗi 6 giờ.
    """
    from routers.settings import get_setting
    _enabled_raw = get_setting(db, "review_enabled")
    _enabled = (_enabled_raw.lower() not in ("false", "0", "")) if _enabled_raw else settings.REVIEW_ENABLED
    if not _enabled:
        raise HTTPException(400, "Review system disabled (review_enabled=false)")

    # Worker chạy trực tiếp (trả về cycle_id)
    cycle_id = await worker.run_worker_cycle(db)
    if cycle_id == -1:
        return {"status": "skipped", "reason": "Review disabled"}

    # Aggregator + Judge chạy background
    background_tasks.add_task(_run_full_pipeline, cycle_id, None)

    return {
        "status": "started",
        "cycle_id": cycle_id,
        "message": "Worker done. Aggregator + Judge đang chạy background — xem kết quả tại /api/review/cycles/{id}/verdict",
    }


# ─── STATUS ──────────────────────────────────────────────────────────────────

@router.get("/status")
def review_status(db: Session = Depends(get_db), _=Depends(get_current_user)):
    """Trạng thái tổng quan của hệ thống review."""
    from routers.settings import get_setting

    latest = db.query(ReviewCycle).order_by(ReviewCycle.cycle_number.desc()).first()
    total_cycles = db.query(ReviewCycle).count()

    # Đọc từ DB trước (Settings UI có thể override runtime) — khớp với cách
    # _async_review_scheduler() và các *_service.py _get_*_model() đọc, để trạng thái
    # hiển thị đúng với những gì scheduler/worker thực sự đang dùng.
    _enabled_raw = get_setting(db, "review_enabled")
    enabled = (_enabled_raw.lower() not in ("false", "0", "")) if _enabled_raw else settings.REVIEW_ENABLED
    _cycle_hours_raw = get_setting(db, "review_cycle_hours")
    cycle_hours = float(_cycle_hours_raw) if _cycle_hours_raw else settings.REVIEW_CYCLE_HOURS
    worker_model = get_setting(db, "review_worker_model") or settings.REVIEW_WORKER_MODEL
    judge_model = get_setting(db, "review_judge_model") or settings.REVIEW_JUDGE_MODEL

    return {
        "enabled": enabled,
        "cycle_hours": cycle_hours,
        "worker_model": worker_model,
        "judge_model": judge_model,
        "telegram_configured": telegram_service.is_configured(),
        "total_cycles": total_cycles,
        "latest_cycle": {
            "id": latest.id,
            "cycle_number": latest.cycle_number,
            "status": latest.status.value,
            "started_at": latest.started_at.isoformat() if latest.started_at else None,
            "completed_at": latest.completed_at.isoformat() if latest.completed_at else None,
            "critical_count": latest.critical_count,
            "warning_count": latest.warning_count,
            "telegram_sent": latest.telegram_sent,
        } if latest else None,
    }


# ─── CYCLES ──────────────────────────────────────────────────────────────────

@router.get("/cycles")
def list_cycles(
    limit: int = 20,
    db: Session = Depends(get_db),
    _=Depends(get_current_user),
):
    """Danh sách chu trình gần đây."""
    cycles = db.query(ReviewCycle).order_by(ReviewCycle.cycle_number.desc()).limit(limit).all()
    return [
        {
            "id": c.id,
            "cycle_number": c.cycle_number,
            "status": c.status.value,
            "files_scanned": c.files_scanned,
            "findings_count": c.findings_count,
            "critical_count": c.critical_count,
            "warning_count": c.warning_count,
            "started_at": c.started_at.isoformat() if c.started_at else None,
            "completed_at": c.completed_at.isoformat() if c.completed_at else None,
            "telegram_sent": c.telegram_sent,
            "error_msg": c.error_msg,
        }
        for c in cycles
    ]


@router.get("/cycles/{cycle_id}")
def get_cycle(cycle_id: int, db: Session = Depends(get_db), _=Depends(get_current_user)):
    """Chi tiết 1 chu trình."""
    c = db.query(ReviewCycle).filter(ReviewCycle.id == cycle_id).first()
    if not c:
        raise HTTPException(404, "Chu trình không tìm thấy")
    return {
        "id": c.id,
        "cycle_number": c.cycle_number,
        "status": c.status.value,
        "files_scanned": c.files_scanned,
        "findings_count": c.findings_count,
        "critical_count": c.critical_count,
        "warning_count": c.warning_count,
        "started_at": c.started_at.isoformat() if c.started_at else None,
        "aggregated_at": c.aggregated_at.isoformat() if c.aggregated_at else None,
        "judged_at": c.judged_at.isoformat() if c.judged_at else None,
        "completed_at": c.completed_at.isoformat() if c.completed_at else None,
        "telegram_sent": c.telegram_sent,
        "error_msg": c.error_msg,
        "has_summary": c.summary_id is not None,
        "has_verdict": c.verdict_id is not None,
    }


@router.get("/cycles/{cycle_id}/findings")
def get_findings(
    cycle_id: int,
    severity: Optional[str] = None,
    has_issues: Optional[bool] = None,
    db: Session = Depends(get_db),
    _=Depends(get_current_user),
):
    """
    Raw findings từ Worker cho 1 chu trình.
    Filter: ?severity=critical|warning|info|ok  &has_issues=true
    """
    import json as _json
    q = db.query(ReviewFinding).filter(ReviewFinding.cycle_id == cycle_id)
    if severity:
        from models.review import FindingSeverity
        try:
            q = q.filter(ReviewFinding.severity == FindingSeverity(severity))
        except ValueError:
            pass
    if has_issues is not None:
        q = q.filter(ReviewFinding.has_issues == has_issues)

    findings = q.order_by(ReviewFinding.severity.desc()).all()
    return [
        {
            "id": f.id,
            "source_path": f.source_path,
            "item_type": f.item_type.value,
            "severity": f.severity.value,
            "has_issues": f.has_issues,
            "summary_text": f.summary_text,
            "findings": safe_json_loads(f.findings_json, []),
            "created_at": f.created_at.isoformat() if f.created_at else None,
        }
        for f in findings
    ]


@router.get("/cycles/{cycle_id}/summary")
def get_summary(cycle_id: int, db: Session = Depends(get_db), _=Depends(get_current_user)):
    """Aggregator summary cho 1 chu trình."""
    import json as _json
    c = db.query(ReviewCycle).filter(ReviewCycle.id == cycle_id).first()
    if not c:
        raise HTTPException(404, "Chu trình không tìm thấy")
    if not c.summary_id:
        raise HTTPException(404, "Summary chưa có — chu trình chưa chạy xong Aggregator")

    s = db.query(ReviewSummary).filter(ReviewSummary.id == c.summary_id).first()
    return {
        "id": s.id,
        "cycle_number": s.cycle_number,
        "total_findings": s.total_findings,
        "unique_issues": s.unique_issues,
        "top_patterns": safe_json_loads(s.top_patterns_json, []),
        "created_at": s.created_at.isoformat() if s.created_at else None,
    }


@router.get("/cycles/{cycle_id}/verdict")
def get_verdict(cycle_id: int, db: Session = Depends(get_db), _=Depends(get_current_user)):
    """Judge verdict + proposals cho 1 chu trình."""
    import json as _json
    c = db.query(ReviewCycle).filter(ReviewCycle.id == cycle_id).first()
    if not c:
        raise HTTPException(404, "Chu trình không tìm thấy")
    if not c.verdict_id:
        raise HTTPException(404, "Verdict chưa có — Judge chưa chạy xong")

    v = db.query(ReviewVerdict).filter(ReviewVerdict.id == c.verdict_id).first()
    verdict_data = safe_json_loads(v.verdict_json, {})

    # Lấy proposals được tạo từ chu trình này
    from models.upgrade_proposal import UpgradeProposal
    proposals = db.query(UpgradeProposal).filter(
        UpgradeProposal.evidence.contains(f'"cycle_id": {cycle_id}')
    ).all()

    return {
        "id": v.id,
        "cycle_number": v.cycle_number,
        "overall_health": v.overall_health,
        "critical_count": v.critical_count,
        "warning_count": v.warning_count,
        "info_count": v.info_count,
        "executive_summary": verdict_data.get("executive_summary", ""),
        "critical": verdict_data.get("critical", []),
        "warning": verdict_data.get("warning", []),
        "info": verdict_data.get("info", []),
        "proposals_created": v.proposals_created,
        "proposals": [
            {
                "id": p.id,
                "title": p.title,
                "priority": p.priority.value,
                "status": p.status.value,
            }
            for p in proposals
        ],
        "telegram_sent_at": v.telegram_sent_at.isoformat() if v.telegram_sent_at else None,
        "created_at": v.created_at.isoformat() if v.created_at else None,
    }


# ─── LEARNING LOOP ────────────────────────────────────────────────────────────

@router.post("/proposals/{proposal_id}/learn")
async def record_learning(
    proposal_id: int,
    body: LearnRequest,
    db: Session = Depends(get_db),
    _=Depends(require_admin),
):
    """
    Lưu kết quả phê duyệt/từ chối vào learning table.

    Gọi sau khi Founder approve hoặc reject 1 proposal.
    Hệ thống học tránh false alarm tương tự lần sau.

    outcome: "approved_fixed" — vấn đề thực và đã sửa
             "rejected"       — false positive, không cần làm
    """
    learning = await judge.record_learning(
        db,
        proposal_id=proposal_id,
        outcome=body.outcome,
        rejection_reason=body.rejection_reason or "",
    )
    return {
        "status": "learned",
        "learning_id": learning.id,
        "false_positive": learning.false_positive,
        "pattern_tag": learning.pattern_tag,
    }


# ─── TEST TELEGRAM ────────────────────────────────────────────────────────────

@router.post("/test-telegram")
async def test_telegram(_=Depends(require_admin)):
    """Test gửi Telegram notification. Cần TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID trong .env"""
    if not telegram_service.is_configured():
        return {
            "sent": False,
            "reason": "Chưa cấu hình — thêm TELEGRAM_BOT_TOKEN và TELEGRAM_CHAT_ID vào .env",
        }
    sent = await telegram_service.send_message(
        "🤖 <b>NOVIVO GENESIS</b> — Test notification\n\nHệ thống AI Code Review đã hoạt động.",
        parse_mode="HTML",
    )
    return {"sent": sent}
