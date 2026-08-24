"""
NOVIVO GENESIS Real World Events Service — Hệ thống Sự kiện Thực tế

Radar quét thế giới bên ngoài và kéo nó vào Vũ trụ của bạn.

Flow:
  1. Scan (web search hoặc thêm tay) → RealWorldEvent detected
  2. Match với active Universes (đối chiếu arc stage + cảm xúc + thể loại)
  3. Gán response_level: natural_integrate / needs_review / high_risk
  4. Level 1 → inject vào Orchestrator user_message tự động
  5. Level 2 → hiển thị lên dashboard, chờ Founder quyết định
  6. Level 3 → chỉ báo cáo, KHÔNG làm gì
"""

from __future__ import annotations
import logging
import datetime
from sqlalchemy.orm import Session

logger = logging.getLogger(__name__)


# ─── Recurring Event Catalog ─────────────────────────────────────────────────
# Cập nhật theo năm: Tết thay đổi ngày, World Cup 4 năm 1 lần, v.v.

RECURRING_EVENTS: dict[str, dict] = {

    "tet_nguyen_dan": {
        "name":             "Tết Nguyên Đán",
        "description":      "Lễ lớn nhất Việt Nam — đoàn tụ gia đình, khởi đầu mới",
        "typical_month":    1,   # Tháng 1-2 tùy năm
        "typical_day":      None,
        "duration_days":    14,
        "plan_ahead_days":  60,
        "social_emotion":   "Đoàn tụ / Hy vọng / Hoài niệm / Ấm áp",
        "response_level":   "natural_integrate",
        "arc_stage_fit":    ["khai_sinh", "phuc_sinh", "cuc_thinh"],
        "genre_fit":        ["gia đình", "drama", "slice of life", "romance"],
        "content_angles":   [
            "Nhân vật đoàn tụ sau thời gian xa cách",
            "Universe khởi đầu chapter mới đúng dịp Tết",
            "Callback về hành trình năm qua — khoảnh khắc hoài niệm",
        ],
        "color": "#f87171",
    },

    "valentine": {
        "name":             "Valentine 14/2",
        "description":      "Ngày lễ tình nhân — cảm xúc yêu thương, lo sợ bị từ chối",
        "typical_month":    2,
        "typical_day":      14,
        "duration_days":    3,
        "plan_ahead_days":  21,
        "social_emotion":   "Yêu thương / Hồi hộp / Sợ bị từ chối",
        "response_level":   "natural_integrate",
        "arc_stage_fit":    ["khai_sinh", "phuc_sinh", "cuc_thinh"],
        "genre_fit":        ["romance", "drama", "slice of life"],
        "content_angles":   [
            "Confession moment trong Universe — tension đỉnh điểm",
            "Nhân vật phải chọn giữa sứ mệnh và tình yêu",
            "Valentine trong Universe của bạn diễn ra như thế nào?",
        ],
        "color": "#f472b6",
    },

    "ngay_quoc_te_phu_nu": {
        "name":             "Ngày Quốc tế Phụ nữ 8/3",
        "description":      "Tôn vinh phụ nữ — empowerment, hy sinh, sức mạnh",
        "typical_month":    3,
        "typical_day":      8,
        "duration_days":    3,
        "plan_ahead_days":  21,
        "social_emotion":   "Trân trọng / Tự hào / Empowerment",
        "response_level":   "natural_integrate",
        "arc_stage_fit":    ["phuc_sinh", "cuc_thinh"],
        "genre_fit":        ["drama", "empowerment", "slice of life"],
        "content_angles":   [
            "Nhân vật nữ chính thể hiện sức mạnh bước ngoặt",
            "Backstory về hy sinh của nhân vật nữ quan trọng",
            "Universe vinh danh người phụ nữ trong thế giới đó",
        ],
        "color": "#f472b6",
    },

    "le_30_4": {
        "name":             "30 tháng 4 — Ngày thống nhất",
        "description":      "Ngày lịch sử Việt Nam",
        "typical_month":    4,
        "typical_day":      30,
        "duration_days":    3,
        "plan_ahead_days":  21,
        "social_emotion":   "Tự hào dân tộc / Hoài niệm lịch sử",
        "response_level":   "needs_review",   # Cần xử lý khéo — nhạy cảm chính trị
        "arc_stage_fit":    ["phuc_sinh", "cuc_thinh"],
        "genre_fit":        ["lịch sử", "drama", "hành động"],
        "content_angles":   [
            "Arc phục sinh của Universe: từ tối tăm vươn lên chiến thắng",
            "Tự hào về hành trình Vũ trụ đã đi qua",
        ],
        "color": "#ef4444",
        "is_sensitive": True,
    },

    "ngay_cua_me": {
        "name":             "Ngày của Mẹ (Chủ nhật 2 tháng 5)",
        "description":      "Tôn vinh người mẹ — tình yêu, hy sinh, ơn nghĩa",
        "typical_month":    5,
        "typical_day":      None,
        "duration_days":    3,
        "plan_ahead_days":  21,
        "social_emotion":   "Biết ơn / Xúc động / Yêu thương",
        "response_level":   "natural_integrate",
        "arc_stage_fit":    ["dong_hoang", "phuc_sinh", "cuc_thinh"],
        "genre_fit":        ["gia đình", "drama", "slice of life"],
        "content_angles":   [
            "Nhân vật nhớ về người mẹ / mentor đã hy sinh",
            "Khoảnh khắc xúc động giữa nhân vật và người thân",
            "Universe có nhân vật mẹ nên được spotlight",
        ],
        "color": "#f472b6",
    },

    "mua_he_tuu_truong": {
        "name":             "Mùa hè & Tựu trường (Jun-Sep)",
        "description":      "Mùa hè, tuổi trẻ, kỳ nghỉ, tựu trường đầy cảm xúc",
        "typical_month":    6,
        "typical_day":      None,
        "duration_days":    90,
        "plan_ahead_days":  30,
        "social_emotion":   "Tự do / Hồi hộp / Hoài niệm / Bắt đầu mới",
        "response_level":   "natural_integrate",
        "arc_stage_fit":    ["khai_sinh", "phuc_sinh"],
        "genre_fit":        ["học đường", "romance", "slice of life", "adventure"],
        "content_angles":   [
            "Universe khai sinh mùa hè: lý tưởng cho world-building đầu tiên",
            "Nhân vật bước vào chương mới — tựu trường / bắt đầu hành trình",
        ],
        "color": "#fbbf24",
    },

    "trung_thu": {
        "name":             "Tết Trung Thu",
        "description":      "Lễ hội ánh trăng — tuổi thơ, gia đình, nguyện ước",
        "typical_month":    9,
        "typical_day":      None,
        "duration_days":    7,
        "plan_ahead_days":  21,
        "social_emotion":   "Hoài niệm / Ấm áp / Ngây thơ / Kỳ diệu",
        "response_level":   "natural_integrate",
        "arc_stage_fit":    ["khai_sinh", "cuc_thinh"],
        "genre_fit":        ["fantasy", "slice of life", "family"],
        "content_angles":   [
            "Universe có yếu tố ánh trăng / kỳ diệu → thời điểm hoàn hảo",
            "Nhân vật nhớ về tuổi thơ — callback hoài niệm",
        ],
        "color": "#f59e0b",
    },

    "halloween": {
        "name":             "Halloween 31/10",
        "description":      "Lễ hội kinh dị, hóa trang — sợ hãi, bí ẩn, hài hước tối",
        "typical_month":    10,
        "typical_day":      31,
        "duration_days":    7,
        "plan_ahead_days":  21,
        "social_emotion":   "Sợ hãi thú vị / Bí ẩn / Hài hước đen",
        "response_level":   "natural_integrate",
        "arc_stage_fit":    ["dong_hoang", "phuc_sinh"],
        "genre_fit":        ["kinh dị", "mystery", "fantasy", "thriller"],
        "content_angles":   [
            "Reveal bí ẩn tối tăm nhất của Universe",
            "Nhân vật phản diện spotlight episode",
            "Easter egg kinh dị ẩn trong video",
        ],
        "color": "#f97316",
    },

    "ngay_nha_giao": {
        "name":             "Ngày Nhà giáo Việt Nam 20/11",
        "description":      "Tôn vinh thầy cô giáo — ơn nghĩa, tri thức, truyền đạt",
        "typical_month":    11,
        "typical_day":      20,
        "duration_days":    3,
        "plan_ahead_days":  14,
        "social_emotion":   "Biết ơn / Tôn trọng / Ký ức tuổi học trò",
        "response_level":   "natural_integrate",
        "arc_stage_fit":    ["phuc_sinh", "cuc_thinh"],
        "genre_fit":        ["học đường", "drama", "slice of life"],
        "content_angles":   [
            "Nhân vật mentor / người dẫn đường trong Universe được spotlight",
            "Flashback về người đã truyền cảm hứng cho nhân vật chính",
        ],
        "color": "#60a5fa",
    },

    "giang_sinh": {
        "name":             "Giáng sinh 25/12",
        "description":      "Noel — kỳ diệu, tặng quà, hy vọng, đoàn kết",
        "typical_month":    12,
        "typical_day":      25,
        "duration_days":    10,
        "plan_ahead_days":  45,
        "social_emotion":   "Kỳ diệu / Ấm áp / Hy vọng / Đoàn tụ",
        "response_level":   "natural_integrate",
        "arc_stage_fit":    ["khai_sinh", "phuc_sinh", "cuc_thinh"],
        "genre_fit":        ["fantasy", "romance", "family", "slice of life"],
        "content_angles":   [
            "Khoảnh khắc kỳ diệu nhất Universe — Giáng sinh phiên bản Vũ trụ",
            "Nhân vật tặng nhau thứ có ý nghĩa sâu sắc với lore",
            "Arc phục sinh nhỏ: điều tốt xảy ra bất ngờ",
        ],
        "color": "#34d399",
    },

    "world_cup": {
        "name":             "FIFA World Cup",
        "description":      "Giải bóng đá thế giới — cạnh tranh, đỉnh cao, chiến thắng và nước mắt",
        "typical_month":    11,  # World Cup thường diễn ra tháng 11-12 (hoặc 6-7 tùy năm)
        "typical_day":      20,
        "duration_days":    30,
        "plan_ahead_days":  60,
        "social_emotion":   "Hồi hộp / Tự hào dân tộc / Vỡ òa / Thất vọng cực độ",
        "response_level":   "natural_integrate",
        "arc_stage_fit":    ["sa_nga", "dong_hoang", "phuc_sinh", "cuc_thinh"],
        "genre_fit":        ["thể thao", "drama", "hành động", "cạnh tranh"],
        "content_angles":   [
            "Tournament arc: nhân vật phải vượt qua đối thủ mạnh nhất để tiến lên",
            "Khoảnh khắc quyết định — penalty shootout của số phận Universe",
            "Đội yếu đối đầu đội mạnh: giai đoạn Đồng Hoang tìm lại bản thân",
            "Chiến thắng vang dội sau chuỗi thất bại — Phục Sinh moment",
        ],
        "color": "#60a5fa",
    },

    "sea_games": {
        "name":             "SEA Games",
        "description":      "Đại hội thể thao Đông Nam Á — tự hào dân tộc, đoàn kết khu vực",
        "typical_month":    5,
        "typical_day":      1,
        "duration_days":    14,
        "plan_ahead_days":  45,
        "social_emotion":   "Tự hào dân tộc / Cổ vũ / Đoàn kết / Hy vọng",
        "response_level":   "natural_integrate",
        "arc_stage_fit":    ["phuc_sinh", "cuc_thinh"],
        "genre_fit":        ["thể thao", "drama", "hành động", "slice of life"],
        "content_angles":   [
            "Nhân vật đại diện cho cộng đồng — mang trên vai kỳ vọng của nhiều người",
            "Rivalité đẹp: 2 nhân vật đối lập nhau nhưng cùng tôn trọng nhau",
            "Thất bại rồi trở lại mạnh hơn — arc phục sinh của Universe",
        ],
        "color": "#f59e0b",
    },
}


# ─── Emotion keyword map (module-level, not rebuilt per call) ──────────────────
# Maps CORE_EMOTIONS key → Vietnamese/English keywords found in social_emotion text

_EMOTION_SOCIAL_KEYWORDS: dict[str, list[str]] = {
    "to_mo":           ["tò mò", "bí ẩn", "kỳ lạ", "lạ", "hỏi", "curious"],
    "hoi_hop":         ["hồi hộp", "căng thẳng", "kỳ vọng", "chờ đợi", "hào hứng"],
    "lo_lang":         ["lo lắng", "sợ", "lo ngại", "bất an", "bất ổn", "lo sợ"],
    "tuc_gian":        ["tức giận", "tức", "bức xúc", "giận", "phẫn nộ"],
    "ngac_nhien":      ["ngạc nhiên", "bất ngờ", "wow", "không ngờ", "kinh ngạc"],
    "xuc_dong":        ["xúc động", "cảm động", "nước mắt", "rơi lệ", "xúc cảm"],
    "tu_hao":          ["tự hào", "vinh quang", "kiêu hãnh", "empowerment", "tự tin"],
    "phan_no":         ["phẫn nộ", "phản đối", "bức xúc", "phân nộ", "phản ứng dữ dội"],
    "thuoc_ve":        ["đoàn kết", "thuộc về", "cộng đồng", "gia đình", "đoàn tụ", "solidarity"],
    "truyen_cam_hung": ["truyền cảm hứng", "cảm hứng", "động lực", "motivation", "inspiring"],
    "hoai_niem":       ["hoài niệm", "ký ức", "xưa", "tuổi thơ", "nhớ", "nostalgic"],
    "hy_vong":         ["hy vọng", "kỳ diệu", "tươi sáng", "bắt đầu mới", "ấm áp", "hope"],
}


# ─── Response level rules ─────────────────────────────────────────────────────

def _determine_response_level(event_type: str, is_political: bool = False,
                               is_sensitive: bool = False) -> str:
    """Determine response level based on event type and risk flags."""
    if is_political or is_sensitive:
        return "high_risk"
    if event_type == "social_event":
        return "high_risk"   # Thiên tai / scandal → không bao giờ tự làm
    if event_type == "content_industry":
        return "needs_review"   # Đối thủ / algorithm → hỏi trước
    if event_type == "social_trend":
        return "natural_integrate"   # Trend viral → window ngắn → tự làm
    if event_type == "recurring":
        return "natural_integrate"   # Định kỳ → biết trước → tự làm
    return "needs_review"


# ─── Universe matching ────────────────────────────────────────────────────────

def match_event_to_universes(db: Session, event_data: dict) -> list[dict]:
    """
    Cross-reference an event with all active Universes.

    Matching criteria:
    1. Arc stage alignment — does current stage fit the event's arc_stage_fit?  (+3.0)
    2. Genre alignment — does universe genre fit the event?                     (+2.0)
    3. Emotional alignment — social_emotion vs Stage dominant/avoid emotions    (+2.0/-1.0/+0.5)
    4. Character dimension — character descriptions resonate with event          (+1.0)
    5. Demographic filter — audience profile high/low relevance for event type  (+1.5/-1.0)

    Returns list of matches sorted by match_score desc.
    """
    from models.universe import Universe, UniverseStatus, MacroArc
    from services import emotion_service
    from services import audience_service as _aud_svc

    # Universe has no `is_active` column; the old filter raised AttributeError and
    # made POST /api/events/create answer 500 every time.
    universes = db.query(Universe).filter(Universe.status == UniverseStatus.active).all()
    matches = []

    arc_stage_fit = set(event_data.get("arc_stage_fit", []))
    genre_fit_lower = [g.lower() for g in event_data.get("genre_fit", [])]

    for uni in universes:
        score = 0.0
        reasons = []

        # Fetch current arc stage
        macro = db.query(MacroArc).filter(MacroArc.universe_id == uni.id).first()
        current_stage = macro.current_stage.value if macro else "khai_sinh"

        # 1. Arc stage alignment
        if current_stage in arc_stage_fit:
            score += 3.0
            reasons.append(f"Giai đoạn {current_stage} khớp với sự kiện")

        # 2. Genre alignment
        uni_genre = (uni.genre or "").lower()
        if any(g in uni_genre for g in genre_fit_lower) or any(uni_genre in g for g in genre_fit_lower):
            score += 2.0
            reasons.append(f"Thể loại {uni.genre} phù hợp")

        # 3. Emotional alignment — cross-reference social_emotion text with stage emotions
        stage_dominant = set(emotion_service.STAGE_EMOTIONS.get(current_stage, {}).get("dominant", []))
        stage_avoid    = set(emotion_service.STAGE_EMOTIONS.get(current_stage, {}).get("avoid", []))
        social_em_lower = event_data.get("social_emotion", "").lower()

        dominant_match = any(
            any(kw in social_em_lower for kw in _EMOTION_SOCIAL_KEYWORDS.get(k, []))
            for k in stage_dominant
        )
        avoid_clash = any(
            any(kw in social_em_lower for kw in _EMOTION_SOCIAL_KEYWORDS.get(k, []))
            for k in stage_avoid
        )

        if dominant_match:
            score += 2.0
            reasons.append("Cảm xúc xã hội khớp trực tiếp với cảm xúc chủ đạo giai đoạn")
        elif avoid_clash:
            score -= 1.0   # Penalize mismatch
        elif social_em_lower:
            score += 0.5   # Neutral: social emotion present but no direct match

        # 4. Xã hội Vạn vật — character/society matching
        # Check if any character description, role, or status resonates with the social event
        social_em_text = event_data.get("social_emotion", "") + " " + event_data.get("summary", "")
        social_em_lower2 = social_em_text.lower()
        try:
            chars = uni.characters or []
            for char in chars[:10]:  # Check first 10 characters only
                char_text = ((char.description or "") + " " + (char.last_status or "")).lower()
                if char_text and any(
                    kw in social_em_lower2 or kw in char_text
                    for kw in ["đau", "vượt qua", "chiến đấu", "hy sinh", "yêu", "mất", "tìm", "khám phá"]
                    if kw in social_em_lower2 and kw in char_text
                ):
                    score += 1.0
                    reasons.append(f"Nhân vật '{char.name}' có thể phản ứng tự nhiên với sự kiện")
                    break  # One character match is enough
        except Exception:
            pass  # characters may not be loaded — skip silently

        # 5. Demographic relevance — does the audience profile of this Universe
        # find this event type highly relevant or low relevance?
        try:
            audience_profile = _aud_svc.get_profile(db, uni.id)
            if audience_profile:
                implications = _aud_svc._derive_implications(audience_profile)
                event_filter = implications.get("event_filter", {})
                event_title_lower = event_data.get("title", "").lower()
                high_rel = [e.lower() for e in event_filter.get("high_relevance_events", [])]
                low_rel  = [e.lower() for e in event_filter.get("low_relevance_events", [])]
                if any(kw in event_title_lower for kw in high_rel):
                    score += 1.5
                    reasons.append(
                        f"Nhân khẩu học ({event_filter.get('label', 'khán giả')}) "
                        f"rất quan tâm sự kiện này"
                    )
                elif any(kw in event_title_lower for kw in low_rel):
                    score -= 1.0
                    reasons.append(
                        f"Nhân khẩu học ({event_filter.get('label', 'khán giả')}) "
                        f"ít quan tâm sự kiện này"
                    )
        except Exception:
            pass  # audience profile optional — skip silently

        if score < 1.0:
            continue  # No meaningful match

        # Generate suggested angle based on context
        angles = event_data.get("content_angles", [])
        suggested_angle = angles[0] if angles else "Lồng ghép sự kiện vào arc hiện tại của Universe"

        matches.append({
            "universe_id":      uni.id,
            "universe_name":    uni.name,
            "arc_stage":        current_stage,
            "match_score":      score,
            "match_reason":     " + ".join(reasons),
            "suggested_angle":  suggested_angle,
        })

    return sorted(matches, key=lambda x: -x["match_score"])


# ─── Scan from web search ─────────────────────────────────────────────────────

async def scan_trending_events(db: Session, user_id: int | None = None) -> list[dict]:
    """
    Trigger a web search scan to detect trending events across all 4 event types.
    Covers: social_trend (Type 2), social_event (Type 3), content_industry (Type 4).
    Type 1 (recurring) is handled by RECURRING_EVENTS catalog — no scan needed.
    Returns list of newly created RealWorldEvent dicts.
    """
    from services.web_search_service import search_trending
    from models.realworld_event import RealWorldEvent, EventType, EventStatus

    # Tuple: (query, event_type, is_political_hint, is_sensitive_hint, time_window_hours, social_emotion_hint)
    scan_config = [
        # Type 2 — Social Trend (viral / short window)
        ("TikTok trending Vietnam viral hôm nay 2026",     "social_trend",     False, False, 24,  "Tò mò / Hứng thú"),
        ("viral sound TikTok format đang hot Vietnam",     "social_trend",     False, False, 24,  "Hồi hộp / Tò mò"),
        ("hashtag đang viral mạng xã hội Việt Nam",       "social_trend",     False, False, 48,  "Tò mò / Hứng thú"),
        ("trend video format đang được làm lại hàng loạt", "social_trend",    False, False, 24,  "Tò mò / Hứng thú"),
        # Type 3 — Social Event (sensitive — auto high_risk unless overridden)
        ("tin tức nổi bật hôm nay Việt Nam sự kiện xã hội", "social_event",   False, True,  72,  "Lo lắng / Quan tâm"),
        ("sự kiện cộng đồng đang được quan tâm nhiều nhất", "social_event",   False, True,  72,  "Lo lắng / Đồng cảm"),
        # Type 4 — Content Industry (needs_review)
        ("YouTube creator Vietnam ra video mới format lạ",  "content_industry", False, False, 120, "Tò mò / Cạnh tranh"),
        ("TikTok algorithm thay đổi 2026 content strategy", "content_industry", False, False, 168, "Lo lắng / Tò mò"),
    ]

    all_results_typed: list[tuple[dict, str, bool, bool, int, str]] = []
    for query, ev_type, is_pol, is_sens, window_h, em_hint in scan_config:
        try:
            results = await search_trending(query, max_results=2)
            for r in (results or []):
                all_results_typed.append((r, ev_type, is_pol, is_sens, window_h, em_hint))
        except Exception as exc:
            logger.warning(f"[EventRadar] Scan query '{query}' failed: {exc}")

    if not all_results_typed:
        return []

    # Deduplicate by title
    seen_titles: set[str] = set()
    created: list[dict] = []

    for r, ev_type, is_pol, is_sens, window_h, em_hint in all_results_typed:
        title = (r.get("title") or "")[:300].strip()
        if not title or title.lower() in seen_titles:
            continue
        seen_titles.add(title.lower())

        # Determine response level based on event type + flags
        resp_level = _determine_response_level(ev_type, is_political=is_pol, is_sensitive=is_sens)

        event = RealWorldEvent(
            title=title,
            summary=(r.get("content") or r.get("snippet") or "")[:800],
            event_type=EventType(ev_type),
            response_level=resp_level,
            status=EventStatus.detected,
            social_emotion=em_hint,
            time_window_hours=window_h,
            is_political=is_pol,
            is_sensitive=is_sens,
            source_url=r.get("url"),
            raw_search_data=r,
            is_recurring=False,
            created_by_id=user_id,
            expires_at=datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=window_h),
        )

        # Try to match universes — use broad arc_stage_fit for trends, narrow for social events
        if ev_type == "social_trend":
            arc_fit = ["sa_nga", "dong_hoang", "phuc_sinh", "cuc_thinh"]
        elif ev_type == "content_industry":
            arc_fit = ["cuc_thinh", "khai_huyen"]
        else:
            arc_fit = []   # social_event → high_risk → let Founder decide universe
        event_data = {
            "arc_stage_fit":  arc_fit,
            "genre_fit":      [],
            "content_angles": [],
            "social_emotion": event.social_emotion,
        }
        matches = match_event_to_universes(db, event_data)
        event.universe_matches = matches[:5]

        if matches:
            event.status = EventStatus.matched

        db.add(event)
        db.flush()
        created.append(_event_to_dict(event))

    db.commit()
    return created


# ─── Recurring event calendar ─────────────────────────────────────────────────

def get_upcoming_recurring(days_ahead: int = 90) -> list[dict]:
    """
    Return recurring events happening in the next N days.
    Includes plan_ahead_days so system knows when to start preparing.
    """
    today = datetime.date.today()
    year = today.year
    upcoming = []

    for key, ev in RECURRING_EVENTS.items():
        month = ev["typical_month"]
        day   = ev.get("typical_day") or 1

        # Check this year and next year (handle Tết etc.)
        for y in [year, year + 1]:
            try:
                event_date = datetime.date(y, month, day)
            except ValueError:
                continue

            days_until = (event_date - today).days
            plan_from  = days_until - ev.get("plan_ahead_days", 30)

            if -ev.get("duration_days", 1) <= days_until <= days_ahead:
                upcoming.append({
                    "key":              key,
                    "name":             ev["name"],
                    "description":      ev["description"],
                    "date":             event_date.isoformat(),
                    "days_until":       days_until,
                    "plan_from_today":  plan_from,  # negative = should have started
                    "duration_days":    ev["duration_days"],
                    "plan_ahead_days":  ev.get("plan_ahead_days", 30),
                    "typical_month":    ev["typical_month"],
                    "typical_day":      ev.get("typical_day"),
                    "social_emotion":   ev["social_emotion"],
                    "response_level":   ev["response_level"],
                    "arc_stage_fit":    ev["arc_stage_fit"],
                    "genre_fit":        ev["genre_fit"],
                    "content_angles":   ev["content_angles"],
                    "color":            ev["color"],
                    "is_sensitive":     ev.get("is_sensitive", False),
                    "status": (
                        "now" if -ev["duration_days"] <= days_until <= 0
                        else "soon" if days_until <= ev.get("plan_ahead_days", 30)
                        else "upcoming"
                    ),
                })
                break  # Only add once (this year or next)

    return sorted(upcoming, key=lambda x: x["days_until"])


# ─── CRUD ─────────────────────────────────────────────────────────────────────

def create_event(
    db: Session,
    title: str,
    summary: str,
    event_type: str,
    social_emotion: str,
    time_window_hours: int = 48,
    source_url: str | None = None,
    is_political: bool = False,
    is_sensitive: bool = False,
    user_id: int | None = None,
) -> dict:
    from models.realworld_event import RealWorldEvent, EventType, EventStatus

    response_level = _determine_response_level(event_type, is_political, is_sensitive)

    ev_data = {
        "arc_stage_fit":  [],
        "genre_fit":      [],
        "content_angles": [],
        "social_emotion": social_emotion,
    }

    event = RealWorldEvent(
        title=title,
        summary=summary,
        event_type=EventType(event_type),
        response_level=response_level,
        status=EventStatus.detected,
        social_emotion=social_emotion,
        time_window_hours=time_window_hours,
        source_url=source_url,
        is_political=is_political,
        is_sensitive=is_sensitive,
        created_by_id=user_id,
        expires_at=(
            datetime.datetime.now(datetime.timezone.utc)
            + datetime.timedelta(hours=time_window_hours)
        ),
    )

    matches = match_event_to_universes(db, ev_data)
    event.universe_matches = matches[:5]
    if matches:
        event.status = EventStatus.matched

    db.add(event)
    db.commit()
    db.refresh(event)
    return _event_to_dict(event)


def approve_event(db: Session, event_id: int) -> dict:
    """Founder duyệt sự kiện. Chỉ hợp lệ khi đang ở detected/matched (chưa duyệt/từ chối/dùng/hết hạn).

    Dùng UPDATE...WHERE nguyên tử để approve và reject bắn cùng lúc vào 1 event
    không thể cùng thành công — chỉ request tới trước mới thắng.
    """
    from models.realworld_event import RealWorldEvent, EventStatus
    ev = db.query(RealWorldEvent).filter(RealWorldEvent.id == event_id).first()
    if not ev:
        return {}
    updated = (
        db.query(RealWorldEvent)
        .filter(
            RealWorldEvent.id == event_id,
            RealWorldEvent.status.in_([EventStatus.detected, EventStatus.matched]),
        )
        .update({"status": EventStatus.approved}, synchronize_session=False)
    )
    if not updated:
        db.rollback()
        raise ValueError(f"Không thể phê duyệt sự kiện đang ở trạng thái '{ev.status.value}'")
    db.commit()
    db.refresh(ev)
    return _event_to_dict(ev)


def reject_event(db: Session, event_id: int) -> dict:
    """Founder từ chối sự kiện. Chỉ hợp lệ khi đang ở detected/matched (chưa duyệt/từ chối/dùng/hết hạn)."""
    from models.realworld_event import RealWorldEvent, EventStatus
    ev = db.query(RealWorldEvent).filter(RealWorldEvent.id == event_id).first()
    if not ev:
        return {}
    updated = (
        db.query(RealWorldEvent)
        .filter(
            RealWorldEvent.id == event_id,
            RealWorldEvent.status.in_([EventStatus.detected, EventStatus.matched]),
        )
        .update({"status": EventStatus.rejected}, synchronize_session=False)
    )
    if not updated:
        db.rollback()
        raise ValueError(f"Không thể từ chối sự kiện đang ở trạng thái '{ev.status.value}'")
    db.commit()
    db.refresh(ev)
    return _event_to_dict(ev)


def mark_integrated(db: Session, event_id: int) -> None:
    from models.realworld_event import RealWorldEvent, EventStatus
    ev = db.query(RealWorldEvent).filter(RealWorldEvent.id == event_id).first()
    if ev:
        ev.status = EventStatus.integrated
        db.commit()


def get_active_events(db: Session, universe_id: int | None = None) -> list[dict]:
    """Return non-expired, non-rejected events. Filter by universe if provided."""
    from models.realworld_event import RealWorldEvent, EventStatus
    now = datetime.datetime.now(datetime.timezone.utc)

    q = db.query(RealWorldEvent).filter(
        RealWorldEvent.status.notin_([EventStatus.rejected, EventStatus.expired]),
        (RealWorldEvent.expires_at == None) | (RealWorldEvent.expires_at > now),
    ).order_by(RealWorldEvent.detected_at.desc()).limit(100)

    events = q.all()

    if universe_id:
        filtered = []
        for ev in events:
            matches = ev.universe_matches or []
            if any(m.get("universe_id") == universe_id for m in matches):
                filtered.append(ev)
        return [_event_to_dict(e) for e in filtered]

    return [_event_to_dict(e) for e in events]


def get_events_list(db: Session, skip: int = 0, limit: int = 50,
                    event_type: str | None = None, status: str | None = None) -> dict:
    from models.realworld_event import RealWorldEvent
    q = db.query(RealWorldEvent)
    if event_type:
        q = q.filter(RealWorldEvent.event_type == event_type)
    if status:
        q = q.filter(RealWorldEvent.status == status)
    total = q.count()
    items = q.order_by(RealWorldEvent.detected_at.desc()).offset(skip).limit(limit).all()
    return {"total": total, "items": [_event_to_dict(e) for e in items]}


# ─── Orchestrator block ───────────────────────────────────────────────────────

def get_event_block(db: Session, universe_id: int) -> str:
    """
    Return the SỰ KIỆN THỰC TẾ block for injection into the Orchestrator user message.

    Only includes:
    - Active Level 1 (natural_integrate) events matching this universe → inject directly
    - Active Level 2 (needs_review) events that are approved → inject with optional flag
    - Upcoming recurring events (≤30 days) → planning context
    Does NOT inject Level 3 (high_risk) events.
    """
    from models.realworld_event import RealWorldEvent, ResponseLevel, EventStatus
    now = datetime.datetime.now(datetime.timezone.utc)

    # Query active matching events
    all_events = db.query(RealWorldEvent).filter(
        RealWorldEvent.status.in_([
            EventStatus.detected, EventStatus.matched, EventStatus.approved
        ]),
        RealWorldEvent.response_level.in_([
            ResponseLevel.natural_integrate, ResponseLevel.needs_review
        ]),
        (RealWorldEvent.expires_at == None) | (RealWorldEvent.expires_at > now),
        RealWorldEvent.is_political == False,
        RealWorldEvent.is_sensitive == False,
    ).order_by(RealWorldEvent.detected_at.desc()).limit(20).all()

    # Filter to universe matches
    universe_events = []
    for ev in all_events:
        matches = ev.universe_matches or []
        match = next((m for m in matches if m.get("universe_id") == universe_id), None)
        if match or not matches:  # include if matched OR no matches yet (just detected)
            universe_events.append((ev, match))

    # Upcoming recurring events (next 30 days)
    upcoming = [u for u in get_upcoming_recurring(30) if u["status"] in ("now", "soon")]

    if not universe_events and not upcoming:
        return ""

    lines = [
        "══════════════════════════════════════════════════════════════════",
        "SỰ KIỆN THỰC TẾ — REAL WORLD RADAR",
        "══════════════════════════════════════════════════════════════════",
        "",
        "TRIẾT LÝ:",
        "  Không chạy theo trend — lồng trend vào Vũ trụ đang có sẵn.",
        "  Khán giả không biết mày ăn theo trend.",
        "  Họ chỉ thấy Vũ trụ họ yêu thích đang phản chiếu cuộc sống của họ.",
        "",
    ]

    if universe_events:
        lines += [
            "SỰ KIỆN ĐANG DIỄN RA (có thể lồng ghép tự nhiên):",
        ]
        for ev, match in universe_events[:3]:
            level_icon = "✅" if ev.response_level == ResponseLevel.natural_integrate else "⚠️"
            lines += [
                f"",
                f"  {level_icon} [{ev.event_type.value.upper()}] {ev.title}",
                f"     Cảm xúc xã hội: {ev.social_emotion or 'chưa xác định'}",
                f"     Cửa sổ thời gian: ~{ev.time_window_hours}h",
            ]
            if match:
                lines.append(f"     Angle gợi ý: {match.get('suggested_angle', '')}")
            lines.append(
                f"     → Lồng vào kịch bản một cách tự nhiên — khán giả không thấy mày 'ăn theo'."
            )

    if upcoming:
        lines += [
            "",
            "SỰ KIỆN SẮP ĐẾN (cần chuẩn bị kế hoạch):",
        ]
        for u in upcoming[:3]:
            lines += [
                f"  🗓️ {u['name']} — {u['days_until']} ngày nữa",
                f"     Cảm xúc: {u['social_emotion']}",
                f"     Arc phù hợp: {', '.join(u['arc_stage_fit'])}",
            ]

    lines += [
        "",
        "LƯU Ý TÍCH HỢP:",
        "  - Đừng nhắc tên sự kiện thẳng trong kịch bản — để Vũ trụ phản chiếu, không copy",
        "  - Cảm xúc xã hội phải khớp với cảm xúc Universe đang cần tạo ra",
        "  - Nếu không lồng được tự nhiên → BỎ QUA — đừng gượng ép",
        "══════════════════════════════════════════════════════════════════",
    ]

    return "\n".join(lines)


# ─── Serializer ───────────────────────────────────────────────────────────────

def _event_to_dict(ev) -> dict:
    if ev is None:
        return {}
    return {
        "id":                ev.id,
        "title":             ev.title,
        "summary":           ev.summary,
        "event_type":        ev.event_type.value if ev.event_type else None,
        "response_level":    ev.response_level.value if ev.response_level else None,
        "status":            ev.status.value if ev.status else None,
        "social_emotion":    ev.social_emotion,
        "time_window_hours": ev.time_window_hours,
        "source_url":        ev.source_url,
        "universe_matches":  ev.universe_matches or [],
        "is_recurring":      ev.is_recurring,
        "recurring_key":     ev.recurring_key,
        "is_political":      ev.is_political,
        "is_sensitive":      ev.is_sensitive,
        "detected_at":       ev.detected_at.isoformat() if ev.detected_at else None,
        "expires_at":        ev.expires_at.isoformat() if ev.expires_at else None,
        "created_at":        ev.created_at.isoformat() if ev.created_at else None,
    }
