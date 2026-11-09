"""
Link Tracker Service — dán link video/article → AI tự phân tích transcript → rút bài học.

Flow:
  1. detect_platform(url)      — youtube / tiktok / facebook / article
  2. fetch_content(url)        — yt-dlp (transcript + info_dict) cho video; crawler_service cho article
  3. analyze_with_ai(...)      — Gemini/Claude phân tích, trả {analysis, lessons, score}
  4. persist LessonTrackerLesson row

yt-dlp là sync/blocking → chạy trong thread pool để không chặn event loop.
"""
import asyncio
import json
import logging
import re
from datetime import datetime, timezone
from typing import Any

from sqlalchemy.orm import Session

from models.link_tracker import LinkTracker, LinkTrackerLesson

logger = logging.getLogger(__name__)

_TRANSCRIPT_CAP = 12_000  # ký tự — cap token cho AI


# ──────────────────────────────────────────────
# PLATFORM DETECTION
# ──────────────────────────────────────────────

def detect_platform(url: str) -> str:
    # bao-mat-20261104: so khớp theo HOSTNAME (nhãn domain), không theo chuỗi con
    # của cả URL — "http://127.0.0.1:8080/?youtube.com" từng bị coi là youtube và
    # đẩy sang yt-dlp (extractor generic sẽ GET thẳng URL nội bộ).
    from urllib.parse import urlparse
    from services.comment_fetcher_service import _host_matches
    host = (urlparse(url or "").hostname or "").lower()
    if _host_matches(host, ("youtube.com", "youtu.be")):
        return "youtube"
    if _host_matches(host, ("tiktok.com",)):
        return "tiktok"
    if _host_matches(host, ("facebook.com", "fb.watch", "fb.com")):
        return "facebook"
    if _host_matches(host, ("instagram.com",)):
        return "instagram"
    return "article"


# ──────────────────────────────────────────────
# CONTENT FETCH
# ──────────────────────────────────────────────

def _ytdlp_extract(url: str) -> dict | None:
    """Sync yt-dlp call — trả {title, transcript, info} hoặc None khi lỗi."""
    try:
        import yt_dlp
    except ImportError:
        logger.warning("[LinkTracker] yt-dlp chưa cài — không lấy được transcript video")
        return None

    opts = {
        "quiet": True,
        "no_warnings": True,
        "skip_download": True,
        "writesubtitles": True,
        "writeautomaticsub": True,
        "subtitleslangs": ["vi", "en"],
        "subtitlesformat": "vtt",
        "socket_timeout": 20,
    }
    try:
        with yt_dlp.YoutubeDL(opts) as ydl:
            info = ydl.extract_info(url, download=False)
        title = (info or {}).get("title")
        transcript = _extract_transcript_from_info(info)
        meta = {
            "duration": info.get("duration"),
            "view_count": info.get("view_count"),
            "like_count": info.get("like_count"),
            "comment_count": info.get("comment_count"),
            "uploader": info.get("uploader") or info.get("channel"),
            "upload_date": info.get("upload_date"),
        }
        if transcript or title:
            return {"title": title, "transcript": transcript, "info": meta}
        return None
    except Exception as e:
        logger.warning("[LinkTracker] yt-dlp lỗi với %s: %s", url, e)
        return None


def _extract_transcript_from_info(info: dict | None) -> str | None:
    """Ghép text từ subtitles (manual hoặc auto) trong info dict của yt-dlp."""
    if not info:
        return None
    subs = info.get("subtitles") or {}
    auto = info.get("automatic_captions") or {}
    for lang in ("vi", "en"):
        for source in (subs, auto):
            tracks = source.get(lang) or []
            for tr in tracks:
                ext = (tr.get("ext") or "").lower()
                data = tr.get("data") if isinstance(tr, dict) else None
                if data and ext in ("vtt", "srt", "json3"):
                    text = _clean_caption(data, ext)
                    if text:
                        return text[:_TRANSCRIPT_CAP]
                url = tr.get("url") if isinstance(tr, dict) else None
                if url and ext in ("vtt", "srt"):
                    text = _fetch_caption_url(url, ext)
                    if text:
                        return text[:_TRANSCRIPT_CAP]
    return None


_TAG_RE = re.compile(r"<[^>]+>")
_VTT_TIME_RE = re.compile(r"\d{2}:\d{2}:\d{2}[.,]\d{3}.*?-->.*?\d{2}:\d{2}:\d{2}[.,]\d{3}")


def _clean_caption(raw: str, ext: str) -> str:
    """Strip timestamps + tags từ VTT/SRT/raw text."""
    text = raw
    if ext == "json3":
        try:
            parsed = json.loads(raw)
            text = " ".join(e.get("utf8", "") for e in parsed.get("events", []) if isinstance(e, dict))
        except Exception:
            return ""
    text = _VTT_TIME_RE.sub(" ", text)
    text = _TAG_RE.sub(" ", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text


def _fetch_caption_url(url: str, ext: str) -> str | None:
    try:
        import httpx
        from services.comment_fetcher_service import _is_public_url
        if not _is_public_url(url):  # bao-mat-20261104: chặn SSRF
            logger.warning("[LinkTracker] caption URL bị chặn (không public): %s", url)
            return None
        r = httpx.get(url, timeout=20.0, follow_redirects=False)
        if r.status_code < 400:
            return _clean_caption(r.text, ext)
    except Exception as e:
        logger.warning("[LinkTracker] fetch caption lỗi: %s", e)
    return None


async def _crawl_article(url: str) -> dict | None:
    """Fallback cho link text/article — dùng crawler_service."""
    try:
        from services.crawler_service import crawl_site
        pages = await crawl_site(url, max_pages=2, max_depth=0, delay=0.2)
        if not pages:
            return None
        first = pages[0]
        content = first.get("content", "")[:_TRANSCRIPT_CAP]
        return {"title": first.get("title"), "transcript": content, "info": {"source": "article"}}
    except Exception as e:
        logger.warning("[LinkTracker] crawl article lỗi %s: %s", url, e)
        return None


async def fetch_content(url: str) -> dict:
    """Trả {platform, title, transcript, info} hoặc raise. Graceful: trả metadata tối thiểu nếu fetch fail."""
    platform = detect_platform(url)
    # bao-mat-20261104: không fetch URL trỏ vào mạng nội bộ (SSRF) — kể cả link cũ
    # đã lưu trước khi có lớp chặn (reanalyze / chu kỳ tự động).
    from services.comment_fetcher_service import _is_public_url
    if not await asyncio.to_thread(_is_public_url, url):
        logger.warning("[LinkTracker] URL bị chặn (không public): %s", url)
        return {"platform": platform, "title": None, "transcript": None, "info": {"blocked": "non-public URL"}}
    result: dict | None = None
    if platform != "article":
        # yt-dlp sync → chạy trong thread
        result = await asyncio.to_thread(_ytdlp_extract, url)
    if not result:
        result = await _crawl_article(url)
        if result:
            platform = "article"
    if not result:
        return {"platform": platform, "title": None, "transcript": None, "info": None}
    return {
        "platform": platform,
        "title": result.get("title"),
        "transcript": result.get("transcript"),
        "info": result.get("info"),
    }


# ──────────────────────────────────────────────
# AI ANALYSIS
# ──────────────────────────────────────────────

_KIND_GUIDE = {
    "own": (
        "Đây là VIDEO CỦA CHÍNH TÁC GIẢ. Hãy chấm điểm khắt khe theo các viral rules "
        "(hook 3 giây đầu, giữ chân, nhịp độ, cliffhanger). Chỉ ra điểm yếu cụ thể cần sửa cho tập sau."
    ),
    "competitor": (
        "Đây là VIDEO VIRAL CỦA ĐỐI THỦ. Hãy phân tích TẠI SAO nó hoạt động — rút ra CÔNG THỨC "
        "viral (cấu trúc hook, cú twist, pattern giữ chân) có thể tái dùng cho vũ trụ của mình."
    ),
    "script": (
        "Đây là KỊCH BẢN hoặc bài viết dạng text. Hãy phân tích cấu trúc kể chuyện, "
        "point mấu chốt, và rút bài học viết hook/narrative."
    ),
}


async def analyze_with_ai(content: dict, kind: str) -> dict[str, Any]:
    """Gọi AI phân tích → {analysis, lessons, score}. Graceful khi không có transcript."""
    from services.gemini_service import generate_text

    title = content.get("title") or "(không có tiêu đề)"
    transcript = (content.get("transcript") or "").strip()
    info = content.get("info") or {}
    guide = _KIND_GUIDE.get(kind, _KIND_GUIDE["competitor"])

    meta_line = ""
    if info:
        bits = []
        for k in ("duration", "view_count", "like_count", "comment_count", "uploader"):
            v = info.get(k)
            if v is not None:
                bits.append(f"{k}={v}")
        meta_line = " | ".join(bits)

    body = transcript if transcript else "(Không lấy được transcript — chỉ phân tích dựa trên tiêu đề/metadata)"

    prompt = f"""Bạn là chuyên gia phân tích nội dung viral cho kênh ngắn (Shorts/Reels/TikTok).
{_KIND_GUIDE.get(kind, guide)}

TIÊU ĐỀ: {title}
METADATA: {meta_line or '(không có)'}

NỘI DUNG (transcript/metadata):
\"\"\"
{body}
\"\"\"

Phân tích và trả về DUY NHẤT một JSON hợp lệ (không markdown, không giải thích thêm) theo đúng cấu trúc:
{{
  "analysis": "Đoạn nhận xét 3-5 câu về hook, nhịp độ, cấu trúc, điểm mạnh/yếu",
  "lessons": ["bài học rút ra 1", "bài học rút ra 2", "bài học rút ra 3"],
  "score": 7.5
}}
score từ 0-10 phản ánh mức độ hiệu quả của nội dung. Nếu không đủ dữ liệu, vẫn trả JSON với analysis giải thích."""
    raw = await generate_text(prompt, temperature=0.4)
    return _parse_ai_result(raw)


def _parse_ai_result(raw: str) -> dict[str, Any]:
    """Parse JSON từ text AI (chấp nhận JSON nằm lẫn trong text)."""
    if not raw:
        return {"analysis": "(AI không trả kết quả)", "lessons": [], "score": None}
    m = re.search(r"\{.*\}", raw, re.DOTALL)
    if not m:
        return {"analysis": raw.strip()[:2000], "lessons": [], "score": None}
    try:
        obj = json.loads(m.group(0))
        return {
            "analysis": str(obj.get("analysis", "")).strip()[:4000] or "(phân tích trống)",
            "lessons": [str(x).strip() for x in (obj.get("lessons") or []) if str(x).strip()][:20],
            "score": _to_float(obj.get("score")),
        }
    except Exception:
        return {"analysis": raw.strip()[:2000], "lessons": [], "score": None}


def _to_float(v) -> float | None:
    try:
        return round(float(v), 2)
    except (TypeError, ValueError):
        return None


# ──────────────────────────────────────────────
# CRUD + ANALYSIS ORCHESTRATION
# ──────────────────────────────────────────────

def _link_out(link: LinkTracker, lessons: list[LinkTrackerLesson] | None = None) -> dict:
    return {
        "id": link.id,
        "universe_id": link.universe_id,
        "url": link.url,
        "platform": link.platform,
        "title": link.title,
        "kind": link.kind,
        "status": link.status,
        "last_analyzed_at": link.last_analyzed_at.isoformat() if link.last_analyzed_at else None,
        "last_error": link.last_error,
        "metadata": link.metadata_,
        "created_at": link.created_at.isoformat() if link.created_at else None,
        "latest_lesson": _lesson_out(lessons[0]) if lessons else None,
        "lessons": [_lesson_out(l) for l in (lessons or [])],
    }


def _lesson_out(l: LinkTrackerLesson) -> dict:
    return {
        "id": l.id,
        "analysis": l.analysis,
        "lessons": l.lessons_json,
        "score": l.score,
        "snapshot": l.snapshot_json,
        "created_at": l.created_at.isoformat() if l.created_at else None,
    }


async def create_link(db: Session, url: str, universe_id: int | None, kind: str) -> dict:
    """Tạo link + fetch + AI phân tích ngay. Trả link dict kèm latest lesson."""
    link = LinkTracker(
        url=url,
        universe_id=universe_id,
        kind=kind or "competitor",
        status="active",
        platform=detect_platform(url),
    )
    db.add(link)
    db.commit()
    db.refresh(link)
    await _analyze_and_store(db, link)
    return _link_out(link, link.lessons)


async def _analyze_and_store(db: Session, link: LinkTracker) -> LinkTrackerLesson | None:
    """Fetch content + gọi AI + insert lesson. Cập nhật last_analyzed_at / last_error / transcript cache."""
    try:
        content = await fetch_content(link.url)
    except Exception as e:
        logger.exception("[LinkTracker] fetch_content lỗi %s", link.url)
        link.last_error = f"fetch: {e}"[:2000]
        db.commit()
        return None

    if content.get("platform") and content["platform"] != link.platform:
        link.platform = content["platform"]
    if content.get("title") and not link.title:
        link.title = content["title"][:512]
    if content.get("transcript"):
        link.transcript_excerpt = content["transcript"][:4000]
    if content.get("info"):
        link.metadata_ = content["info"]

    try:
        result = await analyze_with_ai(content, link.kind)
    except Exception as e:
        logger.exception("[LinkTracker] AI analyze lỗi %s", link.url)
        link.last_error = f"ai: {e}"[:2000]
        db.commit()
        return None

    lesson = LinkTrackerLesson(
        link_id=link.id,
        analysis=result["analysis"],
        lessons_json=result.get("lessons"),
        score=result.get("score"),
        snapshot_json=content.get("info"),
    )
    db.add(lesson)
    link.last_analyzed_at = datetime.now(timezone.utc)
    link.last_error = None
    db.commit()
    db.refresh(lesson)
    db.refresh(link)
    return lesson


async def reanalyze(db: Session, link_id: int) -> dict:
    link = db.query(LinkTracker).filter(LinkTracker.id == link_id).first()
    if not link:
        raise ValueError(f"Link {link_id} not found")
    await _analyze_and_store(db, link)
    lessons = db.query(LinkTrackerLesson).filter(LinkTrackerLesson.link_id == link_id).order_by(LinkTrackerLesson.created_at.desc()).all()
    return _link_out(link, lessons)


def list_links(db: Session, universe_id: int | None = None) -> list[dict]:
    q = db.query(LinkTracker)
    if universe_id:
        q = q.filter(LinkTracker.universe_id == universe_id)
    links = q.order_by(LinkTracker.created_at.desc()).all()
    out = []
    for link in links:
        latest = (
            db.query(LinkTrackerLesson)
            .filter(LinkTrackerLesson.link_id == link.id)
            .order_by(LinkTrackerLesson.created_at.desc())
            .first()
        )
        out.append(_link_out(link, [latest] if latest else []))
    return out


def get_link(db: Session, link_id: int) -> dict | None:
    link = db.query(LinkTracker).filter(LinkTracker.id == link_id).first()
    if not link:
        return None
    lessons = (
        db.query(LinkTrackerLesson)
        .filter(LinkTrackerLesson.link_id == link_id)
        .order_by(LinkTrackerLesson.created_at.desc())
        .all()
    )
    return _link_out(link, lessons)


def update_link(db: Session, link_id: int, patch: dict) -> dict:
    link = db.query(LinkTracker).filter(LinkTracker.id == link_id).first()
    if not link:
        raise ValueError(f"Link {link_id} not found")
    for field in ("status", "kind", "universe_id"):
        if field in patch and patch[field] is not None:
            setattr(link, field, patch[field])
    db.commit()
    db.refresh(link)
    return _link_out(link, link.lessons)


def delete_link(db: Session, link_id: int) -> bool:
    link = db.query(LinkTracker).filter(LinkTracker.id == link_id).first()
    if not link:
        return False
    db.delete(link)
    db.commit()
    return True


# ──────────────────────────────────────────────
# DAILY SCHEDULER
# ──────────────────────────────────────────────

async def run_daily_cycle(db: Session) -> dict:
    """Re-analyze tất cả link active. Lỗi per-link không crash toàn cycle."""
    links = db.query(LinkTracker).filter(LinkTracker.status == "active").all()
    ok = 0
    failed = 0
    for link in links:
        try:
            await _analyze_and_store(db, link)
            ok += 1
        except Exception as e:
            failed += 1
            logger.warning("[LinkTracker] daily cycle lỗi link %s: %s", link.id, e)
    logger.info("[LinkTracker] daily cycle done: ok=%d failed=%d total=%d", ok, failed, len(links))
    return {"ok": ok, "failed": failed, "total": len(links)}
