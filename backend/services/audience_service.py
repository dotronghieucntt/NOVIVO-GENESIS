"""
NOVIVO Audience Service — Nhân khẩu học (Module 18)

"Nội dung không chỉ hay về mặt kỹ thuật
 mà hay đúng với người sẽ xem nó."

Core responsibilities:
1. CRUD for AudienceProfile (4 tiers)
2. parse_founder_input() — LLM-assisted parsing of free-form founder description
3. get_audience_block() — inject into Orchestrator user_message
4. get_audience_map() — full API response for frontend
5. score_confidence() — how complete the profile is (0-100)
6. cross_module_hints() — how demographic affects emotion / technique / platform decisions
"""

from __future__ import annotations
import logging
from sqlalchemy.orm import Session

logger = logging.getLogger(__name__)


# ─── Cross-module insight tables ──────────────────────────────────────────────
# These are static reference tables that tell the Agent HOW demographics
# modify decisions in other modules.

EMOTION_BY_DEMO = {
    "female_adult": {
        "label": "Nữ 25-45 tuổi",
        "fear_design": "Nỗi sợ mất kiểm soát / thất bại trong vai trò / bị đánh giá",
        "desire_design": "Cảm giác kiểm soát / thành thạo / được công nhận",
        "emotion_amplifiers": [
            "Cảnh nhà/gia đình hỗn loạn → kích hoạt anxiety",
            "Transformation rõ ràng → thoả mãn deepest desire",
            "Nhân vật bị phán xét → kích hoạt shame/pride",
        ],
        "avoid": "Cảnh bạo lực mạnh / ngôn ngữ thô / gore",
    },
    "male_young": {
        "label": "Nam 16-28 tuổi",
        "fear_design": "Nỗi sợ tầm thường / bị bỏ qua / không có chủ đề nói chuyện",
        "desire_design": "Trông cool / khác biệt / có kiến thức người khác không có",
        "emotion_amplifiers": [
            "Facts gây sốc / counterintuitive → kích hoạt ego",
            "Dark/forbidden aesthetic → cảm giác khác biệt",
            "Social currency moment → muốn share để tỏ ra hiểu biết",
        ],
        "avoid": "Cảnh ủy mị / slow pacing / chủ đề 'quá phụ nữ'",
    },
    "mixed_25_40": {
        "label": "Hỗn hợp 25-40 tuổi",
        "fear_design": "Nỗi sợ bỏ lỡ / lạc hậu / lãng phí thời gian",
        "desire_design": "Tối ưu cuộc sống / học được gì đó / giải trí xứng đáng",
        "emotion_amplifiers": [
            "FOMO hook 3 giây đầu",
            "Practical value kết hợp entertainment",
            "Redemption arc rõ ràng",
        ],
        "avoid": "Nội dung quá 'trẻ con' / thời gian dài vô nghĩa",
    },
}

TECHNIQUE_BY_DEMO = {
    "young": {
        "age_max": 28,
        "label": "Khán giả trẻ (≤28)",
        "cut_speed": "Nhanh — max 2-3s/cảnh, cut theo nhịp nhạc",
        "music": "Nhạc to / bass mạnh / trending sounds",
        "text_style": "Text động / nhiều màu / font bold",
        "caption": "Caption ngắn / meme-friendly",
        "pacing_note": "Không bao giờ để yên >3 giây",
    },
    "adult": {
        "age_min": 30,
        "label": "Khán giả lớn tuổi (≥30)",
        "cut_speed": "Chậm hơn — 3-6s/cảnh, ưu tiên clarity",
        "music": "Nhạc nền nhẹ / không át giọng nói",
        "text_style": "Text rõ / font lớn / contrast cao",
        "caption": "Caption đủ thông tin / subtitle đầy đủ",
        "pacing_note": "Nhịp thở — cho người xem xử lý thông tin",
    },
}

PLATFORM_BY_DEMO = {
    "young_mobile": {
        "label": "Trẻ + Mobile",
        "primary_platforms": ["TikTok", "YouTube Shorts", "Instagram Reels"],
        "format": "Vertical 9:16, tối đa 60s",
        "peak_hours": "19:00-23:00 và 06:00-08:00",
        "algorithm_note": "Completion rate + share quyết định đẩy",
    },
    "adult_multi": {
        "label": "Trưởng thành + Đa nền tảng",
        "primary_platforms": ["Facebook", "YouTube", "TikTok"],
        "format": "Cả horizontal và vertical",
        "peak_hours": "21:00-23:00 và 12:00-13:00",
        "algorithm_note": "Watch time + comment quyết định đẩy",
    },
}

EVENT_FILTER_BY_DEMO = {
    "female_household": {
        "label": "Phụ nữ / Nội trợ",
        "high_relevance_events": ["Ngày của mẹ", "Tết Nguyên Đán", "Valentine", "8/3"],
        "low_relevance_events": ["World Cup", "Gaming trends"],
        "emotional_lens": "Gia đình / Nhà cửa / Cảm xúc cá nhân",
    },
    "young_male": {
        "label": "Nam trẻ / Học sinh-Sinh viên",
        "high_relevance_events": ["Halloween", "Trend MXH mới", "Gaming news", "World Cup"],
        "low_relevance_events": ["Ngày của mẹ (ít share)"],
        "emotional_lens": "Công nghệ / Khoa học / Dark humor / Social currency",
    },
}


# ─── CRUD ─────────────────────────────────────────────────────────────────────

def get_profile(db: Session, universe_id: int):
    """Get audience profile for a universe. Returns None if not set up yet."""
    from models.audience_profile import AudienceProfile
    return db.query(AudienceProfile).filter(
        AudienceProfile.universe_id == universe_id
    ).first()


def upsert_profile(db: Session, universe_id: int, data: dict) -> dict:
    """Create or update an audience profile. Recalculates confidence score."""
    from models.audience_profile import AudienceProfile

    profile = get_profile(db, universe_id)
    if not profile:
        profile = AudienceProfile(universe_id=universe_id)
        db.add(profile)

    allowed = {
        # Tier 1
        "age_range_min", "age_range_max", "gender", "locations", "income_level",
        "occupations", "education", "devices", "peak_hours", "platforms",
        # Tier 2
        "biggest_fears", "deepest_desires", "self_image", "desired_image",
        "shame_triggers", "pride_triggers", "watch_motivation",
        # Tier 3
        "watch_context", "watch_environment", "share_triggers", "comment_triggers",
        "post_watch_action", "avg_watch_session", "binge_pattern",
        # Tier 4
        "subcultures", "cultural_refs", "meme_language", "hated_things",
        "idols", "aspiration",
        # Meta
        "founder_summary", "auto_insights",
    }

    for key, value in data.items():
        if key in allowed and value is not None:
            setattr(profile, key, value)

    profile.confidence_score = _compute_confidence(profile)
    db.commit()
    db.refresh(profile)
    return _profile_to_dict(profile)


def _compute_confidence(profile) -> int:
    """0-100 score: how complete the 4-tier profile is."""
    score = 0

    # Tier 1 (25 pts)
    tier1 = [profile.age_range_min, profile.gender, profile.platforms, profile.peak_hours]
    score += sum(5 for f in tier1 if f is not None) + (5 if profile.occupations else 0)

    # Tier 2 (30 pts)
    tier2 = [profile.biggest_fears, profile.deepest_desires, profile.watch_motivation,
             profile.self_image, profile.shame_triggers, profile.pride_triggers]
    score += sum(5 for f in tier2 if f)

    # Tier 3 (25 pts)
    tier3 = [profile.watch_context, profile.watch_environment, profile.share_triggers,
             profile.comment_triggers, profile.post_watch_action]
    score += sum(5 for f in tier3 if f)

    # Tier 4 (20 pts)
    tier4 = [profile.subcultures, profile.cultural_refs, profile.idols, profile.aspiration]
    score += sum(5 for f in tier4 if f)

    return min(score, 100)


# ─── Orchestrator block ───────────────────────────────────────────────────────

def get_audience_block(db: Session, universe_id: int) -> str:
    """
    Return NHÂN KHẨU HỌC block for injection into Orchestrator user_message.

    Includes:
    - 4-tier summary
    - Cross-module hints (emotion / technique / platform implications)
    - Specific writing instructions derived from profile
    """
    profile = get_profile(db, universe_id)
    # Show block if: has any structured data OR has a founder_summary
    if not profile:
        return ""
    has_data = profile.confidence_score >= 5 or bool(profile.founder_summary)
    if not has_data:
        return ""

    lines = [
        "══════════════════════════════════════════════════════════════════",
        "NHÂN KHẨU HỌC — WHO IS WATCHING THIS",
        "══════════════════════════════════════════════════════════════════",
        "",
        "NGUYÊN TẮC CỐT LÕI:",
        "  Nội dung không chỉ hay về mặt kỹ thuật",
        "  mà phải hay đúng với người sẽ xem nó.",
        "",
    ]

    # Tier 1 — Hard Data
    age_str = ""
    if profile.age_range_min and profile.age_range_max:
        age_str = f"{profile.age_range_min}-{profile.age_range_max} tuổi"
    elif profile.age_range_min:
        age_str = f"≥{profile.age_range_min} tuổi"

    hard_parts = [p for p in [
        profile.gender,
        age_str,
        ", ".join(profile.occupations[:2]) if profile.occupations else None,
        ", ".join(profile.platforms[:2]) if profile.platforms else None,
        ", ".join(profile.peak_hours[:2]) if profile.peak_hours else None,
    ] if p]
    if hard_parts:
        lines += [f"TẦNG 1 — DỮ LIỆU CỨNG: {' | '.join(hard_parts)}", ""]

    # Tier 2 — Psychology
    if any([profile.biggest_fears, profile.deepest_desires, profile.watch_motivation]):
        lines.append("TẦNG 2 — TÂM LÝ:")
        if profile.biggest_fears:
            fears = profile.biggest_fears if isinstance(profile.biggest_fears, list) else [profile.biggest_fears]
            lines.append(f"  Nỗi sợ lớn nhất: {' / '.join(str(f) for f in fears[:2])}")
        if profile.deepest_desires:
            desires = profile.deepest_desires if isinstance(profile.deepest_desires, list) else [profile.deepest_desires]
            lines.append(f"  Khao khát sâu nhất: {' / '.join(str(d) for d in desires[:2])}")
        if profile.watch_motivation:
            lines.append(f"  Lý do xem: {profile.watch_motivation}")
        lines.append("")

    # Tier 3 — Behavior
    if any([profile.watch_context, profile.share_triggers, profile.comment_triggers]):
        lines.append("TẦNG 3 — HÀNH VI:")
        if profile.watch_context:
            ctx = profile.watch_context if isinstance(profile.watch_context, list) else [profile.watch_context]
            lines.append(f"  Xem: {' / '.join(str(c) for c in ctx[:2])}")
        if profile.share_triggers:
            st = profile.share_triggers if isinstance(profile.share_triggers, list) else [profile.share_triggers]
            lines.append(f"  Share khi: {' / '.join(str(s) for s in st[:2])}")
        if profile.comment_triggers:
            ct = profile.comment_triggers if isinstance(profile.comment_triggers, list) else [profile.comment_triggers]
            lines.append(f"  Comment khi: {' / '.join(str(c) for c in ct[:2])}")
        lines.append("")

    # Tier 4 — Culture
    if any([profile.subcultures, profile.cultural_refs, profile.idols]):
        lines.append("TẦNG 4 — VĂN HÓA:")
        if profile.subcultures:
            sc = profile.subcultures if isinstance(profile.subcultures, list) else [profile.subcultures]
            lines.append(f"  Subculture: {', '.join(str(s) for s in sc[:3])}")
        if profile.cultural_refs:
            cr = profile.cultural_refs if isinstance(profile.cultural_refs, list) else [profile.cultural_refs]
            lines.append(f"  Reference: {', '.join(str(r) for r in cr[:3])}")
        if profile.idols:
            ids = profile.idols if isinstance(profile.idols, list) else [profile.idols]
            lines.append(f"  Idol: {', '.join(str(i) for i in ids[:3])}")
        lines.append("")

    # Derived writing instructions
    lines += [
        "ÁP DỤNG VÀO KỊCH BẢN:",
        "  → Mỗi từ ngữ, cảnh, cảm xúc phải qua bộ lọc: 'Nhóm này có hiểu và cảm được không?'",
        "  → Nỗi sợ của họ = điểm hook mạnh nhất",
        "  → Khao khát của họ = điểm resolution thỏa mãn nhất",
        "  → Subculture / Reference của họ = ngôn ngữ bí mật tạo cảm giác 'channel này hiểu tao'",
    ]

    # Cross-module implications (derived from profile — same logic as _derive_implications)
    implications = _derive_implications(profile)
    if implications:
        lines.append("")
        lines.append("ẢNH HƯỞNG CHÉO CÁC MODULE:")
        if "emotion" in implications:
            em = implications["emotion"]
            lines += [
                f"  [CẢM XÚC] {em.get('label', '')}:",
                f"    Nỗi sợ cần thiết kế: {em.get('fear_design', '')}",
                f"    Khao khát cần thiết kế: {em.get('desire_design', '')}",
                f"    Tránh: {em.get('avoid', '')}",
            ]
        if "technique" in implications:
            t = implications["technique"]
            lines += [
                f"  [KỸ XẢO] {t.get('label', '')}:",
                f"    Tốc độ cắt: {t.get('cut_speed', '')}",
                f"    Nhạc: {t.get('music', '')}",
                f"    Text: {t.get('text_style', '')}",
            ]
        if "platform" in implications:
            pl = implications["platform"]
            lines += [
                f"  [NỀN TẢNG] {pl.get('label', '')}: {', '.join(pl.get('primary_platforms', []))}",
                f"    Giờ cao điểm: {', '.join(pl.get('peak_hours', []))}",
            ]

    # Auto-insights from analytics (if available)
    if profile.auto_insights:
        ai = profile.auto_insights
        insight_lines = []
        if "avg_watch_seconds" in ai:
            insight_lines.append(f"Thời gian xem trung bình: {ai['avg_watch_seconds']}s")
        if "common_drop_second" in ai:
            insight_lines.append(f"Hay bỏ xem ở giây: {ai['common_drop_second']}s")
        if "top_resonating_archetype" in ai:
            insight_lines.append(f"Archetype đang resonating: {ai['top_resonating_archetype']}")
        if "top_topic_tags" in ai:
            insight_lines.append(f"Chủ đề hay comment: {', '.join(ai['top_topic_tags'][:3])}")
        if insight_lines:
            lines += ["", "  [DATA THỰC TẾ]:"] + [f"    {il}" for il in insight_lines]

    lines.append("══════════════════════════════════════════════════════════════════")

    return "\n".join(lines)


# ─── API response ──────────────────────────────────────────────────────────────

def get_audience_map(db: Session, universe_id: int) -> dict:
    """Full audience map for frontend display."""
    profile = get_profile(db, universe_id)

    # Cross-module implications (derived from profile data)
    implications = _derive_implications(profile)

    return {
        "universe_id":    universe_id,
        "has_profile":    profile is not None,
        "confidence":     profile.confidence_score if profile else 0,
        "profile":        _profile_to_dict(profile) if profile else None,
        "implications":   implications,
        "demo_tables": {
            "emotion":   list(EMOTION_BY_DEMO.values()),
            "technique": list(TECHNIQUE_BY_DEMO.values()),
            "platform":  list(PLATFORM_BY_DEMO.values()),
        },
    }


def _derive_implications(profile) -> dict:
    """Derive cross-module hints from profile data."""
    if not profile:
        return {}

    hints = {}
    age_min = profile.age_range_min or 0
    age_max = profile.age_range_max or 99
    gender  = (profile.gender or "").lower()
    avg_age = (age_min + age_max) / 2 if age_min else 30

    # Emotion implications
    if "nữ" in gender and avg_age >= 25:
        hints["emotion"] = EMOTION_BY_DEMO["female_adult"]
    elif "nam" in gender and avg_age <= 28:
        hints["emotion"] = EMOTION_BY_DEMO["male_young"]
    else:
        hints["emotion"] = EMOTION_BY_DEMO["mixed_25_40"]

    # Technique implications
    if avg_age <= 28:
        hints["technique"] = TECHNIQUE_BY_DEMO["young"]
    else:
        hints["technique"] = TECHNIQUE_BY_DEMO["adult"]

    # Platform implications
    platforms = profile.platforms or []
    if any(p in ["TikTok", "YouTube Shorts"] for p in platforms):
        hints["platform"] = PLATFORM_BY_DEMO["young_mobile"]
    else:
        hints["platform"] = PLATFORM_BY_DEMO["adult_multi"]

    # Event relevance filter
    if "nữ" in gender:
        hints["event_filter"] = EVENT_FILTER_BY_DEMO["female_household"]
    elif "nam" in gender and avg_age <= 28:
        hints["event_filter"] = EVENT_FILTER_BY_DEMO["young_male"]

    return hints


# ─── Tool data (for FunctionDeclaration executor) ─────────────────────────────

def get_full_profile_for_tool(db: Session, universe_id: int) -> dict:
    """Return compact profile for the Agent's tool phase."""
    profile = get_profile(db, universe_id)
    if not profile:
        return {
            "status": "no_profile",
            "note": "Chưa có dữ liệu nhân khẩu học cho Universe này. Hãy tạo nội dung phổ quát.",
        }

    return {
        "confidence": profile.confidence_score,
        "tier1": {
            "age": f"{profile.age_range_min or '?'}-{profile.age_range_max or '?'}",
            "gender": profile.gender,
            "platforms": profile.platforms,
            "peak_hours": profile.peak_hours,
            "occupations": profile.occupations,
        },
        "tier2": {
            "biggest_fears": profile.biggest_fears,
            "deepest_desires": profile.deepest_desires,
            "watch_motivation": profile.watch_motivation,
            "shame_triggers": profile.shame_triggers,
            "pride_triggers": profile.pride_triggers,
        },
        "tier3": {
            "watch_context": profile.watch_context,
            "watch_environment": profile.watch_environment,
            "share_triggers": profile.share_triggers,
            "comment_triggers": profile.comment_triggers,
        },
        "tier4": {
            "subcultures": profile.subcultures,
            "cultural_refs": profile.cultural_refs,
            "idols": profile.idols,
            "aspiration": profile.aspiration,
            "hated_things": profile.hated_things,
        },
        "founder_summary": profile.founder_summary,
    }


def get_cross_module_guide(db: Session, universe_id: int) -> dict:
    """
    Return explicit instructions on how this audience profile should modify
    emotion / technique / platform / event decisions.
    """
    profile = get_profile(db, universe_id)
    implications = _derive_implications(profile)

    return {
        "implications": implications,
        "writing_rules": [
            "Mỗi từ ngữ phải qua bộ lọc: 'Nhóm này có hiểu không?'",
            "Hook 3 giây phải chạm vào NỖI SỢ hoặc KHAO KHÁT cụ thể của nhóm này",
            "Subculture reference tạo ra cảm giác 'channel này hiểu tao' — dùng khéo 1 lần/tập",
            "Thời gian xem ảnh hưởng nhịp điệu: tối muộn → slow burn; ban ngày rảnh → hook nhanh",
            "Share trigger: thiết kế 1 khoảnh khắc 'phải share cho bạn bè' theo đúng pattern của nhóm",
        ],
        "red_flags": [
            f"Tránh: {implications.get('emotion', {}).get('avoid', 'không rõ')}",
            "Đừng dùng reference văn hóa không thuộc subculture của nhóm này",
            "Đừng thiết kế kỹ xảo sai age group — làm giảm completion rate",
        ],
    }


# ─── Serializer ───────────────────────────────────────────────────────────────

def _profile_to_dict(p) -> dict:
    if p is None:
        return {}
    return {
        "id": p.id,
        "universe_id": p.universe_id,
        "confidence_score": p.confidence_score,
        # Tier 1
        "age_range_min": p.age_range_min,
        "age_range_max": p.age_range_max,
        "gender": p.gender,
        "locations": p.locations,
        "income_level": p.income_level,
        "occupations": p.occupations,
        "education": p.education,
        "devices": p.devices,
        "peak_hours": p.peak_hours,
        "platforms": p.platforms,
        # Tier 2
        "biggest_fears": p.biggest_fears,
        "deepest_desires": p.deepest_desires,
        "self_image": p.self_image,
        "desired_image": p.desired_image,
        "shame_triggers": p.shame_triggers,
        "pride_triggers": p.pride_triggers,
        "watch_motivation": p.watch_motivation,
        # Tier 3
        "watch_context": p.watch_context,
        "watch_environment": p.watch_environment,
        "share_triggers": p.share_triggers,
        "comment_triggers": p.comment_triggers,
        "post_watch_action": p.post_watch_action,
        "avg_watch_session": p.avg_watch_session,
        "binge_pattern": p.binge_pattern,
        # Tier 4
        "subcultures": p.subcultures,
        "cultural_refs": p.cultural_refs,
        "meme_language": p.meme_language,
        "hated_things": p.hated_things,
        "idols": p.idols,
        "aspiration": p.aspiration,
        # Meta
        "founder_summary": p.founder_summary,
        "auto_insights": p.auto_insights,
        "created_at": p.created_at.isoformat() if p.created_at else None,
        "updated_at": p.updated_at.isoformat() if p.updated_at else None,
    }


# ─── Auto-update from analytics data ──────────────────────────────────────────

def auto_update_from_analytics(db: Session, universe_id: int) -> dict:
    """
    Nguồn 2: Hệ thống tự phân tích data thực tế và cập nhật audience profile.

    Pulls from:
    - PerformanceMetric: retention_3s, avg_watch_seconds, drop_second, platform
    - CommunitySignal: sentiment, archetype_signal, topic_tags, comment_count
    - Episode.published_at: derive peak posting hours from best-performing episodes

    Updates:
    - auto_insights: structured analysis results
    - comment_triggers: from sentiment patterns in community signals
    - peak_hours: from best-performing episodes' creation time
    - platforms: from performance_metrics.platform distribution
    - confidence_score: recalculated
    """
    from models.universe import Episode, PerformanceMetric
    from models.community import CommunitySignal
    from models.audience_profile import AudienceProfile
    import datetime

    profile = get_profile(db, universe_id)
    if not profile:
        profile = AudienceProfile(universe_id=universe_id)
        db.add(profile)

    insights: dict = profile.auto_insights or {}

    # ── 1. Platform distribution from performance data ──────────────────────
    metrics = (
        db.query(PerformanceMetric)
        .join(Episode, Episode.id == PerformanceMetric.episode_id)
        .filter(Episode.universe_id == universe_id)
        .all()
    )

    if metrics:
        platform_counts: dict[str, int] = {}
        retention_by_platform: dict[str, list] = {}
        for m in metrics:
            p = m.platform or "unknown"
            platform_counts[p] = platform_counts.get(p, 0) + 1
            if m.retention_3s is not None:
                retention_by_platform.setdefault(p, []).append(m.retention_3s)

        top_platforms = sorted(platform_counts, key=lambda k: -platform_counts[k])[:3]
        if top_platforms and not profile.platforms:
            profile.platforms = top_platforms

        # Average retention per platform
        avg_retention = {
            p: round(sum(v) / len(v), 1)
            for p, v in retention_by_platform.items() if v
        }
        insights["platform_retention"] = avg_retention

        # Average watch seconds (behavior: giờ xem trung bình)
        watch_times = [m.avg_watch_seconds for m in metrics if m.avg_watch_seconds]
        if watch_times:
            insights["avg_watch_seconds"] = round(sum(watch_times) / len(watch_times), 1)

        # Most common drop second (behavior: khán giả bỏ xem ở giây nào)
        drop_seconds = [m.drop_second for m in metrics if m.drop_second]
        if drop_seconds:
            insights["common_drop_second"] = int(sum(drop_seconds) / len(drop_seconds))

        # Detect if audience skews toward mobile short-form
        mobile_platforms = {"tiktok", "youtube_shorts", "instagram_reels", "facebook_reels"}
        is_short_form = any(p.lower() in mobile_platforms for p in top_platforms)
        insights["short_form_audience"] = is_short_form

    # ── 2. Comment behavior from community signals ───────────────────────────
    signals = (
        db.query(CommunitySignal)
        .filter(CommunitySignal.universe_id == universe_id)
        .limit(200)
        .all()
    )

    if signals:
        # Sentiment distribution
        sentiment_counts: dict[str, int] = {}
        for s in signals:
            sent = s.sentiment or "neutral"
            sentiment_counts[sent] = sentiment_counts.get(sent, 0) + 1
        insights["comment_sentiment_dist"] = sentiment_counts

        # Archetype resonance (what archetypes drive comments)
        archetype_counts: dict[str, int] = {}
        for s in signals:
            if s.archetype_signal:
                archetype_counts[s.archetype_signal] = archetype_counts.get(s.archetype_signal, 0) + 1
        if archetype_counts:
            top_archetype = max(archetype_counts, key=lambda k: archetype_counts[k])
            insights["top_resonating_archetype"] = top_archetype
            insights["archetype_resonance"] = archetype_counts

        # Derive comment_triggers from dominant sentiment
        top_sentiment = max(sentiment_counts, key=lambda k: sentiment_counts[k]) if sentiment_counts else None
        trigger_map = {
            "positive":  "Khi xúc động / tự hào / cảm thấy được hiểu",
            "negative":  "Khi tức giận / bất công / phản đối điều gì đó",
            "curious":   "Khi tò mò / không hiểu / muốn biết thêm",
            "neutral":   "Khi muốn chia sẻ thông tin cho người khác",
        }
        if top_sentiment and not profile.comment_triggers:
            profile.comment_triggers = [trigger_map.get(top_sentiment, "Khi có cảm xúc mạnh")]

        # Top topic tags → cultural signal
        tag_counts: dict[str, int] = {}
        for s in signals:
            for tag in (s.topic_tags or []):
                tag_counts[tag] = tag_counts.get(tag, 0) + 1
        if tag_counts:
            top_tags = sorted(tag_counts, key=lambda k: -tag_counts[k])[:5]
            insights["top_topic_tags"] = top_tags

    # ── 3. Peak hour estimate from best-performing episodes ─────────────────
    top_eps = (
        db.query(Episode)
        .filter(Episode.universe_id == universe_id, Episode.created_at != None)
        .order_by(Episode.created_at.desc())
        .limit(20)
        .all()
    )
    if top_eps:
        hour_counts: dict[int, int] = {}
        for ep in top_eps:
            if ep.created_at:
                h = ep.created_at.hour
                hour_counts[h] = hour_counts.get(h, 0) + 1
        if hour_counts:
            peak_hour = max(hour_counts, key=lambda k: hour_counts[k])
            peak_range = f"{peak_hour:02d}:00-{(peak_hour + 2) % 24:02d}:00"
            if not profile.peak_hours:
                profile.peak_hours = [peak_range]
            insights["detected_peak_hour"] = peak_range

    # ── 4. Save ──────────────────────────────────────────────────────────────
    profile.auto_insights = insights
    profile.confidence_score = _compute_confidence(profile)
    db.commit()
    db.refresh(profile)

    return {
        "universe_id": universe_id,
        "insights_updated": list(insights.keys()),
        "confidence": profile.confidence_score,
        "profile": _profile_to_dict(profile),
    }

