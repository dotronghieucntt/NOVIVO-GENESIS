"""
NOVIVO GENESIS — Telegram Notification Service

Gửi thông báo cho Founder qua Telegram Bot.
Dùng httpx async (đã có trong requirements).
Không cần thư viện thêm.

Config (trong .env):
  TELEGRAM_BOT_TOKEN=7xxx:xxx
  TELEGRAM_CHAT_ID=123456789   ← Founder's chat ID
"""
import logging
from typing import Optional
import httpx
from config import settings

logger = logging.getLogger(__name__)

_TELEGRAM_API = "https://api.telegram.org/bot{token}/sendMessage"


def _get_effective_config() -> tuple[str, str]:
    """Read Telegram bot token and chat_id from DB first, fall back to .env."""
    token, chat_id = "", ""
    try:
        from database import SessionLocal
        from models.setting import SystemSetting
        db = SessionLocal()
        try:
            rows = {r.key: r.value for r in db.query(SystemSetting).filter(
                SystemSetting.key.in_(["telegram_bot_token", "telegram_chat_id"])
            ).all()}
            token = rows.get("telegram_bot_token") or ""
            chat_id = rows.get("telegram_chat_id") or ""
        finally:
            db.close()
    except Exception:
        pass
    if not token:
        token = settings.TELEGRAM_BOT_TOKEN
    if not chat_id:
        chat_id = settings.TELEGRAM_CHAT_ID
    return token, chat_id


async def send_message(text: str, parse_mode: str = "HTML") -> bool:
    """
    Gửi tin nhắn Telegram cho Founder.
    Returns True nếu thành công, False nếu không được cấu hình hoặc lỗi.
    """
    token, chat_id = _get_effective_config()

    if not token or not chat_id:
        logger.debug("[Telegram] Bot token/chat_id chưa cấu hình — bỏ qua thông báo")
        return False

    url = _TELEGRAM_API.format(token=token)
    payload = {
        "chat_id": chat_id,
        "text": text,
        "parse_mode": parse_mode,
    }

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(url, json=payload)
            if resp.status_code == 200:
                logger.info("[Telegram] Gửi thông báo thành công")
                return True
            else:
                logger.warning(f"[Telegram] Lỗi HTTP {resp.status_code}: {resp.text[:200]}")
                return False
    except Exception as e:
        logger.warning(f"[Telegram] Gửi thất bại (non-fatal): {e}")
        return False


def is_configured() -> bool:
    """Kiểm tra xem Telegram đã được cấu hình chưa."""
    token, chat_id = _get_effective_config()
    return bool(token and chat_id)


def format_review_notification(cycle_number: int, verdict: dict) -> str:
    """
    Format thông báo review dạng HTML cho Telegram.

    verdict format từ Judge LLM:
    {
      "overall_health": "warning",
      "critical": [{"title": "...", "description": "...", "effort": "30 phút"}],
      "warning":  [...],
      "info":     [...]
    }
    """
    overall = verdict.get("overall_health", "unknown")
    critical = verdict.get("critical", [])
    warning  = verdict.get("warning", [])
    info     = verdict.get("info", [])

    health_icon = {"healthy": "🟢", "warning": "🟡", "critical": "🔴"}.get(overall, "⚪")

    lines = [
        f"🤖 <b>NOVIVO GENESIS SYSTEM REVIEW</b>",
        f"Chu trình #{cycle_number} — {_now_str()}",
        "",
    ]

    if critical:
        lines.append(f"🔴 <b>CRITICAL ({len(critical)}):</b>")
        for item in critical[:3]:  # max 3 để không quá dài
            lines.append(f"  • {item.get('title', '?')}")
            if item.get("effort"):
                lines.append(f"    Effort sửa: {item['effort']}")
        lines.append("")

    if warning:
        lines.append(f"🟡 <b>WARNING ({len(warning)}):</b>")
        for item in warning[:5]:
            lines.append(f"  • {item.get('title', '?')}")
        lines.append("")

    if info:
        lines.append(f"🟢 <b>INFO ({len(info)}):</b> {len(info)} cải tiến nhỏ không urgent")
        lines.append("")

    lines.append(f"{health_icon} Trạng thái hệ thống: <b>{overall.upper()}</b>")
    lines.append(f"Xem chi tiết: <code>GET /api/review/cycles/{cycle_number}/verdict</code>")

    return "\n".join(lines)


def _now_str() -> str:
    from datetime import datetime, timezone
    return datetime.now(timezone.utc).strftime("%d/%m/%Y %H:%M UTC")
