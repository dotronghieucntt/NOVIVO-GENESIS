"""
Claude (Anthropic) AI Service — dùng cho 3-tầng AI Review theo spec.

API key đọc từ SystemSetting DB trước, fallback về .env.
Provider: direct (api.anthropic.com) | proxy (OpusMax) | genz (gwai.cloud).
  - genz cần override User-Agent (proxy chặn UA mặc định SDK) và normalize model
    về họ Genz (haiku-4-5/sonnet/opus-4-7) theo genz_mode (default|max).
Models mặc định theo spec:
  - Tầng 1 Worker:     claude-haiku-4-5    (nhanh/rẻ)
  - Tầng 2 Aggregator: claude-sonnet-4-6   (tổng hợp)
  - Tầng 3 Judge:      claude-opus-4-7     (kết luận)

Khi không có Anthropic API key → TỰ ĐỘNG fallback sang Gemini.
Người dùng chỉ cần Gemini key để hệ thống chạy được.
"""
import asyncio
import logging
from typing import Optional

import anthropic

from config import settings

logger = logging.getLogger(__name__)

# Map Claude/OpusMax model → Gemini fallback tương đương
OPUSMAX_SUPPORTED_MODELS = {
    "claude-haiku-4-5",
    "claude-opus-4-6",
    "claude-opus-4-6-thinking",
    "claude-opus-4-7",
    "claude-opus-4-7-thinking",
    "claude-opus-4-8",
    "claude-opus-4-8-thinking",
    "claude-sonnet-4-5",
    "claude-sonnet-4-6",
}

_GEMINI_FALLBACK = {
    "claude-haiku-4-5":           "gemini-2.5-flash-lite",
    "claude-sonnet-4-5":          "gemini-2.5-flash",
    "claude-sonnet-4-6":          "gemini-3.5-flash",
    "claude-opus-4-6":            "gemini-2.5-pro",
    "claude-opus-4-6-thinking":   "gemini-2.5-pro",
    "claude-opus-4-7":            "gemini-2.5-pro",
    "claude-opus-4-7-thinking":   "gemini-2.5-pro",
    "claude-opus-4-8":            "gemini-2.5-pro",
    "claude-opus-4-8-thinking":   "gemini-2.5-pro",
    # First-party direct-only / legacy aliases
    "claude-fable-5":             "gemini-2.5-pro",
    "claude-3-5-haiku-20241022":  "gemini-2.5-flash-lite",
    "claude-3-5-sonnet-20241022": "gemini-3.5-flash",
    "claude-opus-4-5":            "gemini-2.5-pro",
}


# ─── DB-FIRST KEY RESOLUTION ─────────────────────────────────────────────────

def _get_effective_key() -> str:
    """Đọc Anthropic API key từ DB trước, fallback .env."""
    try:
        from database import SessionLocal
        from models.setting import SystemSetting
        db = SessionLocal()
        try:
            row = db.query(SystemSetting).filter(SystemSetting.key == "anthropic_api_key").first()
            if row and row.value:
                return row.value
        finally:
            db.close()
    except Exception:
        pass
    return settings.ANTHROPIC_API_KEY


def _get_effective_provider() -> str:
    """Đọc provider direct/proxy từ DB trước, fallback .env."""
    try:
        from database import SessionLocal
        from models.setting import SystemSetting
        db = SessionLocal()
        try:
            row = db.query(SystemSetting).filter(SystemSetting.key == "anthropic_provider").first()
            if row and row.value:
                provider = row.value.strip().lower()
                if provider in {"direct", "proxy"}:
                    return provider
        finally:
            db.close()
    except Exception:
        pass
    provider = (getattr(settings, "ANTHROPIC_PROVIDER", "direct") or "direct").strip().lower()
    return provider if provider in {"direct", "proxy"} else "direct"


def _get_effective_base_url() -> str:
    """Đọc base URL proxy từ DB trước, fallback .env."""
    try:
        from database import SessionLocal
        from models.setting import SystemSetting
        db = SessionLocal()
        try:
            row = db.query(SystemSetting).filter(SystemSetting.key == "anthropic_base_url").first()
            if row and row.value:
                return row.value.strip().rstrip("/")
        finally:
            db.close()
    except Exception:
        pass
    return (getattr(settings, "ANTHROPIC_BASE_URL", "") or "").strip().rstrip("/")


def _get_genz_mode() -> str:
    """Đọc Genz mode (default|max) từ DB. Chỉ tác dụng khi provider == 'genz'."""
    try:
        from database import SessionLocal
        from models.setting import SystemSetting
        db = SessionLocal()
        try:
            row = db.query(SystemSetting).filter(SystemSetting.key == "genz_mode").first()
            if row and row.value:
                mode = row.value.strip().lower()
                if mode in {"default", "max"}:
                    return mode
        finally:
            db.close()
    except Exception:
        pass
    return "default"


def _build_client(api_key: str) -> anthropic.Anthropic:
    provider = _get_effective_provider()
    base_url = _get_effective_base_url()
    # max_retries=1: proxy hay rate-limit/timeout → fail fast rồi fallback Gemini,
    # thay vì retry 2 lần mặc định khiến user chờ 60s+.
    if provider == "genz" and base_url:
        # Genz (gwai.cloud) chặn User-Agent mặc định của Anthropic SDK (403 "Your request was blocked")
        # → phải override UA. Dùng api_key (x-api-key) — proxy chấp nhận cả x-api-key lẫn Bearer.
        return anthropic.Anthropic(api_key=api_key, base_url=base_url, max_retries=1,
                                   default_headers={"User-Agent": "NOVIVO GENESIS/1.0"})
    if provider == "proxy" and base_url:
        return anthropic.Anthropic(api_key=api_key, base_url=base_url, max_retries=1)
    return anthropic.Anthropic(api_key=api_key, max_retries=1)


def _build_async_client(api_key: str) -> anthropic.AsyncAnthropic:
    """Phiên bản AsyncAnthropic của _build_client — cho streaming tool-loop."""
    provider = _get_effective_provider()
    base_url = _get_effective_base_url()
    if provider == "genz" and base_url:
        return anthropic.AsyncAnthropic(api_key=api_key, base_url=base_url, max_retries=1,
                                        default_headers={"User-Agent": "NOVIVO GENESIS/1.0"})
    if provider == "proxy" and base_url:
        return anthropic.AsyncAnthropic(api_key=api_key, base_url=base_url, max_retries=1)
    return anthropic.AsyncAnthropic(api_key=api_key, max_retries=1)


# Model Genz hỗ trợ — xác nhận bằng ping thực tế (xem test_genz_models.py --all).
# /v1/models không liệt kê đầy đủ: claude-haiku-4-5-max hoạt động nhưng không được list.
# Lưu ý: claude-sonnet-4-7-max KHÔNG hoạt động (403 model_not_allowed) dù docx ghi dùng nó
# → sonnet max phải là claude-sonnet-4-6-max. Thứ tự trong list = ưu tiên khi version không khớp.
_GENZ_AVAILABLE = {
    "default": {
        "haiku":  ["claude-haiku-4-5"],
        "sonnet": ["claude-sonnet-4-6"],
        "opus":   ["claude-opus-4-7", "claude-opus-4-6"],   # KHÔNG có opus-4-8 ở default
    },
    "max": {
        "haiku":  ["claude-haiku-4-5-max"],
        "sonnet": ["claude-sonnet-4-6-max", "claude-sonnet-5-max"],
        "opus":   ["claude-opus-4-8-max", "claude-opus-4-7-max", "claude-opus-4-6-max"],
    },
}


def _normalize_model_for_genz(model: str, mode: str) -> str:
    """Map model bất kỳ về ID Genz hợp lệ theo mode (default|max).

    Bảo toàn version khi có thể (vd opus-4-8 max → claude-opus-4-8-max);
    nếu version không có ở mode đó thì lấy candidate đầu (ưu tiên mới nhất).
    Genz không có opus-4-8 ở default → opus-4-8 default fallback về opus-4-7.
    """
    import re
    base = (model or "").lower()
    m = re.search(r"(haiku|sonnet|opus|fable).*?(\d+-\d+)", base)
    if m:
        family = "opus" if m.group(1) == "fable" else m.group(1)
        version = m.group(2)
    elif "haiku" in base:
        family, version = "haiku", None
    elif "sonnet" in base:
        family, version = "sonnet", None
    elif "opus" in base or "fable" in base:
        family, version = "opus", None
    else:
        family, version = "sonnet", None

    candidates = _GENZ_AVAILABLE.get(mode, {}).get(family) or _GENZ_AVAILABLE["default"].get(family) or ["claude-sonnet-4-6"]
    if version:
        for c in candidates:
            if version in c:
                return c
    return candidates[0]


def _normalize_model_for_provider(model: str) -> str:
    """Ensure proxy/genz mode never calls a model provider không hỗ trợ."""
    provider = _get_effective_provider()
    if provider == "genz":
        normalized = _normalize_model_for_genz(model, _get_genz_mode())
        if normalized != model:
            logger.info("[claude_service] Genz: model %s → %s", model, normalized)
        return normalized
    if provider == "proxy" and model not in OPUSMAX_SUPPORTED_MODELS:
        logger.warning("[claude_service] Model %s không có trong OpusMax, fallback về claude-sonnet-4-6", model)
        return "claude-sonnet-4-6"
    return model


def is_configured() -> bool:
    """Kiểm tra Anthropic/OpusMax API key đã được cấu hình chưa."""
    return bool(_get_effective_key())


def _extract_text(response) -> str:
    """Lấy text từ response.content an toàn — trả TextBlock đầu tiên.

    Genz trả ThinkingBlock trước TextBlock cho 1 số model (haiku/sonnet) dù không bật
    thinking → response.content[0].text sẽ AttributeError. Helper này tránh crash.
    """
    for block in getattr(response, "content", []) or []:
        if getattr(block, "type", None) == "text" and getattr(block, "text", None):
            return block.text
    # Fallback: block đầu có .text
    for block in getattr(response, "content", []) or []:
        text = getattr(block, "text", None)
        if text:
            return text
    return ""


# ─── CORE GENERATION ─────────────────────────────────────────────────────────

async def generate_text(
    prompt: str,
    model: str,
    *,
    temperature: float | None = None,
    system_instruction: Optional[str] = None,
    max_tokens: int | None = None,
) -> str:
    """
    Gọi Claude API và trả về text.
    Nếu không có Anthropic key → tự động fallback sang Gemini tương đương.
    temperature/max_tokens None → đọc từ DB settings (default 0.5 / 4096).
    """
    from services.settings_service import get_float, get_int
    if temperature is None:
        temperature = get_float("claude_temperature", 0.5)
    if max_tokens is None:
        max_tokens = get_int("claude_max_tokens", 4096)
    model = _normalize_model_for_provider(model)
    api_key = _get_effective_key()
    if not api_key:
        gemini_model = _GEMINI_FALLBACK.get(model, "gemini-3.5-flash")
        logger.info("[claude_service] Không có Anthropic key → fallback sang Gemini (%s)", gemini_model)
        from services.gemini_service import generate_text as _gemini_gen
        return await _gemini_gen(prompt, model=gemini_model, temperature=temperature, system_instruction=system_instruction)

    client = _build_client(api_key)
    kwargs: dict = {
        "model": model,
        "max_tokens": max_tokens,
        "messages": [{"role": "user", "content": prompt}],
        "temperature": temperature,
    }
    if system_instruction:
        kwargs["system"] = system_instruction
    try:
        # Bọc SDK đồng bộ bằng to_thread để không chặn event loop uvicorn;
        # timeout=60 để request không treo vĩnh viễn khi proxy opusmax.shop chậm/đứng.
        response = await asyncio.to_thread(client.messages.create, timeout=60, **kwargs)
        return _extract_text(response)
    except anthropic.APIError as _prov_err:
        # MỌI lỗi provider (timeout / connection / 401 / 403 / 429 rate-limit / 5xx overload...)
        # → fallback Gemini. Triết lý docstring: người dùng chỉ cần Gemini key là hệ thống chạy được.
        # Không raise RuntimeError để router không trả 502 — caller nhận text từ Gemini.
        gemini_model = _GEMINI_FALLBACK.get(model, "gemini-3.5-flash")
        logger.warning("[claude_service] Claude/OpusMax lỗi (%s: %s) → fallback sang Gemini (%s)", type(_prov_err).__name__, _prov_err, gemini_model)
        from services.gemini_service import generate_text as _gemini_gen
        return await _gemini_gen(prompt, model=gemini_model, temperature=temperature, system_instruction=system_instruction)


async def generate_text_with_usage(
    prompt: str,
    model: str,
    *,
    temperature: float = 0.5,
    system_instruction: Optional[str] = None,
    max_tokens: int = 4096,
) -> tuple[str, int, int]:
    """
    Giống generate_text nhưng trả về (text, input_tokens, output_tokens).
    Tương thích với interface của gemini_service.generate_text_with_usage.
    Nếu không có Anthropic key → tự động fallback sang Gemini.
    """
    model = _normalize_model_for_provider(model)
    api_key = _get_effective_key()
    if not api_key:
        gemini_model = _GEMINI_FALLBACK.get(model, "gemini-3.5-flash")
        logger.info("[claude_service] Không có Anthropic key → fallback sang Gemini (%s)", gemini_model)
        from services.gemini_service import generate_text_with_usage as _gemini_gen
        return await _gemini_gen(prompt, model=gemini_model, temperature=temperature, system_instruction=system_instruction)

    client = _build_client(api_key)

    kwargs: dict = {
        "model": model,
        "max_tokens": max_tokens,
        "messages": [{"role": "user", "content": prompt}],
        "temperature": temperature,
    }
    if system_instruction:
        kwargs["system"] = system_instruction

    try:
        response = await asyncio.to_thread(client.messages.create, timeout=60, **kwargs)
        text = _extract_text(response)
        in_tok = response.usage.input_tokens
        out_tok = response.usage.output_tokens
        return text, in_tok, out_tok
    except anthropic.APIError as _prov_err:
        gemini_model = _GEMINI_FALLBACK.get(model, "gemini-3.5-flash")
        logger.warning("[claude_service] Claude/OpusMax lỗi (%s: %s) → fallback sang Gemini (%s)", type(_prov_err).__name__, _prov_err, gemini_model)
        from services.gemini_service import generate_text_with_usage as _gemini_gen
        return await _gemini_gen(prompt, model=gemini_model, temperature=temperature, system_instruction=system_instruction)
