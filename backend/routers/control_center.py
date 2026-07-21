"""
Control Center Router — Anti-Hardcore Configuration API

Prefix: /api/control

3-tier permission (company_tier):
  Tier 1 (Founder)        — tất cả endpoints
  Tier 2 (Nhân sự chủ chốt) — đọc + lịch sử
  Tier 3-4 (Nhân viên)    — không truy cập được

Workflow bảo vệ khỏi sai lầm:
  BƯỚC 1 → GET  /preview        — xem tác động trước
  BƯỚC 2 → POST /rules/toggle   — thực hiện thay đổi
  BƯỚC 3 → GET  /history        — xem lịch sử
  BƯỚC 4 → POST /undo           — hoàn tác nếu sai
"""
from typing import Optional
from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from core.deps import get_db, get_current_user, require_tier
from services import control_center_service as svc

router = APIRouter(prefix="/api/control", tags=["control-center"])


# ─── Request/Response Models ──────────────────────────────────────────────────

class ToggleRequest(BaseModel):
    is_active: bool

class FormulaStatusRequest(BaseModel):
    action: str = Field(..., description="activate | pause | kill")

class UpdateFieldsRequest(BaseModel):
    fields: dict

class ArcUpdateRequest(BaseModel):
    stage: Optional[str] = None
    progress_pct: Optional[int] = None
    conflict_level: Optional[int] = None

class UndoRequest(BaseModel):
    entity_type: str
    entity_id: int

class CreateRuleRequest(BaseModel):
    name: str
    description: str
    category: str = "general"
    universe_id: Optional[int] = None

class CreateFormulaRequest(BaseModel):
    name: str
    description: str
    content_type: Optional[str] = None
    arc_stages: Optional[list] = None
    universe_id: Optional[int] = None

class EmployeeTierRequest(BaseModel):
    new_tier: int = Field(..., ge=1, le=4)

class EmployeePermissionsRequest(BaseModel):
    permissions: dict = Field(
        ...,
        description="Keys: caption, thumbnail, timeline, schedule, rules, formulas, universe_assignment. "
                    "Value: true/false to override. null to reset to tier default.",
    )


# ─── IMPACT PREVIEW (Tier 1-2) ────────────────────────────────────────────────

@router.get("/preview")
def preview_impact(
    change_description: str = Query(..., description="Mô tả thay đổi sắp thực hiện"),
    universe_id: Optional[int] = Query(None),
    db: Session = Depends(get_db),
    current_user=Depends(require_tier(2)),
):
    """
    BƯỚC 1: Xem tác động trước khi lưu.
    Trả về số video sẽ bị ảnh hưởng + cảnh báo nếu cần.
    """
    return svc.get_impact_preview(db, change_description, universe_id=universe_id)


# ─── CHANGE HISTORY + UNDO (Tier 1-2) ────────────────────────────────────────

@router.get("/history")
def get_history(
    module: Optional[str] = Query(None, description="rules | formula | arc | employee | ..."),
    entity_type: Optional[str] = Query(None),
    entity_id: Optional[int] = Query(None),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
    _=Depends(require_tier(2)),
):
    """Lịch sử tất cả thay đổi — có thể lọc theo module / entity."""
    return svc.get_change_history(db, module=module, entity_type=entity_type, entity_id=entity_id, limit=limit, offset=offset)


@router.post("/undo")
def undo_change(
    body: UndoRequest,
    db: Session = Depends(get_db),
    current_user=Depends(require_tier(1)),
):
    """
    BƯỚC 4: Hoàn tác thay đổi gần nhất cho entity cụ thể.
    Chỉ Founder (Tier 1) mới được hoàn tác.
    """
    return svc.undo_last_change(
        db,
        entity_type=body.entity_type,
        entity_id=body.entity_id,
        author=current_user.username,
    )


# ─── VIRAL RULES (Tier 1) ─────────────────────────────────────────────────────

@router.get("/rules")
def list_rules(
    universe_id: Optional[int] = Query(None),
    db: Session = Depends(get_db),
    _=Depends(require_tier(2)),
):
    """Danh sách quy tắc hệ thống với trạng thái bật/tắt."""
    return svc.get_rules_panel(db, universe_id=universe_id)


@router.post("/rules")
def create_rule(
    body: CreateRuleRequest,
    db: Session = Depends(get_db),
    current_user=Depends(require_tier(1)),
):
    """Thêm quy tắc mới — không cần code."""
    return svc.create_rule(
        db,
        name=body.name,
        description=body.description,
        category=body.category,
        universe_id=body.universe_id,
        author=current_user.username,
    )


@router.patch("/rules/{rule_id}/toggle")
def toggle_rule(
    rule_id: int,
    body: ToggleRequest,
    db: Session = Depends(get_db),
    current_user=Depends(require_tier(1)),
):
    """Bật/tắt một quy tắc — 1 nút bấm, có log hoàn tác."""
    return svc.toggle_rule(db, rule_id, body.is_active, author=current_user.username)


@router.patch("/rules/{rule_id}")
def update_rule(
    rule_id: int,
    body: UpdateFieldsRequest,
    db: Session = Depends(get_db),
    current_user=Depends(require_tier(1)),
):
    """Cập nhật name/description/category của quy tắc."""
    return svc.update_rule(db, rule_id, body.fields, author=current_user.username)


# ─── VIRAL FORMULAS (Tier 1) ──────────────────────────────────────────────────

@router.get("/formulas")
def list_formulas(
    universe_id: Optional[int] = Query(None),
    db: Session = Depends(get_db),
    _=Depends(require_tier(2)),
):
    """Danh sách công thức viral với hiệu quả + trạng thái."""
    return svc.get_formulas_panel(db, universe_id=universe_id)


@router.patch("/formulas/{formula_id}/status")
def set_formula_status(
    formula_id: int,
    body: FormulaStatusRequest,
    db: Session = Depends(get_db),
    current_user=Depends(require_tier(1)),
):
    """
    Thay đổi trạng thái công thức:
    activate → đang dùng ✅
    pause    → tạm nghỉ ⏸
    kill     → khai tử ❌ (không hoàn tác được dễ dàng)
    """
    return svc.set_formula_status(db, formula_id, body.action, author=current_user.username)


@router.patch("/formulas/{formula_id}")
def update_formula(
    formula_id: int,
    body: UpdateFieldsRequest,
    db: Session = Depends(get_db),
    current_user=Depends(require_tier(1)),
):
    """Cập nhật weight, saturation_level, arc_stages của công thức."""
    return svc.update_formula(db, formula_id, body.fields, author=current_user.username)


# ─── DÒNG THỜI GIAN — Arc Control (Tier 1) ───────────────────────────────────

@router.get("/universe/{universe_id}/arc")
def get_arc(
    universe_id: int,
    db: Session = Depends(get_db),
    _=Depends(require_tier(2)),
):
    """Xem Dòng Thời Gian hiện tại của Universe — giai đoạn, tiến độ, conflict."""
    return svc.get_arc_panel(db, universe_id)


@router.patch("/universe/{universe_id}/arc")
def update_arc(
    universe_id: int,
    body: ArcUpdateRequest,
    db: Session = Depends(get_db),
    current_user=Depends(require_tier(1)),
):
    """
    Cập nhật Dòng Thời Gian:
    - stage: khai_sinh / troi_day / cuc_thinh / bien_co / phuc_sinh
    - progress_pct: 0-100 (% tiến độ trong giai đoạn)
    - conflict_level: 0-10
    """
    return svc.update_arc_progress(
        db,
        universe_id=universe_id,
        stage=body.stage,
        progress_pct=body.progress_pct,
        conflict_level=body.conflict_level,
        author=current_user.username,
    )


# ─── NHÂN VIÊN — Employee Permissions (Tier 1) ───────────────────────────────

@router.get("/employee/{user_id}")
def get_employee(
    user_id: int,
    db: Session = Depends(get_db),
    _=Depends(require_tier(1)),
):
    """Xem thông tin + quyền hạn + thống kê nhân viên."""
    return svc.get_employee_panel(db, user_id)


@router.patch("/employee/{user_id}/tier")
def update_employee_tier(
    user_id: int,
    body: EmployeeTierRequest,
    db: Session = Depends(get_db),
    current_user=Depends(require_tier(1)),
):
    """
    Cấp/thu quyền nhân viên — 1 nút bấm.
    Tier 1=Founder, 2=Chủ chốt, 3=Cao cấp, 4=Phổ thông
    """
    return svc.update_employee_tier(db, user_id, body.new_tier, author=current_user.username)


@router.get("/employee/{user_id}/permissions")
def get_employee_permissions(
    user_id: int,
    db: Session = Depends(get_db),
    _=Depends(require_tier(1)),
):
    """
    Xem quyền hạn chi tiết của nhân viên:
    caption / thumbnail / timeline / schedule / rules / formulas / universe_assignment.
    Trả về cả tier defaults lẫn explicit overrides.
    """
    return svc.get_employee_permissions(db, user_id)


@router.patch("/employee/{user_id}/permissions")
def set_employee_permissions(
    user_id: int,
    body: EmployeePermissionsRequest,
    db: Session = Depends(get_db),
    current_user=Depends(require_tier(1)),
):
    """
    Bật/tắt quyền hạn cụ thể cho nhân viên — 1 toggle mỗi quyền.
    Ví dụ: {"caption": true, "timeline": false}
    Dùng null để reset về mặc định của tier.
    """
    return svc.set_employee_permissions(db, user_id, body.permissions, author=current_user.username)


# ─── FORMULAS — Create (Tier 1) ───────────────────────────────────────────────

@router.post("/formulas")
def create_formula(
    body: CreateFormulaRequest,
    db: Session = Depends(get_db),
    current_user=Depends(require_tier(1)),
):
    """Thêm công thức viral mới — không cần code."""
    return svc.create_formula(
        db,
        name=body.name,
        description=body.description,
        content_type=body.content_type,
        arc_stages=body.arc_stages,
        universe_id=body.universe_id,
        author=current_user.username,
    )


# ─── SCRIPT PREVIEW — BƯỚC 2 (Tier 1-2) ──────────────────────────────────────

@router.get("/universe/{universe_id}/script-preview")
def script_preview(
    universe_id: int,
    db: Session = Depends(get_db),
    _=Depends(require_tier(2)),
):
    """
    BƯỚC 2: Xem trước kịch bản tập tiếp theo sẽ trông như thế nào
    với trạng thái hiện tại của hệ thống (không gọi AI — tổng hợp từ data).

    Hiển thị: arc stage, conflict level, formulas sẽ áp dụng,
              nhân vật còn sống, cảm xúc dự kiến.
    """
    return svc.get_script_preview(db, universe_id)


# ─── HEALTH OVERVIEW (Tier 1-2) ───────────────────────────────────────────────

@router.get("/overview")
def control_center_overview(
    db: Session = Depends(get_db),
    _=Depends(require_tier(2)),
):
    """
    NOVIVO GENESIS Control Center — tổng quan nhanh.
    Trả về: active_rules, active_formulas, universes, recent_changes.
    """
    from models.universe import Universe, ViralRule, ViralFormula
    from models.user import User as UserModel

    active_rules = db.query(ViralRule).filter(ViralRule.is_active == True).count()
    total_rules = db.query(ViralRule).count()
    active_formulas = db.query(ViralFormula).filter(ViralFormula.is_active == True).count()
    total_formulas = db.query(ViralFormula).count()
    active_universes = db.query(Universe).filter(Universe.status == "active").count()
    total_users = db.query(UserModel).filter(UserModel.is_active == True).count()

    recent = svc.get_change_history(db, limit=5)

    return {
        "rules":     {"active": active_rules,    "total": total_rules},
        "formulas":  {"active": active_formulas,  "total": total_formulas},
        "universes": {"active": active_universes},
        "users":     {"active": total_users},
        "recent_changes": recent["items"],
    }
