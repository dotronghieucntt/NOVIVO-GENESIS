"""
NOVIVO GENESIS — Observability Layer Router

Prefix: /api/observe

Tầng 1: /health · /metrics · /pipeline  — Health Monitoring (24/7)
Tầng 2: /evolution                        — Performance Analysis (tuần)
Tầng 3: /dna                              — DNA Diff / Changelog (tháng)
Tầng 4: /proposals                        — Upgrade Proposals (continuous)
Bonus:   /dashboard                        — Full 4-layer dashboard
         /prompt-stats                     — Token self-optimization report
         /override                         — Founder override (NLP → action)
"""
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from typing import Optional

from core.deps import get_db, get_current_user, require_admin
from services import observability_service
from services import prompt_optimizer_service

router = APIRouter(prefix="/api/observe", tags=["observability"])


class OverrideRequest(BaseModel):
    observation: str


class ApplyOverrideRequest(BaseModel):
    parsed:  dict
    author:  Optional[str] = "founder"


class RejectRequest(BaseModel):
    reason: str = ""
    author: Optional[str] = "founder"


class ApproveRequest(BaseModel):
    author: Optional[str] = "founder"


class ImplementRequest(BaseModel):
    notes:          Optional[str] = ""
    result_before:  Optional[dict] = None
    result_after:   Optional[dict] = None


# ─── TẦNG 1 — HEALTH MONITORING ──────────────────────────────────────────────

@router.get("/health")
def health(db: Session = Depends(get_db), _=Depends(get_current_user)):
    """Tầng 1 — Content health snapshot: counts + status per module."""
    return observability_service.get_health_snapshot(db)


@router.get("/metrics")
def metrics(days: int = 7, db: Session = Depends(get_db), _=Depends(get_current_user)):
    """
    Tầng 1 — Real API metrics từ PromptLog data.
    Chi phí ước tính ($) · Retry rate · Parse fail rate · Token trend.
    Alert nếu retry > 5%, parse fail > 3%, token đang tăng.
    """
    return observability_service.get_api_metrics(db, days=days)


@router.get("/pipeline")
def pipeline(db: Session = Depends(get_db), _=Depends(get_current_user)):
    """
    Tầng 1 — FFmpeg pipeline monitoring.
    Queue assembling / rough_cut backlog / generating count.
    Alert nếu queue > 5 videos.
    """
    return observability_service.get_pipeline_metrics(db)


# ─── TẦNG 2 — PERFORMANCE ANALYSIS ──────────────────────────────────────────

@router.get("/evolution")
def evolution(days: int = 7, db: Session = Depends(get_db), _=Depends(get_current_user)):
    """Tầng 2 — Evolution: kỳ này vs kỳ trước (delta per module + performance)."""
    return observability_service.get_evolution_report(db, days=days)


# ─── TẦNG 3 — DNA DIFF ────────────────────────────────────────────────────────

@router.get("/dna")
def dna_diff(days: int = 7, limit: int = 50, db: Session = Depends(get_db), _=Depends(get_current_user)):
    """Tầng 3 — DNA Diff: exact changelog — cái gì thay đổi, khi nào, tại sao."""
    return observability_service.get_dna_diff(db, days=days, limit=limit)


# ─── TẦNG 4 — UPGRADE PROPOSALS ──────────────────────────────────────────────

@router.get("/proposals")
def list_proposals(
    status:   Optional[str] = None,
    priority: Optional[str] = None,
    limit:    int = 50,
    db: Session = Depends(get_db),
    _=Depends(get_current_user),
):
    """
    Tầng 4 — Danh sách đề xuất nâng cấp.
    Filter: ?status=pending|approved|rejected|implemented
            ?priority=critical|high|medium|low
    """
    return observability_service.get_proposals(db, status=status, priority=priority, limit=limit)


@router.post("/proposals/generate")
def generate_proposals(db: Session = Depends(get_db), _=Depends(require_admin)):
    """
    Tầng 4 — Tự động phân tích data → tạo UpgradeProposal.
    Chạy thủ công hoặc schedule hàng tuần.
    Không tạo trùng nếu proposal tương tự đang pending.
    """
    return observability_service.auto_generate_proposals(db)


@router.post("/proposals/{proposal_id}/approve")
def approve_proposal(
    proposal_id: int,
    body: ApproveRequest,
    db: Session = Depends(get_db),
    _=Depends(require_admin),
):
    """Founder phê duyệt 1 đề xuất. Status: pending → approved."""
    try:
        return observability_service.approve_proposal(db, proposal_id, author=body.author or "founder")
    except ValueError as e:
        raise HTTPException(400, str(e))


@router.post("/proposals/{proposal_id}/reject")
def reject_proposal(
    proposal_id: int,
    body: RejectRequest,
    db: Session = Depends(get_db),
    _=Depends(require_admin),
):
    """Founder từ chối 1 đề xuất. Status: pending → rejected."""
    try:
        return observability_service.reject_proposal(db, proposal_id, reason=body.reason, author=body.author or "founder")
    except ValueError as e:
        raise HTTPException(400, str(e))


@router.patch("/proposals/{proposal_id}/implement")
def implement_proposal(
    proposal_id: int,
    body: ImplementRequest,
    db: Session = Depends(get_db),
    _=Depends(require_admin),
):
    """
    Đánh dấu đề xuất đã implement.
    Ghi result_before / result_after để đo lường hiệu quả.
    Nếu cả 2 có, hệ thống tự tính effectiveness_score.
    """
    try:
        return observability_service.mark_proposal_implemented(
            db, proposal_id,
            notes=body.notes or "",
            result_before=body.result_before,
            result_after=body.result_after,
        )
    except ValueError as e:
        raise HTTPException(400, str(e))


# ─── DASHBOARD (Full 4 tầng) ──────────────────────────────────────────────────

@router.get("/dashboard")
def full_dashboard(db: Session = Depends(get_db), _=Depends(get_current_user)):
    """
    Full dashboard kỹ thuật — kết hợp tất cả 4 tầng trong 1 call.

    Trả về:
      overall_status: healthy | warning | critical
      all_alerts:     danh sách cảnh báo cần xử lý ngay
      layer1_health:  content counts + API metrics + pipeline queue
      layer2_evolution: delta 7 ngày
      layer3_recent_changes: 10 thay đổi gần nhất
      layer4_proposals: đề xuất pending + summary by priority

    Dùng cho dashboard screen chính.
    """
    return observability_service.get_full_dashboard(db)


# ─── PULSE (ultra-lightweight badge counts) ───────────────────────────────────

@router.get("/pulse")
def pulse(db: Session = Depends(get_db), _=Depends(get_current_user)):
    """Ultra-lightweight pulse — badge counts cho dashboard header. Bao gồm proposals_pending."""
    return observability_service.get_pulse(db)


@router.get("/indicators")
def indicators(hours: int = 24, db: Session = Depends(get_db), _=Depends(get_current_user)):
    """
    Chỉ báo hoạt động module — module nào "chạy" trong orchestrator runs.

    Trả về per-module: status, count, calls (24h), last_activity, avg_chars,
    avg_duration, success_rate, active.
    + running[]: episodes đang mid-flow.
    + recent_runs[]: 10 PromptLog mới nhất + section_sizes breakdown.
    """
    return observability_service.get_module_indicators(db, hours=hours)


# ─── FOUNDER OVERRIDE ─────────────────────────────────────────────────────────

@router.post("/override/parse")
async def override_parse(body: OverrideRequest, _=Depends(require_admin)):
    """Parse a founder override command into structured action (NLP → JSON)."""
    return await observability_service.parse_founder_override(body.observation)


@router.post("/override/apply")
def override_apply(body: ApplyOverrideRequest, db: Session = Depends(get_db), _=Depends(require_admin)):
    """Apply a parsed override + log to ChangeLog."""
    return observability_service.apply_founder_override(db, body.parsed, author=body.author or "founder")


# ─── PROMPT STATS (Token self-optimization) ───────────────────────────────────

@router.get("/prompt-stats")
def prompt_stats(days: int = 30, db: Session = Depends(get_db), _=Depends(get_current_user)):
    """
    Tầng 5 — Prompt Self-Optimization Report.
    Token trend · Retry rates · Biggest sections (compression candidates).
    """
    return prompt_optimizer_service.get_optimization_report(db, days=days)
