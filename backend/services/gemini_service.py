"""
Gemini AI Service — wraps google-genai (new unified SDK) for chat + structured generation.
API key and model are read from the system_settings DB table at runtime,
falling back to .env values when not set in DB.
"""
from google import genai
from google.genai import types
from typing import AsyncGenerator
import logging
from config import settings

logger = logging.getLogger(__name__)

_client: genai.Client | None = None
_client_key: str | None = None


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
    """Cached Gemini client, rebuilt whenever the effective key changes.

    Two things used to go wrong here:
      * With no key configured, `genai.Client(api_key="")` still constructs, and the
        failure only showed up much later as
        `AttributeError: 'BaseApiClient' object has no attribute '_async_httpx_client'`
        - unreadable, and it looked like an app crash instead of a settings problem.
      * The client was cached on `is None` alone, so it kept using whatever key was
        present at first use; it only picked up a new key because the settings route
        remembers to reset the global by hand.
    """
    global _client, _client_key
    key = _get_effective_key()
    if not key:
        raise RuntimeError(
            "No API key was provided - chưa cấu hình Gemini API key. "
            "Vào Cài đặt > AI để nhập key."
        )
    if _client is None or _client_key != key:
        _client = genai.Client(api_key=key)
        _client_key = key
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


# ══════════════════════════════════════════════════════════════════════════════
# PROVIDER-AWARE AGENTIC TOOL LOOP
# Multi-round function-calling cho orchestrator phases. Respect ai_provider:
#   - claude → Anthropic tool-use API (khi đã có Anthropic key)
#   - gemini → Gemini function-calling (default; cũng là fallback của claude)
# `tool` là _gtypes.Tool (FunctionDeclarations) — introspect cho cả 2 provider.
# `tool_executor`: callable(name, args) -> str (caller closure db/universe_id).
# Trả về text commitment cuối; '' nếu lỗi (không raise — caller inject rỗng).
# ══════════════════════════════════════════════════════════════════════════════
def _schema_to_input_schema(schema) -> dict:
    """Best-effort convert _gtypes.Schema → Anthropic input_schema dict."""
    def conv(s):
        if s is None:
            return {"type": "object"}
        t = getattr(s, "type", None)
        t = t.value if hasattr(t, "value") else t
        t = str(t).lower() if t else "object"
        out = {"type": t}
        if getattr(s, "description", None):
            out["description"] = s.description
        props = getattr(s, "properties", None)
        if props:
            out["properties"] = {k: conv(v) for k, v in props.items()}
        if getattr(s, "required", None):
            out["required"] = list(s.required)
        items = getattr(s, "items", None)
        if items and t == "array":
            out["items"] = conv(items)
        if getattr(s, "enum", None):
            out["enum"] = list(s.enum)
        return out
    base = conv(schema)
    if base.get("type") != "object":
        base = {"type": "object"}
    base.setdefault("properties", {})
    return base


def _gemini_tool_to_anthropic(tool) -> list[dict]:
    """Convert _gtypes.Tool (FunctionDeclarations) → Anthropic tools list."""
    out = []
    for fd in (getattr(tool, "function_declarations", None) or []):
        out.append({
            "name": fd.name,
            "description": getattr(fd, "description", "") or "",
            "input_schema": _schema_to_input_schema(getattr(fd, "parameters", None)),
        })
    return out


async def _gemini_tool_loop(*, system_prompt, user_prompt, tool, tool_executor,
                            temperature, max_output_tokens, max_rounds) -> str:
    import asyncio
    client = _get_client()
    model = _get_effective_model()
    contents = [types.Content(role="user", parts=[types.Part(text=user_prompt)])]
    cfg_kwargs: dict = {
        "temperature": temperature,
        "system_instruction": system_prompt,
        "tools": [tool],
        "tool_config": types.ToolConfig(
            function_calling_config=types.FunctionCallingConfig(mode="AUTO")
        ),
    }
    if max_output_tokens:
        cfg_kwargs["max_output_tokens"] = max_output_tokens
    config = types.GenerateContentConfig(**cfg_kwargs)
    loop = asyncio.get_event_loop()
    for _round in range(max_rounds):
        try:
            response = await loop.run_in_executor(
                None,
                lambda: client.models.generate_content(model=model, contents=contents, config=config),
            )
        except Exception:
            return ""
        candidate = response.candidates[0] if response.candidates else None
        if not candidate or not getattr(candidate, "content", None):
            break
        model_parts = list(candidate.content.parts)
        if not any(getattr(p, "function_call", None) for p in model_parts):
            return "".join(p.text for p in model_parts if getattr(p, "text", None)).strip()
        contents.append(types.Content(role="model", parts=model_parts))
        fn_response_parts = []
        for part in model_parts:
            fc = getattr(part, "function_call", None)
            if not fc:
                continue
            try:
                result = tool_executor(fc.name, dict(fc.args))
            except Exception as exc:
                result = f'{{"error": "{exc}"}}'
            fn_response_parts.append(types.Part(
                function_response=types.FunctionResponse(name=fc.name, response={"result": result})
            ))
        contents.append(types.Content(role="user", parts=fn_response_parts))
    return ""


async def _claude_tool_loop(*, system_prompt, user_prompt, tool, tool_executor,
                            temperature, max_output_tokens, max_rounds) -> str:
    import asyncio
    from services.claude_service import _build_client, _get_effective_key
    from services.settings_service import get_int
    client = _build_client(_get_effective_key())
    model = _get_active_model() or "claude-sonnet-4-6"
    max_tokens = max_output_tokens or get_int("claude_max_tokens", 4096)
    tools = _gemini_tool_to_anthropic(tool)
    messages: list = [{"role": "user", "content": user_prompt}]
    for _round in range(max_rounds):
        response = await asyncio.to_thread(
            client.messages.create,
            model=model, max_tokens=max_tokens, system=system_prompt,
            tools=tools, temperature=temperature, messages=messages,
        )
        assistant_content = response.content
        messages.append({"role": "assistant", "content": assistant_content})
        tool_uses = [b for b in assistant_content if getattr(b, "type", None) == "tool_use"]
        if not tool_uses:
            return "".join(getattr(b, "text", "") for b in assistant_content
                           if getattr(b, "type", None) == "text").strip()
        tool_results = []
        for tu in tool_uses:
            try:
                result = tool_executor(tu.name, dict(tu.input))
            except Exception as exc:
                result = f'{{"error": "{exc}"}}'
            tool_results.append({"type": "tool_result", "tool_use_id": tu.id, "content": str(result)})
        messages.append({"role": "user", "content": tool_results})
    return ""


async def run_tool_loop(
    *,
    system_prompt: str,
    user_prompt: str,
    tool,
    tool_executor,
    temperature: float = 0.3,
    max_output_tokens: int | None = None,
    max_rounds: int = 3,
) -> str:
    """Agentic multi-round function-calling loop. Respects ai_provider setting.

    Claude path chỉ chạy khi đã có Anthropic key; mọi lỗi → fallback Gemini path
    (giữ behaviour cũ, không bao giờ làm hỏng pipeline).
    """
    if _get_active_provider() == "claude":
        try:
            from services.claude_service import is_configured
            if is_configured():
                return await _claude_tool_loop(
                    system_prompt=system_prompt, user_prompt=user_prompt, tool=tool,
                    tool_executor=tool_executor, temperature=temperature,
                    max_output_tokens=max_output_tokens, max_rounds=max_rounds,
                )
        except Exception as exc:
            logger.warning("[run_tool_loop] Claude tool-loop lỗi (%s: %s) → fallback Gemini",
                           type(exc).__name__, exc)
    return await _gemini_tool_loop(
        system_prompt=system_prompt, user_prompt=user_prompt, tool=tool,
        tool_executor=tool_executor, temperature=temperature,
        max_output_tokens=max_output_tokens, max_rounds=max_rounds,
    )


# ══════════════════════════════════════════════════════════════════════════════
# PROVIDER-AWARE STREAMING TOOL LOOP (cho agent chatbot)
# Khác run_tool_loop: (1) nhận history đa lượt thay vì 1 user_prompt,
# (2) tool_executor có thể async, (3) STREAM text cuối về caller (yield chunk).
# Dùng cho chat_with_agent. Claude path → messages.stream (token-by-token);
# Gemini path → client.aio.models.generate_content_stream. Cùng fallback safety.
# ══════════════════════════════════════════════════════════════════════════════
async def _maybe_await(value):
    import inspect
    if inspect.isawaitable(value):
        return await value
    return value


async def _gemini_tool_loop_stream(*, system_prompt, history, user_message, tool,
                                   tool_executor, temperature, max_rounds):
    client = _get_client()
    model = _get_effective_model()
    contents = []
    for msg in history[-10:]:
        role = "user" if msg.get("role") == "user" else "model"
        contents.append(types.Content(role=role, parts=[types.Part(text=msg.get("content", ""))]))
    contents.append(types.Content(role="user", parts=[types.Part(text=user_message)]))
    config_with_tools = types.GenerateContentConfig(
        temperature=temperature,
        system_instruction=system_prompt,
        tools=[tool],
        tool_config=types.ToolConfig(
            function_calling_config=types.FunctionCallingConfig(mode="AUTO")
        ),
    )
    for _round in range(max_rounds):
        try:
            response = await client.aio.models.generate_content(
                model=model, contents=contents, config=config_with_tools,
            )
        except Exception:
            break
        candidate = response.candidates[0] if response.candidates else None
        if not candidate or not getattr(candidate, "content", None):
            break
        model_parts = list(candidate.content.parts)
        if not any(getattr(p, "function_call", None) for p in model_parts):
            break  # không còn tool call → stream final answer
        contents.append(types.Content(role="model", parts=model_parts))
        fn_response_parts = []
        for part in model_parts:
            fc = getattr(part, "function_call", None)
            if not fc:
                continue
            try:
                result = await _maybe_await(tool_executor(fc.name, dict(fc.args)))
            except Exception as exc:
                result = f'{{"error": "{exc}"}}'
            fn_response_parts.append(types.Part(
                function_response=types.FunctionResponse(name=fc.name, response={"result": result})
            ))
        contents.append(types.Content(role="user", parts=fn_response_parts))
    # Stream final text answer
    config_final = types.GenerateContentConfig(
        temperature=temperature, system_instruction=system_prompt,
    )
    try:
        stream = await client.aio.models.generate_content_stream(
            model=model, contents=contents, config=config_final,
        )
        async for chunk in stream:
            if getattr(chunk, "text", None):
                yield chunk.text
    except Exception as exc:
        logger.warning("[tool_loop_stream] Gemini stream lỗi (%s: %s)", type(exc).__name__, exc)


async def _claude_tool_loop_stream(*, system_prompt, history, user_message, tool,
                                   tool_executor, temperature, max_rounds):
    from services.claude_service import _build_async_client, _get_effective_key, _normalize_model_for_provider
    from services.settings_service import get_int
    client = _build_async_client(_get_effective_key())
    model = _normalize_model_for_provider(_get_active_model() or "claude-sonnet-4-6")
    max_tokens = get_int("claude_max_tokens", 4096)
    tools = _gemini_tool_to_anthropic(tool)
    messages: list = []
    for msg in history[-10:]:
        messages.append({
            "role": "user" if msg.get("role") == "user" else "assistant",
            "content": msg.get("content", ""),
        })
    messages.append({"role": "user", "content": user_message})
    for _round in range(max_rounds):
        try:
            async with client.messages.stream(
                model=model, max_tokens=max_tokens, system=system_prompt,
                tools=tools, temperature=temperature, messages=messages,
            ) as s:
                async for text in s.text_stream:
                    if text:
                        yield text
                final_msg = await s.get_final_message()
        except Exception as exc:
            logger.warning("[tool_loop_stream] Claude stream round lỗi (%s: %s)", type(exc).__name__, exc)
            return
        messages.append({"role": "assistant", "content": final_msg.content})
        tool_uses = [b for b in final_msg.content if getattr(b, "type", None) == "tool_use"]
        if not tool_uses:
            return  # final answer đã stream xong
        tool_results = []
        for tu in tool_uses:
            try:
                result = await _maybe_await(tool_executor(tu.name, dict(tu.input)))
            except Exception as exc:
                result = f'{{"error": "{exc}"}}'
            tool_results.append({"type": "tool_result", "tool_use_id": tu.id, "content": str(result)})
        messages.append({"role": "user", "content": tool_results})


async def run_tool_loop_stream(
    *,
    system_prompt: str,
    history: list[dict],
    user_message: str,
    tool,
    tool_executor,
    temperature: float = 0.8,
    max_rounds: int = 5,
):
    """Streaming agentic tool-loop cho chatbot. Respects ai_provider.

    Claude path chỉ chạy khi đã có Anthropic key; mọi lỗi → fallback Gemini.
    `tool_executor` có thể sync hoặc async (bọc qua _maybe_await).
    """
    if _get_active_provider() == "claude":
        try:
            from services.claude_service import is_configured
            if is_configured():
                async for chunk in _claude_tool_loop_stream(
                    system_prompt=system_prompt, history=history, user_message=user_message,
                    tool=tool, tool_executor=tool_executor,
                    temperature=temperature, max_rounds=max_rounds,
                ):
                    yield chunk
                return
        except Exception as exc:
            logger.warning("[run_tool_loop_stream] Claude streaming lỗi (%s: %s) → fallback Gemini",
                           type(exc).__name__, exc)
    async for chunk in _gemini_tool_loop_stream(
        system_prompt=system_prompt, history=history, user_message=user_message,
        tool=tool, tool_executor=tool_executor,
        temperature=temperature, max_rounds=max_rounds,
    ):
        yield chunk
