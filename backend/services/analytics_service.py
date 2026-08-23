"""
NOVIVO GENESIS Universe Engine — Analytics & Feedback Loop Service (Tầng 4: Vòng Lặp Tiến Hóa)

Responsibilities:
  1. Ingest performance metrics (manual entry or future scraper integration)
  2. Compute per-universe aggregated analytics
  3. Trigger self-correction when retention thresholds are breached
  4. Surface correction history so Founder can review
"""

import logging
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import func
from sqlalchemy.orm import Session

from models.universe import (
    Episode, EpisodeStatus,
    PerformanceMetric,
    SelfCorrectionLog,
    Universe,
)

logger = logging.getLogger(__name__)

# ──────────────────────────────────────────────
# THRESHOLDS (tunable via Bộ Luật Máu eventually)
# ──────────────────────────────────────────────

MIN_RETENTION_3S  = 70.0   # % — if below, trigger self-correction
MIN_RETENTION_30S = 40.0   # %
SELF_CORRECT_AFTER_N_EPISODES = 3  # Require at least N data points before correcting
MAX_DISLIKE_RATE  = 0.05   # 5% — dislikes/views above this → flag
MIN_NEG_COMMENT_COUNT = 10  # absolute negative comment count → flag
NEG_COMMENT_RATE  = 0.20   # 20% of total comments being negative → flag
VIEW_DROP_RATIO   = 0.50   # views below 50% of universe average → flag as anomaly


# ──────────────────────────────────────────────
# METRIC INGESTION
# ──────────────────────────────────────────────

async def ingest_metric(
    db: Session,
    episode_id: int,
    platform: str,
    data: dict[str, Any],
    trigger_correction: bool = True,
) -> PerformanceMetric:
    """
    Save a performance metric record for an episode.
    Optionally triggers the self-correction agent if KPIs are below threshold.
    """
    ep = db.query(Episode).filter(Episode.id == episode_id).first()
    if not ep:
        raise ValueError(f"Episode {episode_id} not found")

    metric = PerformanceMetric(
        episode_id        = episode_id,
        platform          = platform,
        video_url         = data.get("video_url"),
        views             = data.get("views", 0),
        likes             = data.get("likes", 0),
        dislikes          = data.get("dislikes"),
        comments          = data.get("comments", 0),
        negative_comment_count = data.get("negative_comment_count"),
        shares            = data.get("shares", 0),
        retention_3s      = data.get("retention_3s"),
        retention_30s     = data.get("retention_30s"),
        avg_watch_seconds = data.get("avg_watch_seconds"),
        drop_second       = data.get("drop_second"),
        ctr               = data.get("ctr"),
    )
    db.add(metric)
    db.commit()
    db.refresh(metric)
    logger.info(f"[Analytics] Ingested metric for episode {episode_id}: views={metric.views}")

    # ── Auto-index metric summary into Universe Memory ───────────────────────
    try:
        from services import universe_memory_service as memory
        uni = db.query(Universe).filter(Universe.id == ep.universe_id).first()
        slug = uni.slug if uni else str(ep.universe_id)
        summary = (
            f"Platform: {platform} | Views: {metric.views:,} | Likes: {metric.likes:,} | "
            f"Dislikes: {getattr(metric, 'dislikes', 0) or 0} | "
            f"Giữ chân 3s: {metric.retention_3s}% | 30s: {metric.retention_30s}% | "
            f"Avg watch: {metric.avg_watch_seconds}s | Drop tại giây: {metric.drop_second}"
        )
        memory.index_metric_summary(ep, summary, slug)
    except Exception as mem_err:
        logger.warning("[Analytics] Memory metric index failed (non-fatal): %s", mem_err)

    # ── Canvas Intelligence — Mảnh 1: Video performance → canvas pieces ────────
    try:
        from services.canvas_service import ingest_performance_metric as _canvas_ingest
        _canvas_ingest(db, episode_id, metric)
    except Exception as _ce:
        logger.warning("[Analytics] Canvas ingest failed (non-fatal): %s", _ce)

    if trigger_correction:
        await _maybe_trigger_correction(db, ep, metric)

    return metric


async def _maybe_trigger_correction(
    db: Session,
    ep: Episode,
    new_metric: PerformanceMetric,
) -> None:
    """
    Check all 4 auto-flag conditions:
      1. Retention drop (3s < 70% or 30s < 40%)
      2. View thấp bất thường (< 50% of universe average)
      3. Dislike rate cao (dislikes/views > 5%)
      4. Comment tiêu cực nhiều (negative_comment_count > threshold)
    Any triggered → self-correction + auto FailureEntry.
    """
    universe_episode_ids = [
        row[0] for row in
        db.query(Episode.id).filter(Episode.universe_id == ep.universe_id).all()
    ]
    metric_count = (
        db.query(func.count(PerformanceMetric.id))
        .filter(PerformanceMetric.episode_id.in_(universe_episode_ids))
        .scalar()
    )
    if metric_count < SELF_CORRECT_AFTER_N_EPISODES:
        logger.info(f"[Analytics] Only {metric_count} data points — waiting for {SELF_CORRECT_AFTER_N_EPISODES} before self-correction")
        return

    r3     = new_metric.retention_3s
    r30    = new_metric.retention_30s
    views  = new_metric.views or 0
    dislikes = getattr(new_metric, 'dislikes', None) or 0
    neg_comments = getattr(new_metric, 'negative_comment_count', None) or 0
    total_comments = new_metric.comments or 0

    flags = []

    # ── Flag 1: Retention drop ───────────────────────────────────────────────
    if (r3 is not None and r3 < MIN_RETENTION_3S) or (r30 is not None and r30 < MIN_RETENTION_30S):
        flags.append(("retention", f"retention_3s={r3}%, retention_30s={r30}%"))

    # ── Flag 2: View thấp bất thường (relative to universe average) ──────────
    if views > 0:
        all_metrics = db.query(PerformanceMetric).filter(
            PerformanceMetric.episode_id.in_(universe_episode_ids)
        ).all()
        view_vals = [m.views for m in all_metrics if m.views and m.id != new_metric.id]
        if len(view_vals) >= 2:
            avg_views = sum(view_vals) / len(view_vals)
            if avg_views > 0 and views < avg_views * VIEW_DROP_RATIO:
                flags.append(("low_views", f"views={views:,} chỉ bằng {views/avg_views*100:.0f}% TB ({avg_views:,.0f})"))

    # ── Flag 3: Dislike rate cao ──────────────────────────────────────────────
    if dislikes and views > 0:
        dislike_rate = dislikes / views
        if dislike_rate > MAX_DISLIKE_RATE:
            flags.append(("dislike", f"dislike rate={dislike_rate*100:.1f}% (ng­ưỡng {MAX_DISLIKE_RATE*100:.0f}%)"))

    # ── Flag 4: Comment tiêu cực nhiều ───────────────────────────────────────
    if neg_comments > 0:
        is_flagged = neg_comments >= MIN_NEG_COMMENT_COUNT
        if not is_flagged and total_comments > 0:
            is_flagged = (neg_comments / total_comments) >= NEG_COMMENT_RATE
        if is_flagged:
            flags.append(("neg_comment", f"{neg_comments} comment tiêu cực / {total_comments} tổng"))

    if not flags:
        logger.info(f"[Analytics] KPIs OK (3s={r3}%, 30s={r30}%, views={views:,}) — no correction needed")
        return

    flag_summary = " | ".join(f[1] for f in flags)
    logger.info(f"[Analytics] Flags triggered: {[f[0] for f in flags]} — {flag_summary}")

    # ── Trigger self-correction ───────────────────────────────────────────────
    from services.orchestrator_service import run_self_correction
    try:
        await run_self_correction(
            db,
            episode_id = ep.id,
            metrics = {
                "views":                 views,
                "likes":                 new_metric.likes,
                "dislikes":              dislikes,
                "comments":              total_comments,
                "negative_comment_count": neg_comments,
                "shares":                new_metric.shares,
                "retention_3s":          r3,
                "retention_30s":         r30,
                "avg_watch_seconds":     new_metric.avg_watch_seconds,
                "drop_second":           new_metric.drop_second,
                "ctr":                   new_metric.ctr,
                "flags":                 [f[0] for f in flags],
            },
        )
    except Exception as _sc_err:
        logger.warning("[Analytics] run_self_correction failed (non-fatal): %s", _sc_err)

    # ── Auto-flag each condition into Failure Library ─────────────────────────
    try:
        from services.failure_service import auto_flag_from_metric
        auto_flag_from_metric(db, ep, new_metric, flags=flags)
    except Exception as _flag_err:
        logger.warning("[Analytics] auto_flag_from_metric failed (non-fatal): %s", _flag_err)


# ──────────────────────────────────────────────
# ANALYTICS AGGREGATION
# ──────────────────────────────────────────────

def get_universe_analytics(db: Session, universe_id: int) -> dict[str, Any]:
    """
    Compute aggregated analytics for a Universe:
    - Total views, likes, comments, shares
    - Average retention at 3s and 30s
    - Best/worst performing episodes
    - Self-correction history
    """
    episodes = db.query(Episode).filter(Episode.universe_id == universe_id).all()
    ep_ids = [e.id for e in episodes]

    if not ep_ids:
        return {
            "universe_id": universe_id,
            "total_episodes": 0,
            "metrics": {},
            "corrections": [],
        }

    metrics = db.query(PerformanceMetric).filter(
        PerformanceMetric.episode_id.in_(ep_ids)
    ).all()

    if not metrics:
        return {
            "universe_id": universe_id,
            "total_episodes": len(episodes),
            "metrics": {},
            "corrections": [],
        }

    total_views    = sum(m.views for m in metrics)
    total_likes    = sum(m.likes for m in metrics)
    total_comments = sum(m.comments for m in metrics)
    total_shares   = sum(m.shares for m in metrics)

    r3_vals  = [m.retention_3s  for m in metrics if m.retention_3s  is not None]
    r30_vals = [m.retention_30s for m in metrics if m.retention_30s is not None]
    avg_r3   = sum(r3_vals)  / len(r3_vals)  if r3_vals  else None
    avg_r30  = sum(r30_vals) / len(r30_vals) if r30_vals else None

    # Best/worst by views
    ep_view_map: dict[int, int] = {}
    for m in metrics:
        ep_view_map[m.episode_id] = ep_view_map.get(m.episode_id, 0) + m.views
    best_ep_id  = max(ep_view_map, key=ep_view_map.get)  # type: ignore
    worst_ep_id = min(ep_view_map, key=ep_view_map.get)  # type: ignore
    ep_lookup = {e.id: e for e in episodes}

    corrections = (
        db.query(SelfCorrectionLog)
        .filter(SelfCorrectionLog.universe_id == universe_id)
        .order_by(SelfCorrectionLog.created_at.desc())
        .limit(10)
        .all()
    )

    return {
        "universe_id": universe_id,
        "total_episodes": len(episodes),
        "metrics": {
            "total_views":    total_views,
            "total_likes":    total_likes,
            "total_comments": total_comments,
            "total_shares":   total_shares,
            "avg_retention_3s":  round(avg_r3,  2) if avg_r3  is not None else None,
            "avg_retention_30s": round(avg_r30, 2) if avg_r30 is not None else None,
            "best_episode": {
                "id": best_ep_id,
                "number": ep_lookup[best_ep_id].episode_number if best_ep_id in ep_lookup else None,
                "title":  ep_lookup[best_ep_id].title          if best_ep_id in ep_lookup else None,
                "views":  ep_view_map[best_ep_id],
            },
            "worst_episode": {
                "id": worst_ep_id,
                "number": ep_lookup[worst_ep_id].episode_number if worst_ep_id in ep_lookup else None,
                "title":  ep_lookup[worst_ep_id].title          if worst_ep_id in ep_lookup else None,
                "views":  ep_view_map[worst_ep_id],
            },
        },
        "corrections": [
            {
                "id":          c.id,
                "analysis":    c.analysis,
                "rule_changed": c.rule_changed,
                "old_value":   c.old_value,
                "new_value":   c.new_value,
                "created_at":  c.created_at.isoformat(),
            }
            for c in corrections
        ],
    }


def get_global_analytics(db: Session) -> dict[str, Any]:
    """Dashboard-level analytics across all universes."""
    universes = db.query(Universe).all()
    total_eps = db.query(func.count(Episode.id)).scalar() or 0
    total_views = db.query(func.sum(PerformanceMetric.views)).scalar() or 0
    published_eps = (
        db.query(func.count(Episode.id))
        .filter(Episode.status == EpisodeStatus.published)
        .scalar() or 0
    )

    # Batch per-universe episode counts + view sums (thay vì 2 query/universe — tránh N+1)
    ep_counts = dict(
        db.query(Episode.universe_id, func.count(Episode.id))
        .group_by(Episode.universe_id)
        .all()
    )
    view_sums = dict(
        db.query(Episode.universe_id, func.sum(PerformanceMetric.views))
        .join(PerformanceMetric, PerformanceMetric.episode_id == Episode.id)
        .group_by(Episode.universe_id)
        .all()
    )

    universe_summaries = []
    for u in universes:
        universe_summaries.append({
            "id":       u.id,
            "name":     u.name,
            "slug":     u.slug,
            "status":   u.status.value,
            "episodes": ep_counts.get(u.id, 0),
            "views":    view_sums.get(u.id) or 0,
            "conflict_level": u.conflict_level,
        })

    return {
        "total_universes": len(universes),
        "total_episodes":  total_eps,
        "published_episodes": published_eps,
        "total_views":    total_views,
        "universes":      universe_summaries,
    }
