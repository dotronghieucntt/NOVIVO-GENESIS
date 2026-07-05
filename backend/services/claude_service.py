"""
Claude (Anthropic) AI Service — dùng cho 3-tầng AI Review theo spec.

API key đọc từ SystemSetting DB trước, fallback về .env.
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


def _build_client(api_key: str) -> anthropic.Anthropic:
    provider = _get_effective_provider()
    base_url = _get_effective_base_url()
    # max_retries=1: proxy opusmax.shop hay rate-limit/timeout → fail fast rồi fallback Gemini,
    # thay vì retry 2 lần mặc định khiến user chờ 60s+.
    if provider == "proxy" and base_url:
        return anthropic.Anthropic(api_key=api_key, base_url=base_url, max_retries=1)
    return anthropic.Anthropic(api_key=api_key, max_retries=1)


def _normalize_model_for_provider(model: str) -> str:
    """Ensure proxy mode never calls a direct-only/non-OpusMax model saved in DB."""
    if _get_effective_provider() == "proxy" and model not in OPUSMAX_SUPPORTED_MODELS:
        logger.warning("[claude_service] Model %s không có trong OpusMax, fallback về claude-sonnet-4-6", model)
        return "claude-sonnet-4-6"
    return model


def is_configured() -> bool:
    """Kiểm tra Anthropic/OpusMax API key đã được cấu hình chưa."""
    return bool(_get_effective_key())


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
        return response.content[0].text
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
        text = response.content[0].text
        in_tok = response.usage.input_tokens
        out_tok = response.usage.output_tokens
        return text, in_tok, out_tok
    except anthropic.APIError as _prov_err:
        gemini_model = _GEMINI_FALLBACK.get(model, "gemini-3.5-flash")
        logger.warning("[claude_service] Claude/OpusMax lỗi (%s: %s) → fallback sang Gemini (%s)", type(_prov_err).__name__, _prov_err, gemini_model)
        from services.gemini_service import generate_text_with_usage as _gemini_gen
        return await _gemini_gen(prompt, model=gemini_model, temperature=temperature, system_instruction=system_instruction)
