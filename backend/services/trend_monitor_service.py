"""
NOVIVO GENESIS — Trend Monitor Service (Nhan vien Xu huong 24/7)

Chay ngam lien tuc — quet xu huong cho tat ca universe dang hoat dong.
Luu TrendAlert vao DB de phong ban doc khi bat dau phien lam viec.

Schedule: Moi DEPT_TREND_CHECK_HOURS gio (mac dinh 6h).
Co the trigger thu cong qua API.
"""
import logging
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy.orm import Session

from config import settings
from models.department import TrendAlert
from models.universe import Universe
from services.gemini_service import generate_text_with_usage

logger = logging.getLogger(__name__)

_TREND_SCAN_SYSTEM = """\
May la Trend Spotter cua phong ban noi dung NOVIVO GENESIS — chuyen gia phat hien xu huong som.

Nhiem vu: Voi thong tin Vu tru duoc cap, xac dinh 3-5 xu huong dang len nhat hien tai
co the long vao noi dung video cua Vu tru de tang hieu qua viral.

Phan tich:
  - The loai + phong cach cua Vu tru (di lien gi voi xu huong the gioi nao)
  - Xu huong TikTok / Reels dang hot trong 7 ngay gan nhat
  - Su kien thoi su co the lien quan
  - Tinh phot / meme dang lan tranh cai

Dinh dang tra ve — JSON THUAN TUY, khong markdown:
{
  "trends": [
    {
      "title": "Ten xu huong ngan",
      "description": "Mo ta 1-2 cau",
      "opportunity_score": 7.5,
      "universe_fit": "Tai sao phu hop voi Vu tru nay",
      "recommended_action": "Co the tao tap voi angle nay..."
    }
  ],
  "scan_summary": "Tom tat xu huong toan canh (1-2 cau)"
}

Chi bao cao xu huong co opportunity_score >= 5.
Toi da 5 xu huong.
"""


async def scan_trends_for_universe(
    universe: Universe,
    db: Session,
) -> list[TrendAlert]:
    """
    Quet xu huong cho 1 universe cu the.
    Goi Gemini Flash voi system prompt Trend Spotter.
    Luu TrendAlert vao DB.
    Returns: danh sach TrendAlert da luu.
    """
    import re
    import json

    genre   = universe.genre or "noi dung video"
    platform = universe.platform or "TikTok"
    lore    = (universe.lore_summary or "")[:300]

    # Lay du lieu web search neu co
    web_context = ""
    try:
        from services.web_search_service import search_trending, format_search_results
        results = await search_trending(
            f"{genre} xu huong {platform} viral 2025",
            max_results=5,
        )
        if results:
            web_context = format_search_results(results)
    except Exception as e:
        logger.debug(f"[TrendMonitor] Web search unavailable: {e}")

    prompt = f"""Vu tru can scan xu huong:
  Ten: {universe.name}
  The loai: {genre}
  Nen tang: {platform}
  Lore tom tat: {lore}
  So tap da ra: {universe.episode_count}

Du lieu xu huong tu Internet:
{web_context or '(Khong co web search — dung kien thuc huan luyen)'}

Xac dinh xu huong nao dang len co the long vao Vu tru '{universe.name}'.
"""

    try:
        text, _, _ = await generate_text_with_usage(
            prompt,
            temperature=0.5,
            system_instruction=_TREND_SCAN_SYSTEM,
        )
    except Exception as exc:
        logger.error(f"[TrendMonitor] Gemini call failed for universe {universe.id}: {exc}")
        return []

    # Parse JSON
    cleaned = re.sub(r"```(?:json)?\s*", "", text).strip().rstrip("`").strip()
    match = re.search(r"\{.*\}", cleaned, re.DOTALL)
    if not match:
        logger.warning(f"[TrendMonitor] No JSON in response for universe {universe.id}")
        return []

    try:
        data = json.loads(match.group(0))
    except Exception:
        logger.warning(f"[TrendMonitor] JSON parse failed for universe {universe.id}")
        return []

    alerts = []
    for t in (data.get("trends") or [])[:5]:
        score = float(t.get("opportunity_score", 0))
        if score < 5:
            continue
        alert = TrendAlert(
            universe_id=universe.id,
            trend_title=str(t.get("title", ""))[:280],
            trend_description=t.get("description", ""),
            opportunity_score=score,
            universe_fit=t.get("universe_fit", ""),
            recommended_action=t.get("recommended_action", ""),
            scanned_at=datetime.now(timezone.utc),
        )
        db.add(alert)
        alerts.append(alert)

    if alerts:
        db.commit()
        logger.info(f"[TrendMonitor] Luu {len(alerts)} xu huong cho '{universe.name}'")

    return alerts


async def scan_all_universes(db: Session) -> int:
    """
    Quet xu huong cho tat ca universe dang hoat dong.
    Returns: tong so TrendAlert da luu.
    """
    from models.universe import UniverseStatus
    universes = db.query(Universe).filter(Universe.status == UniverseStatus.active).all()
    if not universes:
        universes = db.query(Universe).all()

    total = 0
    for u in universes:
        try:
            alerts = await scan_trends_for_universe(u, db)
            total += len(alerts)
        except Exception as exc:
            logger.error(f"[TrendMonitor] Failed for universe {u.id} '{u.name}': {exc}")

    logger.info(f"[TrendMonitor] Hoan thanh scan — {total} alerts tu {len(universes)} universes")
    return total


def get_recent_alerts(
    db: Session,
    universe_id: Optional[int] = None,
    min_score: float = 0.0,
    limit: int = 20,
) -> list[TrendAlert]:
    """Lay danh sach TrendAlert moi nhat, co the filter theo universe va score."""
    q = db.query(TrendAlert).order_by(TrendAlert.scanned_at.desc())
    if universe_id is not None:
        q = q.filter(TrendAlert.universe_id == universe_id)
    if min_score > 0:
        q = q.filter(TrendAlert.opportunity_score >= min_score)
    return q.limit(limit).all()
