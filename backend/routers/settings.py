"""
Settings Router — manage runtime API keys and model configuration.
Stored in system_settings table so no server restart needed.
"""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel
from database import get_db
from models.setting import SystemSetting
from models.user import User, UserRole
from core.deps import get_current_user, require_admin

router = APIRouter(prefix="/api/settings", tags=["settings"])

# Keys that are readable by all logged-in users (non-secret)
_PUBLIC_KEYS = {"gemini_model", "ai_provider", "ai_model", "tavily_enabled", "review_worker_model", "review_aggregator_model", "review_judge_model", "review_cycle_hours", "review_enabled", "dept_enabled", "dept_model", "dept_director_model", "dept_manager_model", "dept_writer_model", "dept_researcher_model", "dept_trend_spotter_model", "dept_qc_model", "anthropic_provider", "anthropic_base_url", "genz_mode", "gemini_temperature", "gemini_thinking_budget", "claude_temperature", "claude_max_tokens", "max_duplication_rate", "default_topics_per_day", "history_days", "ext_library_crawl_hours", "checkin_overdue_days", "review_startup_delay_sec", "trend_startup_delay_sec", "ext_library_startup_delay_sec", "link_tracking_enabled", "link_tracking_cycle_hours", "link_tracker_startup_delay_sec"}
# Keys that require admin to write
_ADMIN_WRITE_KEYS = {"gemini_api_key", "tavily_api_key", "telegram_bot_token", "anthropic_api_key"}

_ALL_DEFAULTS = {
    # AI Core — Gemini
    "gemini_api_key": "",
    "gemini_model": "gemini-3.5-flash",
    # AI Core — Provider mặc định toàn cục (gemini | claude); model rỗng = default từng provider
    "ai_provider": "gemini",
    "ai_model": "",
    # AI Core — Anthropic/Claude (direct | proxy OpusMax | genz gwai.cloud)
    "anthropic_api_key": "",  # load từ .env qua config.py — KHÔNG hardcode key thật
    "anthropic_provider": "proxy",
    "anthropic_base_url": "https://opusmax.shop",
    # Genz-specific: mode default|max (max = extended thinking + 1M context, theo docx Genz)
    "genz_mode": "default",
    # Web Search
    "tavily_api_key": "",
    # Telegram Notifications
    "telegram_bot_token": "",
    "telegram_chat_id": "",
    # AI Code Review (3-tier) — Claude 4 defaults per spec
    "review_worker_model": "claude-haiku-4-5",
    "review_aggregator_model": "claude-sonnet-4-6",
    "review_judge_model": "claude-opus-4-8",
    "review_cycle_hours": "6",
    "review_enabled": "true",
    # AI Department
    "dept_enabled": "true",
    "dept_trend_check_hours": "6",
    "dept_model": "claude-sonnet-4-6",  # legacy — fallback chung khi thiếu key theo vai
    # AI Department — model rieng cho tung vai (smart default)
    "dept_director_model": "claude-sonnet-4-6",      # Creative Director — quyet dinh chien luoc
    "dept_manager_model": "claude-sonnet-4-6",       # Content Manager — workhorse tong hop
    "dept_writer_model": "claude-sonnet-4-6",        # Senior Writer / Script Concepter — sang tao
    "dept_researcher_model": "gemini-3.5-flash",     # Research Analyst — chay song song, nhieu call
    "dept_trend_spotter_model": "gemini-3.5-flash",  # Trend Spotter — re & nhanh, chay nen
    "dept_qc_model": "claude-sonnet-4-6",            # QC Agent — kiem tra chat, can suy luan
    # AI & Sinh nội dung — generation params
    "gemini_temperature": "0.8",
    "gemini_thinking_budget": "2048",
    "claude_temperature": "0.5",
    "claude_max_tokens": "4096",
    "max_duplication_rate": "0.15",
    "default_topics_per_day": "3",
    "history_days": "30",
    # Tự động hoá & Lịch — scheduler intervals
    "ext_library_crawl_hours": "6",
    "checkin_overdue_days": "14",
    "review_startup_delay_sec": "60",
    "trend_startup_delay_sec": "120",
    "ext_library_startup_delay_sec": "180",
    # Link Tracker (Analytics auto-track video link)
    "link_tracking_enabled": "true",
    "link_tracking_cycle_hours": "24",
    "link_tracker_startup_delay_sec": "240",
}


def get_setting(db: Session, key: str) -> str | None:
    row = db.query(SystemSetting).filter(SystemSetting.key == key).first()
    if row and row.value:
        return row.value
    return None


def set_setting(db: Session, key: str, value: str):
    row = db.query(SystemSetting).filter(SystemSetting.key == key).first()
    if row:
        row.value = value
    else:
        row = SystemSetting(key=key, value=value)
        db.add(row)
    db.commit()


# ── GET all settings (admin: full values; staff: masked keys) ─────────────────

@router.get("")
def list_settings(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    rows = {r.key: r.value for r in db.query(SystemSetting).all()}
    is_admin = current_user.role == UserRole.admin or (current_user.company_tier or 4) <= 2
    result = {}
    _SECRET_KEYS = {"gemini_api_key", "tavily_api_key", "telegram_bot_token", "anthropic_api_key"}
    for key, default in _ALL_DEFAULTS.items():
        raw = rows.get(key, default) or ""
        if key in _SECRET_KEYS and raw and not is_admin:
            # Mask for non-admin: show last 4 chars
            result[key] = "•" * max(0, len(raw) - 4) + raw[-4:]
        else:
            result[key] = raw
    # Status flags
    result["gemini_key_set"]    = bool(rows.get("gemini_api_key") or _ALL_DEFAULTS.get("gemini_api_key") or "")
    result["anthropic_key_set"]  = bool(rows.get("anthropic_api_key") or _ALL_DEFAULTS.get("anthropic_api_key") or "")
    result["tavily_key_set"]     = bool(rows.get("tavily_api_key") or "")
    result["telegram_configured"] = bool(
        (rows.get("telegram_bot_token") or "") and (rows.get("telegram_chat_id") or "")
    )
    return result


# ── PATCH settings ────────────────────────────────────────────────────────────

class SettingsUpdate(BaseModel):
    # AI Core — Gemini
    gemini_api_key: str | None = None
    gemini_model: str | None = None
    # AI Core — Provider mặc định toàn cục
    ai_provider: str | None = None
    ai_model: str | None = None
    # AI Core — Anthropic/Claude (direct or proxy)
    anthropic_api_key: str | None = None
    anthropic_provider: str | None = None
    anthropic_base_url: str | None = None
    genz_mode: str | None = None
    # Web Search
    tavily_api_key: str | None = None
    # Telegram
    telegram_bot_token: str | None = None
    telegram_chat_id: str | None = None
    # AI Code Review
    review_worker_model: str | None = None
    review_aggregator_model: str | None = None
    review_judge_model: str | None = None
    review_cycle_hours: str | None = None
    review_enabled: str | None = None
    # AI Department
    dept_enabled: str | None = None
    dept_trend_check_hours: str | None = None
    dept_model: str | None = None
    dept_director_model: str | None = None
    dept_manager_model: str | None = None
    dept_writer_model: str | None = None
    dept_researcher_model: str | None = None
    dept_trend_spotter_model: str | None = None
    dept_qc_model: str | None = None
    # AI & Sinh nội dung
    gemini_temperature: str | None = None
    gemini_thinking_budget: str | None = None
    claude_temperature: str | None = None
    claude_max_tokens: str | None = None
    max_duplication_rate: str | None = None
    default_topics_per_day: str | None = None
    history_days: str | None = None
    # Tự động hoá & Lịch
    ext_library_crawl_hours: str | None = None
    checkin_overdue_days: str | None = None
    review_startup_delay_sec: str | None = None
    trend_startup_delay_sec: str | None = None
    ext_library_startup_delay_sec: str | None = None
    # Link Tracker
    link_tracking_enabled: str | None = None
    link_tracking_cycle_hours: str | None = None
    link_tracker_startup_delay_sec: str | None = None


@router.patch("")
def update_settings(
    data: SettingsUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    updated = {}
    payload = data.model_dump(exclude_none=True)

    if "gemini_api_key" in payload:
        set_setting(db, "gemini_api_key", payload["gemini_api_key"].strip())
        # Invalidate cached client so new key is used immediately
        try:
            import services.gemini_service as gs
            gs._client = None
        except Exception:
            pass
        # Reset ChromaDB embedding function so it re-reads the new key
        try:
            import services.chroma_ef as cef
            cef.reset_embedding_function()
        except Exception:
            pass
        updated["gemini_api_key"] = "updated"

    if "gemini_model" in payload:
        set_setting(db, "gemini_model", payload["gemini_model"].strip())
        updated["gemini_model"] = payload["gemini_model"].strip()

    if "ai_provider" in payload:
        provider = payload["ai_provider"].strip().lower()
        if provider not in {"gemini", "claude"}:
            raise HTTPException(400, "ai_provider phải là gemini hoặc claude")
        set_setting(db, "ai_provider", provider)
        updated["ai_provider"] = provider

    if "ai_model" in payload:
        set_setting(db, "ai_model", payload["ai_model"].strip())
        updated["ai_model"] = payload["ai_model"].strip()

    if "tavily_api_key" in payload:
        set_setting(db, "tavily_api_key", payload["tavily_api_key"].strip())
        updated["tavily_api_key"] = "updated"

    if "anthropic_api_key" in payload:
        set_setting(db, "anthropic_api_key", payload["anthropic_api_key"].strip())
        updated["anthropic_api_key"] = "updated"

    if "anthropic_provider" in payload:
        provider = payload["anthropic_provider"].strip().lower()
        if provider not in {"direct", "proxy", "genz"}:
            raise HTTPException(400, "anthropic_provider phải là direct, proxy hoặc genz")
        set_setting(db, "anthropic_provider", provider)
        updated["anthropic_provider"] = provider

    if "anthropic_base_url" in payload:
        base_url = payload["anthropic_base_url"].strip().rstrip("/")
        set_setting(db, "anthropic_base_url", base_url)
        updated["anthropic_base_url"] = base_url

    if "genz_mode" in payload:
        mode = payload["genz_mode"].strip().lower()
        if mode not in {"default", "max"}:
            raise HTTPException(400, "genz_mode phải là default hoặc max")
        set_setting(db, "genz_mode", mode)
        updated["genz_mode"] = mode

    if "telegram_bot_token" in payload:
        set_setting(db, "telegram_bot_token", payload["telegram_bot_token"].strip())
        updated["telegram_bot_token"] = "updated"

    if "telegram_chat_id" in payload:
        set_setting(db, "telegram_chat_id", payload["telegram_chat_id"].strip())
        updated["telegram_chat_id"] = payload["telegram_chat_id"].strip()

    for _field in ("review_worker_model", "review_aggregator_model", "review_judge_model",
                   "review_cycle_hours", "review_enabled",
                   "dept_enabled", "dept_trend_check_hours", "dept_model",
                   "dept_director_model", "dept_manager_model", "dept_writer_model",
                   "dept_researcher_model", "dept_trend_spotter_model", "dept_qc_model",
                   "gemini_temperature", "gemini_thinking_budget",
                   "claude_temperature", "claude_max_tokens",
                   "max_duplication_rate", "default_topics_per_day", "history_days",
                   "ext_library_crawl_hours", "checkin_overdue_days",
                   "review_startup_delay_sec", "trend_startup_delay_sec", "ext_library_startup_delay_sec",
                   "link_tracking_enabled", "link_tracking_cycle_hours", "link_tracker_startup_delay_sec"):
        if _field in payload:
            set_setting(db, _field, str(payload[_field]).strip())
            updated[_field] = payload[_field]

    return {"updated": updated}


# ── TEST Gemini key ────────────────────────────────────────────────────────────

class TestGeminiRequest(BaseModel):
    key: str | None = None   # optional: test with this key instead of DB value
    model: str | None = None


@router.post("/test-gemini")
async def test_gemini(
    body: TestGeminiRequest = TestGeminiRequest(),
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    from google import genai
    from google.genai import types

    # Use key from request body first, then DB, then .env
    key = (body.key or "").strip()
    if "•" in key:  # masked value sent by frontend — not the real key
        key = ""
    if not key:
        key = get_setting(db, "gemini_api_key") or ""
    if not key:
        from config import settings as cfg
        key = cfg.GEMINI_API_KEY
    if not key:
        raise HTTPException(status_code=400, detail="Chưa cấu hình Gemini API Key")

    model = body.model or get_setting(db, "gemini_model") or "gemini-3.5-flash"
    try:
        import urllib.request as _req
        import json as _json

        # Validate key bằng models.list — không tốn token, không bị 503 overload
        _url = f"https://generativelanguage.googleapis.com/v1beta/models?key={key}&pageSize=1"
        _r = _req.urlopen(_req.Request(_url, headers={"User-Agent": "NOVIVO GENESIS/1.0"}), timeout=10)
        _data = _json.loads(_r.read())
        if "models" not in _data:
            raise ValueError("Response không hợp lệ từ Gemini API")
        return {"ok": True, "response": "Key hợp lệ", "model": model}
    except Exception as e:
        import logging
        logging.getLogger("settings").error("test-gemini error: %s", e)
        msg = str(e)
        status = 400
        if "429" in msg or "RESOURCE_EXHAUSTED" in msg:
            status = 429
            detail = "Gemini API đã hết quota / vượt spending cap."
        elif "503" in msg or "UNAVAILABLE" in msg:
            status = 503
            detail = "Gemini API đang quá tải — thử lại sau vài phút."
        elif "400" in msg or "API_KEY" in msg or "invalid" in msg.lower():
            detail = "API Key không hợp lệ."
        elif "401" in msg:
            detail = "API Key không có quyền truy cập."
        else:
            detail = f"Không kết nối được Gemini: {msg[:120]}"
        raise HTTPException(status_code=status, detail=detail)


class TestTelegramRequest(BaseModel):
    token: str | None = None
    chat_id: str | None = None


@router.post("/test-telegram")
async def test_telegram(
    body: TestTelegramRequest = TestTelegramRequest(),
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    import httpx

    token = (body.token or "").strip()
    if "\u2022" in token:
        token = ""
    if not token:
        token = get_setting(db, "telegram_bot_token") or ""
    if not token:
        from config import settings as cfg
        token = getattr(cfg, "TELEGRAM_BOT_TOKEN", "")
    if not token:
        raise HTTPException(status_code=400, detail="Chưa cấu hình Telegram Bot Token")

    chat_id = (body.chat_id or "").strip() or get_setting(db, "telegram_chat_id") or ""
    from config import settings as cfg
    if not chat_id:
        chat_id = getattr(cfg, "TELEGRAM_CHAT_ID", "")
    if not chat_id:
        raise HTTPException(status_code=400, detail="Chưa cấu hình Telegram Chat ID")

    try:
        async with httpx.AsyncClient(timeout=10) as client:
            resp = await client.post(
                f"https://api.telegram.org/bot{token}/sendMessage",
                json={"chat_id": chat_id, "text": "\u2705 NOVIVO GENESIS — Telegram notification đã hoạt động!", "parse_mode": "HTML"},
            )
        data = resp.json()
        if resp.status_code == 200 and data.get("ok"):
            return {"ok": True, "message": "Đã gửi tin nhắn thử nghiệm thành công!"}
        detail = data.get("description", f"HTTP {resp.status_code}")
        raise HTTPException(status_code=400, detail=f"Telegram lỗi: {detail}")
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Lỗi kết nối Telegram: {e}")


class TestTavilyRequest(BaseModel):
    key: str | None = None


@router.post("/test-tavily")
async def test_tavily(
    body: TestTavilyRequest = TestTavilyRequest(),
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    import httpx

    key = (body.key or "").strip()
    if "•" in key:
        key = ""
    if not key:
        key = get_setting(db, "tavily_api_key") or ""
    if not key:
        from config import settings as cfg
        key = getattr(cfg, "TAVILY_API_KEY", "")
    if not key:
        raise HTTPException(status_code=400, detail="Chưa cấu hình Tavily API Key")

    try:
        async with httpx.AsyncClient(timeout=10) as client:
            resp = await client.post(
                "https://api.tavily.com/search",
                json={"query": "test", "max_results": 1},
                headers={"Authorization": f"Bearer {key}"},
            )
        if resp.status_code == 401:
            raise HTTPException(status_code=400, detail="API Key không hợp lệ (401 Unauthorized)")
        if resp.status_code == 200:
            data = resp.json()
            result_count = len(data.get("results", []))
            return {"ok": True, "message": f"Kết nối thành công! Nhận được {result_count} kết quả."}
        raise HTTPException(status_code=400, detail=f"Tavily trả về lỗi HTTP {resp.status_code}")
    except HTTPException:
        raise
    except Exception as e:
        import logging, traceback
        logging.getLogger("settings").error("test-tavily error: %s\n%s", e, traceback.format_exc())
        raise HTTPException(status_code=400, detail=f"Lỗi kết nối: {e}")


# ── TEST Claude (Anthropic) key ───────────────────────────────────────────────

class TestClaudeRequest(BaseModel):
    key: str | None = None
    model: str | None = None
    provider: str | None = None  # direct | proxy | genz
    base_url: str | None = None
    genz_mode: str | None = None  # default | max (chỉ tác dụng khi provider == genz)


# Header override cho Genz: proxy gwai.cloud chặn User-Agent mặc định của Anthropic SDK.
_GENZ_DEFAULT_HEADERS = {"User-Agent": "NOVIVO GENESIS/1.0"}


def _resolve_anthropic_proxy_config(body: TestClaudeRequest, db: Session) -> tuple[str, str, str, str]:
    """Resolve key/provider/base_url/genz_mode from request → DB → config defaults."""
    from config import settings as cfg

    key = (body.key or "").strip()
    if "•" in key:
        key = ""
    if not key:
        key = get_setting(db, "anthropic_api_key") or getattr(cfg, "ANTHROPIC_API_KEY", "") or ""
    if not key:
        raise HTTPException(status_code=400, detail="Chưa cấu hình Anthropic/OpusMax API Key")

    provider = (body.provider or get_setting(db, "anthropic_provider") or getattr(cfg, "ANTHROPIC_PROVIDER", "direct") or "direct").strip().lower()
    if provider not in {"direct", "proxy", "genz"}:
        raise HTTPException(status_code=400, detail="Provider phải là direct, proxy hoặc genz")

    base_url = (body.base_url or get_setting(db, "anthropic_base_url") or getattr(cfg, "ANTHROPIC_BASE_URL", "") or "").strip().rstrip("/")
    if provider == "genz" and not base_url:
        base_url = "https://1gw.gwai.cloud"

    genz_mode = (body.genz_mode or get_setting(db, "genz_mode") or "default").strip().lower()
    if genz_mode not in {"default", "max"}:
        genz_mode = "default"
    return key, provider, base_url, genz_mode


def _make_anthropic_client(_anthropic, key: str, provider: str, base_url: str):
    if provider == "genz" and base_url:
        return _anthropic.Anthropic(api_key=key, base_url=base_url, default_headers=_GENZ_DEFAULT_HEADERS)
    if provider == "proxy" and base_url:
        return _anthropic.Anthropic(api_key=key, base_url=base_url)
    return _anthropic.Anthropic(api_key=key)


@router.post("/test-claude")
async def test_claude(
    body: TestClaudeRequest = TestClaudeRequest(),
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    import anthropic as _anthropic
    from services.claude_service import _normalize_model_for_genz

    key, provider, base_url, genz_mode = _resolve_anthropic_proxy_config(body, db)
    model = (body.model or "claude-haiku-4-5").strip()
    if provider == "genz":
        model = _normalize_model_for_genz(model, genz_mode)
    try:
        client = _make_anthropic_client(_anthropic, key, provider, base_url)
        resp = client.messages.create(
            model=model,
            max_tokens=10,
            messages=[{"role": "user", "content": "reply OK"}],
        )
        return {"ok": True, "message": f"Key hợp lệ — model: {model}", "model": model, "provider": provider, "base_url": base_url if provider in ("proxy", "genz") else "", "genz_mode": genz_mode if provider == "genz" else None}
    except _anthropic.AuthenticationError:
        raise HTTPException(status_code=400, detail="Anthropic API Key không hợp lệ (401).")
    except _anthropic.RateLimitError:
        raise HTTPException(status_code=429, detail="Anthropic rate limit — thử lại sau.")
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Lỗi kết nối Anthropic: {str(e)[:120]}")


@router.post("/test-anthropic-models")
async def list_anthropic_models(
    body: TestClaudeRequest = TestClaudeRequest(),
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    """List Claude/OpusMax models using Anthropic-compatible /v1/models."""
    import anthropic as _anthropic

    key, provider, base_url, genz_mode = _resolve_anthropic_proxy_config(body, db)
    try:
        client = _make_anthropic_client(_anthropic, key, provider, base_url)
        page = client.models.list()
        models = []
        for m in page:
            mid = getattr(m, "id", None) or getattr(m, "name", None) or str(m)
            models.append({
                "id": mid,
                "display_name": getattr(m, "display_name", None) or mid,
                "created_at": str(getattr(m, "created_at", "") or ""),
            })
        return {
            "ok": True,
            "provider": provider,
            "base_url": base_url if provider in ("proxy", "genz") else "",
            "count": len(models),
            "models": models,
        }
    except _anthropic.AuthenticationError:
        raise HTTPException(status_code=400, detail="Anthropic/OpusMax API Key không hợp lệ (401).")
    except _anthropic.RateLimitError:
        raise HTTPException(status_code=429, detail="Provider rate/usage limit — thử lại sau hoặc đổi key.")
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Không lấy được danh sách model: {str(e)[:200]}")


# Model OpusMax/Anthropic dùng cho nút "Test tất cả model"
_OPUSMAX_TEST_MODELS = [
    "claude-haiku-4-5",
    "claude-opus-4-6",
    "claude-opus-4-6-thinking",
    "claude-opus-4-7",
    "claude-opus-4-7-thinking",
    "claude-opus-4-8",
    "claude-opus-4-8-thinking",
    "claude-sonnet-4-5",
    "claude-sonnet-4-6",
]

# Model Genz hỗ trợ theo mode (xác nhận bằng ping — xem test_genz_models.py).
# claude-sonnet-4-7-max KHÔNG hoạt động (403) dù docx ghi dùng; haiku-4-5-max hoạt động dù không list.
_GENZ_TEST_MODELS = {
    "default": ["claude-haiku-4-5", "claude-sonnet-4-6", "claude-opus-4-7"],
    "max":     ["claude-haiku-4-5-max", "claude-sonnet-4-6-max", "claude-opus-4-8-max", "claude-opus-4-7-max"],
}


@router.post("/test-anthropic-models-all")
async def test_all_anthropic_models(
    body: TestClaudeRequest = TestClaudeRequest(),
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    """Test từng model Claude qua provider đang chọn. Trả về model nào sống/chết."""
    import anthropic as _anthropic

    import asyncio
    key, provider, base_url, genz_mode = _resolve_anthropic_proxy_config(body, db)
    # max_retries=0 + timeout=20/call + delay 1s: cả list model chạy xong dưới 60s (axios timeout).
    # Retry chỉ làm chậm thêm khi lỗi tạm thời — ta đã classify errored nên không cần retry.
    if provider == "genz" and base_url:
        client = _anthropic.Anthropic(api_key=key, base_url=base_url, max_retries=0, timeout=20,
                                      default_headers=_GENZ_DEFAULT_HEADERS)
        test_models = _GENZ_TEST_MODELS.get(genz_mode, _GENZ_TEST_MODELS["default"])
    elif provider == "proxy" and base_url:
        client = _anthropic.Anthropic(api_key=key, base_url=base_url, max_retries=0, timeout=20)
        test_models = _OPUSMAX_TEST_MODELS
    else:
        client = _anthropic.Anthropic(api_key=key, max_retries=0, timeout=20)
        test_models = _OPUSMAX_TEST_MODELS

    def _classify(exc) -> str:
        """'dead' = chết chắc (503 no-accounts / 404 / 400 bad model); 'errored' = tạm thời."""
        msg = str(exc).lower()
        status = getattr(exc, "status_code", None)
        # OpusMax hết pool account cho model này → chết chắc, không phải tạm thời
        if "no available accounts" in msg:
            return "dead"
        if status == 404 or "not found" in msg or "model_not_found" in msg:
            return "dead"
        if status == 400 and "model" in msg:
            return "dead"
        # 403 model_not_allowed (Genz max mode với key demo), 401 (throttle/key), 429,
        # timeout, connection, 503 overload → LỖI TẠM THỜI
        return "errored"

    results = []
    for idx, model in enumerate(test_models):
        # Provider throttle demo key khi test burst liên tục → delay 1s giữa mỗi model
        if idx > 0:
            await asyncio.sleep(1)
        try:
            client.messages.create(
                model=model,
                max_tokens=8,
                messages=[{"role": "user", "content": "ping"}],
            )
            results.append({"model": model, "status": "alive"})
        except _anthropic.AuthenticationError as e:
            # 401 throttle/key → LỖI TẠM THỜI (không phải model chết). Test tiếp, KHÔNG abort.
            cls = _classify(e)
            results.append({"model": model, "status": cls, "error": "401 (throttle hoặc key)"})
        except Exception as e:
            cls = _classify(e)
            results.append({"model": model, "status": cls, "error": str(e)[:160]})

    alive   = [r["model"] for r in results if r["status"] == "alive"]
    dead    = [r["model"] for r in results if r["status"] == "dead"]
    errored = [r["model"] for r in results if r["status"] == "errored"]
    return {
        "ok": True,
        "provider": provider,
        "base_url": base_url if provider in ("proxy", "genz") else "",
        "genz_mode": genz_mode if provider == "genz" else None,
        "total": len(results),
        "alive_count": len(alive),
        "dead_count": len(dead),
        "errored_count": len(errored),
        "alive": alive,
        "dead": dead,
        "errored": errored,
        "results": results,
    }


# ── Per-user permissions (tab Phân quyền trong Settings) ──────────────────────
from services.control_center_service import (  # noqa: E402
    list_users_with_permissions, get_employee_permissions, set_employee_permissions,
    MENU_KEYS, PERMISSION_KEYS, _MENU_GROUPS, _MENU_TIER_DEFAULTS, _TIER_DEFAULTS,
)


class PermissionUpdateRequest(BaseModel):
    menus: dict | None = None
    features: dict | None = None


@router.get("/permissions/users")
def list_permission_users(
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    """Danh sách shadow user kèm permission merge (cho tab Phân quyền)."""
    return list_users_with_permissions(db)


@router.get("/permissions/schema")
def permission_schema(_: User = Depends(get_current_user)):
    """Schema menu groups + keys + tier defaults — mọi user đều xem được."""
    return {
        "menu_groups": _MENU_GROUPS,
        "menu_keys": MENU_KEYS,
        "feature_keys": PERMISSION_KEYS,
        "tier_defaults": {
            "menus": _MENU_TIER_DEFAULTS,
            "features": _TIER_DEFAULTS,
        },
    }


@router.get("/permissions/{user_id}")
def get_permission_user(
    user_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    return get_employee_permissions(db, user_id)


@router.patch("/permissions/{user_id}")
def update_permission_user(
    user_id: int,
    body: PermissionUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    payload: dict = {}
    if body.menus is not None:
        payload["menus"] = body.menus
    if body.features is not None:
        payload["features"] = body.features
    return set_employee_permissions(db, user_id, payload, author=current_user.username)
