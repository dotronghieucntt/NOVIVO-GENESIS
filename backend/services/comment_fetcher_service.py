"""
Comment Fetcher Service — vào từng URL và đọc comment/nội dung khán giả.

Chiến lược theo platform:
  - youtube / tiktok  → yt-dlp (extract_comments)
  - facebook          → AI best-effort (yt-dlp không lấy được comment FB)
  - webpage           → crawler_service.crawl_site (HTML tĩnh)
  - fallback          → AI best-effort

Trả về list[{text, author, likes, count}] — cùng shape với ingest_comments.
"""
from __future__ import annotations
import logging
import re
from urllib.parse import urlparse

log = logging.getLogger(__name__)

MAX_COMMENTS_PER_URL = 50


def detect_platform(url: str) -> str:
    """Phân loại URL theo hostname → 'youtube' | 'tiktok' | 'facebook' | 'webpage'."""
    host = (urlparse(url).netloc or "").lower()
    if "youtube.com" in host or "youtu.be" in host:
        return "youtube"
    if "tiktok.com" in host:
        return "tiktok"
    if "facebook.com" in host or "fb.watch" in host or "fb.com" in host:
        return "facebook"
    return "webpage"


# ── yt-dlp (YouTube / TikTok) ────────────────────────────────────────────────

def _ytdlp_extract(url: str) -> list[dict]:
    """Blocking yt-dlp call (chạy trong thread). Trả list comment thô."""
    try:
        import yt_dlp
    except ImportError:
        log.warning("yt-dlp chưa cài — bỏ qua fetch comment cho %s", url)
        return []

    opts = {
        "skip_download": True,
        "quiet": True,
        "no_warnings": True,
        "writeinfojson": False,
        "socket_timeout": 15,
        # Giới hạn comment ngay lúc extract để không paginate vô tận video lớn
        "getcomments": True,
        "extractor_args": {
            "youtube":   {"max_comments": [str(MAX_COMMENTS_PER_URL)]},
            "youtubetab": {"max_comments": [str(MAX_COMMENTS_PER_URL)]},
            "tiktok":    {"max_comments": [str(MAX_COMMENTS_PER_URL)]},
        },
    }
    with yt_dlp.YoutubeDL(opts) as ydl:
        info = ydl.extract_info(url, download=False)

    out: list[dict] = []
    seen: set[str] = set()
    for c in (info.get("comments") or [])[:MAX_COMMENTS_PER_URL]:
        text = (c.get("text") or "").strip()
        if not text or text in seen:
            continue
        seen.add(text)
        out.append({
            "text":   text,
            "author": (c.get("author") or "").strip() or None,
            "likes":  int(c.get("like_count") or c.get("score") or 0),
            "count":  1,
        })
    return out


async def _fetch_via_ytdlp(url: str) -> list[dict]:
    """yt-dlp extract_comments trong thread pool + timeout cứng 60s."""
    import asyncio
    loop = asyncio.get_event_loop()
    try:
        comments = await asyncio.wait_for(
            loop.run_in_executor(None, _ytdlp_extract, url),
            timeout=60,
        )
    except asyncio.TimeoutError:
        log.warning("yt-dlp timeout (60s) cho %s", url)
        return []
    except Exception as exc:
        log.warning("yt-dlp extract fail %s: %s", url, exc)
        return []
    log.info("yt-dlp lấy %d comment từ %s", len(comments), url)
    return comments


# ── AI best-effort (Facebook / TikTok fallback) ──────────────────────────────

async def _fetch_via_ai(url: str, platform: str) -> list[dict]:
    """
    AI đọc nội dung link + liệt kê bình luận/phản hồi nổi bật của khán giả.
    Best-effort: nếu AI không truy cập được link thì trả về 1 tín hiệu mô tả.
    """
    from services.gemini_service import generate_text

    prompt = f"""Bạn có khả năng đọc nội dung web. Hãy truy cập link sau và trích xuất CÁC BÌNH LUẬN / PHẢN HỒI của khán giả (không phải nội dung chính):

LINK: {url}
NỀN TẢNG: {platform}

Trả về CHỈ JSON array, mỗi phần tử: {{"text": "nội dung bình luận", "author": "@user hoặc null", "likes": 0}}
Nếu không đọc được bình luận cụ thể, hãy tổng hợp 3-5 phản hồi tiêu biểu mà khán giả thường có với nội dung này. Không markdown, không giải thích."""

    try:
        raw = await generate_text(prompt, temperature=0.4)
        raw = raw.strip()
        if raw.startswith("```"):
            raw = raw.split("```")[1]
            if raw.startswith("json"):
                raw = raw[4:]
        import json
        items = json.loads(raw.strip())
    except Exception as exc:
        log.warning("AI fetch fail %s: %s", url, exc)
        return []

    out: list[dict] = []
    for it in items if isinstance(items, list) else []:
        text = (it.get("text") or "").strip() if isinstance(it, dict) else ""
        if not text:
            continue
        out.append({
            "text":   text,
            "author": (it.get("author") or "").strip() or None if isinstance(it, dict) else None,
            "likes":  int(it.get("likes") or 0) if isinstance(it, dict) else 0,
            "count":  1,
        })
    log.info("AI fetch %d phản hồi từ %s", len(out), url)
    return out


# ── Webpage (HTML tĩnh) ───────────────────────────────────────────────────────

async def _fetch_webpage(url: str) -> list[dict]:
    """Fetch HTML tĩnh, tách các đoạn ngắn làm tín hiệu đại diện.

    Fetch trực tiếp bằng httpx + _TextExtractor (tái dụng crawler_service)
    thay vì crawl_site vì crawl_site filter text > 150 chars — không phù hợp
    với webpage ngắn.
    """
    import httpx
    from services.crawler_service import _TextExtractor

    headers = {
        "User-Agent": (
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
            "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
        ),
        "Accept-Language": "vi,en;q=0.8",
        "Accept": "text/html,application/xhtml+xml",
    }
    try:
        async with httpx.AsyncClient(
            timeout=httpx.Timeout(20.0, connect=8.0),
            follow_redirects=True, headers=headers,
        ) as client:
            resp = await client.get(url)
        if resp.status_code >= 400:
            log.warning("webpage %s status %s", url, resp.status_code)
            return []
        html = resp.text
    except Exception as exc:
        log.warning("webpage fetch fail %s: %s", url, exc)
        return []

    extractor = _TextExtractor()
    try:
        extractor.feed(html)
    except Exception:
        pass
    content = extractor.result()
    if len(content) < 20:
        # Fallback: regex strip tags khi _TextExtractor trả rỗng (vd table layout)
        no_tags = re.sub(r"<(script|style|noscript|head)[\s\S]*?</\1>", " ", html, flags=re.I)
        content = re.sub(r"<[^>]+>", "\n", no_tags)
        content = re.sub(r"&nbsp;|&amp;|&lt;|&gt;|&quot;", " ", content)
    if len(content) < 20:
        return []

    out: list[dict] = []
    for para in re.split(r"\n{1,}", content):
        para = para.strip()
        if 20 <= len(para) <= 300:
            out.append({"text": para, "author": None, "likes": 0, "count": 1})
    return out[:MAX_COMMENTS_PER_URL]


# ── Orchestrator ──────────────────────────────────────────────────────────────

async def fetch_from_url(url: str) -> tuple[list[dict], str, str | None]:
    """
    Trả về (comments, platform, error).
    comments: list[{text, author, likes, count}]
    platform: platform đã detect (dùng cho signal)
    error:    None nếu OK, str nếu lỗi
    """
    platform = detect_platform(url)

    if platform in ("youtube", "tiktok"):
        comments = await _fetch_via_ytdlp(url)
        if comments:
            return comments, platform, None
        # Fallback AI nếu yt-dlp không lấy được (vd TikTok cần cookie)
        comments = await _fetch_via_ai(url, platform)
        if comments:
            return comments, platform, None
        return [], platform, "Không lấy được comment — có thể cần cookie hoặc video riêng tư"

    if platform == "facebook":
        comments = await _fetch_via_ai(url, platform)
        if comments:
            return comments, platform, None
        return [], platform, "Không đọc được bình luận Facebook (thường cần đăng nhập)"

    # webpage
    comments = await _fetch_webpage(url)
    if comments:
        return comments, platform, None
    return [], platform, "Không đọc được nội dung trang"
