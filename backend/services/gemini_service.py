"""
Gemini AI Service — wraps google-genai (new unified SDK) for chat + structured generation.
API key and model are read from the system_settings DB table at runtime,
falling back to .env values when not set in DB.
"""
from google import genai
from google.genai import types
from typing import AsyncGenerator
from config import settings

_client: genai.Client | None = None


def _get_effective_key() -> str:
    """Read Gemini API key from DB first, fall back to .env."""
    try:
        from database import SessionLocal
        from models.setting import SystemSetting
        db = SessionLocal()
        try:
            row = db.query(SystemSetting).filter(SystemSetting.key == "gemini_api_key").first()
            if row and row.value:
                return row.value
        finally:
            db.close()
    except Exception:
        pass
    return settings.GEMINI_API_KEY


# Fallback chain when primary model is overloaded
# gemini-3.5-flash = dòng mới nhất (ra 5/2026); 2.5-* vẫn dùng được đến ~10/2026
_FALLBACK_MODELS = ["gemini-3.5-flash", "gemini-2.5-flash", "gemini-2.5-flash-lite"]


def _get_effective_model() -> str:
    """Read Gemini model from DB first, fall back to .env."""
    try:
        from database import SessionLocal
        from models.setting import SystemSetting
        db = SessionLocal()
        try:
            row = db.query(SystemSetting).filter(SystemSetting.key == "gemini_model").first()
            if row and row.value:
                return row.value
        finally:
            db.close()
    except Exception:
        pass
    return settings.GEMINI_MODEL


def _get_default_temperature() -> float:
    """Default generation temperature from DB (default 0.8)."""
    from services.settings_service import get_float
    return get_float("gemini_temperature", 0.8)


def _get_thinking_budget() -> int:
    """Thinking budget cho dòng 2.5/3.x từ DB (default 2048)."""
    from services.settings_service import get_int
    return get_int("gemini_thinking_budget", 2048)


def _get_active_provider() -> str:
    """Provider AI mặc định từ DB ('gemini' | 'claude'). generate_text dispatch theo đây."""
    try:
        from services.settings_service import get_str
        p = (get_str("ai_provider", "gemini") or "gemini").strip().lower()
        return p if p in {"gemini", "claude"} else "gemini"
    except Exception:
        return "gemini"


def _get_active_model() -> str:
    """Model override toàn cục từ DB ('' = dùng default của từng provider)."""
    try:
        from services.settings_service import get_str
        return (get_str("ai_model", "") or "").strip()
    except Exception:
        return ""


def _is_overload_error(e: Exception) -> bool:
    msg = str(e)
    return "503" in msg or "UNAVAILABLE" in msg or "429" in msg or "RESOURCE_EXHAUSTED" in msg or "overloaded" in msg.lower()


def _make_config(model: str, temperature: float, system_instruction: str | None = None) -> types.GenerateContentConfig:
    """Build GenerateContentConfig, adding thinking_budget for 2.5-series thinking models."""
    kwargs: dict = {"temperature": temperature}
    if system_instruction:
        kwargs["system_instruction"] = system_instruction
    # Thinking models (dòng 2.5-* và 3.x) cần thinking_budget > 0
    if "2.5" in model or model.startswith("gemini-3"):
        try:
            kwargs["thinking_config"] = types.ThinkingConfig(thinking_budget=_get_thinking_budget())
        except AttributeError:
            pass  # older SDK version without ThinkingConfig
    return types.GenerateContentConfig(**kwargs)


def _get_client() -> genai.Client:
    global _client
    if _client is None:
        _client = genai.Client(api_key=_get_effective_key())
    return _client


def get_gemini_client() -> genai.Client:
    """Public accessor used by services that need direct SDK access (e.g. tool-calling loop)."""
    return _get_client()


def get_effective_model() -> str:
    """Public accessor for the active Gemini model name."""
    return _get_effective_model()


def _extract_text(response) -> str:
    """Extract text from Gemini response, handling thinking models where .text may be None."""
    if response.text:
        return response.text
    # For thinking models (2.5-pro), iterate parts and skip thought parts
    try:
        for candidate in response.candidates:
            parts = [p.text for p in candidate.content.parts if p.text and not getattr(p, 'thought', False)]
            if parts:
                return "".join(parts)
    except Exception:
        pass
    return ""


async def generate_text(prompt: str, temperature: float | None = None, system_instruction: str | None = None, model: str | None = None) -> str:
    """Single-turn text generation. Tries primary model with 2 retries, then falls back to flash models.

    model: optionally pin a specific Gemini model (e.g. 'gemini-3.5-flash').
           Still falls back down _FALLBACK_MODELS on overload.
    temperature: None → đọc gemini_temperature từ DB (default 0.8).
    """
    # ── Provider dispatch: admin bật Claude trong Settings → delegate sang claude_service
    # (claude_service tự fallback Gemini khi thiếu Anthropic key). model None mới dispatch,
    # nếu caller pin model cụ thể thì giữ đường Gemini.
    if model is None and _get_active_provider() == "claude":
        from services.claude_service import generate_text as _claude_gen
        return await _claude_gen(
            prompt,
            model=_get_active_model() or "claude-sonnet-4-6",
            temperature=temperature,
            system_instruction=system_instruction,
        )
    import asyncio
    from google.genai import errors as _errs

    client = _get_client()
    primary_model = model or _get_effective_model()
    if temperature is None:
        temperature = _get_default_temperature()

    # Build model list: primary + fallbacks (skip duplicates)
    model_list = [primary_model] + [m for m in _FALLBACK_MODELS if m != primary_model]

    last_exc = None
    for model in model_list:
        config = _make_config(model, temperature, system_instruction=system_instruction)
        for attempt in range(2):  # 2 tries per model: 0s, 5s
            if attempt > 0:
                await asyncio.sleep(5)
            try:
                response = await client.aio.models.generate_content(
                    model=model,
                    contents=prompt,
                    config=config,
                )
                return _extract_text(response)
            except (_errs.ServerError, _errs.ClientError) as e:
                if _is_overload_error(e):
                    last_exc = e
                    continue  # retry same model
                raise
            except Exception:
                raise
        # Both attempts for this model failed with overload → try next model

    raise last_exc


async def generate_text_with_usage(
    prompt: str,
    temperature: float = 0.8,
    system_instruction: str | None = None,
    model: str | None = None,
) -> tuple[str, int, int]:
    """
    Like generate_text() but also returns actual token counts from Gemini usage_metadata.
    Returns: (text, input_tokens, output_tokens)
    Falls back to (text, 0, 0) if usage_metadata is not available.

    model: optionally pin a specific Gemini model (e.g. 'gemini-3.5-flash').
    """
    if model is None and _get_active_provider() == "claude":
        from services.claude_service import generate_text_with_usage as _claude_gen_u
        return await _claude_gen_u(
            prompt,
            model=_get_active_model() or "claude-sonnet-4-6",
            temperature=temperature,
            system_instruction=system_instruction,
        )
    import asyncio
    from google.genai import errors as _errs

    client = _get_client()
    primary_model = model or _get_effective_model()
    model_list = [primary_model] + [m for m in _FALLBACK_MODELS if m != primary_model]

    last_exc = None
    for model in model_list:
        config = _make_config(model, temperature, system_instruction=system_instruction)
        for attempt in range(2):
            if attempt > 0:
                await asyncio.sleep(5)
            try:
                response = await client.aio.models.generate_content(
                    model=model,
                    contents=prompt,
                    config=config,
                )
                text = _extract_text(response)
                # Extract token counts from usage_metadata (Gemini returns these for free)
                input_tokens = 0
                output_tokens = 0
                try:
                    meta = response.usage_metadata
                    input_tokens = getattr(meta, "prompt_token_count", 0) or 0
                    output_tokens = getattr(meta, "candidates_token_count", 0) or 0
                except Exception:
                    pass
                return text, input_tokens, output_tokens
            except (_errs.ServerError, _errs.ClientError) as e:
                if _is_overload_error(e):
                    last_exc = e
                    continue
                raise
            except Exception:
                raise

    raise last_exc


async def stream_text(prompt: str, temperature: float = 0.8) -> AsyncGenerator[str, None]:
    """Streaming text generation for real-time chat UI (async, non-blocking)."""
    client = _get_client()
    model = _get_effective_model()
    config = _make_config(model, temperature)
    async for chunk in await client.aio.models.generate_content_stream(
        model=model,
        contents=prompt,
        config=config,
    ):
        if chunk.text:
            yield chunk.text


async def chat_completion(
    history: list[dict],
    system_prompt: str,
    temperature: float = 0.7,
) -> str:
    """
    Multi-turn chat.
    history format: [{"role": "user"|"assistant", "content": "text"}]
    """
    import asyncio
    from google.genai import errors as _errs

    client = _get_client()
    contents = []
    for msg in history:
        role = "user" if msg["role"] == "user" else "model"
        contents.append(types.Content(role=role, parts=[types.Part(text=msg["content"])]))
    primary_model = _get_effective_model()
    model_list = [primary_model] + [m for m in _FALLBACK_MODELS if m != primary_model]

    last_exc = None
    for model in model_list:
        config = _make_config(model, temperature, system_instruction=system_prompt)
        for attempt in range(2):
            if attempt > 0:
                await asyncio.sleep(5)
            try:
                response = await client.aio.models.generate_content(
                    model=model,
                    contents=contents,
                    config=config,
                )
                return _extract_text(response)
            except (_errs.ServerError, _errs.ClientError) as e:
                if _is_overload_error(e):
                    last_exc = e
                    continue
                raise
            except Exception:
                raise

    raise last_exc
