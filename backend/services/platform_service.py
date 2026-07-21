"""
NOVIVO GENESIS Universe Engine — Platform Algorithm Service (Module 8)

The 8th layer — "đăng nội dung THẾ NÀO để platform đẩy"

Two sources of platform knowledge:
  source='default'  → Seeded at startup: known best practices per platform
  source='trained'  → Founder-trained: personal channel insights via Chatbot

Key outputs:
  get_platform_block()       → Formatted prompt block injected into Orchestrator (Layer 8)
  get_distribution_package() → Complete posting guide for staff (title, caption, hashtags, timing)
  parse_platform_insight()   → AI chatbot → draft PlatformRule from Founder description
  seed_default_rules()       → Idempotent seed on startup

Supported platforms:
  youtube_shorts / facebook_reels / tiktok / instagram
"""

import logging
import json
from datetime import datetime, timezone
from sqlalchemy.orm import Session

from models.universe import PlatformRule, PlatformRuleType, TargetPlatform
from services.gemini_service import generate_text
from services.compliance_service import get_compliance_guidance

logger = logging.getLogger(__name__)

# ─── Default knowledge base ───────────────────────────────────────────────────
# Seeded once on startup. source='default', universe_id=None.

_DEFAULT_RULES: list[dict] = [
    # ── YouTube Shorts ────────────────────────────────────────────────────────
    {
        "platform": "youtube_shorts",
        "rule_type": "upload_timing",
        "title": "Khung giờ vàng YouTube Shorts",
        "content": "Upload lúc 7-9h sáng hoặc 7-10h tối (giờ địa phương). "
                   "Tránh đăng sau 11h đêm và trước 6h sáng.",
        "why": "Thuật toán ưu tiên video được tương tác trong 2 giờ đầu. "
               "Đây là khung giờ người dùng đang active nhất.",
        "priority": 1,
    },
    {
        "platform": "youtube_shorts",
        "rule_type": "retention",
        "title": "Ngưỡng retention để được đẩy mạnh",
        "content": "Retention 70%+ trong 3 ngày đầu mới kích hoạt đẩy rộng. "
                   "Nếu retention < 50% sau 24h, video coi như chết — không đẩy thêm.",
        "why": "YouTube dùng retention rate là tín hiệu chất lượng chính cho Shorts.",
        "priority": 1,
    },
    {
        "platform": "youtube_shorts",
        "rule_type": "caption",
        "title": "Caption YouTube Shorts: keyword 100 ký tự đầu",
        "content": "Đặt keyword chính trong 100 ký tự đầu của caption. "
                   "Caption nên 150-300 ký tự, kết thúc bằng câu hỏi hoặc CTA.",
        "why": "YouTube index caption để phân phối video đến đúng audience.",
        "priority": 2,
    },
    {
        "platform": "youtube_shorts",
        "rule_type": "hashtag",
        "title": "Hashtag YouTube Shorts: tối đa 3-5 cái",
        "content": "Dùng 3-5 hashtag liên quan trực tiếp đến nội dung. "
                   "Tránh spam hashtag trending không liên quan — YouTube phạt.",
        "why": "Hashtag giúp phân loại nội dung, không phải tăng reach.",
        "priority": 2,
    },
    {
        "platform": "youtube_shorts",
        "rule_type": "algorithm_signal",
        "title": "3 ngày đầu quyết định số phận video",
        "content": "Monitor chặt retention, CTR, likes trong 3 ngày đầu. "
                   "Nếu retention > 70% và watch time tốt → platform tự đẩy. "
                   "Không cần chạy ads nếu organic signals mạnh.",
        "priority": 1,
    },
    # ── Facebook Reels ────────────────────────────────────────────────────────
    {
        "platform": "facebook_reels",
        "rule_type": "algorithm_signal",
        "title": "Share rate là vua Facebook Reels",
        "content": "Facebook Reels ưu tiên share rate hơn view count. "
                   "Video được share nhiều sẽ được đẩy ra ngoài follow network.",
        "why": "Facebook muốn nội dung lan truyền qua mạng xã hội, không chỉ tiêu thụ cá nhân.",
        "priority": 1,
    },
    {
        "platform": "facebook_reels",
        "rule_type": "caption",
        "title": "Caption Facebook Reels: ngắn + câu hỏi cuối",
        "content": "Caption ngắn 50-100 ký tự. Câu cuối phải là câu hỏi để kéo comment. "
                   "Ví dụ: 'Bạn thích phần nào nhất? Comment ngay!'",
        "why": "Comment tạo engagement signal → platform đẩy rộng hơn.",
        "priority": 2,
    },
    {
        "platform": "facebook_reels",
        "rule_type": "engagement",
        "title": "Upload native — tuyệt đối không repost từ TikTok",
        "content": "Upload file video trực tiếp lên Facebook. "
                   "KHÔNG repost video có watermark TikTok — Facebook down-rank những video này.",
        "why": "Facebook phát hiện watermark TikTok và giảm phân phối có chủ ý.",
        "priority": 1,
    },
    {
        "platform": "facebook_reels",
        "rule_type": "upload_timing",
        "title": "Giờ đăng Facebook Reels tối ưu",
        "content": "Đăng lúc 12h trưa hoặc 8-9h tối. Thứ 3, Thứ 4, Thứ 6 thường có reach cao hơn.",
        "why": "Lúc này người dùng đang scroll trong giờ nghỉ và buổi tối.",
        "priority": 2,
    },
    # ── TikTok ────────────────────────────────────────────────────────────────
    {
        "platform": "tiktok",
        "rule_type": "algorithm_signal",
        "title": "Completion rate là tín hiệu số 1 của TikTok",
        "content": "TikTok ưu tiên completion rate tuyệt đối. "
                   "Video được xem hết (loop) → đẩy mạnh. "
                   "2 giờ đầu sau đăng quyết định tất cả.",
        "why": "FYP algorithm của TikTok dùng completion rate làm tín hiệu chất lượng chính.",
        "priority": 1,
    },
    {
        "platform": "tiktok",
        "rule_type": "algorithm_signal",
        "title": "Sound trending tăng reach tự nhiên TikTok",
        "content": "Dùng sound/nhạc đang trending tăng khả năng xuất hiện trên FYP. "
                   "Nếu không dùng sound trending, video phụ thuộc hoàn toàn vào nội dung.",
        "why": "TikTok gom video cùng sound lại → người xem sound trending thấy video.",
        "priority": 2,
    },
    {
        "platform": "tiktok",
        "rule_type": "upload_timing",
        "title": "Giờ vàng TikTok",
        "content": "Đăng lúc 6-10h sáng hoặc 7-11h tối. Tránh 2-4h chiều (traffic thấp nhất).",
        "priority": 2,
    },
    {
        "platform": "tiktok",
        "rule_type": "hashtag",
        "title": "Hashtag TikTok: kết hợp trending + niche",
        "content": "Dùng 3-5 hashtag: 1-2 hashtag trending lớn + 2-3 hashtag niche nhỏ. "
                   "Hashtag niche giúp tìm đúng audience, trending tăng discovery.",
        "priority": 2,
    },
    # ── Instagram ─────────────────────────────────────────────────────────────
    {
        "platform": "instagram",
        "rule_type": "algorithm_signal",
        "title": "Saves + shares là tín hiệu mạnh nhất Instagram",
        "content": "Instagram Reels ưu tiên saves và shares hơn likes. "
                   "Nội dung có ích, lưu lại để xem sau → được đẩy mạnh.",
        "why": "Instagram muốn nội dung có giá trị lâu dài, không chỉ entertainment tức thì.",
        "priority": 1,
    },
    {
        "platform": "instagram",
        "rule_type": "upload_timing",
        "title": "Giờ đăng Instagram tối ưu",
        "content": "Đăng lúc 9-11h sáng hoặc 7-9h tối. Thứ 2, Thứ 3, Thứ 4 thường tốt hơn cuối tuần.",
        "priority": 2,
    },
    {
        "platform": "instagram",
        "rule_type": "hashtag",
        "title": "Hashtag Instagram: 5-10 cái, mix kích thước",
        "content": "Dùng 5-10 hashtag. Mix hashtag lớn (1M+), vừa (100K-1M), nhỏ (<100K). "
                   "Hashtag nhỏ giúp rank được ở top, hashtag lớn cho discovery.",
        "priority": 2,
    },
]


def seed_default_rules(db: Session) -> int:
    """
    Idempotent: only inserts rules that don't already exist (matched by platform+title+source).
    Returns count of newly inserted rules.
    """
    inserted = 0
    for raw in _DEFAULT_RULES:
        exists = (
            db.query(PlatformRule)
            .filter(
                PlatformRule.platform == raw["platform"],
                PlatformRule.title == raw["title"],
                PlatformRule.source == "default",
            )
            .first()
        )
        if not exists:
            db.add(PlatformRule(
                platform   = raw["platform"],
                rule_type  = raw["rule_type"],
                source     = "default",
                title      = raw["title"],
                content    = raw["content"],
                why        = raw.get("why"),
                data_point = raw.get("data_point"),
                priority   = raw.get("priority", 5),
                universe_id= None,
                is_active  = True,
            ))
            inserted += 1
    if inserted:
        db.commit()
    logger.info(f"[platform_service] Seeded {inserted} default platform rules")
    return inserted


# ─── Core Queries ─────────────────────────────────────────────────────────────

def get_rules_for_platform(
    db: Session,
    platform: str,
    universe_id: int | None = None,
) -> list[PlatformRule]:
    """
    Returns active rules for a platform. Universe-specific rules override/extend defaults.
    Sorted by priority (1=highest), then source (trained before default).
    """
    q = (
        db.query(PlatformRule)
        .filter(
            PlatformRule.platform == platform,
            PlatformRule.is_active == True,
        )
    )
    if universe_id:
        q = q.filter(
            (PlatformRule.universe_id == universe_id) | (PlatformRule.universe_id == None)
        )
    else:
        q = q.filter(PlatformRule.universe_id == None)

    return q.order_by(PlatformRule.priority.asc(), PlatformRule.source.desc()).all()


def get_platform_block(
    db: Session,
    platform: str,
    universe_id: int | None = None,
) -> str:
    """
    Returns formatted prompt block for Orchestrator Layer 8.
    Injected into the system prompt alongside the other 7 layers.
    """
    if not platform:
        return ""

    rules = get_rules_for_platform(db, platform, universe_id)
    if not rules:
        return ""

    platform_label = {
        "youtube_shorts": "YouTube Shorts",
        "facebook_reels": "Facebook Reels",
        "tiktok":         "TikTok",
        "instagram":      "Instagram",
    }.get(platform, platform.upper())

    lines = [f"=== THUẬT TOÁN NỀN TẢNG — {platform_label} ==="]

    # Group by rule_type
    by_type: dict[str, list[PlatformRule]] = {}
    for r in rules:
        by_type.setdefault(r.rule_type, []).append(r)

    type_labels = {
        "upload_timing":    "⏰ THỜI GIAN ĐĂNG",
        "retention":        "📊 RETENTION",
        "caption":          "✍️  CAPTION",
        "hashtag":          "🏷️  HASHTAG",
        "engagement":       "💬 ENGAGEMENT",
        "algorithm_signal": "⚡ TÍN HIỆU THUẬT TOÁN",
        "custom":           "🎯 INSIGHT KÊNH (Founder-trained)",
    }

    for rtype, type_rules in by_type.items():
        lines.append(f"\n{type_labels.get(rtype, rtype.upper())}:")
        for r in type_rules:
            tag = "[FOUNDER]" if r.source == "trained" else ""
            lines.append(f"  • {r.title} {tag}")
            lines.append(f"    {r.content}")
            if r.data_point:
                lines.append(f"    Data: {r.data_point}")

    lines.append(
        "\nKhi sinh kịch bản, hãy đảm bảo nội dung phù hợp với các tín hiệu platform trên."
    )
    return "\n".join(lines)


def get_distribution_package(
    db: Session,
    platform: str,
    universe_id: int | None,
    episode_title: str,
    episode_summary: str,
    episode_number: int,
    titles: list[str] | None = None,
) -> dict:
    """
    Generate a complete distribution package for staff.
    Contains: timing, caption, hashtags, thumbnail directive, post-upload checklist.
    """
    rules = get_rules_for_platform(db, platform, universe_id)

    # Extract timing rule
    timing_rule = next(
        (r for r in rules if r.rule_type == "upload_timing"), None
    )
    timing_guidance = timing_rule.content if timing_rule else "Đăng theo lịch sản xuất"

    # Extract hashtag count guidance
    hashtag_rule = next(
        (r for r in rules if r.rule_type == "hashtag"), None
    )

    platform_label = {
        "youtube_shorts": "YouTube Shorts",
        "facebook_reels": "Facebook Reels",
        "tiktok":         "TikTok",
        "instagram":      "Instagram",
    }.get(platform, platform.upper())

    # Build caption template
    if platform == "facebook_reels":
        caption = f"{episode_summary[:80]}... Bạn thích phần nào nhất? Comment ngay! 👇"
    elif platform == "tiktok":
        caption = f"{episode_summary[:100]}... #{episode_title.replace(' ', '')}"
    else:
        caption = f"{episode_summary[:150]}..."

    # Legal / compliance guidance
    legal_checklist = get_compliance_guidance(
        db=db,
        platform=platform,
        episode_title=episode_title,
        episode_summary=episode_summary,
    )

    # Post-upload checklist
    checklist = {
        "youtube_shorts": [
            "Kiểm tra retention sau 2h (mục tiêu 70%+)",
            "Nếu retention < 50% sau 24h → report ngay",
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
        "instagram": [
            "Sau 1h: check saves count",
            "Reply story mentions",
            "Cross-post sang threads nếu nội dung phù hợp",
        ],
    }.get(platform, ["Check metrics sau 2h"])

    return {
        "episode_number": episode_number,
        "episode_title":  episode_title,
        "platform":       platform,
        "platform_label": platform_label,
        "posting": {
            "timing":    timing_guidance,
            "caption":   caption,
            "hashtag_guidance": hashtag_rule.content if hashtag_rule else "",
        },
        "title_options":  titles or [episode_title],
        "post_upload_checklist": checklist,
        "platform_rules_applied": len(rules),
        "legal_checklist": legal_checklist,
    }


# ─── CRUD ─────────────────────────────────────────────────────────────────────

def create_rule(db: Session, data: dict) -> PlatformRule:
    rule = PlatformRule(**data)
    db.add(rule)
    db.commit()
    db.refresh(rule)
    try:
        from services.observability_service import log_change
        from models.universe import ChangeType
        log_change(db, module="platform", change_type=ChangeType.added,
                   entity_type="PlatformRule", entity_id=rule.id,
                   entity_title=rule.title, reason="Thêm mới", author="system")
    except Exception:
        pass
    return rule


def update_rule(db: Session, rule_id: int, data: dict) -> PlatformRule | None:
    rule = db.query(PlatformRule).filter(PlatformRule.id == rule_id).first()
    if not rule:
        return None
    old_vals = {k: getattr(rule, k, None) for k in data}
    for k, v in data.items():
        if hasattr(rule, k):
            setattr(rule, k, v)
    rule.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(rule)
    try:
        from services.observability_service import log_change
        from models.universe import ChangeType
        log_change(db, module="platform", change_type=ChangeType.updated,
                   entity_type="PlatformRule", entity_id=rule.id,
                   entity_title=rule.title,
                   old_value={k: str(v)[:100] for k, v in old_vals.items()},
                   new_value={k: str(v)[:100] for k, v in data.items()},
                   reason="Cập nhật", author="system")
    except Exception:
        pass
    return rule


def delete_rule(db: Session, rule_id: int) -> bool:
    rule = db.query(PlatformRule).filter(PlatformRule.id == rule_id).first()
    if not rule:
        return False
    title = rule.title
    db.delete(rule)
    db.commit()
    try:
        from services.observability_service import log_change
        from models.universe import ChangeType
        log_change(db, module="platform", change_type=ChangeType.removed,
                   entity_type="PlatformRule", entity_id=rule_id,
                   entity_title=title, reason="Xóa", author="system")
    except Exception:
        pass
    return True


# ─── Chatbot Parse ────────────────────────────────────────────────────────────

async def parse_platform_insight(description: str, platform: str) -> dict:
    """
    Founder describes an observation about their channel →
    AI parses into a structured PlatformRule draft.
    """
    prompt = f"""Founder mô tả một phát hiện về platform {platform}:

"{description}"

Hãy phân tích và trả về JSON với cấu trúc sau (chỉ JSON, không có text khác):
{{
  "platform": "{platform}",
  "rule_type": "upload_timing|retention|caption|hashtag|engagement|algorithm_signal|custom",
  "title": "Tiêu đề ngắn (tối đa 60 ký tự)",
  "content": "Mô tả chi tiết quy tắc/insight",
  "why": "Giải thích tại sao điều này hoạt động (có thể để trống)",
  "data_point": "Số liệu cụ thể nếu có (ví dụ: 'view cao hơn 34%'), để trống nếu không có",
  "priority": 1-5
}}

Ghi nhớ: đây là insight cá nhân của Founder về kênh của họ, không phải lý thuyết chung.
Ưu tiên những gì họ quan sát được từ data thực.
"""
    raw = await generate_text(prompt, temperature=0.3)
    try:
        start = raw.find("{")
        end   = raw.rfind("}") + 1
        parsed = json.loads(raw[start:end])
        parsed["source"] = "trained"
        return {"ok": True, "draft": parsed}
    except Exception as e:
        logger.warning(f"[platform_service] parse_platform_insight failed: {e}")
        return {
            "ok": False,
            "draft": {
                "platform":   platform,
                "rule_type":  "custom",
                "source":     "trained",
                "title":      "Insight của Founder",
                "content":    description,
                "why":        "",
                "data_point": "",
                "priority":   3,
            },
        }


def get_stats(db: Session) -> dict:
    """Platform rule stats for Knowledge Graph / dashboard."""
    total   = db.query(PlatformRule).filter(PlatformRule.is_active == True).count()
    default = db.query(PlatformRule).filter(
        PlatformRule.is_active == True, PlatformRule.source == "default"
    ).count()
    trained = total - default

    by_platform = {}
    for p in TargetPlatform:
        by_platform[p.value] = db.query(PlatformRule).filter(
            PlatformRule.platform == p,
            PlatformRule.is_active == True,
        ).count()

    return {
        "total":      total,
        "default":    default,
        "trained":    trained,
        "by_platform": by_platform,
    }
