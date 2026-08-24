"""
NOVIVO GENESIS Universe Engine — Analytics Router (Tầng 4: Vòng Lặp Tiến Hóa)

Endpoints:
  POST /api/analytics/metrics/{episode_id}       — Ingest performance metrics (manual or scraper)
  GET  /api/analytics/metrics/{episode_id}       — Get metrics for an episode
  GET  /api/analytics/universe/{universe_id}     — Aggregated analytics for a universe
  GET  /api/analytics/global                     — Cross-universe dashboard stats
  GET  /api/analytics/corrections                — Self-correction log
  POST /api/analytics/self-correct/{episode_id}  — Manually trigger self-correction
"""

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session

from core.deps import get_current_user, require_admin
from database import get_db
from core.http_errors import from_value_error
from core.ai_errors import ai_http_error
from models.user import User
from models.universe import PerformanceMetric, SelfCorrectionLog, Episode

router = APIRouter(prefix="/api/analytics", tags=["analytics"])


# ──────────────────────────────────────────────
# SCHEMAS
# ──────────────────────────────────────────────

class MetricIngest(BaseModel):
    platform:               str = "youtube_shorts"
    video_url:              Optional[str] = None
    views:                  int = 0
    likes:                  int = 0
    dislikes:               Optional[int] = None          # Dislike count (where platform exposes it)
    comments:               int = 0
    negative_comment_count: Optional[int] = None          # Manually enter: how many comments were negative
    shares:                 int = 0
    retention_3s:           Optional[float] = None  # percentage 0-100
    retention_30s:          Optional[float] = None
    avg_watch_seconds:      Optional[float] = None
    drop_second:            Optional[int]   = None
    ctr:                    Optional[float] = None
    trigger_correction:     bool = True


# ──────────────────────────────────────────────
# HELPERS
# ──────────────────────────────────────────────

def _metric_out(m: PerformanceMetric) -> dict:
    return {
        "id":                    m.id,
        "episode_id":            m.episode_id,
        "platform":              m.platform,
        "video_url":             m.video_url,
        "views":                 m.views,
        "likes":                 m.likes,
        "dislikes":              getattr(m, 'dislikes', None),
        "comments":              m.comments,
        "negative_comment_count": getattr(m, 'negative_comment_count', None),
        "shares":                m.shares,
        "retention_3s":          m.retention_3s,
        "retention_30s":         m.retention_30s,
        "avg_watch_seconds":     m.avg_watch_seconds,
        "drop_second":           m.drop_second,
        "ctr":                   m.ctr,
        "scraped_at":            m.scraped_at.isoformat() if m.scraped_at else None,
    }


def _correction_out(c: SelfCorrectionLog) -> dict:
    return {
        "id":           c.id,
        "universe_id":  c.universe_id,
        "episode_id":   c.trigger_ep_id,
        "analysis":     c.analysis,
        "rule_changed": c.rule_changed,
        "old_value":    c.old_value,
        "new_value":    c.new_value,
        "applied":      c.applied,
        "created_at":   c.created_at.isoformat() if c.created_at else None,
    }


# ──────────────────────────────────────────────
# ENDPOINTS
# ──────────────────────────────────────────────

@router.post("/metrics/{episode_id}", status_code=201)
async def ingest_metric(
    episode_id: int,
    body: MetricIngest,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """Save performance metrics for an episode and optionally trigger self-correction."""
    from services.analytics_service import ingest_metric as _ingest
    try:
        metric = await _ingest(
            db,
            episode_id       = episode_id,
            platform         = body.platform,
            data             = body.model_dump(exclude={"platform", "trigger_correction"}),
            trigger_correction = body.trigger_correction,
        )
    except ValueError as e:
        # 404 chỉ đúng khi bản ghi không tồn tại; giá trị sai phải là 422.
        raise from_value_error(e)
    return _metric_out(metric)


@router.get("/metrics/{episode_id}")
def get_metrics(
    episode_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    metrics = db.query(PerformanceMetric).filter(
        PerformanceMetric.episode_id == episode_id
    ).order_by(PerformanceMetric.scraped_at.desc()).all()
    return [_metric_out(m) for m in metrics]


@router.get("/universe/{universe_id}")
def universe_analytics(
    universe_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    from services.analytics_service import get_universe_analytics
    return get_universe_analytics(db, universe_id)


@router.get("/global")
def global_analytics(
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    from services.analytics_service import get_global_analytics
    return get_global_analytics(db)


@router.get("/corrections")
def list_corrections(
    universe_id: Optional[int] = None,
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    q = db.query(SelfCorrectionLog)
    if universe_id:
        q = q.filter(SelfCorrectionLog.universe_id == universe_id)
    total = q.count()
    items = q.order_by(SelfCorrectionLog.created_at.desc()).offset(skip).limit(limit).all()
    return {"total": total, "items": [_correction_out(c) for c in items]}


@router.post("/self-correct/{episode_id}")
async def manual_self_correct(
    episode_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    """Manually trigger the self-correction agent for an episode using its latest metrics."""
    from services.orchestrator_service import run_self_correction

    ep = db.query(Episode).filter(Episode.id == episode_id).first()
    if not ep:
        raise HTTPException(404, "Episode not found")

    latest = (
        db.query(PerformanceMetric)
        .filter(PerformanceMetric.episode_id == episode_id)
        .order_by(PerformanceMetric.scraped_at.desc())
        .first()
    )
    if not latest:
        raise HTTPException(400, "No metrics found for this episode — ingest metrics first")

    try:
        log = await run_self_correction(db, episode_id, metrics={
            "views":             latest.views,
            "likes":             latest.likes,
            "comments":          latest.comments,
            "shares":            latest.shares,
            "retention_3s":      latest.retention_3s,
            "retention_30s":     latest.retention_30s,
            "avg_watch_seconds": latest.avg_watch_seconds,
            "drop_second":       latest.drop_second,
            "ctr":               latest.ctr,
        })
    except ValueError as e:
        # unparseable AI output
        raise HTTPException(422, str(e))
    except Exception as e:
        raise ai_http_error(e, "chạy tự hiệu chỉnh")
    if not log:
        raise HTTPException(404, f"Không tìm thấy tập id={episode_id}")
    return _correction_out(log)


# ──────────────────────────────────────────────
# MEMORY / RAG ADMIN ENDPOINTS
# ──────────────────────────────────────────────

@router.get("/memory/stats")
def memory_stats(
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    """Return stats about what's indexed in the Universe Memory RAG collection."""
    from services.universe_memory_service import get_memory_stats
    return get_memory_stats()


@router.post("/memory/reindex/{universe_id}")
def reindex_universe_memory(
    universe_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    """Full re-index of all memory for a specific universe."""
    from services.universe_memory_service import reindex_universe
    counts = reindex_universe(db, universe_id)
    return {"status": "ok", "indexed": counts, "universe_id": universe_id}


@router.post("/memory/reindex-all")
async def reindex_all_memory(
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    """Full re-index across ALL universes. May take a while."""
    from services.universe_memory_service import reindex_all
    counts = await reindex_all(db)
    return {"status": "ok", "indexed": counts}


@router.post("/memory/query")
async def query_memory(
    query: str,
    universe_id: Optional[int] = None,
    doc_types: Optional[str] = None,
    n_results: int = 5,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    """Debug endpoint — run a raw semantic query against the Universe Memory."""
    from services.universe_memory_service import query_memory as _qm
    types = [t.strip() for t in doc_types.split(",")] if doc_types else None
    results = _qm(query, universe_id=universe_id, doc_types=types, n_results=n_results)
    return {"query": query, "results": results}
