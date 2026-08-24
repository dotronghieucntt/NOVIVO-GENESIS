"""
Router: Module Ngân Sách & ROI — Budget & ROI
Tự tính ROI per Universe, alert Universe thua lỗ, đề xuất tái phân bổ ngân sách.
"""
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session
from database import get_db
from core.http_errors import from_value_error
from core.ai_errors import ai_http_error
from core.deps import get_current_user, require_admin
from models.user import User
from services import budget_service as budget_svc

router = APIRouter(prefix="/api/budget", tags=["Budget"])


class BudgetEntryCreate(BaseModel):
    universe_id:  int
    category:     str
    amount_vnd:   int
    description:  Optional[str] = None
    episode_id:   Optional[int] = None
    period_month: Optional[str] = None    # "2026-04"


class BudgetEntryUpdate(BaseModel):
    category:     Optional[str] = None
    amount_vnd:   Optional[int] = None
    description:  Optional[str] = None
    period_month: Optional[str] = None


# ─── Entries ──────────────────────────────────────────────────────────────────

@router.post("/entries", status_code=201)
def add_entry(
    body: BudgetEntryCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Thêm khoản chi vào ngân sách Universe."""
    try:
        return budget_svc.add_entry(
            db,
            universe_id=body.universe_id,
            category=body.category,
            amount_vnd=body.amount_vnd,
            description=body.description,
            episode_id=body.episode_id,
            period_month=body.period_month,
            user_id=user.id,
        )
    except ValueError as e:
        # 404 chỉ đúng khi bản ghi không tồn tại; giá trị sai phải là 422.
        raise from_value_error(e)


@router.get("/entries")
def list_entries(
    universe_id:  Optional[int] = Query(None),
    episode_id:   Optional[int] = Query(None),
    category:     Optional[str] = Query(None),
    period_month: Optional[str] = Query(None),
    skip:  int = Query(0, ge=0),
    limit: int = Query(100, le=500),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """Danh sách khoản chi."""
    return budget_svc.list_entries(
        db, universe_id=universe_id, episode_id=episode_id,
        category=category, period_month=period_month, skip=skip, limit=limit,
    )


@router.delete("/entries/{entry_id}", status_code=204)
def delete_entry(
    entry_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    if not budget_svc.delete_entry(db, entry_id):
        raise HTTPException(404, "Entry not found")


@router.patch("/entries/{entry_id}")
def update_entry(
    entry_id: int,
    body: BudgetEntryUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """Cập nhật khoản chi (category, amount, description, period_month)."""
    updated = budget_svc.update_entry(db, entry_id, body.dict(exclude_none=True))
    if not updated:
        raise HTTPException(404, "Entry not found")
    return updated


# ─── Reports ──────────────────────────────────────────────────────────────────

@router.get("/universe/{universe_id}")
def universe_report(
    universe_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """
    Báo cáo ngân sách + ROI cho 1 Universe:
    - Chi phí theo loại
    - Ước tính doanh thu (views × CPM)
    - ROI %
    - Đề xuất hành động
    """
    try:
        return budget_svc.get_universe_report(db, universe_id)
    except ValueError as e:
        # 404 chỉ đúng khi bản ghi không tồn tại; giá trị sai phải là 422.
        raise from_value_error(e)


@router.get("/universe/{universe_id}/trend")
def universe_trend(
    universe_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """
    Xu hướng chi phí theo tháng (6 tháng gần nhất).
    Trả về danh sách {month, total, by_category} để vẽ biểu đồ.
    """
    try:
        return budget_svc.get_universe_trend(db, universe_id)
    except ValueError as e:
        # 404 chỉ đúng khi bản ghi không tồn tại; giá trị sai phải là 422.
        raise from_value_error(e)


@router.post("/universe/{universe_id}/analyze")
async def analyze_universe(
    universe_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """
    AI phân tích ngân sách Universe:
    - Nhận xét chi tiêu theo từng danh mục
    - Đề xuất cắt giảm hoặc tăng đầu tư
    - Dự báo ROI sau 3 tháng nếu giữ nguyên
    - Chiến lược pivot nếu ROI âm
    """
    try:
        return await budget_svc.analyze_universe_ai(db, universe_id)
    except ValueError as e:
        # 404 chỉ đúng khi bản ghi không tồn tại; giá trị sai phải là 422.
        raise from_value_error(e)
    except Exception as e:
        raise ai_http_error(e, "phân tích ngân sách")


@router.get("/global")
def global_report(
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    """
    Báo cáo tổng hợp tất cả Universes xếp hạng theo ROI.
    Auto-alert: Universe ROI âm sau 10+ tập.
    """
    return budget_svc.get_global_report(db)
