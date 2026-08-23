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
import asyncio
import ipaddress
import logging
import re
import socket
from urllib.parse import urlparse

log = logging.getLogger(__name__)

MAX_COMMENTS_PER_URL = 50
MAX_WEBPAGE_BYTES = 2 * 1024 * 1024  # 2MB — đủ cho HTML tĩnh, tránh tải file/video khổng lồ
MAX_REDIRECT_HOPS = 5


def _host_matches(host: str, domains: tuple[str, ...]) -> bool:
    """True nếu host bằng đúng domain hoặc là subdomain của nó.

    Dùng so khớp theo nhãn thay vì `in` — `"youtube.com" in host` cho kết quả
    đúng với youtube.com.evil.com, khiến URL của attacker được định tuyến sang
    nhánh yt-dlp.
    """
    host = (host or "").lower().rstrip(".")
    return any(host == d or host.endswith("." + d) for d in domains)


def detect_platform(url: str) -> str:
    """Phân loại URL theo hostname → 'youtube' | 'tiktok' | 'facebook' | 'webpage'."""
    host = (urlparse(url).hostname or "").lower()
    if _host_matches(host, ("youtube.com", "youtu.be")):
        return "youtube"
    if _host_matches(host, ("tiktok.com",)):
        return "tiktok"
    if _host_matches(host, ("facebook.com", "fb.watch", "fb.com")):
        return "facebook"
    return "webpage"


class BlockedAddressError(Exception):
    """Địa chỉ đích không phải public — chặn để tránh SSRF."""


def _ip_is_public(raw: str) -> bool:
    """True nếu IP là địa chỉ public thật sự (không nội bộ/metadata)."""
    try:
        ip = ipaddress.ip_address(raw)
    except ValueError:
        return False
    if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved or ip.is_multicast or ip.is_unspecified:
        return False
    # ::ffff:127.0.0.1 và họ hàng: IPv4 nội bộ nguỵ trang dưới dạng IPv6.
    mapped = getattr(ip, "ipv4_mapped", None)
    if mapped is not None and not _ip_is_public(str(mapped)):
        return False
    return True


def _resolve_public_addr(host: str, port: int) -> str:
    """Resolve host rồi trả về IP để connect, hoặc raise nếu có địa chỉ nội bộ.

    Trả IP chứ không trả hostname là điểm mấu chốt: caller connect thẳng vào
    đúng IP vừa kiểm tra, nên một bản ghi DNS TTL ngắn không thể trả IP public
    lúc kiểm tra rồi trả 127.0.0.1 lúc thật sự mở kết nối (DNS rebinding).
    """
    if not host or host.lower() == "localhost":
        raise BlockedAddressError(f"host bị chặn: {host!r}")
    try:
        ipaddress.ip_address(host)
        addrs = [host]
    except ValueError:
        try:
            addrs = [info[4][0] for info in socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)]
        except socket.gaierror as exc:
            raise BlockedAddressError(f"không resolve được {host!r}: {exc}") from exc
    if not addrs:
        raise BlockedAddressError(f"{host!r} không resolve ra địa chỉ nào")
    # Chặn nếu BẤT KỲ bản ghi nào là nội bộ — host public hợp lệ không bao giờ
    # trả về địa chỉ private lẫn trong danh sách.
    for addr in addrs:
        if not _ip_is_public(addr):
            raise BlockedAddressError(f"{host!r} resolve tới địa chỉ nội bộ {addr}")
    return addrs[0]


def _is_public_url(url: str) -> bool:
    """
    Chặn SSRF: chỉ cho phép http(s) trỏ tới địa chỉ public.
    Từ chối localhost / loopback / private / link-local (vd 169.254.169.254 metadata)
    để URL do người dùng dán vào không thể khiến server tự gọi vào mạng nội bộ.

    Đây là lớp kiểm tra sớm cho thông báo lỗi dễ hiểu; lớp chặn thật nằm ở
    _guarded_transport(), vốn validate ngay tại thời điểm mở socket.
    """
    try:
        parsed = urlparse(url)
        if parsed.scheme not in ("http", "https"):
            return False
        _resolve_public_addr(parsed.hostname or "", parsed.port or (443 if parsed.scheme == "https" else 80))
        return True
    except Exception:
        return False


def _guarded_transport():
    """httpx transport chỉ mở được kết nối tới IP public đã kiểm tra.

    httpcore gọi connect_tcp(host, port) — đúng chỗ DNS được resolve — rồi sau
    đó gọi start_tls(server_hostname=<hostname gốc>) riêng. Nên thay hostname
    bằng IP đã validate ở bước connect vẫn giữ nguyên SNI và việc verify chứng
    chỉ theo tên miền thật.
    """
    import httpx
    from httpcore._backends.base import AsyncNetworkBackend

    class _PublicOnlyBackend(AsyncNetworkBackend):
        def __init__(self, inner: AsyncNetworkBackend) -> None:
            self._inner = inner

        async def connect_tcp(self, host, port, timeout=None, local_address=None, socket_options=None):
            addr = await asyncio.to_thread(_resolve_public_addr, host, port)
            return await self._inner.connect_tcp(
                addr, port, timeout=timeout, local_address=local_address, socket_options=socket_options
            )

        async def connect_unix_socket(self, *args, **kwargs):
            raise BlockedAddressError("unix socket không được phép")

        async def sleep(self, seconds: float) -> None:
            await self._inner.sleep(seconds)

    transport = httpx.AsyncHTTPTransport(retries=0)
    transport._pool._network_backend = _PublicOnlyBackend(transport._pool._network_backend)
    return transport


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
    # follow_redirects=False: httpx đi theo redirect mà không hỏi lại, nên một
    # URL public hợp lệ có thể trả 302 sang 127.0.0.1 / 169.254.169.254 và vượt
    # qua _is_public_url vốn chỉ chạy một lần trên URL gốc. Tự lặp và kiểm tra
    # lại từng chặng.
    html = ""
    try:
        async with httpx.AsyncClient(
            timeout=httpx.Timeout(20.0, connect=8.0),
            follow_redirects=False, headers=headers,
            transport=_guarded_transport(),
        ) as client:
            current = url
            for _ in range(MAX_REDIRECT_HOPS):
                async with client.stream("GET", current) as resp:
                    if resp.status_code in (301, 302, 303, 307, 308):
                        location = resp.headers.get("location")
                        if not location:
                            log.warning("webpage %s redirect %s thiếu Location", current, resp.status_code)
                            return []
                        current = str(httpx.URL(current).join(location))
                        if not await asyncio.to_thread(_is_public_url, current):
                            log.warning("webpage %s redirect tới host bị chặn: %s", url, current)
                            return []
                        continue
                    if resp.status_code >= 400:
                        log.warning("webpage %s status %s", current, resp.status_code)
                        return []
                    content_type = resp.headers.get("content-type", "").lower()
                    if content_type and not any(t in content_type for t in ("text/html", "text/plain", "xml")):
                        log.warning("webpage %s content-type không hỗ trợ: %s", current, content_type)
                        return []
                    chunks: list[bytes] = []
                    total = 0
                    async for chunk in resp.aiter_bytes():
                        total += len(chunk)
                        if total > MAX_WEBPAGE_BYTES:
                            log.warning("webpage %s vượt quá %d bytes — cắt bớt", current, MAX_WEBPAGE_BYTES)
                            break
                        chunks.append(chunk)
                    html = b"".join(chunks).decode("utf-8", errors="ignore")
                    break
            else:
                log.warning("webpage %s vượt quá %d redirect", url, MAX_REDIRECT_HOPS)
                return []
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

    is_safe = await asyncio.to_thread(_is_public_url, url)
    if not is_safe:
        return [], platform, "Không thể truy cập link này — kiểm tra lại đường dẫn (không tồn tại hoặc bị chặn vì lý do bảo mật)"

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
