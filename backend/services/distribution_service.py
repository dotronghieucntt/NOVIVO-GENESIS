"""
Module Phân Phối — Distribution Scheduler Service
Quản lý lịch đăng video lên từng platform, tự sinh caption + hashtag bằng AI.
Gắn với PlatformRule (Module 8) để đề xuất giờ vàng.
"""
from __future__ import annotations
import json
import logging
from datetime import datetime, timezone
from sqlalchemy.orm import Session
from models.universe import (
    Episode, Universe, PlatformRule,
    DistributionSchedule, DistributionStatus,
)

log = logging.getLogger(__name__)

# CPM mặc định (VND per 1000 views) — dùng cho ROI estimate
PLATFORM_CPM_VND = {
    "youtube_shorts":  50_000,
    "facebook_reels":  25_000,
    "tiktok":          10_000,
    "instagram":       15_000,
}

# Giờ vàng mặc định (UTC+7) — theo nghiên cứu platform
_DEFAULT_OPTIMAL_TIMES = {
    "youtube_shorts":  ["06:00", "12:00", "20:00", "21:00"],
    "facebook_reels":  ["07:00", "12:00", "19:00", "21:00"],
    "tiktok":          ["06:00", "10:00", "19:00", "22:00"],
    "instagram":       ["08:00", "12:00", "18:00", "21:00"],
}


def get_optimal_times(platform: str) -> list[dict]:
    """Trả về giờ vàng mặc định cho platform, có thể ghi đè bằng PlatformRule."""
    times = _DEFAULT_OPTIMAL_TIMES.get(platform, ["09:00", "12:00", "20:00"])
    return [{"time": t, "source": "default"} for t in times]


def create_schedule(
    db: Session,
    episode_id: int,
    platform: str,
    scheduled_at: datetime,
    title: str | None = None,
    caption: str | None = None,
    hashtags: list[str] | None = None,
    thumbnail_variant: str | None = None,
    notes: str | None = None,
    user_id: int | None = None,
) -> dict:
    """Tạo lịch phân phối cho một Episode."""
    ep = db.query(Episode).filter(Episode.id == episode_id).first()
    if not ep:
        raise ValueError(f"Episode {episode_id} not found")

    sched = DistributionSchedule(
        episode_id=episode_id,
        platform=platform,
        scheduled_at=scheduled_at,
        title=title or ep.title,
        caption=caption,
        hashtags=hashtags or [],
        thumbnail_variant=thumbnail_variant,
        notes=notes,
        status=DistributionStatus.scheduled,
        created_by=user_id,
    )
    db.add(sched)
    db.commit()
    db.refresh(sched)
    return _sched_out(sched)


def list_schedules(
    db: Session,
    episode_id: int | None = None,
    universe_id: int | None = None,
    platform: str | None = None,
    status: str | None = None,
    skip: int = 0,
    limit: int = 50,
) -> list[dict]:
    """Danh sách lịch phân phối."""
    q = db.query(DistributionSchedule)
    if episode_id:
        q = q.filter(DistributionSchedule.episode_id == episode_id)
    if universe_id:
        q = q.join(Episode, Episode.id == DistributionSchedule.episode_id)\
             .filter(Episode.universe_id == universe_id)
    if platform:
        q = q.filter(DistributionSchedule.platform == platform)
    if status:
        q = q.filter(DistributionSchedule.status == status)
    items = q.order_by(DistributionSchedule.scheduled_at).offset(skip).limit(limit).all()
    return [_sched_out(s) for s in items]


def mark_posted(db: Session, schedule_id: int, post_url: str | None = None) -> dict:
    """Đánh dấu lịch đã đăng thành công. Chỉ hợp lệ từ trạng thái scheduled.

    Dùng UPDATE...WHERE nguyên tử (thay vì đọc rồi ghi) để 2 request đua nhau
    (vd mark-posted và cancel cùng lúc) không thể cùng đi qua điều kiện kiểm tra.
    """
    sched = db.query(DistributionSchedule).filter(DistributionSchedule.id == schedule_id).first()
    if not sched:
        raise ValueError(f"Schedule {schedule_id} not found")
    updated = (
        db.query(DistributionSchedule)
        .filter(
            DistributionSchedule.id == schedule_id,
            DistributionSchedule.status == DistributionStatus.scheduled,
        )
        .update(
            {
                "status": DistributionStatus.posted,
                "posted_at": datetime.now(timezone.utc),
                "post_url": post_url,
            },
            synchronize_session=False,
        )
    )
    if not updated:
        db.rollback()
        raise ValueError("Chỉ có thể đánh dấu đã đăng cho lịch đang ở trạng thái Chờ đăng")
    db.commit()
    db.refresh(sched)
    return _sched_out(sched)


def mark_failed(db: Session, schedule_id: int, notes: str | None = None) -> dict:
    """Đánh dấu lịch đăng thất bại. Chỉ hợp lệ từ trạng thái scheduled."""
    sched = db.query(DistributionSchedule).filter(DistributionSchedule.id == schedule_id).first()
    if not sched:
        raise ValueError(f"Schedule {schedule_id} not found")
    values: dict = {"status": DistributionStatus.failed}
    if notes:
        values["notes"] = notes
    updated = (
        db.query(DistributionSchedule)
        .filter(
            DistributionSchedule.id == schedule_id,
            DistributionSchedule.status == DistributionStatus.scheduled,
        )
        .update(values, synchronize_session=False)
    )
    if not updated:
        db.rollback()
        raise ValueError("Chỉ có thể đánh dấu thất bại cho lịch đang ở trạng thái Chờ đăng")
    db.commit()
    db.refresh(sched)
    return _sched_out(sched)


def cancel_schedule(db: Session, schedule_id: int) -> dict:
    """Huỷ lịch đăng. Chỉ hợp lệ từ trạng thái scheduled (đã đăng/thất bại/đã huỷ thì không huỷ lại được)."""
    sched = db.query(DistributionSchedule).filter(DistributionSchedule.id == schedule_id).first()
    if not sched:
        raise ValueError(f"Schedule {schedule_id} not found")
    updated = (
        db.query(DistributionSchedule)
        .filter(
            DistributionSchedule.id == schedule_id,
            DistributionSchedule.status == DistributionStatus.scheduled,
        )
        .update({"status": DistributionStatus.cancelled}, synchronize_session=False)
    )
    if not updated:
        db.rollback()
        raise ValueError("Chỉ có thể huỷ lịch đang ở trạng thái Chờ đăng")
    db.commit()
    db.refresh(sched)
    return _sched_out(sched)


async def generate_distribution_plan(
    db: Session,
    episode_id: int,
    universe_id: int,
) -> dict:
    """
    AI sinh kế hoạch phân phối đầy đủ cho 1 Episode:
    - Caption tối ưu per platform
    - Hashtag set per platform
    - Giờ đăng đề xuất (dựa trên PlatformRule + default)
    - A/B thumbnail recommendation

    Trả về JSON plan — staff review và confirm trước khi execute.
    """
    from services.gemini_service import generate_text
    from services.thumbnail_service import get_variants

    ep = db.query(Episode).filter(Episode.id == episode_id).first()
    if not ep:
        raise ValueError(f"Episode {episode_id} not found")

    universe = db.query(Universe).filter(Universe.id == universe_id).first()
    universe_name = universe.name if universe else "Unknown Universe"
    from services import audience_service as _aud_svc
    localization_block = _aud_svc.get_localization_block(db, universe_id)
    market = _aud_svc.get_market_profile(db, universe_id)
    market_label = market.get("target_market") or market.get("target_country_name") or "thị trường mục tiêu"

    # Lấy thumbnail variants đã sinh
    variants = get_variants(db, episode_id)
    variant_text = ""
    if variants:
        for v in variants:
            variant_text += f"\n  Variant {v['variant']}: {v['title']} | Trigger: {v['psychology_trigger']}"

    # Lấy platform rules
    platform_hints = {}
    for pf in ["youtube_shorts", "facebook_reels", "tiktok"]:
        rules = db.query(PlatformRule).filter(
            PlatformRule.platform == pf,
            PlatformRule.is_active == True,
        ).limit(3).all()
        if rules:
            platform_hints[pf] = " | ".join(r.content[:80] for r in rules)

    prompt = f"""Bạn là chuyên gia phân phối nội dung video ngắn tại {market_label}.

{localization_block}

EPISODE: "{ep.title or 'Chưa có tiêu đề'}"
UNIVERSE: {universe_name}
HOOK: {ep.hook_text or '(chưa có)'}

THUMBNAIL OPTIONS:{variant_text or ' (chưa sinh)'}

PLATFORM RULES:
{json.dumps(platform_hints, ensure_ascii=False, indent=2)}

Hãy sinh kế hoạch phân phối cho 3 platform: YouTube Shorts, Facebook Reels, TikTok.

Trả về JSON với cấu trúc sau (CHỈ JSON, không giải thích):
{{
  "youtube_shorts": {{
    "titles": ["Tiêu đề lựa chọn 1", "Tiêu đề lựa chọn 2", "Tiêu đề lựa chọn 3"],
    "caption": "...",
    "hashtags": ["#tag1", "#tag2", ...],
    "best_time": "HH:MM",
    "thumbnail_variant": "A",
    "post_checklist": ["Check retention sau 2h (mục tiêu 70%+)", "Nếu <50% sau 24h → báo ngay", "Sau 3 ngày: screenshot analytics gửi team"],
    "reasoning": "..."
  }},
  "facebook_reels": {{ ... }},
  "tiktok": {{ ... }}
}}"""

    _POST_CHECKLISTS = {
        "youtube_shorts": [
            "Kiểm tra retention sau 2h (mục tiêu 70%+)",
            "Nếu retention < 50% sau 24h → báo ngay",
            "Sau 3 ngày: screenshot analytics gửi team",
        ],
        "facebook_reels": [
            "Sau 1h: check share count (mục tiêu 5%+ engagement rate)",
            "Reply tất cả comment trong 2h đầu",
            "Boost nếu cần sau 6h",
        ],
        "tiktok": [
            "Monitor 2h đầu: completion rate (mục tiêu 80%+)",
            "Check FYP distribution sau 4h",
            "Duet/stitch enabled: để ON",
        ],
    }

    try:
        raw = await generate_text(prompt, temperature=0.7)
        # Extract JSON
        raw = raw.strip()
        if raw.startswith("```"):
            raw = raw.split("```")[1]
            if raw.startswith("json"):
                raw = raw[4:]
        plan = json.loads(raw.strip())
        # Normalize: ensure titles list and post_checklist present
        for pf, pdata in plan.items():
            if "title" in pdata and "titles" not in pdata:
                pdata["titles"] = [pdata.pop("title")]
            if "post_checklist" not in pdata:
                pdata["post_checklist"] = _POST_CHECKLISTS.get(pf, ["Check metrics sau 2h"])
    except Exception as e:
        log.warning(f"AI plan generation failed: {e}")
        plan = {
            pf: {
                "titles": [ep.title or "Video mới", f"{ep.title or 'Video mới'} (v2)", f"{ep.title or 'Video mới'} — góc nhìn mới"],
                "caption": f"Video mới từ {universe_name} 🔥",
                "hashtags": ["#viral", "#shorts"],
                "best_time": times[0] if (times := _DEFAULT_OPTIMAL_TIMES.get(pf)) else "20:00",
                "thumbnail_variant": "A",
                "post_checklist": _POST_CHECKLISTS.get(pf, ["Check metrics sau 2h"]),
                "reasoning": "Kế hoạch mặc định (AI không phản hồi)",
            }
            for pf in ["youtube_shorts", "facebook_reels", "tiktok"]
        }

    # Flatten to list format for frontend consumption
    plans_list = [
        {
            "platform": pf,
            "platform_label": {
                "youtube_shorts": "YouTube Shorts",
                "facebook_reels": "Facebook Reels",
                "tiktok": "TikTok",
                "instagram": "Instagram",
            }.get(pf, pf),
            **pdata,
        }
        for pf, pdata in plan.items()
    ]

    return {"episode_id": episode_id, "plans": plans_list}


def update_schedule(
    db: Session,
    schedule_id: int,
    title: str | None = None,
    caption: str | None = None,
    hashtags: list[str] | None = None,
    scheduled_at: datetime | None = None,
    notes: str | None = None,
    thumbnail_variant: str | None = None,
) -> dict:
    """Cập nhật lịch phân phối (chỉ khi còn ở trạng thái scheduled)."""
    sched = db.query(DistributionSchedule).filter(DistributionSchedule.id == schedule_id).first()
    if not sched:
        raise ValueError(f"Schedule {schedule_id} not found")

    values: dict = {}
    if title is not None:              values["title"]             = title
    if caption is not None:            values["caption"]           = caption
    if hashtags is not None:           values["hashtags"]          = hashtags
    if scheduled_at is not None:       values["scheduled_at"]      = scheduled_at
    if notes is not None:              values["notes"]             = notes
    if thumbnail_variant is not None:  values["thumbnail_variant"] = thumbnail_variant

    if not values:
        # Không có gì để ghi — chỉ cần xác nhận trạng thái hợp lệ, không cần UPDATE nguyên tử.
        if sched.status != DistributionStatus.scheduled:
            raise ValueError("Chỉ có thể chỉnh sửa lịch đang ở trạng thái Chờ đăng")
        return _sched_out(sched)

    updated = (
        db.query(DistributionSchedule)
        .filter(
            DistributionSchedule.id == schedule_id,
            DistributionSchedule.status == DistributionStatus.scheduled,
        )
        .update(values, synchronize_session=False)
    )
    if not updated:
        db.rollback()
        raise ValueError("Chỉ có thể chỉnh sửa lịch đang ở trạng thái Chờ đăng")
    db.commit()
    db.refresh(sched)
    return _sched_out(sched)


def retry_schedule(db: Session, schedule_id: int) -> dict:
    """Đặt lại trạng thái failed/cancelled về scheduled để thử đăng lại."""
    sched = db.query(DistributionSchedule).filter(DistributionSchedule.id == schedule_id).first()
    if not sched:
        raise ValueError(f"Schedule {schedule_id} not found")
    updated = (
        db.query(DistributionSchedule)
        .filter(
            DistributionSchedule.id == schedule_id,
            DistributionSchedule.status.in_([DistributionStatus.failed, DistributionStatus.cancelled]),
        )
        .update({"status": DistributionStatus.scheduled, "posted_at": None}, synchronize_session=False)
    )
    if not updated:
        db.rollback()
        raise ValueError("Chỉ có thể thử lại lịch có trạng thái failed hoặc cancelled")
    db.commit()
    db.refresh(sched)
    return _sched_out(sched)


def _sched_out(s: DistributionSchedule) -> dict:
    return {
        "id":                 s.id,
        "episode_id":         s.episode_id,
        "platform":           s.platform,
        "scheduled_at":       s.scheduled_at.isoformat() if s.scheduled_at else None,
        "title":              s.title,
        "caption":            s.caption,
        "hashtags":           s.hashtags or [],
        "thumbnail_variant":  s.thumbnail_variant,
        "status":             s.status.value if s.status else None,
        "posted_at":          s.posted_at.isoformat() if s.posted_at else None,
        "post_url":           s.post_url,
        "notes":              s.notes,
        "created_at":         s.created_at.isoformat() if s.created_at else None,
    }
