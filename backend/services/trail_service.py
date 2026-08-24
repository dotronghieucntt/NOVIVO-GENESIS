"""
Trail Service — Dấu vết hoạt động (Module 14)

Core pattern:
  1. record()      — any router calls this to log an action
  2. link_outcome()— called when results arrive (views, grades, etc.)
  3. auto_link()   — periodic scan: match pending events to available results
  4. get_trail()   — query helpers for the router
  5. weekly_report()— generate weekly summary per actor group
"""

import json
from datetime import datetime, timezone, timedelta
from typing import Optional
from sqlalchemy.orm import Session
from sqlalchemy import func, and_

from models.trail import (
    TrailEvent, ActorRole, ActionType, OutcomeRating,
    ACTION_META,
)


# ─── Recording ────────────────────────────────────────────────────────────────

def record(
    db:          Session,
    actor_id:    int,
    action_type: ActionType,
    detail:      dict  = None,
    summary:     str   = None,
    universe_id: Optional[int] = None,
    episode_id:  Optional[int] = None,
) -> TrailEvent:
    """
    The universal write function.  Every action in the system should call this.

    Auto-resolves actor_role from the User model.
    Generates a summary string if not provided.
    """
    from models.user import User, UserRole

    user = db.query(User).filter(User.id == actor_id).first()
    if not user:
        return None  # Silently skip unknown actor

    role = _resolve_role(user)
    meta = ACTION_META.get(action_type, {})

    if not summary:
        emoji = meta.get("emoji", "•")
        label = meta.get("label", action_type.value)
        name  = user.full_name or user.username
        summary = f"{emoji} {name} — {label}"

    event = TrailEvent(
        actor_id     = actor_id,
        actor_role   = role,
        action_type  = action_type,
        action_detail= json.dumps(detail or {}),
        summary      = summary[:512],
        universe_id  = universe_id,
        episode_id   = episode_id,
    )
    db.add(event)
    db.commit()
    db.refresh(event)
    return event


def _resolve_role(user) -> ActorRole:
    """Map UserRole → ActorRole."""
    from models.user import UserRole
    if user.role in (UserRole.admin,):
        # Admins are Founders if they are the only admin, otherwise trainers
        return ActorRole.founder
    return ActorRole.staff


def link_outcome(
    db:          Session,
    event_id:    int,
    outcome_data: dict,
    rating:       OutcomeRating,
) -> TrailEvent:
    """Retroactively attach an outcome to a trail event."""
    event = db.query(TrailEvent).filter(TrailEvent.id == event_id).first()
    if not event:
        return None
    event.outcome_data      = json.dumps(outcome_data)
    event.outcome_rating    = rating
    event.outcome_linked_at = datetime.now(timezone.utc)
    db.commit()
    return event


def auto_link_episode_outcomes(db: Session) -> int:
    """
    Scan staff_confirm events that are still pending outcome,
    look up the episode's view performance vs universe average,
    then assign outcome_rating.

    Returns number of events updated.
    """
    from models.universe import StaffConfirmation
    cutoff = datetime.now(timezone.utc) - timedelta(hours=24)

    pending = (
        db.query(TrailEvent)
        .filter(
            TrailEvent.action_type  == ActionType.staff_confirm,
            TrailEvent.outcome_rating == OutcomeRating.pending,
            TrailEvent.created_at   < cutoff,
            TrailEvent.episode_id.isnot(None),
        )
        .all()
    )

    updated = 0
    for event in pending:
        conf = (
            db.query(StaffConfirmation)
            .filter(StaffConfirmation.episode_id == event.episode_id)
            .first()
        )
        if not conf or conf.view_2h is None or conf.view_target_2h is None:
            continue

        ratio = conf.view_2h / conf.view_target_2h if conf.view_target_2h > 0 else 1.0
        rating = (OutcomeRating.good   if ratio >= 1.1 else
                  OutcomeRating.bad    if ratio < 0.7  else
                  OutcomeRating.neutral)

        event.outcome_data = json.dumps({
            "view_2h":        conf.view_2h,
            "view_target_2h": conf.view_target_2h,
            "ratio":          round(ratio, 3),
            "comment_sentiment": conf.comment_sentiment,
        })
        event.outcome_rating    = rating
        event.outcome_linked_at = datetime.now(timezone.utc)
        updated += 1

    if updated:
        db.commit()
    return updated


# ─── Override accuracy tracking ───────────────────────────────────────────────

def get_override_accuracy(db: Session, actor_id: int) -> dict:
    """
    For a given actor, compute their AI-override accuracy.
    Used for the warning system when they try to override again.
    """
    overrides = (
        db.query(TrailEvent)
        .filter(
            TrailEvent.actor_id    == actor_id,
            TrailEvent.action_type == ActionType.ai_override,
        )
        .all()
    )
    total   = len(overrides)
    graded  = [e for e in overrides if e.outcome_rating != OutcomeRating.pending]
    good    = sum(1 for e in graded if e.outcome_rating == OutcomeRating.good)
    bad     = sum(1 for e in graded if e.outcome_rating == OutcomeRating.bad)
    pct_good = round(good / len(graded) * 100, 1) if graded else None

    return {
        "total_overrides":  total,
        "graded":           len(graded),
        "good":             good,
        "bad":              bad,
        "accuracy_pct":     pct_good,
        "warning":          pct_good is not None and pct_good < 50,
        "warning_message":  (
            f"Actor có lịch sử override dẫn đến kết quả xấu {100 - pct_good:.0f}% — xác nhận tiếp tục?"
            if (pct_good is not None and pct_good < 50) else None
        ),
    }


# ─── Query helpers ────────────────────────────────────────────────────────────

def get_actor_trail(
    db:       Session,
    actor_id: int,
    limit:    int             = 50,
    action_type: Optional[str] = None,
    outcome:     Optional[str] = None,
) -> list[TrailEvent]:
    q = db.query(TrailEvent).filter(TrailEvent.actor_id == actor_id)
    if action_type:
        try:
            q = q.filter(TrailEvent.action_type == ActionType(action_type))
        except ValueError:
            pass
    if outcome:
        try:
            q = q.filter(TrailEvent.outcome_rating == OutcomeRating(outcome))
        except ValueError:
            pass
    return q.order_by(TrailEvent.created_at.desc()).limit(limit).all()


def get_system_trail(
    db:          Session,
    actor_id:    Optional[int] = None,
    actor_role:  Optional[str] = None,
    action_type: Optional[str] = None,
    universe_id: Optional[int] = None,
    episode_id:  Optional[int] = None,
    outcome:     Optional[str] = None,
    limit:       int           = 100,
) -> list[TrailEvent]:
    q = db.query(TrailEvent)
    if actor_id:    q = q.filter(TrailEvent.actor_id    == actor_id)
    if universe_id: q = q.filter(TrailEvent.universe_id == universe_id)
    if episode_id:  q = q.filter(TrailEvent.episode_id  == episode_id)
    if actor_role:
        try:
            q = q.filter(TrailEvent.actor_role == ActorRole(actor_role))
        except ValueError:
            pass
    if action_type:
        try:
            q = q.filter(TrailEvent.action_type == ActionType(action_type))
        except ValueError:
            pass
    if outcome:
        try:
            q = q.filter(TrailEvent.outcome_rating == OutcomeRating(outcome))
        except ValueError:
            pass
    return q.order_by(TrailEvent.created_at.desc()).limit(limit).all()


# ─── Weekly report ────────────────────────────────────────────────────────────

def weekly_report(db: Session, weeks_back: int = 0, only_actor_id: Optional[int] = None) -> dict:
    """
    Generate weekly activity summary per actor.
    weeks_back=0 → current week, weeks_back=1 → last week, etc.
    only_actor_id: when set, restricts the report to a single actor (used for
    non-admin callers so they only see their own weekly summary, not the
    whole team's).
    """
    from models.user import User
    now  = datetime.now(timezone.utc)
    # Align to Monday
    days_since_monday = now.weekday()
    week_start = (now - timedelta(days=days_since_monday + weeks_back * 7)).replace(
        hour=0, minute=0, second=0, microsecond=0)
    week_end   = week_start + timedelta(days=7)

    q = db.query(TrailEvent).filter(TrailEvent.created_at >= week_start, TrailEvent.created_at < week_end)
    if only_actor_id is not None:
        q = q.filter(TrailEvent.actor_id == only_actor_id)
    events = q.order_by(TrailEvent.created_at.asc()).all()

    # Group by actor
    by_actor: dict[int, list] = {}
    for e in events:
        by_actor.setdefault(e.actor_id, []).append(e)

    # Bulk-load actor users (avoid N+1 queries — one per distinct actor)
    users_by_id = {u.id: u for u in db.query(User).filter(User.id.in_(by_actor.keys())).all()}

    actors_summary = []
    for actor_id, actor_events in by_actor.items():
        user = users_by_id.get(actor_id)
        if not user:
            continue

        action_counts: dict[str, int] = {}
        outcome_counts = {"good": 0, "neutral": 0, "bad": 0, "pending": 0}
        for e in actor_events:
            action_counts[e.action_type.value] = action_counts.get(e.action_type.value, 0) + 1
            outcome_counts[e.outcome_rating.value] += 1

        graded  = outcome_counts["good"] + outcome_counts["neutral"] + outcome_counts["bad"]
        acc_pct = round(outcome_counts["good"] / graded * 100, 0) if graded > 0 else None

        # Derive flags
        has_warning = (
            action_counts.get(ActionType.ai_override.value, 0) > 0 and
            acc_pct is not None and acc_pct < 50
        )

        actors_summary.append({
            "actor_id":      actor_id,
            "username":      user.username,
            "full_name":     user.full_name or user.username,
            "role":          actor_events[0].actor_role.value,
            "total_actions": len(actor_events),
            "action_counts": action_counts,
            "outcome_counts": outcome_counts,
            "accuracy_pct":  acc_pct,
            "has_warning":   has_warning,
        })

    # Sort: founders first, then trainers, then staff; by total_actions desc within group
    role_order = {ActorRole.founder.value: 0, ActorRole.trainer.value: 1, ActorRole.staff.value: 2, ActorRole.system.value: 3}
    actors_summary.sort(key=lambda x: (role_order.get(x["role"], 9), -x["total_actions"]))

    return {
        "week_start":     week_start.isoformat(),
        "week_end":       week_end.isoformat(),
        "total_events":   len(events),
        "actors":         actors_summary,
        "event_breakdown": _count_by_type(events),
    }


def _count_by_type(events: list) -> dict:
    counts = {}
    for e in events:
        counts[e.action_type.value] = counts.get(e.action_type.value, 0) + 1
    return counts


# ─── Actor leaderboard ─────────────────────────────────────────────────────────

def get_actor_stats(db: Session, actor_id: int, days: int = 30) -> dict:
    """Overall stats for a single actor over N days."""
    from models.user import User
    user = db.query(User).filter(User.id == actor_id).first()
    if not user:
        return {}

    since = datetime.now(timezone.utc) - timedelta(days=days)
    events = (
        db.query(TrailEvent)
        .filter(TrailEvent.actor_id == actor_id, TrailEvent.created_at >= since)
        .order_by(TrailEvent.created_at.desc())
        .all()
    )

    action_counts: dict[str, int] = {}
    outcome_counts = {"good": 0, "neutral": 0, "bad": 0, "pending": 0}
    for e in events:
        action_counts[e.action_type.value] = action_counts.get(e.action_type.value, 0) + 1
        outcome_counts[e.outcome_rating.value] += 1

    graded  = outcome_counts["good"] + outcome_counts["neutral"] + outcome_counts["bad"]
    acc_pct = round(outcome_counts["good"] / graded * 100, 1) if graded > 0 else None

    override_acc = get_override_accuracy(db, actor_id)

    return {
        "actor_id":       actor_id,
        "username":       user.username,
        "full_name":      user.full_name,
        "total_actions":  len(events),
        "action_counts":  action_counts,
        "outcome_counts": outcome_counts,
        "accuracy_pct":   acc_pct,
        "override":       override_acc,
        "days":           days,
    }


def get_system_stats(db: Session) -> dict:
    """High-level trail stats for admin dashboard."""
    total  = db.query(TrailEvent).count()
    today  = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    today_count = db.query(TrailEvent).filter(TrailEvent.created_at >= today).count()

    pending_outcome = db.query(TrailEvent).filter(
        TrailEvent.outcome_rating == OutcomeRating.pending,
        TrailEvent.episode_id.isnot(None),
    ).count()

    bad_overrides = db.query(TrailEvent).filter(
        TrailEvent.action_type  == ActionType.ai_override,
        TrailEvent.outcome_rating == OutcomeRating.bad,
    ).count()

    return {
        "total_events":     total,
        "events_today":     today_count,
        "pending_outcome":  pending_outcome,
        "bad_overrides":    bad_overrides,
    }


# ─── LUẬT 2 — QUYỀN LỰC THEO KẾT QUẢ: Results Leaderboard ───────────────────

def get_results_leaderboard(db: Session, days: int = 30) -> list[dict]:
    """
    LUẬT 2 — QUYỀN LỰC THEO KẾT QUẢ:
    Xếp hạng nhân sự theo data thực tế — ai tạo ra kết quả tốt hơn.

    Metric: tỉ lệ good outcomes trong số các actions có outcome_rating.
    Higher score = more results-backed decisions.
    """
    from models.user import User

    cutoff = datetime.now(timezone.utc) - timedelta(days=days)

    # Aggregate per actor: count good/neutral/bad/total
    events = (
        db.query(
            TrailEvent.actor_id,
            TrailEvent.outcome_rating,
            func.count(TrailEvent.id).label("cnt"),
        )
        .filter(
            TrailEvent.created_at >= cutoff,
            TrailEvent.outcome_rating != OutcomeRating.pending,
        )
        .group_by(TrailEvent.actor_id, TrailEvent.outcome_rating)
        .all()
    )

    # Also count total actions per actor (including pending)
    total_actions = (
        db.query(TrailEvent.actor_id, func.count(TrailEvent.id).label("cnt"))
        .filter(TrailEvent.created_at >= cutoff)
        .group_by(TrailEvent.actor_id)
        .all()
    )
    total_by_actor = {row.actor_id: row.cnt for row in total_actions}

    # Build per-actor dicts
    actors: dict[int, dict] = {}
    for row in events:
        a = actors.setdefault(row.actor_id, {"good": 0, "neutral": 0, "bad": 0})
        a[row.outcome_rating] = row.cnt

    # Bulk-load actor users (avoid N+1 queries — one per distinct actor)
    users_by_id = {u.id: u for u in db.query(User).filter(User.id.in_(actors.keys())).all()}

    # Score = (good × 3 + neutral × 1 - bad × 2) / total_rated
    leaderboard = []
    for actor_id, counts in actors.items():
        total_rated = counts["good"] + counts["neutral"] + counts["bad"]
        if total_rated == 0:
            continue
        raw_score = (counts["good"] * 3 + counts["neutral"] * 1 - counts["bad"] * 2)
        score = round(raw_score / total_rated, 2)
        win_rate = round(counts["good"] / total_rated * 100, 1)

        user = users_by_id.get(actor_id)
        leaderboard.append({
            "user_id":       actor_id,
            "username":      user.username if user else f"user_{actor_id}",
            "full_name":     user.full_name if user else "",
            "company_tier":  getattr(user, "company_tier", 4) if user else 4,
            "role":          user.role.value if user else "unknown",
            "good":          counts["good"],
            "neutral":       counts["neutral"],
            "bad":           counts["bad"],
            "total_actions": total_by_actor.get(actor_id, total_rated),
            "win_rate":      win_rate,
            "score":         score,
        })

    leaderboard.sort(key=lambda x: -x["score"])
    for i, entry in enumerate(leaderboard):
        entry["rank"] = i + 1

    return leaderboard


# ─── LUẬT 3+4 — PHÂN QUYỀN CỨNG + LEO THANG: Tier advancement check ─────────

# Tiêu chuẩn để lên tầng (Luật 4 — đạt tiêu chuẩn hệ thống, không phải do Founder thích)
TIER_REQUIREMENTS = {
    3: {  # Lên từ Tầng 4 → Tầng 3 (Nhân viên cao cấp)
        "label": "Tầng Thực Thi Cao — Nhân sự chủ chốt",
        "min_trail_events":  20,    # Ít nhất 20 hành động được ghi
        "min_win_rate":      60.0,  # Ít nhất 60% kết quả tốt
        "min_days_active":   30,    # Ít nhất 30 ngày trong hệ thống
        "required_actions":  ["staff_confirm", "exercise_submit"],  # Phải có cả 2 loại
    },
    2: {  # Lên từ Tầng 3 → Tầng 2 (NOVIVO GENESIS Engine tier — thường dành cho system)
        "label": "Tầng Điều Phối — Nhân sự cốt lõi",
        "min_trail_events":  60,
        "min_win_rate":      75.0,
        "min_days_active":   90,
        "required_actions":  ["staff_confirm", "exercise_submit", "idea_submitted"],
    },
}


def check_tier_advancement(db: Session, user_id: int) -> dict:
    """
    LUẬT 4 — LEO THANG THEO LỘ TRÌNH:
    Kiểm tra xem người dùng có đủ điều kiện lên tầng cao hơn không.
    Không phải do Founder thích — chỉ theo data.
    """
    from models.user import User

    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        return {"error": "User not found"}

    current_tier = getattr(user, "company_tier", 4)
    target_tier  = current_tier - 1  # Next tier up

    if target_tier < 2:
        return {
            "user_id":      user_id,
            "current_tier": current_tier,
            "message":      "Đã ở tầng cao nhất có thể cho nhân sự.",
            "can_advance":  False,
        }

    reqs = TIER_REQUIREMENTS.get(target_tier)
    if not reqs:
        return {
            "user_id":      user_id,
            "current_tier": current_tier,
            "message":      f"Không có tiêu chuẩn cho Tầng {target_tier}.",
            "can_advance":  False,
        }

    # Days active
    days_active = (datetime.now(timezone.utc) - user.created_at.replace(tzinfo=timezone.utc)).days if user.created_at else 0

    # Trail events in last 90 days
    cutoff_90 = datetime.now(timezone.utc) - timedelta(days=90)
    all_events = db.query(TrailEvent).filter(
        TrailEvent.actor_id == user_id,
        TrailEvent.created_at >= cutoff_90,
    ).all()
    total_events = len(all_events)

    # Win rate
    rated = [e for e in all_events if e.outcome_rating != OutcomeRating.pending]
    good  = sum(1 for e in rated if e.outcome_rating == OutcomeRating.good)
    win_rate = round(good / len(rated) * 100, 1) if rated else 0.0

    # Action type coverage
    action_types_done = {e.action_type.value for e in all_events}
    required_done = [a for a in reqs["required_actions"] if a in action_types_done]
    missing_actions = [a for a in reqs["required_actions"] if a not in action_types_done]

    # Check all criteria
    checks = {
        "min_trail_events": {
            "required": reqs["min_trail_events"],
            "actual":   total_events,
            "passed":   total_events >= reqs["min_trail_events"],
        },
        "min_win_rate": {
            "required": reqs["min_win_rate"],
            "actual":   win_rate,
            "passed":   win_rate >= reqs["min_win_rate"],
        },
        "min_days_active": {
            "required": reqs["min_days_active"],
            "actual":   days_active,
            "passed":   days_active >= reqs["min_days_active"],
        },
        "required_actions": {
            "required": reqs["required_actions"],
            "done":     required_done,
            "missing":  missing_actions,
            "passed":   len(missing_actions) == 0,
        },
    }

    can_advance = all(v["passed"] for v in checks.values())

    return {
        "user_id":       user_id,
        "username":      user.username,
        "full_name":     user.full_name,
        "current_tier":  current_tier,
        "target_tier":   target_tier,
        "target_label":  reqs["label"],
        "can_advance":   can_advance,
        "checks":        checks,
        "message": (
            f"✅ Đủ điều kiện lên {reqs['label']}. Founder có thể confirm."
            if can_advance else
            f"❌ Chưa đủ điều kiện. Xem 'checks' để biết thiếu gì."
        ),
    }


def promote_user(db: Session, user_id: int, promoted_by_id: int) -> dict:
    """
    LUẬT 4 — Thực hiện lên tầng sau khi đã pass check.
    Ghi trail event. Founder confirm — không phải thích hay không thích.
    """
    from models.user import User

    check = check_tier_advancement(db, user_id)
    if not check.get("can_advance"):
        return {"success": False, "reason": check.get("message", "Chưa đủ điều kiện"), "checks": check.get("checks")}

    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        # check_tier_advancement can pass on a stale id; without this the next line
        # writes to None and the endpoint answers 500.
        return {"success": False, "reason": f"Không tìm thấy người dùng id={user_id}"}
    old_tier = getattr(user, "company_tier", 4)
    new_tier = old_tier - 1
    user.company_tier = new_tier
    db.commit()

    # Ghi trail
    try:
        record(
            db=db,
            actor_id=promoted_by_id,
            action_type=ActionType.system_edit,
            detail={"action": "tier_promotion", "user_id": user_id, "old_tier": old_tier, "new_tier": new_tier},
            summary=f"🪜 {user.full_name or user.username} được lên Tầng {new_tier} (từ Tầng {old_tier}) — đạt tiêu chuẩn hệ thống",
        )
    except Exception:
        pass

    return {
        "success":   True,
        "user_id":   user_id,
        "old_tier":  old_tier,
        "new_tier":  new_tier,
        "message":   f"✅ {user.full_name or user.username} đã lên Tầng {new_tier}.",
    }
