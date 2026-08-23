"""
NOVIVO GENESIS — Canvas Intelligence Service

"Bức tranh ghép" — mỗi Vũ trụ là 1 bức tranh đang hoàn thiện.
Mỗi ngày = 1 mảnh ghép. Mỗi video = 1 nét vẽ.

3 nguồn mảnh ghép:
  Mảnh 1 — video_performance : kết quả video (view/retention → bright/dim)
  Mảnh 2 — staff_confirmation: nhân viên xác nhận chi tiết sau đăng
  Mảnh 3 — time_passage      : ngày trôi qua, ghi nhận không kể có video hay không

Kết quả:
  → Agent đọc canvas gap → "Hôm nay thiếu mảng cảm xúc X → sinh kịch bản có X"
  → Founder thấy bức tranh → biết Universe đang thiếu gì
  → Hệ thống học từ CÁCH nhân viên bấm nút
"""

import logging
import threading
from datetime import datetime, timezone
from typing import Optional
from sqlalchemy.orm import Session
from sqlalchemy import func

from models.universe import (
    Universe, Episode, PerformanceMetric,
    UniverseCanvas, CanvasPiece, StaffConfirmation,
    PieceSource, PieceColor,
    CANVAS_DIMENSIONS, CANVAS_DIM_KEYS, _default_canvas,
)

logger = logging.getLogger(__name__)

# Serializes record_daily_pulse() across threads within this process. The
# "already pulsed today?" check and the per-universe piece insert are not one
# atomic DB transaction (add_piece commits per-piece), so two overlapping
# callers (the startup scheduler in main.py + an admin's manual "Daily Pulse"
# click, or two manual clicks) could otherwise both pass the check for the
# same universe before either commits, double-counting day_count. The lock
# only protects same-process races; it's not a substitute for a DB-level
# uniqueness guarantee, but covers the realistic single-process deployment.
_daily_pulse_lock = threading.Lock()


# ─── Canvas state management ──────────────────────────────────────────────────

def _get_or_create_canvas(db: Session, universe_id: int) -> UniverseCanvas:
    canvas = db.query(UniverseCanvas).filter(UniverseCanvas.universe_id == universe_id).first()
    if not canvas:
        canvas = UniverseCanvas(universe_id=universe_id, dimensions=_default_canvas())
        db.add(canvas)
        db.commit()
        db.refresh(canvas)
    return canvas


def _compute_total_completion(dims: dict) -> float:
    """
    Weighted completion — each dimension has a target (from CANVAS_DIMENSIONS).
    Completion = avg(min(fill / target, 1.0)) across all dimensions.
    """
    if not dims:
        return 0.0
    targets = {d["key"]: d["target"] for d in CANVAS_DIMENSIONS}
    scores = []
    for key in CANVAS_DIM_KEYS:
        fill   = dims.get(key, 0.0)
        target = targets.get(key, 1.0)
        scores.append(min(fill / target, 1.0) if target > 0 else 0.0)
    return round(sum(scores) / len(scores), 4) if scores else 0.0


def _clamp(v: float) -> float:
    return max(0.0, min(1.0, v))


def _apply_piece_to_canvas(canvas: UniverseCanvas, dim_key: str, delta: float) -> None:
    dims = dict(canvas.dimensions or _default_canvas())
    dims[dim_key] = _clamp(dims.get(dim_key, 0.0) + delta)
    canvas.dimensions    = dims
    canvas.total_completion = _compute_total_completion(dims)
    canvas.piece_count   = (canvas.piece_count or 0) + 1


# ─── Add a piece ──────────────────────────────────────────────────────────────

def add_piece(
    db: Session,
    universe_id: int,
    source: PieceSource,
    dimension_key: str,
    value_delta: float,
    reason: str = "",
    color: PieceColor = PieceColor.neutral,
    episode_id: Optional[int] = None,
    data_snapshot: Optional[dict] = None,
) -> CanvasPiece:
    canvas = _get_or_create_canvas(db, universe_id)
    _apply_piece_to_canvas(canvas, dimension_key, value_delta)

    piece = CanvasPiece(
        universe_id   = universe_id,
        episode_id    = episode_id,
        source        = source,
        color         = color,
        dimension_key = dimension_key,
        value_delta   = value_delta,
        reason        = reason,
        data_snapshot = data_snapshot,
    )
    db.add(piece)
    db.commit()
    db.refresh(piece)
    return piece


def add_multiple_pieces(db: Session, universe_id: int, pieces: list[dict]) -> list[CanvasPiece]:
    """
    Add several pieces at once (e.g. from staff confirmation).
    pieces = [{"dimension_key":..., "value_delta":..., "color":..., "reason":..., "source":...}]
    """
    canvas = _get_or_create_canvas(db, universe_id)
    result = []
    for p in pieces:
        _apply_piece_to_canvas(canvas, p["dimension_key"], p["value_delta"])
        piece = CanvasPiece(
            universe_id   = universe_id,
            episode_id    = p.get("episode_id"),
            source        = p.get("source", PieceSource.system_analysis),
            color         = p.get("color", PieceColor.neutral),
            dimension_key = p["dimension_key"],
            value_delta   = p["value_delta"],
            reason        = p.get("reason", ""),
            data_snapshot = p.get("data_snapshot"),
        )
        db.add(piece)
        result.append(piece)
    db.commit()
    return result


# ─── Staff confirmation → canvas pieces ───────────────────────────────────────

def submit_staff_confirmation(
    db: Session,
    episode_id: int,
    data: dict,
    confirmed_by_id: Optional[int] = None,
) -> StaffConfirmation:
    """
    Process staff confirmation → auto-generate canvas pieces.
    Each confirmed field = 1 data point = 1 canvas piece.
    """
    ep = db.query(Episode).filter(Episode.id == episode_id).first()
    if not ep:
        raise ValueError(f"Episode {episode_id} not found")

    # Create or update confirmation record
    conf = db.query(StaffConfirmation).filter(StaffConfirmation.episode_id == episode_id).first()
    if not conf:
        conf = StaffConfirmation(episode_id=episode_id)
        db.add(conf)

    conf.confirmed_by       = confirmed_by_id
    conf.posted_on_time     = data.get("posted_on_time")
    conf.actual_post_time   = data.get("actual_post_time")
    conf.thumbnail_chosen   = data.get("thumbnail_chosen")
    conf.thumbnail_notes    = data.get("thumbnail_notes")
    conf.view_2h            = data.get("view_2h")
    conf.view_target_2h     = data.get("view_target_2h")
    conf.view_velocity      = data.get("view_velocity")
    conf.comment_sentiment  = data.get("comment_sentiment")
    conf.comment_notes      = data.get("comment_notes")
    conf.questions_about    = data.get("questions_about")
    conf.issues_encountered = data.get("issues_encountered")
    conf.what_worked        = data.get("what_worked")
    db.commit()

    # Derive canvas pieces from confirmation
    pieces = []
    view_2h       = data.get("view_2h")
    view_target   = data.get("view_target_2h")
    sentiment     = data.get("comment_sentiment")
    posted_ontime = data.get("posted_on_time")
    questions     = data.get("questions_about", "")
    what_worked   = data.get("what_worked", "")

    # View velocity → xung_dot (conflict/engagement energy) + lien_ket
    if view_2h is not None and view_target:
        ratio = view_2h / max(view_target, 1)
        if ratio >= 1.2:
            pieces.append({
                "dimension_key": "xung_dot",
                "value_delta": 0.05,
                "color": PieceColor.bright,
                "reason": f"View 2h vượt target {ratio:.0%} — episode có năng lượng mạnh",
                "source": PieceSource.staff_confirmation,
                "data_snapshot": {"view_2h": view_2h, "target": view_target},
            })
            pieces.append({
                "dimension_key": "lien_ket",
                "value_delta": 0.03,
                "color": PieceColor.bright,
                "reason": "View velocity cao — khán giả phản hồi tốt",
                "source": PieceSource.staff_confirmation,
            })
        elif ratio < 0.6:
            pieces.append({
                "dimension_key": "lien_ket",
                "value_delta": -0.02,
                "color": PieceColor.dim,
                "reason": f"View 2h chỉ đạt {ratio:.0%} target — kết nối yếu",
                "source": PieceSource.staff_confirmation,
            })

    # Comment sentiment → cam_xuc + lien_ket
    if sentiment == "positive":
        pieces.append({
            "dimension_key": "cam_xuc_vui",
            "value_delta": 0.03,
            "color": PieceColor.bright,
            "reason": "Comment tích cực — cảm xúc vui được kích hoạt",
            "source": PieceSource.staff_confirmation,
        })
        pieces.append({
            "dimension_key": "lien_ket",
            "value_delta": 0.04,
            "color": PieceColor.bright,
            "reason": "Khán giả comment nhiều + tích cực = kết nối cao",
            "source": PieceSource.staff_confirmation,
        })
    elif sentiment == "negative":
        pieces.append({
            "dimension_key": "lien_ket",
            "value_delta": -0.03,
            "color": PieceColor.dim,
            "reason": "Comment tiêu cực — cần điều chỉnh nội dung",
            "source": PieceSource.staff_confirmation,
        })

    # Questions about character/story → bi_an (mystery)
    if questions and len(questions) > 10:
        pieces.append({
            "dimension_key": "bi_an",
            "value_delta": 0.04,
            "color": PieceColor.bright,
            "reason": f"Khán giả hỏi: '{questions[:80]}...' — bí ẩn đang cuốn hút",
            "source": PieceSource.staff_confirmation,
        })

    # Posted on time → nhip_do (pacing discipline)
    if posted_ontime is True:
        pieces.append({
            "dimension_key": "nhip_do",
            "value_delta": 0.01,
            "color": PieceColor.bright,
            "reason": "Đăng đúng giờ — nhịp sản xuất ổn định",
            "source": PieceSource.staff_confirmation,
        })
    elif posted_ontime is False:
        pieces.append({
            "dimension_key": "nhip_do",
            "value_delta": -0.02,
            "color": PieceColor.dim,
            "reason": "Đăng trễ — cần buffer thêm thời gian",
            "source": PieceSource.staff_confirmation,
        })

    if pieces:
        add_multiple_pieces(db, ep.universe_id, [
            dict(p, episode_id=episode_id) for p in pieces
        ])

    return conf


# ─── Video performance → canvas ───────────────────────────────────────────────

def ingest_performance_metric(db: Session, episode_id: int, metric: PerformanceMetric) -> None:
    """
    Called when a performance metric is saved.
    Maps metric signals to canvas dimension deltas.
    """
    ep = db.query(Episode).filter(Episode.id == episode_id).first()
    if not ep:
        return

    pieces = []
    views  = metric.views or 0
    ret_3s = metric.retention_3s   # % who watched past 3s
    ret_30 = metric.retention_30s
    shares = metric.shares or 0

    # View count signal → tang_truong (growth/momentum)
    if views > 500_000:
        pieces.append({
            "dimension_key": "tang_truong",
            "value_delta": 0.06,
            "color": PieceColor.bright,
            "reason": f"{views:,} view — Universe đang tăng trưởng mạnh",
            "source": PieceSource.video_performance,
        })
    elif views > 100_000:
        pieces.append({
            "dimension_key": "tang_truong",
            "value_delta": 0.03,
            "color": PieceColor.bright,
            "reason": f"{views:,} view — tốt",
            "source": PieceSource.video_performance,
        })
    elif views < 10_000:
        pieces.append({
            "dimension_key": "tang_truong",
            "value_delta": -0.02,
            "color": PieceColor.dim,
            "reason": f"{views:,} view — thấp hơn kỳ vọng",
            "source": PieceSource.video_performance,
        })

    # Retention 3s → hook strength → xung_dot
    if ret_3s is not None:
        if ret_3s >= 0.7:
            pieces.append({
                "dimension_key": "xung_dot",
                "value_delta": 0.04,
                "color": PieceColor.bright,
                "reason": f"Retention 3s = {ret_3s:.0%} — hook mạnh",
                "source": PieceSource.video_performance,
            })
        elif ret_3s < 0.4:
            pieces.append({
                "dimension_key": "xung_dot",
                "value_delta": -0.03,
                "color": PieceColor.dim,
                "reason": f"Retention 3s = {ret_3s:.0%} — hook yếu",
                "source": PieceSource.video_performance,
            })

    # Retention 30s → cam_xuc_cang (tension hold)
    if ret_30 is not None:
        if ret_30 >= 0.5:
            pieces.append({
                "dimension_key": "cam_xuc_cang",
                "value_delta": 0.04,
                "color": PieceColor.bright,
                "reason": f"Retention 30s = {ret_30:.0%} — căng thẳng giữ chân tốt",
                "source": PieceSource.video_performance,
            })
        elif ret_30 < 0.25:
            pieces.append({
                "dimension_key": "cam_xuc_cang",
                "value_delta": -0.02,
                "color": PieceColor.dim,
                "reason": f"Retention 30s = {ret_30:.0%} — mất sức căng ở giữa",
                "source": PieceSource.video_performance,
            })

    # Shares → lien_ket (viral / connection)
    if shares > 1000:
        pieces.append({
            "dimension_key": "lien_ket",
            "value_delta": 0.05,
            "color": PieceColor.bright,
            "reason": f"{shares:,} shares — nội dung được lan truyền",
            "source": PieceSource.video_performance,
        })

    if pieces:
        add_multiple_pieces(db, ep.universe_id, [
            dict(p, episode_id=episode_id) for p in pieces
        ])


# ─── Time passage ─────────────────────────────────────────────────────────────

def record_daily_pulse(db: Session) -> int:
    """
    Called once per day (e.g. via scheduler/warmup), or manually via the admin
    "Daily Pulse" button in Canvas. Idempotent per calendar day (UTC): a universe
    that already has a time_passage piece recorded today is skipped, so repeated
    same-thread calls (or the button pressed again after the first finished)
    never double-count the same day. The "already pulsed?" check and the
    per-universe write are also serialized across threads via a process-wide
    lock, so the automatic startup scheduler racing an admin's manual click (or
    two manual clicks) can't both pass the check before either commits.
    For every active universe not yet pulsed today, record that another day has passed.
    If no episode was published today → dim piece on nhip_do.
    Returns count of universes actually processed (newly pulsed) today.
    """
    with _daily_pulse_lock:
        from models.universe import UniverseStatus
        universes = db.query(Universe).filter(Universe.status == UniverseStatus.active).all()
        today = datetime.now(timezone.utc).date()
        today_start = datetime(today.year, today.month, today.day, tzinfo=timezone.utc)

        processed = 0
        for u in universes:
            # Skip universes already pulsed today — guards against the manual trigger
            # double-counting a day the automatic startup pulse (or an earlier manual
            # click) already recorded.
            already_pulsed_today = db.query(CanvasPiece).filter(
                CanvasPiece.universe_id == u.id,
                CanvasPiece.source == PieceSource.time_passage,
                CanvasPiece.created_at >= today_start,
            ).first()
            if already_pulsed_today:
                continue

            canvas = _get_or_create_canvas(db, u.id)
            canvas.day_count = (canvas.day_count or 0) + 1

            # Check if any episode published today
            published_today = db.query(Episode).filter(
                Episode.universe_id == u.id,
                Episode.published_at >= today_start,
            ).count()

            if published_today > 0:
                add_piece(
                    db, u.id,
                    source=PieceSource.time_passage,
                    dimension_key="nhip_do",
                    value_delta=0.01,
                    color=PieceColor.bright,
                    reason=f"Ngày {canvas.day_count} — {published_today} tập được đăng đúng hẹn",
                )
            else:
                add_piece(
                    db, u.id,
                    source=PieceSource.time_passage,
                    dimension_key="nhip_do",
                    value_delta=-0.01,
                    color=PieceColor.dim,
                    reason=f"Ngày {canvas.day_count} — không có tập nào được đăng",
                )
            processed += 1
        db.commit()
        return processed


# ─── Gap analysis ─────────────────────────────────────────────────────────────

def get_gap_analysis(db: Session, universe_id: int) -> list[dict]:
    """
    Returns dimensions sorted by "gap" (how far from target).
    Most-needed first. Used by Orchestrator to guide episode focus.
    """
    canvas = _get_or_create_canvas(db, universe_id)
    dims   = canvas.dimensions or _default_canvas()
    targets = {d["key"]: d["target"] for d in CANVAS_DIMENSIONS}
    meta    = {d["key"]: d for d in CANVAS_DIMENSIONS}

    gaps = []
    for key in CANVAS_DIM_KEYS:
        fill   = dims.get(key, 0.0)
        target = targets[key]
        gap    = max(0.0, target - fill)
        pct_complete = min(fill / target, 1.0) if target > 0 else 1.0
        gaps.append({
            "key":          key,
            "label":        meta[key]["label"],
            "emoji":        meta[key]["emoji"],
            "fill":         round(fill, 3),
            "target":       target,
            "gap":          round(gap, 3),
            "pct_complete": round(pct_complete * 100, 1),
        })

    gaps.sort(key=lambda x: x["gap"], reverse=True)  # Biggest gap first
    return gaps


# ─── Universe stats for canvas card ───────────────────────────────────────────

def _get_universe_stats(db: Session, universe_id: int) -> dict:
    """
    Returns the "Đã có X video, Y view trung bình, Đã học Z điều, W điều cần tránh" stats.
    - lessons_learned: count of StructuredLesson for this universe (universe-scoped knowledge)
    - failures_recorded: count of FailureEntry for this universe
    """
    from models.universe import FailureEntry
    from models.learning import StructuredLesson
    from sqlalchemy import func as sqlfunc

    episode_count = db.query(Episode).filter(Episode.universe_id == universe_id).count()

    avg_views_row = (
        db.query(sqlfunc.avg(PerformanceMetric.views))
        .join(Episode, Episode.id == PerformanceMetric.episode_id)
        .filter(Episode.universe_id == universe_id, PerformanceMetric.views != None)
        .scalar()
    )
    avg_views = round(avg_views_row) if avg_views_row else 0

    # Lessons = structured lessons that AI extracted from check-ins for this universe
    lessons_learned = db.query(StructuredLesson).filter(
        StructuredLesson.universe_id == universe_id,
    ).count()

    failures_recorded = db.query(FailureEntry).filter(
        FailureEntry.universe_id == universe_id,
    ).count()

    return {
        "episode_count":    episode_count,
        "avg_views":        avg_views,
        "lessons_learned":  lessons_learned,
        "failures_recorded": failures_recorded,
    }


# ─── Canvas state for API ─────────────────────────────────────────────────────

def get_canvas_state(db: Session, universe_id: int) -> dict:
    canvas = _get_or_create_canvas(db, universe_id)
    dims   = canvas.dimensions or _default_canvas()
    targets = {d["key"]: d["target"] for d in CANVAS_DIMENSIONS}
    meta    = {d["key"]: d for d in CANVAS_DIMENSIONS}

    dimension_details = []
    for key in CANVAS_DIM_KEYS:
        fill   = dims.get(key, 0.0)
        target = targets[key]
        pct    = min(fill / target, 1.0) if target > 0 else 1.0
        dimension_details.append({
            "key":          key,
            "label":        meta[key]["label"],
            "emoji":        meta[key]["emoji"],
            "fill":         round(fill, 3),
            "target":       target,
            "pct_complete": round(pct * 100, 1),
            "status":       "complete" if pct >= 1.0 else ("good" if pct >= 0.6 else "low"),
        })

    # Recent pieces
    recent = (
        db.query(CanvasPiece)
        .filter(CanvasPiece.universe_id == universe_id)
        .order_by(CanvasPiece.created_at.desc())
        .limit(20)
        .all()
    )

    return {
        "universe_id":       universe_id,
        "total_completion":  round(canvas.total_completion * 100, 1),
        "day_count":         canvas.day_count,
        "piece_count":       canvas.piece_count,
        "summary":           canvas.summary,
        "dimensions":        dimension_details,
        "gap_analysis":      get_gap_analysis(db, universe_id),
        "recent_pieces": [
            {
                "source":     p.source.value,
                "color":      p.color.value,
                "dimension":  p.dimension_key,
                "delta":      p.value_delta,
                "reason":     p.reason,
                "created_at": p.created_at.isoformat(),
            }
            for p in recent
        ],
        "stats":             _get_universe_stats(db, universe_id),
        "updated_at": canvas.updated_at.isoformat() if canvas.updated_at else None,
    }


# ─── Orchestrator prompt block ────────────────────────────────────────────────

def get_canvas_block(db: Session, universe_id: int) -> str:
    """
    Formatted block injected into Orchestrator.
    Tells Agent what the canvas looks like today and what's missing.
    """
    canvas = _get_or_create_canvas(db, universe_id)
    gaps   = get_gap_analysis(db, universe_id)

    # Top 3 gaps
    top_gaps = [g for g in gaps if g["gap"] > 0.05][:3]
    # Top 2 strengths (lowest gap = most filled relative to target)
    strengths = sorted(
        [g for g in gaps if g["pct_complete"] >= 70],
        key=lambda x: x["pct_complete"], reverse=True
    )[:2]

    total_pct = round(canvas.total_completion * 100, 1)
    day_label = f"Ngày {canvas.day_count}" if canvas.day_count else "Ngày đầu"

    lines = [f"=== BỨC TRANH GHÉP — {day_label} ({total_pct}% hoàn thành) ==="]

    if top_gaps:
        lines.append("❌ ĐANG THIẾU (ưu tiên hôm nay):")
        for g in top_gaps:
            lines.append(
                f"  {g['emoji']} {g['label']}: {g['pct_complete']:.0f}% — "
                f"cần thêm {g['gap']:.2f} điểm"
            )
        lines.append(
            "→ Hôm nay sinh kịch bản phải chạm vào ít nhất 1 trong các chiều còn thiếu ở trên."
        )

    if strengths:
        lines.append("✅ ĐANG MẠNH (có thể giảm tải):")
        for s in strengths:
            lines.append(f"  {s['emoji']} {s['label']}: {s['pct_complete']:.0f}%")

    lines.append(
        f"(Tổng cộng {canvas.piece_count} mảnh ghép đã được ghi nhận từ video, "
        f"xác nhận nhân viên và thời gian.)"
    )

    return "\n".join(lines)


# ─── Stats ────────────────────────────────────────────────────────────────────

def get_global_stats(db: Session) -> dict:
    canvases = db.query(UniverseCanvas).all()
    pieces   = db.query(func.count(CanvasPiece.id)).scalar() or 0
    confs    = db.query(func.count(StaffConfirmation.id)).scalar() or 0
    return {
        "total_universes": len(canvases),
        "total_pieces":    pieces,
        "total_staff_confirmations": confs,
        "universes": [
            {
                "universe_id":      c.universe_id,
                "total_completion": round(c.total_completion * 100, 1),
                "day_count":        c.day_count,
                "piece_count":      c.piece_count,
            }
            for c in sorted(canvases, key=lambda c: c.total_completion, reverse=True)
        ],
    }
