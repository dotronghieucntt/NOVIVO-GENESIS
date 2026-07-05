"""
Module Ngân Sách & ROI — Budget Service
Tự tính chi phí, ước tính doanh thu, tính ROI per universe.
Tự báo cáo: "Dừng Universe này, đổ tiền sang Universe kia."
"""
from __future__ import annotations
import logging
from datetime import datetime, timezone
from sqlalchemy import func
from sqlalchemy.orm import Session
from models.budget import BudgetEntry, BudgetCategory
from models.universe import Universe, Episode, PerformanceMetric

log = logging.getLogger(__name__)

# CPM ước tính (VND per 1000 views)
_CPM_VND = {
    "youtube_shorts":  50_000,
    "facebook_reels":  25_000,
    "tiktok":          10_000,
    "instagram":       15_000,
}
_DEFAULT_CPM = 20_000  # Nếu không biết platform


def add_entry(
    db: Session,
    universe_id: int,
    category: str,
    amount_vnd: int,
    description: str | None = None,
    episode_id: int | None = None,
    period_month: str | None = None,
    user_id: int | None = None,
) -> dict:
    """Thêm 1 khoản chi vào ngân sách."""
    universe = db.query(Universe).filter(Universe.id == universe_id).first()
    if not universe:
        raise ValueError(f"Universe {universe_id} not found")

    entry = BudgetEntry(
        universe_id=universe_id,
        episode_id=episode_id,
        category=category,
        amount_vnd=amount_vnd,
        description=description,
        period_month=period_month or datetime.now(timezone.utc).strftime("%Y-%m"),
        entered_by=user_id,
    )
    db.add(entry)
    db.commit()
    db.refresh(entry)
    return _entry_out(entry)


def list_entries(
    db: Session,
    universe_id: int | None = None,
    episode_id: int | None = None,
    category: str | None = None,
    period_month: str | None = None,
    skip: int = 0,
    limit: int = 100,
) -> list[dict]:
    q = db.query(BudgetEntry)
    if universe_id:
        q = q.filter(BudgetEntry.universe_id == universe_id)
    if episode_id:
        q = q.filter(BudgetEntry.episode_id == episode_id)
    if category:
        q = q.filter(BudgetEntry.category == category)
    if period_month:
        q = q.filter(BudgetEntry.period_month == period_month)
    items = q.order_by(BudgetEntry.entered_at.desc()).offset(skip).limit(limit).all()
    return [_entry_out(e) for e in items]


def delete_entry(db: Session, entry_id: int) -> bool:
    entry = db.query(BudgetEntry).filter(BudgetEntry.id == entry_id).first()
    if not entry:
        return False
    db.delete(entry)
    db.commit()
    return True


def update_entry(db: Session, entry_id: int, data: dict) -> dict | None:
    """Cập nhật khoản chi (category, amount, description, period_month)."""
    entry = db.query(BudgetEntry).filter(BudgetEntry.id == entry_id).first()
    if not entry:
        return None
    for key, val in data.items():
        if key == "category":
            setattr(entry, key, val)
        elif hasattr(entry, key):
            setattr(entry, key, val)
    db.commit()
    db.refresh(entry)
    return _entry_out(entry)


def get_universe_report(db: Session, universe_id: int) -> dict:
    """
    Báo cáo ngân sách đầy đủ cho 1 Universe:
    - Chi phí theo loại
    - Tổng chi phí
    - Ước tính doanh thu (views × CPM)
    - ROI %
    - Đề xuất hành động
    """
    universe = db.query(Universe).filter(Universe.id == universe_id).first()
    if not universe:
        raise ValueError(f"Universe {universe_id} not found")

    # Tổng chi phí
    entries = db.query(BudgetEntry).filter(BudgetEntry.universe_id == universe_id).all()
    total_cost = sum(e.amount_vnd for e in entries)

    # Breakdown by category
    cost_by_category: dict[str, int] = {}
    for e in entries:
        cat = e.category.value if hasattr(e.category, 'value') else str(e.category)
        cost_by_category[cat] = cost_by_category.get(cat, 0) + e.amount_vnd

    # Ước tính doanh thu từ PerformanceMetric
    total_views = 0
    estimated_revenue = 0
    metrics = db.query(PerformanceMetric)\
        .join(Episode, Episode.id == PerformanceMetric.episode_id)\
        .filter(Episode.universe_id == universe_id)\
        .all()

    for m in metrics:
        total_views += m.views or 0
        cpm = _CPM_VND.get(m.platform, _DEFAULT_CPM)
        estimated_revenue += ((m.views or 0) * cpm) // 1000

    # ROI
    roi_percent: float | None = None
    if total_cost > 0:
        roi_percent = round((estimated_revenue - total_cost) / total_cost * 100, 1)

    # Recommendation
    recommendation = _generate_recommendation(roi_percent, total_cost, len(entries))

    return {
        "universe_id":       universe_id,
        "universe_name":     universe.name,
        "total_cost_vnd":    total_cost,
        "cost_by_category":  cost_by_category,
        "total_views":       total_views,
        "estimated_revenue_vnd": estimated_revenue,
        "roi_percent":       roi_percent,
        "episode_count":     db.query(Episode).filter(Episode.universe_id == universe_id).count(),
        "metric_count":      len(metrics),
        "recommendation":    recommendation,
    }


def get_global_report(db: Session) -> dict:
    """
    Báo cáo tổng hợp tất cả Universes, xếp hạng theo ROI.
    Auto-alert: Universe nào ROI < 0 sau 10+ tập.
    """
    universes = db.query(Universe).all()
    reports = []

    for u in universes:
        try:
            r = get_universe_report(db, u.id)
            reports.append(r)
        except Exception as e:
            log.warning(f"Failed to get report for Universe {u.id}: {e}")

    # Sort by ROI desc (None = no cost data, put at end)
    reports.sort(
        key=lambda r: (r["roi_percent"] is not None, r.get("roi_percent") or -9999),
        reverse=True,
    )

    # Auto-alerts
    alerts = []
    for r in reports:
        if r.get("roi_percent") is not None:
            if r["roi_percent"] < -20 and r["episode_count"] >= 10:
                alerts.append({
                    "universe_id":   r["universe_id"],
                    "universe_name": r["universe_name"],
                    "type":          "negative_roi",
                    "message":       f"ROI âm {r['roi_percent']}% sau {r['episode_count']} tập — xem xét dừng hoặc pivot",
                })
            elif r["roi_percent"] > 100:
                alerts.append({
                    "universe_id":   r["universe_id"],
                    "universe_name": r["universe_name"],
                    "type":          "high_performer",
                    "message":       f"ROI {r['roi_percent']}% — nên tăng ngân sách cho Universe này",
                })

    total_invested = sum(r["total_cost_vnd"] for r in reports)
    total_revenue  = sum(r["estimated_revenue_vnd"] for r in reports)

    return {
        "universes":       reports,
        "alerts":          alerts,
        "total_invested_vnd":  total_invested,
        "total_revenue_vnd":   total_revenue,
        "global_roi_percent":  round((total_revenue - total_invested) / total_invested * 100, 1)
            if total_invested > 0 else None,
    }


def _generate_recommendation(roi: float | None, total_cost: int, entry_count: int) -> str:
    if total_cost == 0:
        return "Chưa có dữ liệu ngân sách. Hãy nhập chi phí để tính ROI."
    if roi is None:
        return "Chưa có dữ liệu views để ước tính doanh thu."
    if roi > 150:
        return f"🟢 ROI xuất sắc ({roi}%) — tăng gấp đôi ngân sách ngay lập tức."
    if roi > 50:
        return f"🟢 ROI tốt ({roi}%) — tiếp tục đầu tư, có thể tăng 30-50%."
    if roi > 0:
        return f"🟡 ROI dương ({roi}%) — theo dõi thêm 5 tập trước khi scale."
    if roi > -30:
        return f"🟡 ROI âm nhẹ ({roi}%) — cần tối ưu hook/thumbnail hoặc giảm chi phí production."
    return f"🔴 ROI âm nặng ({roi}%) — xem xét dừng Universe hoặc pivot sang nội dung khác."


def get_universe_trend(db: Session, universe_id: int) -> list[dict]:
    """
    Xu hướng chi phí theo tháng cho 1 Universe.
    Trả về danh sách {month, total, by_category} sắp xếp tăng dần.
    """
    universe = db.query(Universe).filter(Universe.id == universe_id).first()
    if not universe:
        raise ValueError(f"Universe {universe_id} not found")

    entries = (
        db.query(BudgetEntry)
        .filter(BudgetEntry.universe_id == universe_id, BudgetEntry.period_month != None)
        .order_by(BudgetEntry.period_month)
        .all()
    )

    # Group by month
    month_data: dict[str, dict] = {}
    for e in entries:
        m = e.period_month
        cat = e.category.value if hasattr(e.category, 'value') else str(e.category)
        if m not in month_data:
            month_data[m] = {"month": m, "total": 0, "by_category": {}}
        month_data[m]["total"] += e.amount_vnd
        month_data[m]["by_category"][cat] = month_data[m]["by_category"].get(cat, 0) + e.amount_vnd

    return sorted(month_data.values(), key=lambda x: x["month"])


async def analyze_universe_ai(db: Session, universe_id: int) -> dict:
    """
    AI phân tích chuyên sâu ngân sách Universe.
    Dùng Gemini để đưa ra chiến lược tài chính, dự báo ROI, đề xuất pivot.
    """
    from services.gemini_service import generate_text

    report = get_universe_report(db, universe_id)
    trend  = get_universe_trend(db, universe_id)

    cat_breakdown = "\n".join(
        f"  - {cat}: {amt:,} VND" for cat, amt in report.get("cost_by_category", {}).items()
    ) or "  (chưa có dữ liệu)"

    trend_summary = "\n".join(
        f"  - Tháng {t['month']}: {t['total']:,} VND" for t in trend[-6:]
    ) or "  (chưa có dữ liệu trend)"

    roi = report.get("roi_percent")
    roi_str = f"{roi:+.1f}%" if roi is not None else "chưa tính được (thiếu views)"

    prompt = f"""Bạn là CFO chuyên nghiệp cho một công ty sản xuất nội dung số tại Việt Nam.
Hãy phân tích tài chính Universe "{report['universe_name']}" và đưa ra tư vấn chiến lược.

=== DỮ LIỆU TÀI CHÍNH ===
Tổng chi phí: {report['total_cost_vnd']:,} VND
Doanh thu ước tính (views × CPM): {report['estimated_revenue_vnd']:,} VND
ROI hiện tại: {roi_str}
Tổng lượt xem: {report['total_views']:,}
Số tập phim: {report['episode_count']}

Chi phí theo danh mục:
{cat_breakdown}

Xu hướng chi phí (6 tháng gần nhất):
{trend_summary}

=== YÊU CẦU PHÂN TÍCH ===
Trả về JSON với cấu trúc sau:
{{
  "summary": "Tóm tắt tình hình tài chính (2-3 câu)",
  "roi_diagnosis": "Chẩn đoán ROI chi tiết",
  "category_insights": [
    {{"category": "tên danh mục", "insight": "nhận xét", "action": "đề xuất hành động"}}
  ],
  "cost_reduction": ["Đề xuất cắt giảm chi phí cụ thể 1", "Đề xuất 2", "Đề xuất 3"],
  "revenue_boost": ["Cách tăng doanh thu 1", "Cách 2", "Cách 3"],
  "roi_forecast_3m": "Dự báo ROI sau 3 tháng nếu giữ nguyên chiến lược",
  "pivot_strategy": "Chiến lược pivot nếu ROI tiếp tục âm",
  "score": 0,
  "verdict": "invest|hold|pivot|stop"
}}

score: 0-100 (điểm đánh giá hiệu quả tài chính)
verdict: invest (tăng đầu tư), hold (giữ nguyên), pivot (đổi hướng), stop (dừng lại)

Chỉ trả về JSON thuần túy, không markdown, không giải thích."""

    raw = await generate_text(prompt, temperature=0.3,
                              system_instruction="Bạn là CFO chuyên nghiệp. Trả về JSON thuần túy.")
    import json, re
    try:
        m = re.search(r'\{.*\}', raw, re.DOTALL)
        result = json.loads(m.group()) if m else {}
    except Exception:
        result = {"summary": raw[:500], "verdict": "hold", "score": 0}

    return {
        "universe_id":   universe_id,
        "universe_name": report["universe_name"],
        "analysis":      result,
        "report_snapshot": {
            "total_cost_vnd":        report["total_cost_vnd"],
            "estimated_revenue_vnd": report["estimated_revenue_vnd"],
            "roi_percent":           report["roi_percent"],
            "total_views":           report["total_views"],
        },
    }


def _entry_out(e: BudgetEntry) -> dict:
    return {
        "id":           e.id,
        "universe_id":  e.universe_id,
        "episode_id":   e.episode_id,
        "category":     e.category.value if hasattr(e.category, 'value') else e.category,
        "amount_vnd":   e.amount_vnd,
        "description":  e.description,
        "period_month": e.period_month,
        "entered_at":   e.entered_at.isoformat() if e.entered_at else None,
    }
