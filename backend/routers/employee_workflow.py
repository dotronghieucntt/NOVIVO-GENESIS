"""
Module 24 — Giao diện Nhân viên Router — /api/employee

Phân quyền:
  - Nhân viên (staff/admin): dashboard, today-task, step completion, streak, badges
  - Admin only: templates CRUD, team overview, assign tasks, behavior insights

Màn hình luồng:
  1. Dashboard        GET  /dashboard
  2. Task hiện tại    GET  /today-task
  3. Assignment chi tiết GET /assignments/{id}
  4. Bắt đầu          POST /assignments/{id}/start
  5. Hoàn thành bước  POST /assignments/{id}/steps/{step_id}/complete
  6. Hoàn thành task  POST /assignments/{id}/complete
  7. Log hành vi      POST /log-action
  8. Streak           GET  /streak
  9. Huy hiệu         GET  /badges
  10. Thống kê cá nhân GET /stats

  Admin:
  11. Team overview    GET  /team
  12. Tạo template     POST /templates
  13. List templates   GET  /templates
  14. Chi tiết template GET /templates/{id}
  15. Cập nhật template PUT /templates/{id}
  16. Giao việc        POST /assign
  17. Tất cả assignments GET /all-assignments
  18. Behavior insights GET /behavior-insights
  19. Seed badges      POST /seed-badges   (admin utility)
"""

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session
from typing import Optional, List
from datetime import date

from database import get_db
from core.http_errors import from_value_error
from core.deps import get_current_user, require_admin
from models.user import User
from services import employee_workflow_service as _svc

router = APIRouter(prefix="/api/employee", tags=["employee-workflow"])


# ─── Request bodies ────────────────────────────────────────────────────────────

class StepBody(BaseModel):
    step_type:    str
    title:        str
    instruction:  Optional[str]  = None
    content:      Optional[str]  = None
    options:      Optional[list] = None   # [{emoji, label, value}]
    external_url: Optional[str]  = None
    is_required:  bool           = True


class CreateTemplateRequest(BaseModel):
    title:             str
    description:       Optional[str] = None
    universe_id:       Optional[int] = None
    estimated_minutes: int           = 45
    complexity_level:  int           = 1
    steps:             List[StepBody] = []


class UpdateTemplateRequest(BaseModel):
    title:             Optional[str]       = None
    description:       Optional[str]       = None
    estimated_minutes: Optional[int]       = None
    complexity_level:  Optional[int]       = None
    is_active:         Optional[bool]      = None
    steps:             Optional[List[StepBody]] = None


class AssignRequest(BaseModel):
    template_id:   int
    user_id:       int
    assigned_date: Optional[date] = None
    context_data:  Optional[dict] = None   # {universe_id, video_title, ...}


class CompleteStepRequest(BaseModel):
    response:           Optional[dict] = None  # {value, label} cho question steps
    hesitation_seconds: int            = 0
    retry_count:        int            = 0


class LogActionRequest(BaseModel):
    action:        str
    assignment_id: Optional[int]  = None
    step_id:       Optional[int]  = None
    action_data:   Optional[dict] = None


# ─── Employee endpoints ────────────────────────────────────────────────────────

@router.get("/dashboard")
def get_dashboard(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Màn hình 1 — CHÀO BUỔI SÁNG.
    Trả về: tên nhân viên, nhiệm vụ hôm nay, streak, huy hiệu gần đây.
    """
    return _svc.get_employee_dashboard(db, current_user)


@router.get("/today-task")
def get_today_task(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Lấy nhiệm vụ hôm nay với đầy đủ các bước.
    Trả về null nếu không có nhiệm vụ nào được giao.
    """
    result = _svc.get_today_assignment(db, current_user.id)
    if result is None:
        return {"has_task": False, "assignment": None}
    return {"has_task": True, "assignment": result}


@router.get("/pending-reviews")
def get_pending_reviews(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Danh sách tập đang chờ duyệt — nhân viên mở là thấy ngay việc cần làm.

    Trả về:
      - my_review_tasks: các tập được hệ thống tự giao cho mình (auto_review=True)
      - rough_cut_episodes: TẤT CẢ tập có status=rough_cut trên hệ thống
      - total_pending_review: tổng số tập đang chờ

    Sau khi xem video (GET /api/production/episodes/{id}/video)
    và kiểm tra QC (GET /api/production/episodes/{id}/qc),
    nhân viên duyệt qua: POST /api/production/episodes/{id}/approve
    """
    return _svc.get_pending_reviews(db, current_user.id)


@router.get("/assignments/{assignment_id}")
def get_assignment(
    assignment_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Chi tiết 1 assignment với tất cả bước và trạng thái hoàn thành."""
    result = _svc.get_assignment_detail(db, current_user.id, assignment_id)
    if not result:
        raise HTTPException(status_code=404, detail="Assignment not found")
    return result


@router.post("/assignments/{assignment_id}/start")
def start_assignment(
    assignment_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Bắt đầu làm nhiệm vụ — chuyển trạng thái sang IN_PROGRESS."""
    try:
        return _svc.start_assignment(db, current_user.id, assignment_id)
    except ValueError as e:
        # 404 chỉ đúng khi bản ghi không tồn tại; giá trị sai phải là 422.
        raise from_value_error(e)


@router.post("/assignments/{assignment_id}/steps/{step_id}/complete")
def complete_step(
    assignment_id: int,
    step_id: int,
    body: CompleteStepRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Hoàn thành 1 bước.
    - copy_paste: gọi khi nhân viên bấm [XOG RỒI — bước tiếp]
    - question: gọi khi nhân viên chọn đáp án, kèm response={value, label}
    - checklist/link/review/upload: gọi khi nhân viên xác nhận xong
    """
    try:
        return _svc.complete_step(
            db,
            user_id=current_user.id,
            assignment_id=assignment_id,
            step_id=step_id,
            response=body.response,
            hesitation_seconds=body.hesitation_seconds,
            retry_count=body.retry_count,
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/assignments/{assignment_id}/complete")
def complete_assignment(
    assignment_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Màn hình 7 — HOÀN THÀNH.
    Finalizes task, updates streak, checks for new badges.
    Trả về: streak mới, huy hiệu mới, celebration message.
    """
    try:
        return _svc.complete_assignment(db, current_user.id, assignment_id)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/log-action")
def log_action(
    body: LogActionRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Frontend gọi endpoint này để log hành vi UI.
    actions: step_viewed, copy_clicked, copy_again, question_answered, step_completed, task_completed
    Fire-and-forget — không cần đợi kết quả.
    """
    _svc.log_behavior(
        db,
        user_id=current_user.id,
        action=body.action,
        assignment_id=body.assignment_id,
        step_id=body.step_id,
        action_data=body.action_data,
    )
    return {"logged": True}


@router.get("/streak")
def get_streak(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Streak hiện tại, longest streak, accuracy rate, tổng task hoàn thành."""
    return _svc.get_streak_info(db, current_user.id)


@router.get("/badges")
def get_badges(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Tất cả huy hiệu đã nhận, sắp xếp mới nhất trước."""
    return _svc.get_my_badges(db, current_user.id)


@router.get("/stats")
def get_stats(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Thống kê cá nhân: accuracy, avg time, streak, bước hay bị stuck."""
    return _svc.get_my_stats(db, current_user.id)


# ─── Admin endpoints ───────────────────────────────────────────────────────────

@router.get("/team")
def get_team(
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """
    Admin — Team overview: tất cả nhân viên, streak, accuracy, nhiệm vụ hôm nay.
    Hiện công khai trong team — tạo healthy competition.
    """
    return _svc.get_team_overview(db)


@router.post("/templates")
def create_template(
    body: CreateTemplateRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Admin tạo template quy trình mới với đầy đủ các bước."""
    data = body.model_dump()
    return _svc.create_task_template(db, data, admin.id)


@router.get("/templates")
def list_templates(
    universe_id: Optional[int] = None,
    active_only: bool = True,
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Admin — danh sách tất cả template (có thể lọc theo universe)."""
    return _svc.list_templates(db, universe_id, active_only)


@router.get("/templates/{template_id}")
def get_template(
    template_id: int,
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Admin — chi tiết 1 template với tất cả bước."""
    result = _svc.get_template(db, template_id)
    if not result:
        raise HTTPException(status_code=404, detail="Template not found")
    return result


@router.put("/templates/{template_id}")
def update_template(
    template_id: int,
    body: UpdateTemplateRequest,
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Admin — cập nhật template. Nếu truyền steps → replace toàn bộ steps."""
    data = {k: v for k, v in body.model_dump().items() if v is not None}
    result = _svc.update_task_template(db, template_id, data)
    if not result:
        raise HTTPException(status_code=404, detail="Template not found")
    return result


@router.delete("/templates/{template_id}", status_code=204)
def delete_template(
    template_id: int,
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Admin — xóa template và tất cả bước. Assignments đã tạo không bị ảnh hưởng."""
    if not _svc.delete_task_template(db, template_id):
        raise HTTPException(status_code=404, detail="Template not found")


@router.post("/assign")
def assign_task(
    body: AssignRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Admin giao việc cho nhân viên cụ thể."""
    try:
        return _svc.assign_task(
            db,
            template_id=body.template_id,
            user_id=body.user_id,
            admin_id=admin.id,
            assigned_date=body.assigned_date,
            context_data=body.context_data,
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/all-assignments")
def all_assignments(
    user_id: Optional[int] = None,
    status: Optional[str]  = None,
    limit: int             = 50,
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Admin — tất cả assignments, có thể lọc theo user / trạng thái."""
    return _svc.get_all_assignments(db, user_id=user_id, status=status, limit=limit)


@router.get("/behavior-insights")
def behavior_insights(
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """
    Admin — Hệ thống tự học:
    - Bước nào nhân viên hay retry? → thêm hướng dẫn
    - Ai làm nhanh nhất? → nâng cấp nhiệm vụ
    """
    return _svc.get_behavior_insights(db)


@router.post("/seed-badges")
def seed_badges(
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Admin utility — seed/re-seed default badge definitions."""
    _svc.seed_default_badges(db)
    return {"seeded": True, "count": len(_svc._DEFAULT_BADGES)}


@router.get("/assignments/{assignment_id}/steps/{step_id}/dynamic-options")
async def get_dynamic_question_options(
    assignment_id: int,
    step_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    HỆ THỐNG CÂU HỎI TRẮC NGHIỆM ĐỘNG.
    Frontend gọi endpoint này trước khi hiển thị question-type step.
    AI generate options phù hợp với:
      - Universe arc stage hiện tại
      - Video performance gần đây (thấp view / viral)
      - Employee tenure (mới/trung cấp/lâu năm)
    Nếu AI fail → fallback về static options trong template.
    """
    options = await _svc.ai_generate_question_options(db, current_user.id, assignment_id, step_id)
    return {"step_id": step_id, "options": options}


@router.post("/apply-behavior-suggestions")
def apply_behavior_suggestions(
    min_sample: int = 5,
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """
    Admin — trigger hệ thống tự học áp dụng gợi ý vào templates.
    Tự động thêm hints vào instruction của bước nào nhân viên hay bị stuck.
    Idempotent — không thêm lại nếu hint đã có.
    """
    updated = _svc.auto_apply_behavior_suggestions(db, min_sample=min_sample)
    return {"steps_updated": updated}


@router.post("/mark-overdue")
def mark_overdue(
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Admin — manually trigger overdue marking (also runs at startup daily)."""
    count = _svc.mark_overdue_assignments(db)
    return {"marked_overdue": count}

