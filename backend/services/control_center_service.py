"""
Control Center Service — Anti-Hardcore Configuration System

Philosophy:
  "Hệ thống phức tạp đến đâu, mày cũng phải chỉnh được
   trong 30 giây, bằng điện thoại, lúc 11 giờ đêm, nằm trên giường."

3 cấp độ (company_tier):
  Tier 1 — Founder: chỉnh được tất cả mọi thứ
  Tier 2 — Nhân sự chủ chốt: lịch, caption, phân công nhân viên
  Tier 3-4 — Nhân viên: báo lỗi, xác nhận hoàn thành

All mutating operations:
  1. Return impact_preview (how many items affected)
  2. Write SystemChangeLog (versioned)
  3. Support undo (restore old_value from last changelog entry)
"""
from __future__ import annotations

import json
from utils.json_helpers import safe_json_loads
import logging
from typing import Optional, Any

from sqlalchemy.orm import Session
from sqlalchemy import desc

from models.universe import (
    Universe, UniverseStatus, Episode, EpisodeStatus,
    ViralRule, ViralFormula, CinematicTechnique,
    PlatformRule,
    MacroArc, SeasonArc, MACRO_STAGE_ORDER,
    SystemChangeLog, ChangeType,
    RuleCategory, FormulaType,
)
from services.observability_service import log_change

logger = logging.getLogger(__name__)


# ═══════════════════════════════════════════════════════════════════════════════
# IMPACT PREVIEW — Tầng bảo vệ khỏi sai lầm
# Shows how many queued / scripted episodes will be affected before saving.
# ═══════════════════════════════════════════════════════════════════════════════

def get_impact_preview(
    db: Session,
    change_description: str,
    universe_id: Optional[int] = None,
) -> dict:
    """
    Returns a human-readable impact assessment for a pending change.
    Called by the UI BEFORE the user confirms a mutation.

    Returns:
      {
        "affected_episodes_queued": int,
        "affected_episodes_total": int,
        "affected_universes": int,
        "warning": str | None,
        "summary": str,
      }
    """
    q = db.query(Episode).filter(Episode.status == EpisodeStatus.scripted)
    if universe_id:
        q = q.filter(Episode.universe_id == universe_id)
    queued = q.count()

    total_q = db.query(Episode)
    if universe_id:
        total_q = total_q.filter(Episode.universe_id == universe_id)
    total_eps = total_q.count()

    # Universe has no `is_active` column — active/paused/archived lives in `status`.
    # The old `Universe.is_active` reference raised AttributeError, so GET /api/control/preview
    # answered 500 every single time and the Control Center impact preview never rendered.
    universe_count = 1 if universe_id else db.query(Universe).filter(Universe.status == UniverseStatus.active).count()

    warning = None
    if queued > 20:
        warning = f"⚠️ {queued} video đang xếp hàng sẽ bị ảnh hưởng ngay lập tức"
    elif queued > 0:
        warning = f"Sẽ ảnh hưởng đến {queued} video đang chờ sản xuất"

    return {
        "affected_episodes_queued": queued,
        "affected_episodes_total": total_eps,
        "affected_universes": universe_count,
        "warning": warning,
        "summary": (
            f"Thay đổi này: {change_description}\n"
            f"→ Ảnh hưởng {queued} video trong hàng đợi"
            + (f" trên {universe_count} vũ trụ" if not universe_id else "")
        ),
    }


# ═══════════════════════════════════════════════════════════════════════════════
# UNDO — Hoàn tác thay đổi gần nhất
# ═══════════════════════════════════════════════════════════════════════════════

def undo_last_change(
    db: Session,
    entity_type: str,
    entity_id: int,
    author: str = "founder",
) -> dict:
    """
    Reverses the most recent SystemChangeLog entry for the given entity.
    Restores old_value back into the actual database record.

    Supports entity_type: "viral_rule", "viral_formula", "cinematic_technique",
                          "platform_rule", "macro_arc", "user"
    """
    last_log = (
        db.query(SystemChangeLog)
        .filter(
            SystemChangeLog.entity_type == entity_type,
            SystemChangeLog.entity_id == entity_id,
        )
        .order_by(desc(SystemChangeLog.created_at))
        .first()
    )

    if not last_log:
        return {"ok": False, "message": "Không tìm thấy thay đổi nào để hoàn tác"}

    if not last_log.old_value:
        return {"ok": False, "message": "Thay đổi này không có bản ghi trạng thái cũ để hoàn tác"}

    old_data: dict = safe_json_loads(last_log.old_value, {})
    if not old_data:
        return {"ok": False, "message": "Dữ liệu hoàn tác bị hỏng"}

    restored = False
    if entity_type == "viral_rule":
        obj = db.query(ViralRule).filter(ViralRule.id == entity_id).first()
        if obj:
            for k, v in old_data.items():
                setattr(obj, k, v)
            restored = True

    elif entity_type == "viral_formula":
        obj = db.query(ViralFormula).filter(ViralFormula.id == entity_id).first()
        if obj:
            for k, v in old_data.items():
                setattr(obj, k, v)
            restored = True

    elif entity_type == "cinematic_technique":
        obj = db.query(CinematicTechnique).filter(CinematicTechnique.id == entity_id).first()
        if obj:
            for k, v in old_data.items():
                setattr(obj, k, v)
            restored = True

    elif entity_type == "platform_rule":
        obj = db.query(PlatformRule).filter(PlatformRule.id == entity_id).first()
        if obj:
            for k, v in old_data.items():
                setattr(obj, k, v)
            restored = True

    elif entity_type == "macro_arc":
        obj = db.query(MacroArc).filter(MacroArc.id == entity_id).first()
        if obj:
            # conflict_level is stored on Universe, not MacroArc — update_arc_progress()
            # bundles both under this one "macro_arc" log entry, so undo must too.
            for k, v in old_data.items():
                if k == "conflict_level":
                    continue
                if hasattr(obj, k):
                    setattr(obj, k, v)
            if "conflict_level" in old_data:
                universe = db.query(Universe).filter(Universe.id == obj.universe_id).first()
                if universe:
                    universe.conflict_level = old_data["conflict_level"]
            restored = True

    elif entity_type == "user":
        from models.user import User as UserModel
        obj = db.query(UserModel).filter(UserModel.id == entity_id).first()
        if obj:
            if "company_tier" in old_data:
                # update_employee_tier() change
                obj.company_tier = old_data["company_tier"]
            else:
                # set_employee_permissions() change — old_data is the raw
                # {"menus": {...}, "features": {...}} shape stored on user.permissions
                obj.permissions = json.dumps(old_data, ensure_ascii=False) if old_data else None
            restored = True

    if not restored:
        return {"ok": False, "message": f"Không tìm thấy {entity_type} id={entity_id}"}

    db.commit()

    # Log the undo itself
    log_change(
        db,
        module=last_log.module,
        change_type=ChangeType.updated,
        entity_title=f"[HOÀN TÁC] {last_log.entity_title}",
        reason=f"Hoàn tác thay đổi gần nhất của {entity_type} id={entity_id}",
        entity_type=entity_type,
        entity_id=entity_id,
        old_value=safe_json_loads(last_log.new_value),
        new_value=old_data,
        author=author,
    )

    return {
        "ok": True,
        "message": f"Đã hoàn tác thành công — {last_log.entity_title}",
        "restored_to": old_data,
    }


# ═══════════════════════════════════════════════════════════════════════════════
# CHANGE HISTORY — Lịch sử thay đổi có phân trang
# ═══════════════════════════════════════════════════════════════════════════════

def get_change_history(
    db: Session,
    module: Optional[str] = None,
    entity_type: Optional[str] = None,
    entity_id: Optional[int] = None,
    limit: int = 50,
    offset: int = 0,
) -> dict:
    q = db.query(SystemChangeLog)
    if module:
        q = q.filter(SystemChangeLog.module == module)
    if entity_type:
        q = q.filter(SystemChangeLog.entity_type == entity_type)
    if entity_id:
        q = q.filter(SystemChangeLog.entity_id == entity_id)

    total = q.count()
    entries = (
        q.order_by(desc(SystemChangeLog.created_at))
        .offset(offset)
        .limit(limit)
        .all()
    )

    def _safe_json(raw):
        if not raw:
            return None
        try:
            return json.loads(raw)
        except (json.JSONDecodeError, TypeError):
            return raw  # return raw string if not valid JSON

    return {
        "total": total,
        "offset": offset,
        "limit": limit,
        "items": [
            {
                "id":           e.id,
                "module":       e.module,
                "entity_type":  e.entity_type,
                "entity_id":    e.entity_id,
                "entity_title": e.entity_title,
                "change_type":  e.change_type.value if e.change_type else None,
                "reason":       e.reason,
                "author":       e.author,
                "old_value":    _safe_json(e.old_value),
                "new_value":    _safe_json(e.new_value),
                "created_at":   e.created_at.isoformat() if e.created_at else None,
                "can_undo":     bool(e.old_value),
            }
            for e in entries
        ],
    }


# ═══════════════════════════════════════════════════════════════════════════════
# VIRAL RULES — Module Quy tắc
# ═══════════════════════════════════════════════════════════════════════════════

def get_rules_panel(db: Session, universe_id: Optional[int] = None) -> list[dict]:
    """
    Returns all ViralRules formatted for the no-code control panel.
    Includes: toggle state, description, numeric params.
    """
    q = db.query(ViralRule).filter(ViralRule.is_active.isnot(None))
    # Global rules (universe_id=None) always included; filter by universe if given
    if universe_id:
        q = q.filter(
            (ViralRule.universe_id == universe_id) | (ViralRule.universe_id.is_(None))
        )
    rules = q.order_by(ViralRule.category, ViralRule.id).all()

    return [
        {
            "id":          r.id,
            "name":        r.title,
            "description": r.description,
            "category":    r.category,
            "is_active":   r.is_active,
            "universe_id": r.universe_id,
            "can_undo":    True,
        }
        for r in rules
    ]


def toggle_rule(
    db: Session,
    rule_id: int,
    is_active: bool,
    author: str = "founder",
) -> dict:
    rule = db.query(ViralRule).filter(ViralRule.id == rule_id).first()
    if not rule:
        return {"ok": False, "message": f"Không tìm thấy rule id={rule_id}"}

    old = {"is_active": rule.is_active}
    rule.is_active = is_active
    db.commit()

    log_change(
        db,
        module="rules",
        change_type=ChangeType.reactivated if is_active else ChangeType.deprecated,
        entity_title=rule.title,
        reason=f"{'Bật' if is_active else 'Tắt'} qua Control Center",
        entity_type="viral_rule",
        entity_id=rule_id,
        old_value=old,
        new_value={"is_active": is_active},
        author=author,
    )

    return {
        "ok": True,
        "rule_id": rule_id,
        "is_active": is_active,
        "message": f"Quy tắc '{rule.title}' đã {'bật' if is_active else 'tắt'}",
    }


def update_rule(
    db: Session,
    rule_id: int,
    fields: dict,
    author: str = "founder",
) -> dict:
    """Update rule name, description, category — no code required."""
    rule = db.query(ViralRule).filter(ViralRule.id == rule_id).first()
    if not rule:
        return {"ok": False, "message": f"Không tìm thấy rule id={rule_id}"}

    # API key "name" maps to model column "title"; "category" must be a valid RuleCategory.
    # old/new are keyed by the ACTUAL column name (not the API key) so that
    # undo_last_change()'s generic setattr(obj, k, v) loop restores the right field.
    _FIELD_MAP = {"name": "title", "description": "description", "category": "category"}
    old = {}
    new = {}
    for k, v in fields.items():
        col = _FIELD_MAP.get(k)
        if not col:
            continue
        if col == "category":
            try:
                v = RuleCategory(v)
            except ValueError:
                return {"ok": False, "message": f"Category không hợp lệ: {v}"}
        old[col] = getattr(rule, col, None)
        setattr(rule, col, v)
        new[col] = v
    db.commit()

    log_change(
        db,
        module="rules",
        change_type=ChangeType.updated,
        entity_title=rule.title,
        reason="Cập nhật qua Control Center",
        entity_type="viral_rule",
        entity_id=rule_id,
        old_value=old,
        new_value=new,
        author=author,
    )

    return {"ok": True, "rule_id": rule_id, "updated": new}


def create_rule(
    db: Session,
    name: str,
    description: str,
    category: str = "general",
    universe_id: Optional[int] = None,
    author: str = "founder",
) -> dict:
    try:
        cat = RuleCategory(category)
    except (ValueError, TypeError):
        cat = RuleCategory.hook  # fallback khi category không hợp lệ (vd. "general")
    rule = ViralRule(
        title=name,
        description=description,
        category=cat,
        universe_id=universe_id,
        is_active=True,
    )
    db.add(rule)
    db.commit()
    db.refresh(rule)

    log_change(
        db,
        module="rules",
        change_type=ChangeType.added,
        entity_title=name,
        reason="Thêm qua Control Center",
        entity_type="viral_rule",
        entity_id=rule.id,
        new_value={"name": name, "description": description, "category": category},
        author=author,
    )

    return {"ok": True, "rule_id": rule.id, "name": name}


# ═══════════════════════════════════════════════════════════════════════════════
# VIRAL FORMULAS — Module Công thức Viral
# ═══════════════════════════════════════════════════════════════════════════════

def get_formulas_panel(db: Session, universe_id: Optional[int] = None) -> list[dict]:
    q = db.query(ViralFormula)
    if universe_id:
        q = q.filter(
            (ViralFormula.universe_id == universe_id) | (ViralFormula.universe_id.is_(None))
        )
    formulas = q.order_by(ViralFormula.is_active.desc(), ViralFormula.id).all()

    return [
        {
            "id":               f.id,
            "name":             f.name,
            "description":      f.psychology_mechanism,
            "content_type":     f.formula_type,
            "is_active":        f.is_active,
            "saturation_level": f.saturation_level if hasattr(f, "saturation_level") else None,
            "weight":           f.weight if hasattr(f, "weight") else None,
            "arc_stages":       f.arc_stages if hasattr(f, "arc_stages") else None,
            "status_label":     _formula_status_label(f),
            "can_undo":         True,
        }
        for f in formulas
    ]


def _formula_status_label(f: ViralFormula) -> str:
    if not f.is_active:
        return "khai_tu"
    sat = getattr(f, "saturation_level", None)
    if sat and sat >= 70:
        return "bao_hoa"
    return "dang_dung"


def set_formula_status(
    db: Session,
    formula_id: int,
    action: str,   # "activate" | "pause" | "kill"
    author: str = "founder",
) -> dict:
    """
    activate → is_active=True
    pause    → is_active=False (có thể kích hoạt lại)
    kill     → is_active=False + saturation_level=100 (khai tử)
    """
    formula = db.query(ViralFormula).filter(ViralFormula.id == formula_id).first()
    if not formula:
        return {"ok": False, "message": f"Không tìm thấy formula id={formula_id}"}

    old: dict = {"is_active": formula.is_active}
    if hasattr(formula, "saturation_level"):
        old["saturation_level"] = formula.saturation_level

    if action == "activate":
        formula.is_active = True
        change_type = ChangeType.reactivated
        label = "kích hoạt lại"
    elif action == "pause":
        formula.is_active = False
        change_type = ChangeType.deprecated
        label = "tạm nghỉ"
    elif action == "kill":
        formula.is_active = False
        if hasattr(formula, "saturation_level"):
            formula.saturation_level = 100
        change_type = ChangeType.removed
        label = "khai tử"
    else:
        return {"ok": False, "message": f"Action không hợp lệ: {action}"}

    new: dict = {"is_active": formula.is_active}
    if hasattr(formula, "saturation_level"):
        new["saturation_level"] = formula.saturation_level

    db.commit()
    log_change(
        db,
        module="formula",
        change_type=change_type,
        entity_title=formula.name,
        reason=f"Trạng thái: {label} qua Control Center",
        entity_type="viral_formula",
        entity_id=formula_id,
        old_value=old,
        new_value=new,
        author=author,
    )

    return {
        "ok": True,
        "formula_id": formula_id,
        "action": action,
        "message": f"Công thức '{formula.name}' đã {label}",
    }


def update_formula(
    db: Session,
    formula_id: int,
    fields: dict,
    author: str = "founder",
) -> dict:
    formula = db.query(ViralFormula).filter(ViralFormula.id == formula_id).first()
    if not formula:
        return {"ok": False, "message": f"Không tìm thấy formula id={formula_id}"}

    ALLOWED = {"name", "description", "weight", "saturation_level", "arc_stages"}
    old = {k: getattr(formula, k, None) for k in fields if k in ALLOWED}
    new = {}
    for k, v in fields.items():
        if k in ALLOWED and hasattr(formula, k):
            setattr(formula, k, v)
            new[k] = v
    db.commit()

    log_change(
        db,
        module="formula",
        change_type=ChangeType.updated,
        entity_title=formula.name,
        reason="Cập nhật qua Control Center",
        entity_type="viral_formula",
        entity_id=formula_id,
        old_value=old,
        new_value=new,
        author=author,
    )

    return {"ok": True, "formula_id": formula_id, "updated": new}


# ═══════════════════════════════════════════════════════════════════════════════
# DÒNG THỜI GIAN — Arc / Timeline control
# ═══════════════════════════════════════════════════════════════════════════════

def get_arc_panel(db: Session, universe_id: int) -> dict:
    universe = db.query(Universe).filter(Universe.id == universe_id).first()
    if not universe:
        return {"error": f"Không tìm thấy Universe id={universe_id}"}

    arc = db.query(MacroArc).filter(MacroArc.universe_id == universe_id).first()
    season = db.query(SeasonArc).filter(SeasonArc.universe_id == universe_id).order_by(SeasonArc.season_number.desc()).first()

    # The real arc is the 6-stage biblical order declared in models/universe.py.
    # This used to be a hardcoded legacy 5-stage list ("troi_day"/"bien_co"), so the
    # Control Center timeline tab could only ever set 2 obsolete stages and could
    # never reach sa_nga / dong_hoang / khai_huyen at all.
    stages = [st.value for st in MACRO_STAGE_ORDER]
    current_stage = arc.current_stage.value if arc and arc.current_stage else "khai_sinh"
    stage_progress = arc.stage_progress_pct if arc and hasattr(arc, "stage_progress_pct") else 0

    return {
        "universe_id":    universe_id,
        "universe_name":  universe.name,
        "episode_count":  universe.episode_count,
        "conflict_level": universe.conflict_level,
        "current_stage":  current_stage,
        "stage_progress": stage_progress,
        "stages":         stages,
        # SeasonArc has no `theme` / `target_end_episode` columns — reading them raised
        # AttributeError and made GET /api/control/universe/{id}/arc answer 500 for every
        # universe that actually has a season row, so the Control Center "Dòng Thời Gian"
        # tab silently rendered an empty card. Use the real columns instead.
        "season": {
            "number":          season.season_number,
            "theme":           season.title,
            "premise":         season.premise,
            "target_episode":  season.end_episode or season.target_episodes,
            "progress":        season.arc_progress,
            "is_complete":     season.is_complete,
        } if season else None,
        "arc_id": arc.id if arc else None,
    }


def update_arc_progress(
    db: Session,
    universe_id: int,
    stage: Optional[str] = None,
    progress_pct: Optional[int] = None,
    conflict_level: Optional[int] = None,
    author: str = "founder",
) -> dict:
    """
    Update arc stage and/or progress for a universe.
    stage: one of khai_sinh / sa_nga / dong_hoang / phuc_sinh / cuc_thinh / khai_huyen
    progress_pct: 0-100
    conflict_level: 0-10
    """
    arc = db.query(MacroArc).filter(MacroArc.universe_id == universe_id).first()
    universe = db.query(Universe).filter(Universe.id == universe_id).first()
    if not universe:
        return {"ok": False, "message": f"Không tìm thấy Universe id={universe_id}"}

    old: dict = {}
    new: dict = {}

    if arc:
        old["current_stage"] = arc.current_stage.value if arc.current_stage else None
        if hasattr(arc, "stage_progress_pct"):
            old["stage_progress_pct"] = arc.stage_progress_pct

        if stage is not None:
            try:
                from models.universe import MacroStage
                arc.current_stage = MacroStage(stage)
                new["current_stage"] = stage
            except ValueError:
                return {"ok": False, "message": f"Giai đoạn không hợp lệ: {stage}"}

        if progress_pct is not None and hasattr(arc, "stage_progress_pct"):
            arc.stage_progress_pct = max(0, min(100, progress_pct))
            new["stage_progress_pct"] = arc.stage_progress_pct

    if conflict_level is not None:
        old["conflict_level"] = universe.conflict_level
        universe.conflict_level = max(0, min(10, conflict_level))
        new["conflict_level"] = universe.conflict_level

    db.commit()

    log_change(
        db,
        module="arc",
        change_type=ChangeType.updated,
        entity_title=f"Arc — {universe.name}",
        reason="Cập nhật Dòng Thời Gian qua Control Center",
        entity_type="macro_arc",
        entity_id=arc.id if arc else None,
        old_value=old,
        new_value=new,
        author=author,
    )

    return {
        "ok": True,
        "universe_id": universe_id,
        "updated": new,
        "message": "Dòng thời gian đã cập nhật",
    }


# ═══════════════════════════════════════════════════════════════════════════════
# EMPLOYEE PERMISSIONS — cấp/thu quyền nhanh cho nhân viên
# ═══════════════════════════════════════════════════════════════════════════════

def get_employee_panel(db: Session, user_id: int) -> dict:
    from models.user import User as UserModel
    user = db.query(UserModel).filter(UserModel.id == user_id).first()
    if not user:
        return {"error": f"Không tìm thấy user id={user_id}"}

    from models.employee_workflow import EmployeeStreak, TaskAssignment, AssignmentStatus
    streak = db.query(EmployeeStreak).filter(EmployeeStreak.user_id == user_id).first()
    completed = db.query(TaskAssignment).filter(
        TaskAssignment.assigned_to_id == user_id,
        TaskAssignment.status == AssignmentStatus.completed,
    ).count()
    total = db.query(TaskAssignment).filter(TaskAssignment.assigned_to_id == user_id).count()

    return {
        "user_id":          user.id,
        "username":         user.username,
        "full_name":        user.full_name,
        "role":             user.role.value if user.role else None,
        "company_tier":     user.company_tier,
        "is_active":        user.is_active,
        "streak_days":      streak.current_streak if streak else 0,
        "level_score":      streak.level_score if streak else 0,
        "completion_rate":  round(completed / total * 100) if total else 0,
        "completed_tasks":  completed,
        "total_tasks":      total,
    }


def update_employee_tier(
    db: Session,
    user_id: int,
    new_tier: int,
    author: str = "founder",
) -> dict:
    from models.user import User as UserModel
    user = db.query(UserModel).filter(UserModel.id == user_id).first()
    if not user:
        return {"ok": False, "message": f"Không tìm thấy user id={user_id}"}

    old = {"company_tier": user.company_tier}
    user.company_tier = max(1, min(4, new_tier))
    db.commit()

    log_change(
        db,
        module="employee",
        change_type=ChangeType.updated,
        entity_title=f"Nhân viên: {user.username}",
        reason=f"Thay đổi cấp độ: {old['company_tier']} → {new_tier}",
        entity_type="user",
        entity_id=user_id,
        old_value=old,
        new_value={"company_tier": user.company_tier},
        author=author,
    )

    return {
        "ok": True,
        "user_id": user_id,
        "company_tier": user.company_tier,
        "message": f"Đã cập nhật cấp độ cho {user.username} → Cấp {user.company_tier}",
    }


# Tier defaults — what each tier can do if no explicit permissions set
_TIER_DEFAULTS: dict[int, dict] = {
    1: {"caption": True, "thumbnail": True, "timeline": True, "schedule": True, "rules": True, "formulas": True, "universe_assignment": True},
    2: {"caption": True, "thumbnail": True, "timeline": False, "schedule": True, "rules": False, "formulas": False, "universe_assignment": True},
    3: {"caption": True, "thumbnail": False, "timeline": False, "schedule": False, "rules": False, "formulas": False, "universe_assignment": False},
    4: {"caption": False, "thumbnail": False, "timeline": False, "schedule": False, "rules": False, "formulas": False, "universe_assignment": False},
}

PERMISSION_KEYS = ["caption", "thumbnail", "timeline", "schedule", "rules", "formulas", "universe_assignment"]


# ── Menu visibility permission layer ──────────────────────────────────────────
# Đồng bộ với frontend/src/lib/menuSchema.js (single source of truth bên FE).
# 47 menu paths (loại /admin, /settings, /control — đã role-gated).
_MENU_GROUPS = [
    {"id": "nav",        "label": "Chính",                 "items": ["/", "/workspace", "/planning", "/guide"]},
    {"id": "ai",         "label": "Hệ Thống AI",           "items": ["/workflow", "/orchestrator", "/training", "/observe", "/indicator", "/canvas", "/department", "/open", "/pool"]},
    {"id": "universe",   "label": "Thiết Kế Vũ Trụ",       "items": ["/universe", "/audience", "/power", "/evolution", "/arc", "/calendar", "/society", "/library", "/memory", "/drama", "/sociology", "/timeline", "/truth"]},
    {"id": "production", "label": "Sản Xuất",              "items": ["/production", "/formula", "/technique", "/thumbnail"]},
    {"id": "data",       "label": "Dữ Liệu & Phân Phối",   "items": ["/distribution", "/analytics", "/graph", "/platform", "/events", "/community"]},
    {"id": "ops",        "label": "Học Tập & Vận Hành",    "items": ["/learning", "/academy", "/trail", "/voice", "/failure", "/compliance", "/budget", "/tech", "/sop", "/employee", "/review"]},
]
MENU_KEYS: list[str] = [p for g in _MENU_GROUPS for p in g["items"]]
ALL_PERM_KEYS = MENU_KEYS + PERMISSION_KEYS


def _group_path_set(gid: str) -> set:
    for g in _MENU_GROUPS:
        if g["id"] == gid:
            return set(g["items"])
    return set()


# Menu mặc định BẬT cho từng tier — layered superset: T4 ⊂ T3 ⊂ T2 ⊂ T1
_ALL_MENU_ON = set(MENU_KEYS)
# Tier 4 (NV phổ thông) — vừa phải: làm việc + học + vận hành cơ bản
_T4_MENU_ON = {
    "/", "/workspace", "/planning", "/guide",
    "/learning", "/academy", "/employee",
    "/production", "/distribution", "/analytics", "/sop", "/pool",
}
# Tier 3 (NV cao cấp) — thêm universe cơ bản + cộng đồng + sự kiện + trail
_T3_MENU_ON = _T4_MENU_ON | {
    "/trail", "/universe", "/library", "/thumbnail", "/community", "/events",
}
# Tier 2 (NV chủ chốt) — rộng: + AI + production sâu + data sâu + universe vừa + ops sâu
# (giữ OFF các lớp universe sâu: /power /evolution /society /drama /sociology /timeline /truth)
_T2_MENU_ON = _T3_MENU_ON | _group_path_set("ai") | {
    "/formula", "/technique", "/graph", "/platform",
    "/audience", "/arc", "/calendar",
    "/voice", "/failure", "/compliance", "/budget", "/tech", "/review",
}


def _menu_defaults(on_set: set) -> dict:
    return {p: (p in on_set) for p in MENU_KEYS}


_MENU_TIER_DEFAULTS: dict[int, dict] = {
    1: _menu_defaults(_ALL_MENU_ON),
    2: _menu_defaults(_T2_MENU_ON),
    3: _menu_defaults(_T3_MENU_ON),
    4: _menu_defaults(_T4_MENU_ON),
}


def _parse_perms_raw(raw_json: Optional[str]) -> dict:
    """
    Parse user.permissions JSON → {'menus': {}, 'features': {}}.
    Backward-compat: JSON cũ lưu flat feature keys → gộp vào features.
    """
    menus: dict = {}
    features: dict = {}
    if raw_json:
        data = safe_json_loads(raw_json, {}) or {}
        if isinstance(data, dict):
            m = data.get("menus")
            if isinstance(m, dict):
                menus = {k: bool(v) for k, v in m.items() if k in MENU_KEYS}
            f = data.get("features")
            if isinstance(f, dict):
                features = {k: bool(v) for k, v in f.items() if k in PERMISSION_KEYS}
            elif "features" not in data:
                # legacy flat: mọi key (trừ 'menus') là feature override
                for k, v in data.items():
                    if k == "menus":
                        continue
                    if k in PERMISSION_KEYS:
                        features[k] = bool(v)
    return {"menus": menus, "features": features}


def _merged_perms(tier: int, overrides: dict) -> dict:
    menu_def = dict(_MENU_TIER_DEFAULTS.get(tier, _MENU_TIER_DEFAULTS[4]))
    feat_def = dict(_TIER_DEFAULTS.get(tier, _TIER_DEFAULTS[4]))
    return {
        "menus":   {**menu_def, **(overrides.get("menus") or {})},
        "features": {**feat_def, **(overrides.get("features") or {})},
    }


def get_employee_permissions(db: Session, user_id: int) -> dict:
    """
    Trả về permission set merge cho 1 user:
      - tier defaults (menus + features)
      + explicit overrides từ user.permissions JSON.

    Trả về cả dạng structured (permissions/overrides theo {menus,features})
    lẫn flat legacy (effective/tier_defaults/overrides flat features) để
    Control Center (đọc .effective/.tier_defaults) vẫn hoạt động.
    """
    from models.user import User as UserModel
    user = db.query(UserModel).filter(UserModel.id == user_id).first()
    if not user:
        return {"error": f"Không tìm thấy user id={user_id}"}

    tier = user.company_tier or 4
    overrides = _parse_perms_raw(user.permissions)
    merged = _merged_perms(tier, overrides)

    feat_default = dict(_TIER_DEFAULTS.get(tier, _TIER_DEFAULTS[4]))
    menu_default = dict(_MENU_TIER_DEFAULTS.get(tier, _MENU_TIER_DEFAULTS[4]))

    return {
        "user_id":      user.id,
        "username":     user.username,
        "full_name":    user.full_name,
        "role":         user.role.value if user.role else None,
        "company_tier": tier,
        "tier_label":   {1: "Founder", 2: "Nhân sự chủ chốt", 3: "Nhân viên cao cấp", 4: "Nhân viên phổ thông"}.get(tier, "?"),
        # Structured — tab Phân quyền dùng
        "permissions":    merged,
        "menu_overrides": overrides["menus"],
        "menu_tier_defaults": menu_default,
        # Flat legacy — Control Center employee tab dùng
        "effective":      merged["features"],
        "overrides":      overrides["features"],
        "tier_defaults":  feat_default,
    }


def list_users_with_permissions(db: Session) -> list[dict]:
    """Tất cả shadow user kèm permission merge (cho tab Phân quyền)."""
    from models.user import User as UserModel
    users = db.query(UserModel).order_by(UserModel.id).all()
    out = []
    for u in users:
        tier = u.company_tier or 4
        overrides = _parse_perms_raw(u.permissions)
        merged = _merged_perms(tier, overrides)
        out.append({
            "id":            u.id,
            "username":      u.username,
            "full_name":     u.full_name,
            "role":          u.role.value if u.role else None,
            "company_tier":  tier,
            "is_active":     u.is_active,
            "permissions":   merged,
        })
    return out


def set_employee_permissions(
    db: Session,
    user_id: int,
    permissions: dict,
    author: str = "founder",
) -> dict:
    """
    Set explicit per-feature / per-menu permission overrides cho 1 user.

    Chấp nhận 2 dạng:
      - Structured: {"menus": {"/universe": False, ...}, "features": {"caption": True, ...}}
      - Flat legacy (Control Center): {"caption": True, "timeline": None}  (chỉ features)

    Pass None cho 1 key → reset key đó về tier default.
    """
    from models.user import User as UserModel
    user = db.query(UserModel).filter(UserModel.id == user_id).first()
    if not user:
        return {"ok": False, "message": f"Không tìm thấy user id={user_id}"}

    old_raw = _parse_perms_raw(user.permissions)
    new_menus = dict(old_raw["menus"])
    new_feats = dict(old_raw["features"])

    body = permissions or {}
    is_structured = isinstance(body, dict) and ("menus" in body or "features" in body)

    def _apply(items: dict, allowed: list[str], target: dict) -> None:
        for k, v in items.items():
            if k not in allowed:
                continue
            if v is None:
                target.pop(k, None)   # reset to tier default
            else:
                target[k] = bool(v)

    if is_structured:
        _apply(body.get("menus") or {}, MENU_KEYS, new_menus)
        _apply(body.get("features") or {}, PERMISSION_KEYS, new_feats)
    else:
        _apply(body, PERMISSION_KEYS, new_feats)

    new_raw: dict = {}
    if new_menus:
        new_raw["menus"] = new_menus
    if new_feats:
        new_raw["features"] = new_feats

    user.permissions = json.dumps(new_raw, ensure_ascii=False) if new_raw else None
    db.commit()

    log_change(
        db,
        module="employee",
        change_type=ChangeType.updated,
        entity_title=f"Quyền hạn: {user.username}",
        reason="Cập nhật quyền hạn qua Control Center",
        entity_type="user",
        entity_id=user_id,
        old_value=old_raw,
        new_value=new_raw,
        author=author,
    )

    return {
        "ok": True,
        "user_id": user_id,
        "permissions_saved": new_raw,
        "message": f"Đã cập nhật quyền hạn cho {user.username}",
    }


# ═══════════════════════════════════════════════════════════════════════════════
# CREATE FORMULA — Thêm công thức viral mới từ Control Center
# ═══════════════════════════════════════════════════════════════════════════════

def create_formula(
    db: Session,
    name: str,
    description: str,
    content_type: Optional[str] = None,
    arc_stages: Optional[list] = None,
    universe_id: Optional[int] = None,
    author: str = "founder",
) -> dict:
    try:
        ftype = FormulaType(content_type)
    except (ValueError, TypeError):
        ftype = FormulaType.structure  # fallback khi content_type rỗng/không hợp lệ
    formula = ViralFormula(
        name=name,
        psychology_mechanism=description,
        formula_type=ftype,
        arc_stages=arc_stages or [],
        universe_id=universe_id,
        is_active=True,
    )
    if hasattr(formula, "weight"):
        formula.weight = 1.0
    if hasattr(formula, "saturation_level"):
        formula.saturation_level = 0
    db.add(formula)
    db.commit()
    db.refresh(formula)

    log_change(
        db,
        module="formula",
        change_type=ChangeType.added,
        entity_title=name,
        reason="Thêm công thức mới qua Control Center",
        entity_type="viral_formula",
        entity_id=formula.id,
        new_value={"name": name, "description": description, "content_type": content_type},
        author=author,
    )

    return {"ok": True, "formula_id": formula.id, "name": name}


# ═══════════════════════════════════════════════════════════════════════════════
# SCRIPT PREVIEW — Xem trước kịch bản tập tiếp theo sẽ trông như thế nào
# Không gọi Gemini generation thật — chỉ tổng hợp từ dữ liệu hiện có
# ═══════════════════════════════════════════════════════════════════════════════

def get_script_preview(db: Session, universe_id: int) -> dict:
    """
    BƯỚC 2: Preview kịch bản tập tiếp theo DỰA TRÊN trạng thái hiện tại.
    Không gọi AI — tổng hợp từ arc state, active formulas, active rules,
    top archetype, emotion stage.

    Returns a structured 'preview card' the UI can render.
    """
    universe = db.query(Universe).filter(Universe.id == universe_id).first()
    if not universe:
        return {"error": f"Không tìm thấy Universe id={universe_id}"}

    next_ep = universe.episode_count + 1

    # Arc state
    arc = db.query(MacroArc).filter(MacroArc.universe_id == universe_id).first()
    current_stage = arc.current_stage.value if arc and arc.current_stage else "khai_sinh"
    progress = getattr(arc, "stage_progress_pct", 0) if arc else 0

    # Top 2 active formulas (for this arc_stage)
    all_formulas = db.query(ViralFormula).filter(ViralFormula.is_active == True).all()
    stage_formulas = [
        f for f in all_formulas
        if not getattr(f, "arc_stages", None) or current_stage in (getattr(f, "arc_stages", []) or [])
    ][:2]

    # Active rules count
    active_rules_count = db.query(ViralRule).filter(ViralRule.is_active == True).count()

    # Characters alive
    from models.universe import UniverseCharacter
    alive_chars = db.query(UniverseCharacter).filter(
        UniverseCharacter.universe_id == universe_id,
        UniverseCharacter.is_alive == True,
    ).all()

    # Conflict signal
    conflict = universe.conflict_level or 0
    if conflict >= 8:
        conflict_label = "Cao trào cực điểm — xung đột bùng nổ"
    elif conflict >= 5:
        conflict_label = "Căng thẳng tăng — drama leo thang"
    elif conflict >= 3:
        conflict_label = "Mâu thuẫn âm ỉ — bí ẩn xuất hiện"
    else:
        conflict_label = "Bình lặng — xây dựng thế giới"

    # Reuse the model's label table instead of a partial copy: the local map was
    # missing sa_nga / dong_hoang / khai_huyen, so a universe in any of those three
    # stages had the raw slug printed in the preview card.
    from models.universe import MacroStage, _MACRO_STAGE_LABELS
    stage_labels = {st.value: _MACRO_STAGE_LABELS[st][0] for st in MacroStage}

    return {
        "universe_id":   universe_id,
        "universe_name": universe.name,
        "next_episode":  next_ep,
        "preview": {
            "arc_stage":       stage_labels.get(current_stage, current_stage),
            "stage_progress":  f"{progress}%",
            "conflict_signal": conflict_label,
            "conflict_level":  conflict,
            "active_formulas": [{"id": f.id, "name": f.name} for f in stage_formulas],
            "active_rules_count": active_rules_count,
            "alive_characters":   [{"name": c.name, "role": c.role.value if c.role else None} for c in alive_chars[:5]],
            "expected_mood":  _stage_to_mood(current_stage, conflict),
            "summary": (
                f"Tập {next_ep} sẽ tiếp tục giai đoạn {stage_labels.get(current_stage, current_stage)} "
                f"({progress}%), mức xung đột {conflict}/10. "
                f"{conflict_label}. "
                f"{'Áp dụng: ' + ', '.join(f.name for f in stage_formulas) if stage_formulas else 'Chưa có công thức phù hợp.'}"
            ),
        },
        "note": "Preview tổng hợp từ dữ liệu hiện tại — chưa gọi AI. Nhấn [Tạo kịch bản] để AI sinh kịch bản thật.",
    }


def _stage_to_mood(stage: str, conflict: int) -> str:
    moods = {
        "khai_sinh":  "Tò mò · Khám phá · Kỳ diệu",
        "sa_nga":     "Sốc · Phản bội · Không thể rời mắt",
        "dong_hoang": "Bàng hoàng · Lo sợ · Đau đớn · Đồng cảm",
        "phuc_sinh":  "Hy vọng · Vượt qua · Cảm xúc dâng trào",
        "cuc_thinh":  "Đỉnh cao · Ngưỡng mộ · Ganh tị",
        "khai_huyen": "Mãn nguyện · Chuyển hóa · Kết tinh",
        # Legacy stages, kept so old rows still render a mood.
        "troi_day":   "Quyết tâm · Hào hứng · Thử thách",
        "bien_co":    "Bàng hoàng · Lo sợ · Đau đớn",
    }
    base = moods.get(stage, "Trung tính")
    if conflict >= 7:
        return base + " · DRAMA CAO"
    return base

