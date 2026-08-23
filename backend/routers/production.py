"""
NOVIVO GENESIS Universe Engine — Production Router (Tầng 3: Nhà Máy Lắp Ráp)

Kiến trúc kiểm soát đầu ra — 5 bước:
  Bước 1: Máy tự kiểm checklist kỹ thuật (Layer 1 — Tự Động)
  Bước 2: Nhân viên nhìn Dashboard so sánh với mẫu (Layer 2 — So Sánh)
  Bước 3: Phân quyền cứng — không thể phá cấu trúc (Layer 3 — Permissions)
  Bước 4: Xuất xưởng → hệ thống ghi nhận reviewer (Layer 4 — Tracking)
  Bước 5: Data tự báo cáo ai làm tốt, ai có vấn đề (Layer 5 — Auto Report)

Endpoints:
  POST /api/production/pipeline/{episode_id}   — Start pipeline (admin)
  GET  /api/production/jobs                    — List jobs
  GET  /api/production/jobs/{job_id}           — Job detail
  GET  /api/production/episodes/{id}/assets    — List assets
  GET  /api/production/episodes/{id}/qc        — Layer 1: run QC checklist
  GET  /api/production/episodes/{id}/compare   — Layer 2: compare with best reference episode
  POST /api/production/episodes/{id}/approve   — Layer 3-4: approve only if QC passes
  GET  /api/production/rough-cut/{id}          — Rough cut path
  POST /api/production/episodes/{id}/publish   — Publish (admin)
  GET  /api/production/staff/report            — Layer 5: staff performance report (admin)
"""

import asyncio
import os
from typing import Optional
from datetime import datetime, timezone, timedelta

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query
from fastapi.responses import FileResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session
from sqlalchemy import func

from core.deps import get_current_user, require_admin, require_menu
from database import get_db
from models.user import User, UserRole
from models.universe import (
    Episode, EpisodeStatus,
    ProductionJob, JobStatus, JobType,
    ProductionAsset, PerformanceMetric,
)
from services import qc_service

router = APIRouter(prefix="/api/production", tags=["production"])


# ──────────────────────────────────────────────
# SCHEMAS
# ──────────────────────────────────────────────

class PipelineStartRequest(BaseModel):
    skip_assets: bool = False  # True = only run FFmpeg (assets already generated)


class ApproveRequest(BaseModel):
    review_notes: Optional[str] = None
    force:        bool = False   # Admin only: bypass QC block


# ──────────────────────────────────────────────
# HELPERS
# ──────────────────────────────────────────────

def _job_out(j: ProductionJob) -> dict:
    return {
        "id":          j.id,
        "episode_id":  j.episode_id,
        "job_type":    j.job_type.value,
        "status":      j.status.value,
        "progress":    j.progress,
        "log":         j.log,
        "error_msg":   j.error_msg,
        "started_at":  j.started_at.isoformat()  if j.started_at  else None,
        "finished_at": j.finished_at.isoformat() if j.finished_at else None,
        "created_at":  j.created_at.isoformat()  if j.created_at  else None,
    }


def _asset_out(a: ProductionAsset) -> dict:
    return {
        "id":          a.id,
        "episode_id":  a.episode_id,
        "asset_type":  a.asset_type.value,
        "scene_index": a.scene_index,
        "file_path":   a.file_path,
        "prompt":      a.prompt,
        "duration_ms": a.duration_ms,
        "status":      a.status.value,
        "error_msg":   a.error_msg,
        "created_at":  a.created_at.isoformat() if a.created_at else None,
    }


async def _run_pipeline_bg(episode_id: int, skip_assets: bool) -> None:
    """Background task wrapper — creates its own DB session."""
    from database import SessionLocal
    from services.ffmpeg_service import run_production_pipeline
    db = SessionLocal()
    try:
        await run_production_pipeline(db, episode_id, skip_assets=skip_assets)
        # Auto-assign a review task to the least-busy staff member
        try:
            from services.employee_workflow_service import auto_assign_review_task
            auto_assign_review_task(db, episode_id)
        except Exception as _ae:
            import logging
            logging.getLogger(__name__).warning(
                "[Production] auto_assign_review_task failed (non-fatal): %s", _ae
            )
    finally:
        db.close()


# ──────────────────────────────────────────────
# ENDPOINTS
# ──────────────────────────────────────────────

@router.post("/pipeline/{episode_id}", status_code=202)
async def start_pipeline(
    episode_id: int,
    body: PipelineStartRequest,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    """Kick off the Tầng 3 pipeline in the background. Returns 202 immediately."""
    ep = db.query(Episode).filter(Episode.id == episode_id).first()
    if not ep:
        raise HTTPException(404, "Episode not found")
    if ep.status not in (EpisodeStatus.scripted, EpisodeStatus.rough_cut):
        raise HTTPException(400, f"Episode status '{ep.status.value}' is not suitable for production (need scripted or rough_cut)")

    background_tasks.add_task(_run_pipeline_bg, episode_id, body.skip_assets)
    return {"message": "Production pipeline started", "episode_id": episode_id}


@router.get("/jobs")
def list_jobs(
    episode_id: Optional[int] = None,
    status: Optional[str] = None,
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    q = db.query(ProductionJob)
    if episode_id:
        q = q.filter(ProductionJob.episode_id == episode_id)
    if status:
        q = q.filter(ProductionJob.status == status)
    total = q.count()
    jobs = q.order_by(ProductionJob.created_at.desc()).offset(skip).limit(limit).all()
    return {"total": total, "items": [_job_out(j) for j in jobs]}


@router.get("/jobs/{job_id}")
def get_job(
    job_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    j = db.query(ProductionJob).filter(ProductionJob.id == job_id).first()
    if not j:
        raise HTTPException(404, "Job not found")
    return _job_out(j)


@router.get("/episodes/{episode_id}/assets")
def list_assets(
    episode_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    assets = db.query(ProductionAsset).filter(
        ProductionAsset.episode_id == episode_id
    ).order_by(ProductionAsset.scene_index).all()
    return [_asset_out(a) for a in assets]


@router.get("/rough-cut/{episode_id}")
def get_rough_cut_info(
    episode_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """Return the path to the rough-cut video if it exists."""
    from models.universe import AssetType
    asset = db.query(ProductionAsset).filter(
        ProductionAsset.episode_id == episode_id,
        ProductionAsset.asset_type == AssetType.rough_cut,
    ).first()
    if not asset:
        raise HTTPException(404, "No rough cut available for this episode yet")
    return {
        "episode_id": episode_id,
        "file_path":  asset.file_path,
        "status":     asset.status.value,
        "created_at": asset.created_at.isoformat() if asset.created_at else None,
    }


@router.get("/episodes/{episode_id}/video")
def stream_episode_video(
    episode_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """
    Phát / tải xuống rough_cut.mp4 của tập.
    Trả về FileResponse trực tiếp để nhân viên xem trong trình duyệt hoặc tải về.

    Workflow:
      1. Orchestrator sinh kịch bản → status = scripted
      2. POST /api/production/pipeline/{episode_id} → FFmpeg dựng → rough_cut.mp4
      3. GET  /api/production/episodes/{id}/video → xem file này
      4. GET  /api/production/episodes/{id}/qc → Layer 1 kiểm tra
      5. POST /api/production/episodes/{id}/approve → duyệt
      6. POST /api/production/episodes/{id}/publish → xuất bản
    """
    from models.universe import AssetType
    asset = db.query(ProductionAsset).filter(
        ProductionAsset.episode_id == episode_id,
        ProductionAsset.asset_type == AssetType.rough_cut,
    ).first()
    if not asset:
        raise HTTPException(404, "Tập chưa có video. Hãy chạy pipeline trước: POST /api/production/pipeline/{episode_id}")

    file_path = asset.file_path
    if not file_path or not os.path.isfile(file_path):
        raise HTTPException(404, f"File video không tìm thấy trên ổ đĩa: {file_path}")

    return FileResponse(
        path=file_path,
        media_type="video/mp4",
        filename=f"episode_{episode_id}_rough_cut.mp4",
        headers={"Content-Disposition": f"inline; filename=episode_{episode_id}_rough_cut.mp4"},
    )


# ──────────────────────────────────────────────
# LAYER 1 — QC CHECKLIST
# ──────────────────────────────────────────────

@router.get("/episodes/{episode_id}/qc")
def run_qc(
    episode_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """
    Layer 1 — Chạy QC checklist tự động.
    Trả về danh sách các điểm pass/fail.
    Nếu có critical fail → approve sẽ bị BLOCK.
    """
    return qc_service.run_qc_checks(db, episode_id)


# ──────────────────────────────────────────────
# LAYER 2 — COMPARISON DASHBOARD
# ──────────────────────────────────────────────

@router.get("/episodes/{episode_id}/compare")
def compare_episode(
    episode_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """
    Layer 2 — So sánh tập hiện tại với tập chuẩn mẫu (tập có view cao nhất trong cùng vũ trụ).
    Trả về 2 bộ dữ liệu + diff highlights để nhân viên chỉ nhìn vào điểm khác biệt.
    """
    ep = db.query(Episode).filter(Episode.id == episode_id).first()
    if not ep:
        raise HTTPException(404, "Episode not found")

    # Find best-performing episode in same universe (by views from PerformanceMetric)
    best_metric = (
        db.query(PerformanceMetric)
        .join(Episode, Episode.id == PerformanceMetric.episode_id)
        .filter(
            Episode.universe_id == ep.universe_id,
            Episode.id != episode_id,
            Episode.status == EpisodeStatus.published,
        )
        .order_by(PerformanceMetric.views.desc())
        .first()
    )

    def _ep_summary(e: Episode, metric=None) -> dict:
        timeline = e.timeline_json or []
        total_ms = sum(
            s.get("duration_ms", 0) for s in timeline if isinstance(s, dict)
        ) if isinstance(timeline, list) else 0
        scene_count = len(timeline) if isinstance(timeline, list) else 0
        max_still = max(
            (s.get("duration_ms", 0) for s in timeline if isinstance(s, dict)), default=0
        ) if isinstance(timeline, list) else 0
        return {
            "id":             e.id,
            "episode_number": e.episode_number,
            "title":          e.title,
            "hook_text":      e.hook_text,
            "scene_count":    scene_count,
            "total_duration_s": round(total_ms / 1000, 1),
            "max_still_ms":   max_still,
            "has_cliffhanger": any(
                sig in (e.hook_text or "").lower()
                for sig in ["?", "tiếp theo", "tập sau", "chờ xem"]
            ),
            "views":          metric.views if metric else None,
            "retention_3s":   metric.retention_3s if metric else None,
            "retention_30s":  metric.retention_30s if metric else None,
        }

    current_summary = _ep_summary(ep)

    if not best_metric:
        return {
            "current":   current_summary,
            "reference": None,
            "diff":      [],
            "note":      "Chưa có tập nào đã đăng với dữ liệu view — không thể so sánh",
        }

    ref_ep = db.query(Episode).filter(Episode.id == best_metric.episode_id).first()
    reference_summary = _ep_summary(ref_ep, best_metric)

    # Build diff highlights
    diffs = []
    c, r = current_summary, reference_summary

    if r["scene_count"] and c["scene_count"] != r["scene_count"]:
        delta = c["scene_count"] - r["scene_count"]
        diffs.append({
            "field": "Số cảnh",
            "current": c["scene_count"],
            "reference": r["scene_count"],
            "delta": delta,
            "flag": "warning" if abs(delta) >= 3 else "info",
            "message": f"Tập này có {abs(delta)} cảnh {'nhiều hơn' if delta > 0 else 'ít hơn'} tập mẫu",
        })

    if r["total_duration_s"] and c["total_duration_s"] != r["total_duration_s"]:
        delta = round(c["total_duration_s"] - r["total_duration_s"], 1)
        diffs.append({
            "field": "Thời lượng",
            "current": f"{c['total_duration_s']}s",
            "reference": f"{r['total_duration_s']}s",
            "delta": delta,
            "flag": "warning" if abs(delta) >= 15 else "info",
            "message": f"Thời lượng lệch {abs(delta)}s so với tập mẫu",
        })

    if r["max_still_ms"] is not None and c["max_still_ms"] > r["max_still_ms"]:
        diffs.append({
            "field": "Khung hình dài nhất",
            "current": f"{c['max_still_ms']}ms",
            "reference": f"{r['max_still_ms']}ms",
            "delta": c["max_still_ms"] - r["max_still_ms"],
            "flag": "warning" if c["max_still_ms"] > 2500 else "info",
            "message": "Tập này có cảnh đứng yên lâu hơn tập mẫu",
        })

    if r["has_cliffhanger"] and not c["has_cliffhanger"]:
        diffs.append({
            "field": "Cliffhanger",
            "current": "Không phát hiện",
            "reference": "Có",
            "delta": None,
            "flag": "warning",
            "message": "Tập mẫu có cliffhanger, tập này không phát hiện được",
        })

    return {
        "current":   current_summary,
        "reference": reference_summary,
        "diff":      diffs,
        "note":      f"So sánh với tập {ref_ep.episode_number} — {best_metric.views:,} views (best performer)",
    }


# ──────────────────────────────────────────────
# LAYER 3-4 — APPROVE (QC GATED)
# ──────────────────────────────────────────────

@router.post("/episodes/{episode_id}/approve")
def approve_episode(
    episode_id: int,
    body: ApproveRequest,
    background: BackgroundTasks,
    db: Session = Depends(get_db),
    user: User = Depends(require_menu("/production")),
):
    """
    Layer 3-4 — Xuất xưởng.
    Chỉ được approve khi QC checklist pass.
    Admin có thể dùng force=True để bypass — sẽ ghi chú cảnh báo.
    Staff không thể force.
    """
    ep = db.query(Episode).filter(Episode.id == episode_id).first()
    if not ep:
        raise HTTPException(404, "Episode not found")
    if ep.status != EpisodeStatus.rough_cut:
        raise HTTPException(400, f"Episode must be in 'rough_cut' status to approve (current: {ep.status.value})")

    # ── Layer 1: Run QC before allowing approve ────────────────────────────────
    qc_result = qc_service.run_qc_checks(db, episode_id)
    is_admin = user.role == UserRole.admin

    if not qc_result["passed"]:
        if body.force and is_admin:
            # Admin override — allowed but noted
            force_note = f"[ADMIN FORCE] QC failed: {qc_service.qc_summary_line(qc_result)}"
            body.review_notes = f"{force_note}\n{body.review_notes or ''}".strip()
        else:
            failed_checks = [
                c for c in qc_result["checks"]
                if c["severity"] == "critical" and not c["passed"]
            ]
            detail = " | ".join(c["message"] for c in failed_checks)
            raise HTTPException(
                422,
                detail=f"QC FAILED — {qc_result['critical_failed']} điểm critical chưa đạt. "
                       f"Không thể xuất xưởng. Trả về Agent sửa: {detail}"
            )

    # ── Layer 4: Record who approved + QC result in review_notes ──────────────
    qc_line = qc_service.qc_summary_line(qc_result)
    combined_notes = f"{qc_line}"
    if body.review_notes:
        combined_notes = f"{combined_notes}\n{body.review_notes}"

    ep.status      = EpisodeStatus.approved
    ep.reviewer_id = user.id
    ep.reviewed_at = datetime.now(timezone.utc)
    ep.review_notes = combined_notes
    ep.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(ep)

    # ── Auto-observe: QC accuracy skill for the reviewer ─────────────────────────
    # Score based on QC result: clean pass = +0.4, warnings = +0.1, forced = -0.3
    forced_override = body.force and is_admin and not qc_result["passed"]
    if forced_override:
        _obs_val = -0.3
    elif qc_result["warning_count"] == 0:
        _obs_val = 0.4
    else:
        _obs_val = max(0.1, 0.4 - qc_result["warning_count"] * 0.1)
    background.add_task(
        _observe_task_result,
        user.id, "qc_accuracy", _obs_val,
        f"Duyệt tập {episode_id}: QC {'FORCED' if forced_override else 'pass'}, {qc_result['warning_count']} warning",
    )

    # ── Activity Trail ────────────────────────────────────────────────────────
    try:
        from services import trail_service
        from models.trail import ActionType
        trail_service.record(
            db,
            actor_id    = user.id,
            action_type = ActionType.ai_override if forced_override else ActionType.staff_confirm,
            detail      = {
                "episode_id":  episode_id,
                "forced":      forced_override,
                "qc_passed":   qc_result["passed"],
                "qc_warnings": qc_result["warning_count"],
                "qc_summary":  qc_line,
            },
            summary = (
                f"⚡ {user.full_name or user.username} — Force override QC tập #{episode_id}"
                if forced_override else
                f"✅ {user.full_name or user.username} — Duyệt tập #{episode_id} (QC {qc_result['warning_count']} warning)"
            ),
            episode_id  = episode_id,
        )
    except Exception:
        pass  # Trail must never block

    return {
        "message":       "Episode approved and ready to publish",
        "episode_id":    episode_id,
        "status":        ep.status.value,
        "reviewed_at":   ep.reviewed_at.isoformat(),
        "reviewer":      user.username,
        "qc_passed":     qc_result["passed"],
        "qc_warnings":   qc_result["warning_count"],
        "forced":        forced_override,
    }


@router.post("/episodes/{episode_id}/publish", status_code=200)
def publish_episode(
    episode_id: int,
    background: BackgroundTasks,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    """Admin: mark an approved episode as Published."""
    ep = db.query(Episode).filter(Episode.id == episode_id).first()
    if not ep:
        raise HTTPException(404, "Episode not found")
    if ep.status != EpisodeStatus.approved:
        raise HTTPException(400, f"Episode must be 'approved' before publishing (current: {ep.status.value})")

    ep.status       = EpisodeStatus.published
    ep.published_at = datetime.now(timezone.utc)
    ep.updated_at   = datetime.now(timezone.utc)
    db.commit()

    # Auto-schedule learning loop check-ins (T+0, T+24h, T+7d)
    try:
        from services.learning_service import schedule_checkins as _sched_ci
        _sched_ci(db, episode_id)
    except Exception as _le:
        import logging
        logging.getLogger(__name__).warning("[Production] schedule_checkins failed (non-fatal): %s", _le)

    # Mạng Lưới Sống — mark timeline node happened after publish
    try:
        from services.timeline_service import update_node_after_publish as _tl_update
        _tl_update(db, ep.universe_id, ep.episode_number)
    except Exception as _tle:
        import logging
        logging.getLogger(__name__).warning("[Production] timeline update_node_after_publish failed (non-fatal): %s", _tle)

    # Immediately generate questions for T+0 check-in in background
    background.add_task(_gen_post_questions_bg, episode_id)

    return {"message": "Episode published", "episode_id": episode_id}


def _observe_task_result(user_id: int, skill_domain: str, value: float, notes: str):
    """Sync helper: record a SkillObservation from a production task outcome."""
    try:
        from database import SessionLocal
        from services.academy_service import record_observation
        from models.academy import ObservationSource
        db2 = SessionLocal()
        try:
            record_observation(
                db2,
                user_id      = user_id,
                skill_domain = skill_domain,
                value        = value,
                source       = ObservationSource.task_result,
                notes        = notes,
            )
        finally:
            db2.close()
    except Exception as _e:
        import logging
        logging.getLogger(__name__).warning("[Production] task observation failed: %s", _e)


async def _gen_post_questions_bg(episode_id: int):
    """Background: immediately generate questions for the T+0 check-in after publish."""
    import asyncio
    await asyncio.sleep(2)  # tiny delay so schedule_checkins DB writes settle
    from database import SessionLocal
    from models.learning import EpisodeCheckIn, CheckInTiming, CheckInStatus
    from services.learning_service import generate_questions
    db = SessionLocal()
    try:
        ci = db.query(EpisodeCheckIn).filter(
            EpisodeCheckIn.episode_id == episode_id,
            EpisodeCheckIn.timing == CheckInTiming.post,
            EpisodeCheckIn.status == CheckInStatus.pending,
        ).first()
        if ci and not ci.questions:
            await generate_questions(db, ci.id)
    except Exception as _e:
        import logging
        logging.getLogger(__name__).warning("[Production] T+0 question gen failed: %s", _e)
    finally:
        db.close()


# ──────────────────────────────────────────────
# LAYER 5 — STAFF PERFORMANCE REPORT
# ──────────────────────────────────────────────

@router.get("/staff/report")
def staff_report(
    days: int = Query(30, ge=1, le=365),
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    """
    Layer 5 — Báo cáo nhân viên tự động.
    Correlate mỗi reviewer với kết quả thực tế của tập họ đã xuất xưởng.
    Phát hiện pattern: ai bỏ qua lỗi nào, ai có tỷ lệ view thấp.
    """
    from models.user import User as UserModel

    cutoff = datetime.now(timezone.utc) - timedelta(days=days)

    # All episodes approved in the period
    approved_eps = (
        db.query(Episode)
        .filter(
            Episode.reviewer_id.isnot(None),
            Episode.reviewed_at >= cutoff,
        )
        .all()
    )

    if not approved_eps:
        return {"period_days": days, "staff": [], "note": "Không có tập nào được duyệt trong kỳ này"}

    # Group by reviewer
    reviewer_ids = list({ep.reviewer_id for ep in approved_eps})
    reviewers = db.query(UserModel).filter(UserModel.id.in_(reviewer_ids)).all()
    reviewer_map = {u.id: u for u in reviewers}

    # Collect metrics (7-day window after review date = expected upload date)
    ep_ids = [ep.id for ep in approved_eps]
    metrics = db.query(PerformanceMetric).filter(PerformanceMetric.episode_id.in_(ep_ids)).all()
    metric_map: dict[int, list] = {}
    for m in metrics:
        metric_map.setdefault(m.episode_id, []).append(m)

    staff_stats: dict[int, dict] = {}
    for ep in approved_eps:
        rid = ep.reviewer_id
        if rid not in staff_stats:
            u = reviewer_map.get(rid)
            staff_stats[rid] = {
                "reviewer_id":       rid,
                "username":          u.username if u else str(rid),
                "full_name":         u.full_name if u else "",
                "episodes_approved": 0,
                "episodes_with_data": 0,
                "total_views":       0,
                "avg_views":         0,
                "avg_retention_3s":  None,
                "force_override_count": 0,
                "episodes":          [],
            }

        s = staff_stats[rid]
        s["episodes_approved"] += 1

        ep_metrics = metric_map.get(ep.id, [])
        best_metric = max(ep_metrics, key=lambda m: m.views, default=None) if ep_metrics else None

        # Check if was force-approved (QC failed but admin pushed through)
        forced = bool(ep.review_notes and "[ADMIN FORCE]" in (ep.review_notes or ""))
        if forced:
            s["force_override_count"] += 1

        ep_entry = {
            "episode_id":     ep.id,
            "episode_number": ep.episode_number,
            "title":          ep.title,
            "reviewed_at":    ep.reviewed_at.isoformat() if ep.reviewed_at else None,
            "views":          best_metric.views if best_metric else None,
            "retention_3s":   best_metric.retention_3s if best_metric else None,
            "forced":         forced,
            "qc_notes":       ep.review_notes,
        }
        s["episodes"].append(ep_entry)

        if best_metric:
            s["episodes_with_data"] += 1
            s["total_views"] += best_metric.views or 0
            r3 = best_metric.retention_3s
            if r3 is not None:
                if s["avg_retention_3s"] is None:
                    s["avg_retention_3s"] = r3
                else:
                    n = s["episodes_with_data"]
                    s["avg_retention_3s"] = (s["avg_retention_3s"] * (n - 1) + r3) / n

    # Finalize averages + pattern detection
    results = []
    for s in staff_stats.values():
        n = s["episodes_with_data"]
        s["avg_views"] = round(s["total_views"] / n, 0) if n > 0 else None

        # Pattern detection
        patterns = []
        low_view_eps = [e for e in s["episodes"] if e["views"] is not None and e["views"] < 100_000]
        if len(low_view_eps) >= 2 and n >= 3:
            pct = round(len(low_view_eps) / n * 100)
            patterns.append({
                "type": "low_view_pattern",
                "severity": "warning" if pct < 60 else "critical",
                "message": f"{pct}% tập được duyệt dưới 100K view",
            })
        if s["force_override_count"] > 0:
            patterns.append({
                "type": "force_override",
                "severity": "warning",
                "message": f"Đã bypass QC {s['force_override_count']} lần (admin force)",
            })
        if s["avg_retention_3s"] is not None and s["avg_retention_3s"] < 60:
            patterns.append({
                "type": "low_hook_retention",
                "severity": "warning",
                "message": f"Retention 3s trung bình {s['avg_retention_3s']:.1f}% — dưới ngưỡng 70% (hook yếu)",
            })

        s["patterns"] = patterns
        results.append(s)

    results.sort(key=lambda s: -(s["total_views"] or 0))

    return {
        "period_days": days,
        "total_episodes_reviewed": len(approved_eps),
        "staff": results,
    }
