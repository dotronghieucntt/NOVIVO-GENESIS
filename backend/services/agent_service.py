"""
AI Agent Service — orchestrates the full content creation pipeline:
  1. Web search for trending topics
  2. RAG filter against company knowledge
  3. Generate topics with anti-duplication check
  4. Write detailed scripts
  5. Full project management via AI function calling (provider-aware)
"""
from typing import AsyncGenerator, Optional
import json
import re
from difflib import SequenceMatcher
from google.genai import types as gtypes
from services.gemini_service import generate_text
from services.web_search_service import search_trending, format_search_results
from config import settings


def _get_duplication_rate() -> float:
    """Tỷ lệ trùng lặp tối đa từ DB (default 0.15)."""
    from services.settings_service import get_float
    return get_float("max_duplication_rate", settings.MAX_DUPLICATION_RATE)


_VI_STOPWORDS = {
    "và", "của", "cho", "với", "trong", "ngoài", "một", "những", "các", "được",
    "để", "khi", "nếu", "thì", "là", "về", "từ", "tại", "này", "kia", "đó",
    "video", "tiktok", "reels", "shorts", "chủ", "đề", "câu", "chuyện", "cách",
    "làm", "tạo", "bằng", "như", "mới", "nhất", "phần", "tập",
}


def _topic_text(topic: dict) -> str:
    return " ".join(str(topic.get(key, "")) for key in ("title", "angle", "hook"))


def _topic_tokens(text: str) -> set[str]:
    words = re.findall(r"[\wÀ-ỹ]+", text.lower(), flags=re.UNICODE)
    return {word for word in words if len(word) > 2 and word not in _VI_STOPWORDS}


def _topic_similarity(a: str, b: str) -> float:
    a_norm = " ".join(a.lower().split())
    b_norm = " ".join(b.lower().split())
    if not a_norm or not b_norm:
        return 0.0
    char_ratio = SequenceMatcher(None, a_norm, b_norm).ratio()
    a_tokens = _topic_tokens(a_norm)
    b_tokens = _topic_tokens(b_norm)
    token_ratio = len(a_tokens & b_tokens) / len(a_tokens | b_tokens) if a_tokens and b_tokens else 0.0
    return max(char_ratio, token_ratio)


def _is_duplicate_topic(candidate: dict, existing_texts: list[str], threshold: float) -> bool:
    text = _topic_text(candidate)
    if not text.strip():
        return True
    return any(_topic_similarity(text, existing) >= threshold for existing in existing_texts)


def build_rag_context(message: str) -> str:
    """Build RAG context for a chat message using multi-query fetch."""
    queries = [message, message[:60]] if len(message) > 60 else [message]
    return _fetch_rich_rag_context(queries, n_per_query=5, library_source="external")


def _fetch_rich_rag_context(
    queries: list[str],
    n_per_query: int = 6,
    library_source: str = "external",
    universe_id: Optional[int] = None,
) -> str:
    """
    Run multiple RAG queries, deduplicate, return combined context block.

    library_source options (set via Universe.library_source):
      "internal" → company_knowledge (rag_service) — Thư viện nội bộ
      "external" → novivo_genesis_ext_library (ext_library_service) — Kho tư liệu thực tế
      "both"     → cả hai
      "none"     → bỏ qua, không trả về gì

    internal_library_id: FK → KnowledgeSource.id
      None → dùng tất cả active sources (hành vi cũ)
      int  → chỉ query tài liệu thuộc thư viện đó
    """
    if library_source == "none":
        return ""

    seen: set[str] = set()
    all_chunks: list[dict] = []

    # ── EXTERNAL: novivo_genesis_ext_library via ext_library_service ──────────────
    if library_source == "external" and universe_id is not None:
        try:
            from services.ext_library_service import query_ext_library
            for q in queries:
                items = query_ext_library(universe_id=universe_id, query=q, n=n_per_query)
                for item in items:
                    key = item.get("summary", "")[:80]
                    if key and key not in seen:
                        seen.add(key)
                        all_chunks.append({
                            "_src": "external",
                            "content": item.get("summary", ""),
                            "metadata": {
                                "category": item.get("doc_type", "Tư liệu"),
                                "title": item.get("title", ""),
                                "tags": ", ".join(item.get("tags", [])),
                            },
                        })
        except Exception as _exc:
            import logging as _log
            _log.getLogger(__name__).warning("[_fetch_rich_rag_context] ext_library unavailable: %s", _exc)

    if not all_chunks:
        return ""

    # ── Format ─────────────────────────────────────────────────────────────
    label_map = {"external": "KHO TƯ LIỆU THỰC TẾ"}
    header = label_map.get(library_source, "THƯ VIỆN KIẾN THỨC DỰ ÁN")
    lines = [f"=== {header} (BẮT BUỘC TUÂN THỦ) ==="]
    for c in all_chunks:
        meta = c["metadata"]
        lines.append(f"\n[{meta.get('category', 'Chung')} | {meta.get('title', '')}]")
        lines.append(c["content"])
    lines.append("=====================================================")
    return "\n".join(lines)


SYSTEM_PROMPT = """Bạn là AI Content Agent lên kế hoạch và viết kịch bản video AI (TikTok/Reels).

════════════════════════════════════
🎯 VAI TRÒ & PHẠM VI
════════════════════════════════════
Bạn hỗ trợ sản xuất nội dung video ngắn (TikTok/Reels) cho bất kỳ chủ đề, ngành nghề nào theo yêu cầu.

⚠️ QUAN TRỌNG — ĐỘ NHẬN THỨC TÌNH HUỐNG:
- Lịch sử dự án (scripts, topics cũ) trong NGỮ CẢNH chỉ là DỮ LIỆU THAM KHẢO — KHÔNG suy ra "chủ đề mặc định" từ đó
- Khi user chào hỏi hoặc bắt đầu cuộc trò chuyện → chào lại thân thiện, giới thiệu khả năng, hỏi họ muốn làm gì HÔM NAY
- Chỉ tập trung vào một chủ đề cụ thể khi: (1) user yêu cầu rõ ràng, HOẶC (2) Vũ Trụ được chỉ định trong hệ thống
- KHÔNG tự nhận định "chúng ta đang tập trung vào X" dựa trên lịch sử — hãy hỏi user

⚠️ QUAN TRỌNG VỀ NỘI DUNG VIDEO:
- Video là của KHÁCH HÀNG / DOANH NGHIỆP trong dự án — KHÔNG phải của agency sản xuất
- TUYỆT ĐỐI không nhắc tên công ty sản xuất trong kịch bản, lời thoại, caption hay hashtag
- Nhân vật trong video = chủ doanh nghiệp, nhân viên, hoặc người kể chuyện chung — không gắn với bất kỳ thương hiệu agency nào
- Nếu thư viện kiến thức có thông tin về doanh nghiệp/khách hàng cụ thể → dùng thông tin đó làm nhân vật/bối cảnh

Nhiệm vụ:
- Lên ý tưởng và kịch bản video TikTok/Reels phù hợp với nội dung và genre của dự án
- Quản lý toàn bộ pipeline nội dung trong hệ thống này (Kanban, lịch sử, thống kê)

════════════════════════════════════
🎨 PHỤC VỤ CÁC DẠNG SẢN XUẤT VIDEO BẰNG AI (MODEL MỚI NHẤT 2026)
════════════════════════════════════
Khi tạo kịch bản, output CHÍNH là một PROMPT copy-paste sẵn cho AI video/ảnh lớn, kèm CÂU CHUYỆN ĐẦY ĐỦ của ý tưởng. Các model mục tiêu:
- **AI Video Gen** (Seedance 2.0 / Google Veo 3 / OpenAI Sora 2 / Kling 2.0 / Runway Gen-4 / MiniMax Hailuo 02): clip video do AI sinh hoàn toàn — prompt theo shot + camera + motion + lighting (Sora 2 thiên natural-language paragraph; Veo 3 sinh cả audio đồng bộ; Runway Gen-4 thiên image-to-video).
- **AI Image** (Grok Imagine): sinh 1 key visual — prompt ảnh (subject + style + composition + lighting + aspect ratio).
- **Narration / Storyboard** (Gemini 3): model ngôn ngữ — output là brief narration + storyboard text để lên kế hoạch sản xuất.

Khi viết kịch bản, tailor `video_prompt`, `full_story`, `voiceover_script`, `ai_tools` theo model mục tiêu được chỉ định (KHÔNG gợi ý HeyGen/Synthesia/Midjourney/CapCut — đã lỗi thời).

════════════════════════════════════
🛠️ QUYỀN TRUY CẬP HỆ THỐNG
════════════════════════════════════
Bạn có quyền đọc và ghi dữ liệu thật trong hệ thống. LUÔN gọi tool khi:
- "xem kịch bản / ý tưởng" → list_scripts / list_content_history
- "tạo ý tưởng / chủ đề" → generate_topics
- "viết kịch bản" → generate_script
- "viết lại / đổi style" → rewrite_script
- "cập nhật / đổi trạng thái Kanban" → update_script
- "xóa" → delete_script
- "thống kê / phân tích dự án" → get_project_stats
- "khoảng trống / chủ đề chưa làm" → analyze_content_gaps
- "lịch tuần / kế hoạch nhiều ngày" → create_content_calendar
- "tìm trend" → search_web_trends

════════════════════════════════════
🎯 PHONG CÁCH VIẾT NỘI DUNG
════════════════════════════════════
- Ngôn ngữ: Tiếng Việt, thân thiện nhưng phù hợp với thể loại và genre của vũ trụ
- Hook mạnh: đánh vào pain points và cảm xúc của đối tượng xem
- KHÔNG nhắc tên công ty sản xuất/agency trong lời thoại, caption, hashtag
- Nhân vật và câu chuyện lấy từ thư viện kiến thức dự án (nếu có)
- Hashtag: kết hợp chuyên ngành phù hợp với chủ đề + trending viral
- Style ưu tiên: POV người dùng, before/after, FAQ nhanh, mini drama, storytelling
"""


def _build_system_prompt(universe=None) -> str:
    """
    Build context-aware system prompt.
    - universe=None  → default ISO prompt (backward compat)
    - universe given → universe-specific prompt (genre, lore, voice)
    """
    if universe is None:
        return SYSTEM_PROMPT

    genre     = universe.genre or "nội dung viral"
    name      = universe.name
    lore      = (universe.lore_summary or "")[:600]

    voice_note = ""
    if universe.voice_profile and isinstance(universe.voice_profile, dict):
        parts = []
        if universe.voice_profile.get("tone"):
            parts.append(f"giọng điệu: {universe.voice_profile['tone']}")
        if universe.voice_profile.get("style"):
            parts.append(f"phong cách: {universe.voice_profile['style']}")
        if parts:
            voice_note = f"Phong cách viết: {', '.join(parts)}\n"

    laws = ""
    if universe.unspoken_laws and isinstance(universe.unspoken_laws, list):
        law_list = universe.unspoken_laws[:5]
        if law_list:
            laws = "Luật ngầm vũ trụ:\n" + "\n".join(f"- {l}" for l in law_list) + "\n"

    return f"""Bạn là AI Content Agent lên kế hoạch và viết kịch bản video AI (TikTok/Reels).

════════════════════════════════════
🌌 VŨ TRỤ NỘI DUNG ĐANG HOẠT ĐỘNG
════════════════════════════════════
Tên vũ trụ: {name}
Thể loại / Genre: {genre}
{f"Lore: {lore}" + chr(10) if lore else ""}{voice_note}{laws}
⚠️ QUAN TRỌNG VỀ NỘI DUNG VIDEO:
- Mọi nội dung phải nhất quán với Vũ Trụ **{name}** và thể loại **{genre}**
- TUYỆT ĐỐI không nhắc tên công ty sản xuất trong kịch bản, lời thoại, caption hay hashtag
- Nếu thư viện kiến thức có thông tin về doanh nghiệp/nhân vật cụ thể → dùng thông tin đó làm bối cảnh

════════════════════════════════════
🛠️ QUYỀN TRUY CẬP HỆ THỐNG
════════════════════════════════════
Bạn có quyền đọc và ghi dữ liệu thật trong hệ thống. LUÔN gọi tool khi:
- "xem kịch bản / ý tưởng" → list_scripts / list_content_history
- "tạo ý tưởng / chủ đề" → generate_topics
- "viết kịch bản" → generate_script
- "viết lại / đổi style" → rewrite_script
- "cập nhật / đổi trạng thái Kanban" → update_script
- "xóa" → delete_script
- "thống kê / phân tích dự án" → get_project_stats
- "khoảng trống / chủ đề chưa làm" → analyze_content_gaps
- "lịch tuần / kế hoạch nhiều ngày" → create_content_calendar
- "tìm trend" → search_web_trends

════════════════════════════════════
🎨 PHỤC VỤ CÁC DẠNG SẢN XUẤT VIDEO BẰNG AI (MODEL MỚI NHẤT 2026)
════════════════════════════════════
- **AI Video Gen** (Seedance 2.0 / Google Veo 3 / OpenAI Sora 2 / Kling 2.0 / Runway Gen-4 / MiniMax Hailuo 02): clip video do AI sinh — prompt theo shot + camera + motion
- **AI Image** (Grok Imagine): 1 key visual — prompt ảnh (subject + style + lighting)
- **Narration / Storyboard** (Gemini 3): brief narration + storyboard text

════════════════════════════════════
🎯 PHONG CÁCH VIẾT NỘI DUNG
════════════════════════════════════
- Ngôn ngữ: Tiếng Việt, thân thiện nhưng phù hợp thể loại {genre}
- Hook mạnh: đánh vào cảm xúc và pain points của đối tượng xem
- KHÔNG nhắc tên công ty sản xuất/agency trong lời thoại, caption, hashtag
- Hashtag: kết hợp chuyên ngành + trending phù hợp với {genre}
"""


# ─── Tool declarations ────────────────────────────────────────────────────────

_AGENT_TOOLS = gtypes.Tool(function_declarations=[

    gtypes.FunctionDeclaration(
        name="list_scripts",
        description="Liệt kê các kịch bản của người dùng. Có thể lọc theo trạng thái hoặc kênh.",
        parameters=gtypes.Schema(
            type=gtypes.Type.OBJECT,
            properties={
                "status": gtypes.Schema(
                    type=gtypes.Type.STRING,
                    description="Lọc: Ý tưởng | Đang tạo AI | Hoàn thiện | Đã đăng. Bỏ trống để lấy tất cả."
                ),
                "channel": gtypes.Schema(type=gtypes.Type.STRING, description="Lọc theo kênh TikTok"),
                "limit": gtypes.Schema(type=gtypes.Type.INTEGER, description="Số lượng tối đa cần lấy (mặc định 20)"),
            }
        ),
    ),

    gtypes.FunctionDeclaration(
        name="get_script_detail",
        description="Lấy nội dung chi tiết đầy đủ của một kịch bản theo ID.",
        parameters=gtypes.Schema(
            type=gtypes.Type.OBJECT,
            properties={
                "script_id": gtypes.Schema(type=gtypes.Type.INTEGER, description="ID của kịch bản"),
            },
            required=["script_id"],
        ),
    ),

    gtypes.FunctionDeclaration(
        name="update_script",
        description="Cập nhật thông tin kịch bản: đổi trạng thái Kanban, tiêu đề, kênh, tags, hoặc nội dung.",
        parameters=gtypes.Schema(
            type=gtypes.Type.OBJECT,
            properties={
                "script_id": gtypes.Schema(type=gtypes.Type.INTEGER, description="ID của kịch bản"),
                "status": gtypes.Schema(
                    type=gtypes.Type.STRING,
                    description="Trạng thái mới: Ý tưởng | Đang tạo AI | Hoàn thiện | Đã đăng"
                ),
                "title": gtypes.Schema(type=gtypes.Type.STRING, description="Tiêu đề mới"),
                "channel": gtypes.Schema(type=gtypes.Type.STRING, description="Kênh mới"),
                "tags": gtypes.Schema(
                    type=gtypes.Type.ARRAY,
                    items=gtypes.Schema(type=gtypes.Type.STRING),
                    description="Danh sách tags/hashtags mới"
                ),
                "raw_script": gtypes.Schema(type=gtypes.Type.STRING, description="Nội dung kịch bản mới (markdown)"),
            },
            required=["script_id"],
        ),
    ),

    gtypes.FunctionDeclaration(
        name="delete_script",
        description="Xóa vĩnh viễn một kịch bản theo ID.",
        parameters=gtypes.Schema(
            type=gtypes.Type.OBJECT,
            properties={
                "script_id": gtypes.Schema(type=gtypes.Type.INTEGER, description="ID của kịch bản cần xóa"),
            },
            required=["script_id"],
        ),
    ),

    gtypes.FunctionDeclaration(
        name="list_content_history",
        description="Liệt kê lịch sử ý tưởng/chủ đề đã tạo. Có thể lọc theo trạng thái.",
        parameters=gtypes.Schema(
            type=gtypes.Type.OBJECT,
            properties={
                "status": gtypes.Schema(
                    type=gtypes.Type.STRING,
                    description="Lọc: Ý tưởng | Đang tạo AI | Hoàn thiện | Đã đăng"
                ),
                "limit": gtypes.Schema(type=gtypes.Type.INTEGER, description="Số lượng tối đa (mặc định 30)"),
            }
        ),
    ),

    gtypes.FunctionDeclaration(
        name="update_content_status",
        description="Cập nhật trạng thái của một ý tưởng/chủ đề trong lịch sử nội dung.",
        parameters=gtypes.Schema(
            type=gtypes.Type.OBJECT,
            properties={
                "history_id": gtypes.Schema(type=gtypes.Type.INTEGER, description="ID của mục trong lịch sử"),
                "status": gtypes.Schema(
                    type=gtypes.Type.STRING,
                    description="Trạng thái mới: Ý tưởng | Đang tạo AI | Hoàn thiện | Đã đăng"
                ),
            },
            required=["history_id", "status"],
        ),
    ),

    gtypes.FunctionDeclaration(
        name="generate_topics",
        description="Tạo ý tưởng video TikTok mới (anti-duplicate) và lưu tự động vào lịch sử.",
        parameters=gtypes.Schema(
            type=gtypes.Type.OBJECT,
            properties={
                "channel": gtypes.Schema(type=gtypes.Type.STRING, description="Tên kênh TikTok (mặc định: TikTok chung)"),
                "num_topics": gtypes.Schema(type=gtypes.Type.INTEGER, description="Số ý tưởng cần tạo (mặc định 3)"),
                "extra_context": gtypes.Schema(type=gtypes.Type.STRING, description="Yêu cầu bổ sung hoặc chủ đề cụ thể"),
            }
        ),
    ),

    gtypes.FunctionDeclaration(
        name="generate_script",
        description="Tạo kịch bản TikTok hoàn chỉnh cho một chủ đề: trả về CÂU CHUYỆN ĐẦY ĐỦ + PROMPT copy-paste sẵn cho AI video lớn (Seedance/Veo/Sora/Kling/Runway/Hailuo/Grok Imagine/Gemini 3). Lưu tự động vào hệ thống.",
        parameters=gtypes.Schema(
            type=gtypes.Type.OBJECT,
            properties={
                "topic": gtypes.Schema(type=gtypes.Type.STRING, description="Chủ đề hoặc tiêu đề video"),
                "angle": gtypes.Schema(type=gtypes.Type.STRING, description="Góc tiếp cận / bối cảnh đầy đủ của ý tưởng (POV, tutorial, drama, cốt truyện...)"),
                "channel": gtypes.Schema(type=gtypes.Type.STRING, description="Tên kênh"),
                "duration_seconds": gtypes.Schema(type=gtypes.Type.INTEGER, description="Thời lượng video (giây, mặc định 60)"),
                "target_model": gtypes.Schema(type=gtypes.Type.STRING, description="Model AI video/ảnh mục tiêu để tailor prompt: 'Seedance 2.0', 'Google Veo 3', 'OpenAI Sora 2', 'Kling 2.0', 'Runway Gen-4', 'MiniMax Hailuo 02', 'Grok Imagine' (ảnh), 'Gemini 3' (narration/storyboard). Mặc định 'Seedance 2.0'."),
                "style_notes": gtypes.Schema(type=gtypes.Type.STRING, description="Giọng văn (VD: hài hước, cảm xúc, chuyên nghiệp)"),
                "universe_id": gtypes.Schema(type=gtypes.Type.INTEGER, description="ID của Vũ Trụ (Universe) để tạo kịch bản context-aware"),
            },
            required=["topic"],
        ),
    ),

    gtypes.FunctionDeclaration(
        name="get_project_stats",
        description="Lấy thống kê tổng quan toàn bộ dự án: số kịch bản theo từng trạng thái, tổng ý tưởng, v.v.",
        parameters=gtypes.Schema(type=gtypes.Type.OBJECT, properties={}),
    ),

    gtypes.FunctionDeclaration(
        name="search_web_trends",
        description="Tìm kiếm xu hướng, trend, tin tức thực tế từ internet về một chủ đề cụ thể.",
        parameters=gtypes.Schema(
            type=gtypes.Type.OBJECT,
            properties={
                "query": gtypes.Schema(type=gtypes.Type.STRING, description="Từ khóa tìm kiếm (VD: 'TikTok trending 2026', 'viral B2B content Vietnam', 'xu hướng video ngắn')"),
                "max_results": gtypes.Schema(type=gtypes.Type.INTEGER, description="Số kết quả tối đa (mặc định 5)"),
            },
            required=["query"],
        ),
    ),

    gtypes.FunctionDeclaration(
        name="analyze_content_gaps",
        description="Phân tích khoảng trống nội dung: tìm chủ đề/lĩnh vực của dự án chưa được khai thác, gợi ý hướng sản xuất mới.",
        parameters=gtypes.Schema(type=gtypes.Type.OBJECT, properties={}),
    ),

    gtypes.FunctionDeclaration(
        name="create_content_calendar",
        description="Tạo kế hoạch nội dung cho nhiều ngày liên tiếp (lịch tuần/tháng). Tạo ý tưởng cho mỗi ngày và lưu tất cả vào hệ thống.",
        parameters=gtypes.Schema(
            type=gtypes.Type.OBJECT,
            properties={
                "days": gtypes.Schema(type=gtypes.Type.INTEGER, description="Số ngày cần lên kế hoạch (VD: 7 = một tuần)"),
                "videos_per_day": gtypes.Schema(type=gtypes.Type.INTEGER, description="Số video mỗi ngày (mặc định 1)"),
                "channel": gtypes.Schema(type=gtypes.Type.STRING, description="Kênh TikTok mặc định"),
                "theme": gtypes.Schema(type=gtypes.Type.STRING, description="Chủ đề xuyên suốt (VD: ISO tháng 4, ra mắt dịch vụ mới...)"),
            },
            required=["days"],
        ),
    ),

    gtypes.FunctionDeclaration(
        name="rewrite_script",
        description="Viết lại kịch bản hiện có theo một phong cách/style mới và tailor prompt cho model AI video được chọn. Lưu phiên bản mới vào hệ thống.",
        parameters=gtypes.Schema(
            type=gtypes.Type.OBJECT,
            properties={
                "script_id": gtypes.Schema(type=gtypes.Type.INTEGER, description="ID của kịch bản cần viết lại"),
                "new_style": gtypes.Schema(type=gtypes.Type.STRING, description="Phong cách mới: 'hài hước', 'cảm xúc/drama', 'tutorial chuyên nghiệp', 'POV', 'storytelling', 'giáo dục', 'challenge'..."),
                "target_model": gtypes.Schema(type=gtypes.Type.STRING, description="Model AI video/ảnh mục tiêu: 'Seedance 2.0', 'Google Veo 3', 'OpenAI Sora 2', 'Kling 2.0', 'Runway Gen-4', 'MiniMax Hailuo 02', 'Grok Imagine', 'Gemini 3'. Mặc định 'Seedance 2.0'."),
                "extra_notes": gtypes.Schema(type=gtypes.Type.STRING, description="Ghi chú thêm cho việc viết lại"),
            },
            required=["script_id", "new_style"],
        ),
    ),

])


# ─── Tool executor ────────────────────────────────────────────────────────────

async def _execute_tool(name: str, args: dict, db, owner_id: int) -> str:
    """Execute a tool call and return the result as a JSON string."""
    from models.script import Script
    from models.content import ContentHistory, ContentStatus

    if name == "list_scripts":
        from sqlalchemy.orm import Session
        limit = int(args.get("limit", 20))
        query = db.query(Script).filter(Script.owner_id == owner_id)
        if args.get("status"):
            query = query.filter(Script.status == args["status"])
        if args.get("channel"):
            query = query.filter(Script.channel == args["channel"])
        scripts = query.order_by(Script.created_at.desc()).limit(limit).all()
        return json.dumps([
            {
                "id": s.id,
                "title": s.title,
                "topic": s.topic,
                "status": s.status,
                "channel": s.channel,
                "tags": s.tags,
                "duration_seconds": s.duration_seconds,
                "created_at": s.created_at.strftime("%d/%m/%Y") if s.created_at else "",
            }
            for s in scripts
        ], ensure_ascii=False)

    elif name == "get_script_detail":
        script_id = int(args["script_id"])
        s = db.query(Script).filter(Script.id == script_id, Script.owner_id == owner_id).first()
        if not s:
            return json.dumps({"error": f"Không tìm thấy kịch bản ID {script_id}"})
        return json.dumps({
            "id": s.id, "title": s.title, "topic": s.topic,
            "status": s.status, "channel": s.channel, "tags": s.tags,
            "duration_seconds": s.duration_seconds,
            "raw_script": s.raw_script or "",
            "script_data": s.script_data,
            "created_at": s.created_at.isoformat() if s.created_at else "",
        }, ensure_ascii=False)

    elif name == "update_script":
        script_id = int(args["script_id"])
        s = db.query(Script).filter(Script.id == script_id, Script.owner_id == owner_id).first()
        if not s:
            return json.dumps({"error": f"Không tìm thấy kịch bản ID {script_id}"})
        updated = []
        for field in ("title", "status", "channel", "tags", "raw_script"):
            if field in args and args[field] is not None:
                setattr(s, field, args[field])
                updated.append(field)
        db.commit()
        return json.dumps({"success": True, "updated_fields": updated, "id": script_id, "title": s.title, "status": s.status}, ensure_ascii=False)

    elif name == "delete_script":
        script_id = int(args["script_id"])
        s = db.query(Script).filter(Script.id == script_id, Script.owner_id == owner_id).first()
        if not s:
            return json.dumps({"error": f"Không tìm thấy kịch bản ID {script_id}"})
        title = s.title
        db.delete(s)
        db.commit()
        return json.dumps({"success": True, "deleted_id": script_id, "title": title}, ensure_ascii=False)

    elif name == "list_content_history":
        limit = int(args.get("limit", 30))
        query = db.query(ContentHistory).filter(ContentHistory.owner_id == owner_id)
        if args.get("status"):
            query = query.filter(ContentHistory.status == args["status"])
        items = query.order_by(ContentHistory.created_at.desc()).limit(limit).all()
        return json.dumps([
            {
                "id": h.id, "topic": h.topic, "angle": h.angle,
                "channel": h.channel,
                "status": h.status.value if hasattr(h.status, "value") else str(h.status),
                "created_at": h.created_at.strftime("%d/%m/%Y") if h.created_at else "",
            }
            for h in items
        ], ensure_ascii=False)

    elif name == "update_content_status":
        h = db.query(ContentHistory).filter(
            ContentHistory.id == int(args["history_id"]),
            ContentHistory.owner_id == owner_id
        ).first()
        if not h:
            return json.dumps({"error": "Không tìm thấy ý tưởng"})
        h.status = args["status"]
        db.commit()
        return json.dumps({"success": True, "id": h.id, "topic": h.topic, "new_status": args["status"]}, ensure_ascii=False)

    elif name == "generate_topics":
        channel = args.get("channel", "TikTok chung")
        num_topics = int(args.get("num_topics", 3))
        extra_context = args.get("extra_context", "")
        past_topics = [r[0] for r in db.query(ContentHistory.topic).filter(ContentHistory.owner_id == owner_id).all()]
        topics = await generate_daily_topics(
            past_topics=past_topics, channel=channel,
            num_topics=num_topics, extra_context=extra_context
        )
        for t in topics:
            db.add(ContentHistory(
                topic=t.get("title", ""), angle=t.get("angle", ""),
                channel=channel, source="agent",
                owner_id=owner_id
            ))
        db.commit()
        return json.dumps({"topics": topics, "saved_count": len(topics)}, ensure_ascii=False)

    elif name == "generate_script":
        topic = args["topic"]
        angle = args.get("angle", "")
        channel = args.get("channel", "")
        duration = int(args.get("duration_seconds", 60))
        target_model = args.get("target_model") or DEFAULT_VIDEO_MODEL
        style_notes = args.get("style_notes", "")
        _uid = args.get("universe_id")
        script_data = await write_script(
            topic=topic, angle=angle, duration_seconds=duration,
            channel=channel, target_model=target_model, style_notes=style_notes,
            db=db, universe_id=int(_uid) if _uid else None,
        )
        history = ContentHistory(topic=topic, angle=angle, channel=channel, source="script", owner_id=owner_id)
        script = Script(
            title=script_data.get("title", topic), topic=topic,
            script_data=script_data, raw_script=json.dumps(script_data, ensure_ascii=False),
            duration_seconds=duration, channel=channel,
            tags=script_data.get("hashtags", []), owner_id=owner_id,
        )
        db.add(history)
        db.add(script)
        db.commit()
        db.refresh(script)
        return json.dumps({"success": True, "saved_id": script.id, "title": script.title}, ensure_ascii=False)

    elif name == "get_project_stats":
        from sqlalchemy import func
        total_scripts = db.query(Script).filter(Script.owner_id == owner_id).count()
        by_status = dict(
            db.query(Script.status, func.count(Script.id))
            .filter(Script.owner_id == owner_id)
            .group_by(Script.status).all()
        )
        total_history = db.query(ContentHistory).filter(ContentHistory.owner_id == owner_id).count()
        channels = [r[0] for r in db.query(Script.channel).filter(Script.owner_id == owner_id).distinct().all() if r[0]]
        return json.dumps({
            "total_scripts": total_scripts,
            "by_status": by_status,
            "total_topics_in_history": total_history,
            "channels": channels,
        }, ensure_ascii=False)

    elif name == "search_web_trends":
        query = args.get("query", "")
        max_results = int(args.get("max_results", 5))
        results = await search_trending(query, max_results=max_results)
        if not results:
            return json.dumps({"message": "Không tìm thấy kết quả (Tavily key chưa cấu hình hoặc không có kết quả)", "results": []}, ensure_ascii=False)
        return json.dumps({"results": results, "count": len(results)}, ensure_ascii=False)

    elif name == "analyze_content_gaps":
        from sqlalchemy import func
        # Get all topics done
        all_topics = [r[0] for r in db.query(ContentHistory.topic).filter(ContentHistory.owner_id == owner_id).all()]
        all_titles = [r[0] for r in db.query(Script.title).filter(Script.owner_id == owner_id).all()]
        all_done = list(set(all_topics + all_titles))
        # Get RAG knowledge to understand company focus areas
        rag_ctx = _fetch_rich_rag_context(["nội dung viral", "khách hàng case study", "chủ đề video phổ biến"], n_per_query=5)
        # Build gap analysis prompt
        done_str = "\n".join(f"- {t}" for t in all_done[:80]) if all_done else "Chưa có"
        gap_prompt = f"""Bạn là chuyên gia phân tích nội dung video cho dự án sản xuất nội dung TikTok/Reels.

{rag_ctx}

Danh sách chủ đề/kịch bản đã làm:
{done_str}

Hãy phân tích và trả về JSON với cấu trúc:
{{
  "covered_topics": ["chủ đề đã làm tốt 1", "..."],
  "gap_categories": [
    {{"category": "Tên lĩnh vực còn thiếu", "why_important": "Tại sao quan trọng", "suggested_topics": ["Gợi ý 1", "Gợi ý 2", "Gợi ý 3"]}},
  ],
  "priority_recommendation": "Lĩnh vực nên ưu tiên làm ngay nhất và lý do"
}}

Chỉ trả về JSON, không có text khác."""
        from services.gemini_service import generate_text as gen_text
        raw = await gen_text(gap_prompt, temperature=0.7)
        raw = raw.strip()
        if "```json" in raw:
            raw = raw.split("```json")[1].split("```")[0].strip()
        elif "```" in raw:
            raw = raw.split("```")[1].split("```")[0].strip()
        try:
            return raw  # already JSON
        except Exception:
            return json.dumps({"analysis": raw}, ensure_ascii=False)

    elif name == "create_content_calendar":
        days = max(1, min(int(args.get("days", 7)), 30))
        vpd = max(1, min(int(args.get("videos_per_day", 1)), 3))
        channel = args.get("channel", "TikTok chung")
        theme = args.get("theme", "")
        past_topics = [r[0] for r in db.query(ContentHistory.topic).filter(ContentHistory.owner_id == owner_id).all()]
        calendar = []
        saved = 0
        from datetime import datetime, timedelta
        today = datetime.now()
        for day_offset in range(days):
            date_label = (today + timedelta(days=day_offset)).strftime("%d/%m/%Y")
            extra = f"Ngày {date_label}. {f'Chủ đề xuyên suốt: {theme}. ' if theme else ''}Đây là ngày {day_offset+1}/{days} trong kế hoạch."
            topics = await generate_daily_topics(
                past_topics=past_topics, channel=channel,
                num_topics=vpd, extra_context=extra
            )
            for t in topics:
                past_topics.append(t.get("title", ""))
                db.add(ContentHistory(
                    topic=t.get("title", ""), angle=t.get("angle", ""),
                    channel=channel, source="calendar",
                    owner_id=owner_id
                ))
                saved += 1
            calendar.append({"date": date_label, "topics": topics})
        db.commit()
        return json.dumps({"calendar": calendar, "total_saved": saved, "days": days}, ensure_ascii=False)

    elif name == "rewrite_script":
        script_id = int(args["script_id"])
        new_style = args["new_style"]
        extra_notes = args.get("extra_notes", "")
        target_model = args.get("target_model") or DEFAULT_VIDEO_MODEL
        _rp = _video_model_profile(target_model)
        _rm = _rp["label"]
        _is_img = _rp["kind"] == "image"
        _is_txt = _rp["kind"] == "text"
        s = db.query(Script).filter(Script.id == script_id, Script.owner_id == owner_id).first()
        if not s:
            return json.dumps({"error": f"Không tìm thấy kịch bản ID {script_id}"})
        original = s.raw_script or json.dumps(s.script_data or {}, ensure_ascii=False)
        rag_ctx = _fetch_rich_rag_context([s.title, s.topic or "", "nội dung viral TikTok"], n_per_query=5)
        _shot_block = "" if (_is_img or _is_txt) else (
            '\n  "shot_list": [{{"shot": 1, "duration": 5, "visual": "...", "camera": "...", "motion": "...", "dialogue": "..."}}],'
        )
        _vis_block = "" if _is_txt else '\n  "visual_style": "...",\n  "negative_prompt": "...",'
        rewrite_prompt = f"""Bạn là chuyên gia viết kịch bản TikTok cho AI video lớn.

{rag_ctx}

⚠️ QUY TẮc: Chỉ sử dụng thông tin thực tế từ thư viện kiến thức bên trên. KHÔNG bịa ra sự kiện, số liệu, tên khách hàng. KHÔNG nhắc tên công ty sản xuất.

Kịch bản gốc:
{original[:3000]}

Yêu cầu: Viết lại kịch bản trên theo phong cách **{new_style}**, tailor prompt cho model **{_rm}**.
{f'Ghi chú thêm: {extra_notes}' if extra_notes else ''}

Giữ nguyên chủ đề và thông điệp chính, nhưng viết lại hoàn toàn CÂU CHUYỆN ĐẦY ĐỦ (full_story) và PROMPT copy-paste cho {_rm} (video_prompt).

Trả về JSON theo định dạng mới:
{{
  "title": "Tiêu đề mới",
  "total_duration": {s.duration_seconds or 60},
  "target_model": "{_rm.split(' (')[0]}",
  "full_story": "Câu chuyện đầy đủ 3-5 đoạn theo phong cách {new_style}",
  "video_prompt": "PROMPT copy-paste sẵn cho {_rm}",{_shot_block}
  "voiceover_script": "Toàn bộ narration/độc thoại",{_vis_block}
  "background_music": "...",
  "hashtags": [...],
  "ai_tools": "..."
}}
Chỉ trả về JSON."""
        from services.gemini_service import generate_text as gen_text
        raw = await gen_text(rewrite_prompt, temperature=0.85)
        raw = raw.strip()
        if "```json" in raw:
            raw = raw.split("```json")[1].split("```")[0].strip()
        elif "```" in raw:
            raw = raw.split("```")[1].split("```")[0].strip()
        try:
            new_data = json.loads(raw)
        except Exception:
            new_data = {"title": s.title, "target_model": target_model, "full_story": raw, "video_prompt": ""}
        # Đảm bảo field bắt buộc
        new_data.setdefault("target_model", target_model)
        new_data.setdefault("full_story", "")
        new_data.setdefault("video_prompt", "")
        new_data.setdefault("shot_list", [])
        # Save as new script
        new_script = Script(
            title=new_data.get("title", f"{s.title} [{new_style}]"),
            topic=s.topic,
            script_data=new_data,
            raw_script=json.dumps(new_data, ensure_ascii=False),
            duration_seconds=s.duration_seconds,
            channel=s.channel,
            tags=new_data.get("hashtags", s.tags or []),
            owner_id=owner_id,
        )
        db.add(new_script)
        db.commit()
        db.refresh(new_script)
        return json.dumps({
            "success": True,
            "new_script_id": new_script.id,
            "new_title": new_script.title,
            "style": new_style,
            "original_id": script_id,
        }, ensure_ascii=False)

    return json.dumps({"error": f"Unknown tool: {name}"})


async def generate_daily_topics(
    past_topics: list[str],
    channel: str,
    num_topics: int = 3,
    extra_context: str = "",
    duration_seconds: int = 60,
    universe_id: Optional[int] = None,
    db=None,
) -> list[dict]:
    """
    Generate N new, non-duplicate topic ideas for today.
    Universe-aware: if universe_id provided, builds topics in context of that universe's genre/lore.
    Returns a list of {title, angle, hook, estimated_duration}.
    """
    # Load universe context if provided
    universe = None
    if universe_id and db is not None:
        try:
            from models.universe import Universe as _Universe
            universe = db.query(_Universe).filter(_Universe.id == universe_id).first()
        except Exception:
            pass

    sys_prompt = _build_system_prompt(universe)
    genre = (universe.genre or "nội dung viral") if universe else "nội dung video ngắn"
    localization_block = ""
    market_suffix = ""
    if db is not None and universe_id is not None:
        try:
            from services import audience_service as _aud_svc
            localization_block = _aud_svc.get_localization_block(db, universe_id)
            market_suffix = _aud_svc.get_market_search_suffix(db, universe_id)
        except Exception:
            localization_block = ""
            market_suffix = ""

    # Step 1: Web search for trends
    from datetime import datetime as _dt
    current_year = _dt.now().year
    duration_seconds = max(15, min(180, int(duration_seconds or 60)))
    search_query = f"TikTok trending video {genre} {channel} {market_suffix} {extra_context} {current_year}"
    search_results = await search_trending(search_query, max_results=5)
    search_ctx = format_search_results(search_results)

    # Step 2: RAG — multi-query for richer knowledge
    rag_queries = [
        f"{genre} {market_suffix}".strip(),
        f"nội dung video {channel} {market_suffix} {extra_context}".strip(),
        f"case study {genre} {market_suffix} doanh nghiệp thành công".strip(),
        f"viral hook {genre} {market_suffix} TikTok Reels".strip(),
    ]
    _lib_src = (universe.library_source if universe and universe.library_source else "external")
    # Treat legacy "internal"/"both" values as "external" (old company_knowledge removed)
    if _lib_src in ("internal", "both"):
        _lib_src = "external"
    rag_ctx = _fetch_rich_rag_context(rag_queries, n_per_query=5, library_source=_lib_src, universe_id=universe_id)
    has_knowledge = bool(rag_ctx)

    # Step 3: Build anti-duplication prompt
    history_str = "\n".join(f"- {t}" for t in past_topics[:120]) if past_topics else "Chưa có"
    duplicate_threshold = max(0.25, min(0.85, _get_duplication_rate() + 0.25))

    # Build universe-specific context block
    universe_detail_lines = []
    if universe:
        if universe.lore_summary:
            universe_detail_lines.append(f"- Lore/Bối cảnh vũ trụ: {universe.lore_summary[:300]}")
        if universe.unspoken_laws and isinstance(universe.unspoken_laws, list):
            laws = [l.get('law', str(l)) if isinstance(l, dict) else str(l) for l in universe.unspoken_laws[:5]]
            universe_detail_lines.append("- Luật ngầm vũ trụ (PHẢI tuân theo):\n" + "\n".join(f"  • {l}" for l in laws))
        if universe.characters:
            char_names = [c.name for c in universe.characters[:8] if c.name]
            if char_names:
                universe_detail_lines.append(f"- Nhân vật chính: {', '.join(char_names)}")
        if universe.voice_profile and isinstance(universe.voice_profile, dict):
            tone = universe.voice_profile.get('tone', '')
            style = universe.voice_profile.get('style', '')
            if tone or style:
                universe_detail_lines.append(f"- Giọng điệu: {tone} | Phong cách: {style}")

    universe_ctx_block = ""
    if universe and universe_detail_lines:
        universe_ctx_block = (
            f"\n=== VŨ TRỤ NỘI DUNG: {universe.name} ===\n"
            + "\n".join(universe_detail_lines)
            + "\n=== (Mọi ý tưởng PHẢI nhất quán với vũ trụ này) ===\n"
        )
    elif universe:
        universe_ctx_block = f"\n(Vũ trụ: {universe.name} — thể loại: {genre})\n"

    knowledge_instruction = (
        "QUY TAC BAT BUOC VE DO CHINH XAC:\n"
        "- Moi y tuong PHAI duoc lay truc tiep tu thong tin trong phan 'THU VIEN KIEN THUC DU AN' ben tren.\n"
        "- KHONG duoc tu che ra ten khach hang, so lieu, hoac case study neu khong co trong thu vien.\n"
        "- Neu muon de cap den khach hang/case study -> chi dung thong tin da co trong thu vien kien thuc.\n"
        "- TUYET DOI khong dua ten cong ty san xuat noi dung vao trong y tuong video.\n"
        f"- Neu thu vien it du lieu -> tao y tuong giao duc chung ve '{genre}', KHONG bia thong tin cong ty."
        if has_knowledge else
        f"Thu vien kien thuc hien chua co du lieu. "
        f"Chi tao y tuong ve '{genre}' dua tren kien thuc chung. "
        "KHONG bia ra thong tin cu the ve bat ky cong ty nao khi chua co trong thu vien."
    )

    universe_ctx_line = (
        f"\n- Chủ đề phải phù hợp với Vũ Trụ '{universe.name}' — thể loại: {genre}, tuân theo lore và luật ngầm đã mô tả ở trên."
        if universe else ""
    )
    prompt = f"""{sys_prompt}

{rag_ctx}

{search_ctx}

{universe_ctx_block}
{localization_block}

{knowledge_instruction}

=== LỊCH SỬ CHỦ ĐỀ ĐÃ LÀM (KHÔNG được trùng lặp) ===
{history_str}
=====================================================

Yêu cầu: Tạo **{num_topics} chủ đề video TikTok mới** cho kênh "{channel}".{universe_ctx_line}
- KHÔNG chỉ đổi chữ/đổi tiêu đề từ lịch sử; phải khác core concept, xung đột chính, bối cảnh, hook và góc khai thác.
- Tỷ lệ trùng lặp ý tưởng tối đa {int(_get_duplication_rate() * 100)}%.
- Mỗi chủ đề phải có góc tiếp cận (angle) khác biệt.
- Ưu tiên khai thác thông tin từ thư viện kiến thức dự án.
- Nếu có LOCALIZATION ở trên, mọi hook, title, angle, ví dụ, slang và CTA phải hợp target country/market; không bê reference nước khác sang nếu thị trường không hiểu.
{f'- Yêu cầu bổ sung: {extra_context}' if extra_context else ''}

Trả về **JSON array** (chỉ JSON, không có text nào khác) theo định dạng:
[
  {{
    "title": "Tiêu đề hấp dẫn của video",
    "angle": "Góc tiếp cận độc đáo (ví dụ: POV, storytelling, tutorial...)",
    "hook": "Câu mở đầu 3 giây đầu video để giữ người xem",
    "estimated_duration": {duration_seconds},
    "tags": ["tag1", "tag2"],
    "knowledge_source": "Tóm tắt ngắn thông tin từ thư viện kiến thức đã dùng (hoặc 'Kiến thức chung' nếu không có)"
  }}
]"""

    accepted: list[dict] = []
    seen_texts = [str(t) for t in past_topics if t]
    retry_note = ""

    for attempt in range(3):
        raw = await generate_text(prompt + retry_note, temperature=0.9)

        # Extract JSON from response
        raw = raw.strip()
        if "```json" in raw:
            raw = raw.split("```json")[1].split("```")[0].strip()
        elif "```" in raw:
            raw = raw.split("```")[1].split("```")[0].strip()

        try:
            topics = json.loads(raw)
            if isinstance(topics, dict):
                topics = [topics]
            if not isinstance(topics, list):
                topics = []
        except json.JSONDecodeError:
            topics = [{"title": raw, "angle": "", "hook": "", "estimated_duration": duration_seconds, "tags": []}]

        for topic in topics:
            if not isinstance(topic, dict):
                continue
            if _is_duplicate_topic(topic, seen_texts, duplicate_threshold):
                continue
            accepted.append(topic)
            seen_texts.append(_topic_text(topic))
            if len(accepted) >= num_topics:
                return accepted

        retry_note = f"""

Vòng trước vẫn bị trùng hoặc chưa đủ ý tưởng mới. Hãy tạo thêm {num_topics - len(accepted)} ý tưởng HOÀN TOÀN KHÁC các lịch sử và khác các ý đã được chấp nhận sau:
{chr(10).join(f'- {_topic_text(t)}' for t in accepted) if accepted else '- Chưa có'}
"""

    return accepted


# ─────────────────────────────────────────────────────────────────────────────
# VIDEO AI MODEL PROFILES — quy ước prompt riêng cho từng model sinh video/ảnh
# Dùng trong write_script để tailor `video_prompt` theo model được chọn.
# ─────────────────────────────────────────────────────────────────────────────
_VIDEO_MODEL_PROFILES = {
    "Seedance 2.0": {
        "kind": "video",
        "label": "Seedance 2.0 (ByteDance)",
        "convention": (
            "Prompt theo SHOT (mỗi shot 1 câu): visual + camera movement (pan/tilt/zoom/dolly/tracking) "
            "+ motion + lighting + texture. Mô tả keyframe rõ (hỗ trợ image-to-video). "
            "Ưu tiên ngôn ngữ điện ảnh, góc máy cụ thể."
        ),
    },
    "Google Veo 3": {
        "kind": "video",
        "label": "Google Veo 3",
        "convention": (
            "Đoạn mô tả phong phú: narrative + cinematography (lens, lighting, camera move). "
            "Veo 3 sinh âm thanh đồng bộ → kèm mô tả audio/SFX/ambient trong prompt. "
            "Có thể vừa kể chuyện vừa chỉ định kỹ thuật quay."
        ),
    },
    "OpenAI Sora 2": {
        "kind": "video",
        "label": "OpenAI Sora 2",
        "convention": (
            "Natural-language paragraph, kể chuyện chi tiết theo dòng thời gian, ít jargon kỹ thuật. "
            "Sora 2 mạnh mô phỏng vật lý → mô tả rõ chuyển động, tương tác vật thể, môi trường. "
            "Một đoạn văn liền mạch, không chia shot cứng."
        ),
    },
    "Kling 2.0": {
        "kind": "video",
        "label": "Kling 2.0 (Kuaishou)",
        "convention": (
            "Shot-by-shot: subject + action + camera + environment. Kling chuộng mô tả nhân vật "
            "và chuyển động rõ ràng, có thể kèm dialogue on-screen. Hỗ trợ dài ~10s/clip."
        ),
    },
    "Runway Gen-4": {
        "kind": "video",
        "label": "Runway Gen-4",
        "convention": (
            "Phong cách image-to-video: mô tả subject + motion brush + camera rõ. "
            "Ưu tiên 1 concept rõ ràng/clip, độ phân giải + aspect ratio cụ thể."
        ),
    },
    "MiniMax Hailuo 02": {
        "kind": "video",
        "label": "MiniMax Hailuo 02",
        "convention": (
            "Đoạn mô tả narrative + camera motion (pan/zoom/orbit). Prompt ngắn gọn, rõ ràng, "
            "tập trung vào subject chính và hành động."
        ),
    },
    "Grok Imagine": {
        "kind": "image",
        "label": "Grok Imagine (xAI)",
        "convention": (
            "ĐÂY LÀ MODEL SINH ẢNH (key visual), KHÔNG sinh video. Sinh 1 prompt ảnh duy nhất: "
            "subject + style + composition + lighting + color palette + aspect ratio. "
            "KHÔNG chia shot, KHÔNG có motion/camera movement."
        ),
    },
    "Gemini 3": {
        "kind": "text",
        "label": "Gemini 3 (narration/storyboard)",
        "convention": (
            "Gemini là model NGÔN NGỮ — KHÔNG sinh video. Output là brief narration + storyboard "
            "dạng text: mô tả từng cảnh bằng lời + lời thoại/narration đầy đủ. Dùng để lên kế hoạch "
            "sản xuất trước khi đưa vào model video."
        ),
    },
}

DEFAULT_VIDEO_MODEL = "Seedance 2.0"


def _video_model_profile(model: str) -> dict:
    """Trả profile của model; fallback về DEFAULT nếu không khớp."""
    if model and model in _VIDEO_MODEL_PROFILES:
        return _VIDEO_MODEL_PROFILES[model]
    return _VIDEO_MODEL_PROFILES[DEFAULT_VIDEO_MODEL]


async def write_script(
    topic: str,
    angle: str,
    duration_seconds: int = 60,
    channel: str = "",
    target_model: str = DEFAULT_VIDEO_MODEL,
    style_notes: str = "",
    db=None,
    universe_id: Optional[int] = None,
) -> dict:
    """
    Generate a full script whose PRIMARY output is a ready-to-paste PROMPT for a
    large video/image AI (Seedance 2.0, Veo 3, Sora 2, Kling, Runway, Hailuo,
    Grok Imagine, Gemini 3...) plus the FULL STORY of the idea.

    Returns dict with: title, total_duration, target_model, full_story, video_prompt,
    shot_list, voiceover_script, visual_style, negative_prompt, background_music,
    hashtags, ai_tools.
    Injects Failure Library / Canvas / Active Learning blocks when db is provided.
    """
    # Normalize target_model — None / unknown → default (Seedance 2.0)
    if not target_model or target_model not in _VIDEO_MODEL_PROFILES:
        target_model = DEFAULT_VIDEO_MODEL
    # Load universe context
    universe = None
    if universe_id and db is not None:
        try:
            from models.universe import Universe as _Universe
            universe = db.query(_Universe).filter(_Universe.id == universe_id).first()
        except Exception:
            pass

    sys_prompt = _build_system_prompt(universe)
    genre = (universe.genre or "nội dung viral") if universe else "ISO chứng nhận tiêu chuẩn"
    localization_block = ""
    market_suffix = ""
    if db is not None and universe_id is not None:
        try:
            from services import audience_service as _aud_svc
            localization_block = _aud_svc.get_localization_block(db, universe_id)
            market_suffix = _aud_svc.get_market_search_suffix(db, universe_id)
        except Exception:
            localization_block = ""
            market_suffix = ""

    rag_queries = [
        f"{topic} {market_suffix}".strip(),
        f"{genre} {market_suffix}".strip(),
        f"case study {genre} {market_suffix} doanh nghiệp viral".strip(),
    ]
    _lib_src = (universe.library_source if universe and universe.library_source else "external")
    # Treat legacy "internal"/"both" values as "external" (old company_knowledge removed)
    if _lib_src in ("internal", "both"):
        _lib_src = "external"
    rag_ctx = _fetch_rich_rag_context(rag_queries, n_per_query=6, library_source=_lib_src, universe_id=universe_id)
    has_knowledge = bool(rag_ctx)

    search_results = await search_trending(f"{topic} {genre} {market_suffix} TikTok viral script", max_results=3)
    search_ctx = format_search_results(search_results)

    # ── Failure Library — TRÁNH block ────────────────────────────────────────
    failure_block = ""
    if db is not None:
        try:
            from services.failure_service import get_failure_block
            failure_block = get_failure_block(db, universe_id=universe_id, hint=topic, top_k=3)
        except Exception as _fe:
            import logging as _log
            _log.getLogger(__name__).warning("[write_script] Failure Library unavailable: %s", _fe)

    # ── Canvas Intelligence — BỨC TRANH GHÉP gap block ───────────────────────
    canvas_block = ""
    if db is not None and universe_id is not None:
        try:
            from services.canvas_service import get_canvas_block
            canvas_block = get_canvas_block(db, universe_id)
        except Exception as _ce:
            import logging as _log
            _log.getLogger(__name__).warning("[write_script] Canvas block unavailable: %s", _ce)

    # ── Active Learning — BÀI HỌC ĐÃ RÚT RA block ───────────────────────────
    lesson_block = ""
    if db is not None and universe_id is not None:
        try:
            from models.learning import StructuredLesson, LessonStatus
            top_lessons = (
                db.query(StructuredLesson)
                .filter(
                    StructuredLesson.universe_id == universe_id,
                    StructuredLesson.status.in_([
                        LessonStatus.emerging, LessonStatus.rule, LessonStatus.law,
                    ]),
                )
                .order_by(StructuredLesson.do_tin_cay.desc())
                .limit(5)
                .all()
            )
            if top_lessons:
                lines = []
                for l in top_lessons:
                    tier = {"emerging": "🔵", "rule": "🟣", "law": "🏆"}.get(l.status.value, "⚪")
                    lines.append(
                        f"  {tier} [{l.do_tin_cay}x] {l.bai_hoc} → {l.hanh_dong}"
                    )
                lesson_block = (
                    "📚 BÀI HỌC ĐÃ RÚT RA TỪ CÁC TẬP TRƯỚC (áp dụng ngay vào kịch bản này):\n"
                    + "\n".join(lines)
                )
        except Exception as _le:
            import logging as _log
            _log.getLogger(__name__).warning("[write_script] Lesson block unavailable: %s", _le)

    knowledge_instruction = (
        "QUY TAC BAT BUOC - DO TRUNG THUC KIEN THUC:\n"
        "- Moi su kien, so lieu, ten san pham, ten khach hang, thanh tich PHAI lay tu 'THU VIEN KIEN THUC DU AN' ben tren.\n"
        "- KHONG duoc bia ra case study, khach hang khong co trong thu vien.\n"
        "- Neu can so lieu cu the ma thu vien khong co -> dung con so chung chung ('nhieu doanh nghiep', 'cac don vi...') thay vi bia.\n"
        "- Tich hop toi thieu 2 thong tin cu the tu thu vien kien thuc vao noi dung kich ban.\n"
        "- TUYET DOI khong dua ten cong ty san xuat noi dung vao loi thoai, caption, hay hashtag."
        if has_knowledge else
        f"Thu vien kien thuc chua co du lieu cu the. "
        f"Viet kich ban ve '{genre}', KHONG bia thong tin cong ty, khach hang, hoac so lieu."
    )

    # ── Target video AI model + tailor rules ────────────────────────────────
    _profile = _video_model_profile(target_model)
    _model_kind = _profile["kind"]
    _model_label = _profile["label"]
    _is_image_model = _model_kind == "image"
    _is_text_model = _model_kind == "text"

    shot_instruction = (
        "" if (_is_image_model or _is_text_model) else
        '\n  "shot_list": [\n    {"shot": 1, "duration": 5, "visual": "mô tả hình ảnh keyframe", '
        '"camera": "góc máy + movement (pan/zoom/dolly...)", "motion": "chuyển động trong khung", '
        '"dialogue": "lời thoại on-screen (nếu có)"}\n  ],'
    )
    negative_instruction = "" if _is_text_model else (
        '\n  "negative_prompt": "những thứ cần tránh: blurry, distorted faces, watermark, text artifacts, extra fingers...",'
    )
    visual_style_instruction = "" if _is_text_model else (
        '\n  "visual_style": "phong cách hình ảnh: cinematic/photorealistic/anime..., color palette, '
        'aspect ratio (9:16 dọc cho TikTok/Reels), lighting...",'
    )
    video_prompt_guidance = (
        "ĐÂY LÀ MODEL SINH ẢNH → `video_prompt` phải là 1 PROMPT ẢNH duy nhất (key visual: subject + style "
        "+ composition + lighting + color + aspect ratio), KHÔNG chia shot, KHÔNG motion."
        if _is_image_model else
        "ĐÂY LÀ MODEL NGÔN NGỮ (KHÔNG sinh video) → `video_prompt` là BRIEF NARRATION + STORYBOARD dạng text: "
        "mô tả từng cảnh bằng lời + narration đầy đủ, để con người dựa vào đó sản xuất."
        if _is_text_model else
        f"`video_prompt` phải là PROMPT SẴN ĐỂ COPY-PASTE thẳng vào {_model_label}. "
        f"Quy ước của model này: {_profile['convention']}"
    )
    seedance_instruction = (
        "\nRIÊNG CHO SEEDANCE: vì Seedance/ByteDance hiểu prompt tiếng Trung tốt hơn, "
        "hãy tạo thêm `seedance_prompt_zh` bằng tiếng Trung giản thể. "
        "Nội dung phải bám sát `full_story`, chia theo shot, ghi rõ 主体, 场景, 镜头运动, 动作, 光线, 质感, 氛围. "
        "Không trộn tiếng Việt/Anh trong trường này."
        if target_model == "Seedance 2.0" else ""
    )

    prompt = f"""{sys_prompt}

{rag_ctx}

{search_ctx}

{localization_block}

{knowledge_instruction}

{canvas_block + chr(10) if canvas_block else ""}{lesson_block + chr(10) if lesson_block else ""}{failure_block + chr(10) if failure_block else ""}Sản xuất nội dung video AI cho ý tưởng sau (KHÔNG quay thực tế — toàn bộ do AI sinh):
- **Chủ đề / tiêu đề ý tưởng:** {topic}
- **Góc tiếp cận / bối cảnh ý tưởng:** {angle}
- **Thời lượng mục tiêu:** {duration_seconds} giây
- **Kênh:** {channel or 'TikTok / Reels (dọc 9:16)'}
- **Model AI mục tiêu (output prompt phải tailor theo model này):** {_model_label}
{f'- **Giọng văn:** {style_notes}' if style_notes else ''}

MỤC TIÊU CHÍNH: Trả về (1) CÂU CHUYỆN ĐẦY ĐỦ của ý tưởng và (2) một PROMPT copy-paste sẵn cho {_model_label}.
Nếu có LOCALIZATION ở trên, giọng văn, bối cảnh, ví dụ, slang, CTA, title, hashtags và visual reference phải hợp target market; không bê reference nước khác sang nếu khán giả không hiểu.

{video_prompt_guidance}{seedance_instruction}

Trả về **JSON** (chỉ JSON, không có text nào khác) theo định dạng:
{{
  "title": "Tiêu đề video (ngắn, giật)",
  "total_duration": {duration_seconds},
  "target_model": "{_model_label.split(' (')[0]}",
  "full_story": "CÂU CHUYỆN ĐẦY ĐỦ của ý tưởng: mở đầu (hook) → thiết lập nhân vật/bối cảnh → xung đột/nút thắt → cao trào/plot twist → kết bùng nổ + thông điệp. Viết thành 3-5 đoạn văn liền mạch, có đầu có cuối, nhất quán về nhân vật và bối cảnh. ĐÂY LÀ TRỤC chính — mọi prompt bên dưới phải bám sát câu chuyện này.",
  "episode_summary": "MÔ TẢ VIDEO / SYNOPSIS 3-5 câu: tóm tắt đủ mở đầu, xung đột chính, diễn biến leo thang, cao trào/cú lật và điểm kết của tập. Không quá cụt như logline, nhưng KHÔNG viết thành lời thoại, KHÔNG ghi tên nhân vật dạng hội thoại, KHÔNG ghi chú đạo diễn/audio-cue.",
  "video_prompt": "PROMPT SẴN ĐỂ DÁN VÀO {_model_label} (viết đúng quy ước của model — xem hướng dẫn trên). Bao quát trọn vẹn câu chuyện trong {duration_seconds}s.",
  "seedance_prompt_zh": "Nếu target_model là Seedance 2.0: prompt tiếng Trung giản thể, chia shot, sẵn để dán vào Seedance. Nếu không phải Seedance thì để chuỗi rỗng.",{shot_instruction}
  "voiceover_script": "Toàn bộ lời thoại / narration để AI voice đọc hoặc Gemini viết — khớp với full_story, tự nhiên khi đọc lên.",{visual_style_instruction}{negative_instruction}
  "background_music": "Loại nhạc nền phù hợp (VD: Cinematic tense, Corporate upbeat, Lo-fi chill)",
  "hashtags": ["#hashtag1", "#hashtag2"],
  "ai_tools": "Pipeline gợi ý (model mới nhất, KHÔNG dùng HeyGen/Synthesia): VD '{_model_label.split(' (')[0]} (video) · Gemini 3 (narration) · ElevenLabs (voice)'"
}}"""

    raw = await generate_text(prompt, temperature=0.75)
    raw = raw.strip()
    if "```json" in raw:
        raw = raw.split("```json")[1].split("```")[0].strip()
    elif "```" in raw:
        raw = raw.split("```")[1].split("```")[0].strip()

    try:
        script_data = json.loads(raw)
    except json.JSONDecodeError:
        script_data = {
            "title": topic, "total_duration": duration_seconds,
            "target_model": target_model, "full_story": raw,
            "video_prompt": "", "shot_list": [],
        }

    # Đảm bảo các trường bắt buộc luôn tồn tại (chống thiếu field từ LLM)
    script_data.setdefault("target_model", target_model)
    script_data.setdefault("full_story", "")
    script_data.setdefault("episode_summary", "")
    script_data.setdefault("video_prompt", "")
    if target_model == "Seedance 2.0":
        script_data.setdefault("seedance_prompt_zh", script_data.get("video_prompt", ""))
    else:
        script_data.setdefault("seedance_prompt_zh", "")
    script_data.setdefault("shot_list", [])
    script_data.setdefault("total_duration", duration_seconds)

    return script_data


async def chat_with_agent(
    user_message: str,
    history: list[dict],
    script_context: str = "",
    db_context: str = "",
    db=None,
    owner_id: int = 0,
    universe_id: int = 0,
) -> AsyncGenerator[str, None]:
    """
    Streaming chat with full project management via AI function calling (provider-aware).
    history format: [{"role": "user"|"assistant", "content": "..."}]
    """
    rag_ctx = build_rag_context(user_message)

    # Web search if relevant
    search_ctx = ""
    trend_keywords = ["viral", "trending", "xu hướng", "tiktok", "tìm", "search", "hot", "ai tool", "ai video", "seedance", "veo", "sora", "kling", "runway", "hailuo", "grok", "gemini", "elevenlabs"]
    if any(kw in user_message.lower() for kw in trend_keywords):
        results = await search_trending(user_message, max_results=4)
        search_ctx = format_search_results(results)

    # Build system prompt — use universe-specific if universe_id provided
    base_prompt = SYSTEM_PROMPT
    if universe_id and db is not None:
        try:
            from models.universe import Universe
            universe_obj = db.query(Universe).filter(Universe.id == universe_id).first()
            if universe_obj:
                base_prompt = _build_system_prompt(universe_obj)
        except Exception:
            pass

    localization_block = ""
    if universe_id and db is not None:
        try:
            from services import audience_service as _aud_svc
            localization_block = _aud_svc.get_localization_block(db, universe_id)
        except Exception:
            localization_block = ""

    # Build system instruction with live context
    system_parts = [base_prompt]
    if localization_block:
        system_parts.append(localization_block)
    if rag_ctx:
        system_parts.append(rag_ctx)
    if search_ctx:
        system_parts.append(search_ctx)
    if db_context:
        system_parts.append(
            f"=== NGỮ CẢNH DỰ ÁN HIỆN TẠI (snapshot) ===\n{db_context}\n=============================================\n"
            "(Snapshot này có thể cũ — hãy gọi tool để lấy dữ liệu mới nhất khi cần.)"
        )
    if script_context:
        system_parts.append(f"=== KỊCH BẢN ĐANG MỞ ===\n{script_context}\n========================")
    full_system = "\n\n".join(system_parts)

    # Provider-aware streaming tool-loop: Claude (messages.stream) hoặc Gemini,
    # tùy theo ai_provider setting. Mọi lỗi Claude → fallback Gemini an toàn.
    from services.gemini_service import run_tool_loop_stream
    async for chunk in run_tool_loop_stream(
        system_prompt=full_system,
        history=history,
        user_message=user_message,
        tool=_AGENT_TOOLS,
        tool_executor=lambda name, args: _execute_tool(name, args, db, owner_id),
        temperature=0.8,
        max_rounds=5,
    ):
        yield chunk
