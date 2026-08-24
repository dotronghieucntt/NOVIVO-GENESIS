"""
NOVIVO GENESIS — Observability Layer Service

"Kính hiển vi của hệ thống" — mày thấy hệ thống đang biết gì,
đang học gì, đang thay đổi thế nào, và thay đổi đó tốt hay xấu.

3 tầng quan sát:
  Layer 1 — Health Snapshot  : tổng sức khỏe tất cả module ngay lúc này
  Layer 2 — Evolution Report : so sánh kỳ này vs kỳ trước (delta)
  Layer 3 — DNA Diff         : danh sách thay đổi cụ thể (changelog)

Founder Override:
  Mày nói tự nhiên → AI parse → áp dụng thay đổi → ghi vào ChangeLog
  "Công thức F003 đang làm mất bản sắc, giảm weight xuống"
  → update ViralFormula.weight + log 'founder_override'
"""

import json
import logging
from datetime import datetime, timezone, timedelta
from utils.json_helpers import safe_json_loads
from typing import Optional
from sqlalchemy.orm import Session
from sqlalchemy import func, and_, or_

from models.universe import (
    Universe, Episode, EpisodeStatus,
    ViralRule, ViralFormula, CinematicTechnique,
    PlatformRule,
    FounderVoiceEntry, FailureEntry,
    SystemChangeLog, ChangeType,
    PerformanceMetric,
)
from services.gemini_service import generate_text

logger = logging.getLogger(__name__)


# ─── Helper: log a change ──────────────────────────────────────────────────────
def log_change(
    db: Session,
    module: str,
    change_type: ChangeType,
    entity_title: str,
    reason: str = "",
    entity_type: str = "",
    entity_id: Optional[int] = None,
    old_value: Optional[dict] = None,
    new_value: Optional[dict] = None,
    author: str = "system",
) -> SystemChangeLog:
    entry = SystemChangeLog(
        module       = module,
        entity_type  = entity_type,
        entity_id    = entity_id,
        entity_title = entity_title,
        change_type  = change_type,
        old_value    = json.dumps(old_value, ensure_ascii=False) if old_value else None,
        new_value    = json.dumps(new_value, ensure_ascii=False) if new_value else None,
        reason       = reason,
        author       = author,
    )
    db.add(entry)
    db.commit()
    db.refresh(entry)
    return entry


# ─── MODULE DEFINITIONS ────────────────────────────────────────────────────────
# Each module: name, description, threshold for warning/ok

_MODULE_THRESHOLDS = {
    "rules":    {"min_ok": 1,  "min_warn": 1},
    "library":  {"min_ok": 5,  "min_warn": 1},
    "formula":  {"min_ok": 3,  "min_warn": 1},
    "technique":{"min_ok": 3,  "min_warn": 1},
    "platform": {"min_ok": 4,  "min_warn": 1},
    "voice":    {"min_ok": 3,  "min_warn": 1},
    "failure":  {"min_ok": 5,  "min_warn": 1},
    "universe": {"min_ok": 1,  "min_warn": 1},
}


def _status(count: int, module_key: str) -> str:
    t = _MODULE_THRESHOLDS.get(module_key, {"min_ok": 1, "min_warn": 1})
    if count >= t["min_ok"]:  return "ok"
    if count >= t["min_warn"]: return "warning"
    return "critical"


# ─── LAYER 1: HEALTH SNAPSHOT ─────────────────────────────────────────────────

def _ai_provider_health() -> dict:
    """Which AI actually answers right now, and why."""
    from services import claude_service, gemini_service
    from services.settings_service import get_str

    try:
        claude = claude_service.auth_status()
    except Exception:
        claude = {"configured": False, "key_rejected": False, "provider": "", "retry_in_seconds": 0}

    gemini_key = bool(gemini_service.settings.GEMINI_API_KEY) or _gemini_key_in_db()
    preferred = (get_str("ai_provider", "gemini") or "gemini").lower()

    if preferred == "claude" and claude.get("key_rejected"):
        return {
            "status": "warning",
            "preferred": "claude",
            "effective": "gemini" if gemini_key else "none",
            "note": (
                "Anthropic key bị từ chối (401) — mọi lệnh AI đang chạy bằng Gemini. "
                "Vào Cài đặt > Test Claude để kiểm tra lại key."
            ),
            "retry_in_seconds": claude.get("retry_in_seconds", 0),
        }
    if preferred == "claude" and not claude.get("configured"):
        return {
            "status": "warning",
            "preferred": "claude",
            "effective": "gemini" if gemini_key else "none",
            "note": "Chưa có Anthropic key — đang dùng Gemini.",
            "retry_in_seconds": 0,
        }
    if not gemini_key and not claude.get("configured"):
        return {
            "status": "critical",
            "preferred": preferred,
            "effective": "none",
            "note": "Chưa cấu hình API key nào — toàn bộ tính năng AI không chạy được.",
            "retry_in_seconds": 0,
        }
    return {
        "status": "healthy",
        "preferred": preferred,
        "effective": preferred,
        "note": "",
        "retry_in_seconds": 0,
    }


def _gemini_key_in_db() -> bool:
    try:
        from services.settings_service import get_str
        return bool(get_str("gemini_api_key", ""))
    except Exception:
        return False


def get_health_snapshot(db: Session) -> dict:
    """
    Full system health right now — counts + status per module.
    Also includes universe readiness breakdown.
    """
    # Global module counts
    rules_count     = db.query(ViralRule).filter(ViralRule.is_active == True).count()
    formula_count   = db.query(ViralFormula).filter(ViralFormula.is_active == True).count()
    technique_count = db.query(CinematicTechnique).filter(CinematicTechnique.is_active == True).count()
    platform_count  = db.query(PlatformRule).filter(PlatformRule.is_active == True).count()
    voice_count     = db.query(FounderVoiceEntry).filter(FounderVoiceEntry.is_active == True).count()
    failure_count   = db.query(FailureEntry).filter(FailureEntry.is_active == True).count()
    universe_count  = db.query(Universe).count()
    episode_count   = db.query(Episode).count()

    # ChromaDB library — only FounderVoiceEntry and FailureEntry have chroma_id
    chroma_indexed = (
        db.query(FounderVoiceEntry).filter(FounderVoiceEntry.chroma_id != None, FounderVoiceEntry.is_active == True).count()
        + db.query(FailureEntry).filter(FailureEntry.chroma_id != None, FailureEntry.is_active == True).count()
    )

    # Universe readiness summary
    from services.graph_service import audit_all
    universe_reports = audit_all(db)
    ready_count   = sum(1 for r in universe_reports if r["readiness"] == "ready")
    warning_count = sum(1 for r in universe_reports if r["readiness"] == "warning")
    blocked_count = sum(1 for r in universe_reports if r["readiness"] == "blocked")

    # Last system change
    last_change = db.query(SystemChangeLog).order_by(SystemChangeLog.created_at.desc()).first()

    modules = [
        {
            "key":    "rules",
            "label":  "Bộ Luật Máu",
            "count":  rules_count,
            "unit":   "rules",
            "status": _status(rules_count, "rules"),
            "note":   "Rule toàn cầu đang active",
        },
        {
            "key":    "formula",
            "label":  "Công Thức Viral",
            "count":  formula_count,
            "unit":   "công thức",
            "status": _status(formula_count, "formula"),
            "note":   "Công thức được index vào RAG",
        },
        {
            "key":    "technique",
            "label":  "Kỹ Xảo Điện Ảnh",
            "count":  technique_count,
            "unit":   "kỹ xảo",
            "status": _status(technique_count, "technique"),
            "note":   "Kỹ xảo được index vào RAG",
        },
        {
            "key":    "platform",
            "label":  "Thuật Toán Nền Tảng",
            "count":  platform_count,
            "unit":   "rules",
            "status": _status(platform_count, "platform"),
            "note":   "Rules platform đang active",
        },
        {
            "key":    "voice",
            "label":  "Tiếng Nói Founder",
            "count":  voice_count,
            "unit":   "entries",
            "status": _status(voice_count, "voice"),
            "note":   "Triết lý thẩm mỹ được ghi nhận",
        },
        {
            "key":    "failure",
            "label":  "Thư Viện Thất Bại",
            "count":  failure_count,
            "unit":   "entries",
            "status": _status(failure_count, "failure"),
            "note":   "Post-mortem được RAG-index",
        },
        {
            "key":    "universe",
            "label":  "Vũ Trụ Nội Dung",
            "count":  universe_count,
            "unit":   "vũ trụ",
            "status": "ok" if universe_count > 0 else "critical",
            "note":   f"{ready_count} ready · {warning_count} warning · {blocked_count} blocked",
        },
        {
            "key":    "rag",
            "label":  "Vector Database",
            "count":  chroma_indexed,
            "unit":   "entries",
            "status": _status(chroma_indexed, "library"),
            "note":   "Tổng entries đã được ChromaDB index",
        },
    ]

    critical_count = sum(1 for m in modules if m["status"] == "critical")
    warning_mod_count = sum(1 for m in modules if m["status"] == "warning")

    # AI provider health. A rejected Anthropic key used to be completely invisible:
    # every call silently fell back to Gemini, so the founder kept believing the
    # configured Claude model was doing the work. Surface it here.
    ai_provider = _ai_provider_health()
    if ai_provider["status"] != "healthy" and critical_count == 0:
        warning_mod_count += 1

    # FFmpeg is the one external binary the whole Production stage depends on.
    # Without it no video can be assembled, so say so up front rather than letting
    # each pipeline run discover it.
    import shutil as _shutil
    import os as _os
    ffmpeg_installed = _shutil.which(_os.environ.get("FFMPEG_BIN", "ffmpeg")) is not None
    if not ffmpeg_installed and critical_count == 0:
        warning_mod_count += 1

    return {
        "system_status": "critical" if critical_count > 0 else ("warning" if warning_mod_count > 0 else "healthy"),
        "ai_provider": ai_provider,
        "ffmpeg_installed": ffmpeg_installed,
        "modules": modules,
        "universe_summary": {
            "total":   universe_count,
            "ready":   ready_count,
            "warning": warning_count,
            "blocked": blocked_count,
        },
        "episode_count": episode_count,
        "rag_total":     chroma_indexed,
        "last_change":   last_change.created_at.isoformat() if last_change else None,
        "generated_at":  datetime.now(timezone.utc).isoformat(),
    }


# ─── LAYER 2: EVOLUTION REPORT ────────────────────────────────────────────────

def _count_created_in_window(db, model, start: datetime, end: datetime,
                              active_col=None) -> int:
    """Count rows created between start and end."""
    q = db.query(func.count(model.id)).filter(
        model.created_at >= start,
        model.created_at < end,
    )
    if active_col is not None:
        q = q.filter(active_col == True)
    return q.scalar() or 0


def get_evolution_report(db: Session, days: int = 7) -> dict:
    """
    Compare this period (last N days) vs previous period (N days before that).
    Returns deltas per module + performance trend.
    """
    now   = datetime.now(timezone.utc)
    end   = now
    start = now - timedelta(days=days)
    prev_start = start - timedelta(days=days)

    def delta(model, active_col=None):
        this  = _count_created_in_window(db, model, start, end, active_col)
        prev  = _count_created_in_window(db, model, prev_start, start, active_col)
        return {"this": this, "prev": prev, "delta": this - prev}

    rules_d     = delta(ViralRule,          ViralRule.is_active)
    formula_d   = delta(ViralFormula,       ViralFormula.is_active)
    technique_d = delta(CinematicTechnique, CinematicTechnique.is_active)
    platform_d  = delta(PlatformRule,       PlatformRule.is_active)
    voice_d     = delta(FounderVoiceEntry,  FounderVoiceEntry.is_active)
    failure_d   = delta(FailureEntry,       FailureEntry.is_active)
    episode_d   = delta(Episode)

    # Change log activity this period
    changelog_count = db.query(func.count(SystemChangeLog.id)).filter(
        SystemChangeLog.created_at >= start,
    ).scalar() or 0

    # Founder overrides this period
    override_count = db.query(func.count(SystemChangeLog.id)).filter(
        SystemChangeLog.created_at >= start,
        SystemChangeLog.change_type == ChangeType.founder_override,
    ).scalar() or 0

    # Episode performance this period (avg retention + views from PerformanceMetric)
    perf_q = db.query(
        func.avg(PerformanceMetric.retention_30s),
        func.avg(PerformanceMetric.views),
    ).filter(
        PerformanceMetric.scraped_at >= start,
        PerformanceMetric.retention_30s != None,
    )
    perf_row = perf_q.first()
    avg_retention_this = round(float(perf_row[0]), 1) if perf_row and perf_row[0] else None
    avg_views_this     = int(perf_row[1]) if perf_row and perf_row[1] else None

    prev_perf_q = db.query(
        func.avg(PerformanceMetric.retention_30s),
        func.avg(PerformanceMetric.views),
    ).filter(
        PerformanceMetric.scraped_at >= prev_start,
        PerformanceMetric.scraped_at < start,
        PerformanceMetric.retention_30s != None,
    )
    prev_perf = prev_perf_q.first()
    avg_retention_prev = round(float(prev_perf[0]), 1) if prev_perf and prev_perf[0] else None
    avg_views_prev     = int(prev_perf[1]) if prev_perf and prev_perf[1] else None

    return {
        "period_days": days,
        "period_start": start.isoformat(),
        "period_end":   end.isoformat(),
        "knowledge_growth": {
            "rules":     rules_d,
            "formula":   formula_d,
            "technique": technique_d,
            "platform":  platform_d,
            "voice":     voice_d,
            "failure":   failure_d,
            "episodes":  episode_d,
        },
        "system_activity": {
            "total_changes":     changelog_count,
            "founder_overrides": override_count,
        },
        "performance": {
            "avg_retention_this": avg_retention_this,
            "avg_retention_prev": avg_retention_prev,
            "retention_delta":    round(avg_retention_this - avg_retention_prev, 1)
                                  if avg_retention_this and avg_retention_prev else None,
            "avg_views_this":     avg_views_this,
            "avg_views_prev":     avg_views_prev,
        },
        "summary_line": _build_evolution_summary(
            rules_d, formula_d, failure_d, voice_d, episode_d, days
        ),
    }


def _build_evolution_summary(rules_d, formula_d, failure_d, voice_d, episode_d, days) -> str:
    parts = []
    if rules_d["delta"] > 0:   parts.append(f"+{rules_d['delta']} rule mới")
    if rules_d["delta"] < 0:   parts.append(f"{rules_d['delta']} rule bị xóa")
    if formula_d["delta"] > 0: parts.append(f"+{formula_d['delta']} công thức")
    if failure_d["delta"] > 0: parts.append(f"+{failure_d['delta']} bài học thất bại")
    if voice_d["delta"] > 0:   parts.append(f"+{voice_d['delta']} triết lý Founder")
    if episode_d["delta"] > 0: parts.append(f"+{episode_d['delta']} tập mới")
    if not parts:
        return f"Không có thay đổi nào trong {days} ngày qua."
    return f"Trong {days} ngày qua: " + " · ".join(parts) + "."


# ─── LAYER 3: DNA DIFF ────────────────────────────────────────────────────────

def get_dna_diff(db: Session, days: int = 7, limit: int = 50) -> dict:
    """
    Exact changelog — what changed, when, why.
    Grouped by module for readability.
    """
    since = datetime.now(timezone.utc) - timedelta(days=days)
    entries = (
        db.query(SystemChangeLog)
        .filter(SystemChangeLog.created_at >= since)
        .order_by(SystemChangeLog.created_at.desc())
        .limit(limit)
        .all()
    )

    grouped: dict[str, list] = {}
    for e in entries:
        grouped.setdefault(e.module, []).append({
            "id":           e.id,
            "entity_title": e.entity_title,
            "entity_type":  e.entity_type,
            "entity_id":    e.entity_id,
            "change_type":  e.change_type.value,
            "reason":       e.reason,
            "author":       e.author,
            "old_value":    safe_json_loads(e.old_value),
            "new_value":    safe_json_loads(e.new_value),
            "created_at":   e.created_at.isoformat(),
        })

    # Stats
    by_type: dict[str, int] = {}
    for e in entries:
        by_type[e.change_type.value] = by_type.get(e.change_type.value, 0) + 1

    return {
        "period_days": days,
        "total":       len(entries),
        "by_change_type": by_type,
        "by_module":   grouped,
    }


# ─── FOUNDER OVERRIDE ─────────────────────────────────────────────────────────

_OVERRIDE_PROMPT = """
Mày là AI phân tích lệnh override của Founder trong hệ thống NOVIVO GENESIS.
Founder vừa nói một điều về hệ thống. Mày cần phân tích:

1. module: module nào bị ảnh hưởng? (rules/formula/technique/platform/voice/failure)
2. action: hành động cần làm? (reduce_weight/increase_weight/deprecate/reactivate/add_failure/add_voice/update_rule)
3. target: tên cụ thể của entity bị ảnh hưởng (nếu có)
4. reason: tóm tắt lý do Founder nêu (1-2 câu)
5. never_again: cụm từ/pattern cần ghi vào Failure Library (nếu có)
6. voice_note: triết lý cần ghi vào Founder Voice (nếu có)
7. summary: tóm tắt cho Founder biết hệ thống sẽ làm gì

Trả về JSON hợp lệ, không text thừa.
Schema:
{
  "module": "...",
  "action": "...",
  "target": "...",
  "reason": "...",
  "never_again": null hoặc "...",
  "voice_note": null hoặc "...",
  "summary": "..."
}
"""


async def parse_founder_override(observation: str) -> dict:
    """Parse a founder's natural language override command into structured action."""
    prompt = f"Founder nói: \"{observation}\"\n\nPhân tích và trả về JSON:"
    try:
        raw = await generate_text(
            prompt,
            system_instruction=_OVERRIDE_PROMPT,
            temperature=0.2,
        )
        import re
        match = re.search(r'\{.*\}', raw, re.DOTALL)
        if match:
            return {"ok": True, "parsed": json.loads(match.group()), "raw": observation}
        return {"ok": False, "error": "Không parse được JSON", "raw": raw}
    except Exception as e:
        return {"ok": False, "error": str(e)}


def apply_founder_override(db: Session, parsed: dict, author: str = "founder") -> dict:
    """
    Apply a parsed override — update weights, deprecate, or just log.
    Handles: formula, rules, technique, platform, voice modules.
    Returns list of actions taken.
    """
    actions = []
    action   = parsed.get("action", "")
    target   = parsed.get("target", "")
    reason   = parsed.get("reason", "")
    module   = parsed.get("module", "")

    # ── FORMULA: reduce_weight / increase_weight / deprecate ─────────────────
    if module == "formula" and target:
        formula = db.query(ViralFormula).filter(
            ViralFormula.title.ilike(f"%{target}%"),
        ).first()
        if formula:
            if action in ("reduce_weight", "increase_weight"):
                old_w = formula.weight
                delta = -1 if action == "reduce_weight" else 1
                formula.weight = max(1, min(10, (formula.weight or 5) + delta))
                db.commit()
                log_change(db, module="formula", change_type=ChangeType.founder_override,
                           entity_type="ViralFormula", entity_id=formula.id,
                           entity_title=formula.title,
                           old_value={"weight": old_w},
                           new_value={"weight": formula.weight},
                           reason=reason, author=author)
                actions.append(f"Weight của '{formula.title}': {old_w} → {formula.weight}")
            elif action == "deprecate":
                formula.is_active = False
                db.commit()
                log_change(db, module="formula", change_type=ChangeType.deprecated,
                           entity_type="ViralFormula", entity_id=formula.id,
                           entity_title=formula.title, reason=reason, author=author)
                actions.append(f"Đã đánh dấu formula '{formula.title}' là BÃO HÒA")
            elif action == "reactivate":
                formula.is_active = True
                db.commit()
                log_change(db, module="formula", change_type=ChangeType.reactivated,
                           entity_type="ViralFormula", entity_id=formula.id,
                           entity_title=formula.title, reason=reason, author=author)
                actions.append(f"Đã kích hoạt lại formula '{formula.title}'")
        else:
            actions.append(f"Không tìm thấy formula khớp với '{target}'")

    # ── RULES: deprecate / reactivate ────────────────────────────────────────
    elif module == "rules" and target:
        rule = db.query(ViralRule).filter(
            ViralRule.title.ilike(f"%{target}%"),
            ViralRule.is_active == True,
        ).first()
        if rule:
            if action == "deprecate":
                rule.is_active = False
                db.commit()
                log_change(db, module="rules", change_type=ChangeType.deprecated,
                           entity_type="ViralRule", entity_id=rule.id,
                           entity_title=rule.title, reason=reason, author=author)
                actions.append(f"Đã vô hiệu hóa rule '{rule.title}'")
            elif action == "reactivate":
                rule.is_active = True
                db.commit()
                log_change(db, module="rules", change_type=ChangeType.reactivated,
                           entity_type="ViralRule", entity_id=rule.id,
                           entity_title=rule.title, reason=reason, author=author)
                actions.append(f"Đã kích hoạt lại rule '{rule.title}'")
            elif action in ("reduce_weight", "increase_weight"):
                old_p = rule.priority
                delta = -1 if action == "reduce_weight" else 1
                rule.priority = max(1, min(10, (rule.priority or 5) + delta))
                db.commit()
                log_change(db, module="rules", change_type=ChangeType.founder_override,
                           entity_type="ViralRule", entity_id=rule.id,
                           entity_title=rule.title,
                           old_value={"priority": old_p},
                           new_value={"priority": rule.priority},
                           reason=reason, author=author)
                actions.append(f"Priority của rule '{rule.title}': {old_p} → {rule.priority}")
        else:
            actions.append(f"Không tìm thấy rule khớp với '{target}'")

    # ── TECHNIQUE: deprecate / reactivate ────────────────────────────────────
    elif module == "technique" and target:
        tech = db.query(CinematicTechnique).filter(
            CinematicTechnique.name.ilike(f"%{target}%"),
        ).first()
        if tech:
            if action == "deprecate":
                tech.is_active = False
                db.commit()
                log_change(db, module="technique", change_type=ChangeType.deprecated,
                           entity_type="CinematicTechnique", entity_id=tech.id,
                           entity_title=tech.name, reason=reason, author=author)
                actions.append(f"Đã vô hiệu hóa kỹ xảo '{tech.name}'")
            elif action == "reactivate":
                tech.is_active = True
                db.commit()
                log_change(db, module="technique", change_type=ChangeType.reactivated,
                           entity_type="CinematicTechnique", entity_id=tech.id,
                           entity_title=tech.name, reason=reason, author=author)
                actions.append(f"Đã kích hoạt lại kỹ xảo '{tech.name}'")
        else:
            actions.append(f"Không tìm thấy kỹ xảo khớp với '{target}'")

    # ── PLATFORM: deprecate / reactivate ─────────────────────────────────────
    elif module == "platform" and target:
        plat = db.query(PlatformRule).filter(
            PlatformRule.title.ilike(f"%{target}%"),
        ).first()
        if plat:
            if action == "deprecate":
                plat.is_active = False
                db.commit()
                log_change(db, module="platform", change_type=ChangeType.deprecated,
                           entity_type="PlatformRule", entity_id=plat.id,
                           entity_title=plat.title, reason=reason, author=author)
                actions.append(f"Đã vô hiệu hóa platform rule '{plat.title}'")
            elif action == "reactivate":
                plat.is_active = True
                db.commit()
                log_change(db, module="platform", change_type=ChangeType.reactivated,
                           entity_type="PlatformRule", entity_id=plat.id,
                           entity_title=plat.title, reason=reason, author=author)
                actions.append(f"Đã kích hoạt lại platform rule '{plat.title}'")
        else:
            actions.append(f"Không tìm thấy platform rule khớp với '{target}'")

    # Auto-add to Failure Library if never_again present
    if parsed.get("never_again"):
        from services.failure_service import create_entry as create_failure
        entry_data = {
            "failure_type": "custom",
            "title": f"[Founder Override] {target or parsed.get('never_again', '')[:60]}",
            "what_happened": parsed.get("never_again"),
            "lesson": reason,
            "never_again": parsed.get("never_again"),
            "is_active": True,
        }
        try:
            fe = create_failure(db, entry_data)
            log_change(db, module="failure", change_type=ChangeType.added,
                       entity_type="FailureEntry", entity_id=fe.id,
                       entity_title=fe.title, reason=reason, author=author)
            actions.append(f"Đã ghi vào Failure Library: #{fe.id}")
        except Exception as exc:
            logger.warning(f"[Observability] Could not create failure entry: {exc}")

    # Auto-add to Founder Voice if voice_note present
    if parsed.get("voice_note"):
        from services.founder_voice_service import create_entry as create_voice
        entry_data = {
            "category": "values",
            "title": f"[Founder Override] {target or 'Ghi chú'}",
            "content": parsed.get("voice_note"),
            "reasoning": reason,
            "weight": 8,
            "is_active": True,
        }
        try:
            ve = create_voice(db, entry_data)
            log_change(db, module="voice", change_type=ChangeType.added,
                       entity_type="FounderVoiceEntry", entity_id=ve.id,
                       entity_title=ve.title, reason=reason, author=author)
            actions.append(f"Đã ghi vào Founder Voice: #{ve.id}")
        except Exception as exc:
            logger.warning(f"[Observability] Could not create voice entry: {exc}")

    # Always log the override command itself
    log_change(
        db,
        module=module or "system",
        change_type=ChangeType.founder_override,
        entity_title=target or "Lệnh override",
        reason=reason,
        new_value=parsed,
        author=author,
    )

    if not actions:
        actions.append("Đã ghi nhận vào ChangeLog (module không khớp hoặc chưa tự áp dụng được — kiểm tra lại tên entity)")

    return {"actions": actions, "summary": parsed.get("summary", "")}


# ─── PULSE (lightweight for dashboard) ────────────────────────────────────────

def get_pulse(db: Session) -> dict:
    """Ultra-fast snapshot for dashboard header."""
    rules   = db.query(func.count(ViralRule.id)).filter(ViralRule.is_active == True).scalar() or 0
    failure = db.query(func.count(FailureEntry.id)).filter(FailureEntry.is_active == True).scalar() or 0
    voice   = db.query(func.count(FounderVoiceEntry.id)).filter(FounderVoiceEntry.is_active == True).scalar() or 0
    formula = db.query(func.count(ViralFormula.id)).filter(ViralFormula.is_active == True).scalar() or 0
    episodes = db.query(func.count(Episode.id)).scalar() or 0
    overrides_7d = db.query(func.count(SystemChangeLog.id)).filter(
        SystemChangeLog.change_type == ChangeType.founder_override,
        SystemChangeLog.created_at >= datetime.now(timezone.utc) - timedelta(days=7),
    ).scalar() or 0

    # Episodes created in last 7 days
    cutoff_7d = datetime.now(timezone.utc) - timedelta(days=7)
    episodes_7d = db.query(func.count(Episode.id)).filter(
        Episode.created_at >= cutoff_7d
    ).scalar() or 0

    # Approval rate: approved+published / total (non-zero)
    approved_count = db.query(func.count(Episode.id)).filter(
        Episode.status.in_([EpisodeStatus.approved, EpisodeStatus.published])
    ).scalar() or 0
    approval_rate = round(approved_count / episodes, 2) if episodes > 0 else 0.0

    # Total prompts logged
    total_prompts = 0
    try:
        from models.prompt_log import PromptLog
        total_prompts = db.query(func.count(PromptLog.id)).scalar() or 0
    except Exception:
        pass

    # Total lessons extracted by the learning loop
    total_lessons = 0
    try:
        from models.learning import StructuredLesson
        total_lessons = db.query(func.count(StructuredLesson.id)).scalar() or 0
    except Exception:
        pass

    # Include upgrade proposal counts in pulse
    try:
        from models.upgrade_proposal import UpgradeProposal, ProposalPriority, ProposalStatus as PStatus
        proposals_pending  = db.query(func.count(UpgradeProposal.id)).filter(UpgradeProposal.status == PStatus.pending).scalar() or 0
        proposals_critical = db.query(func.count(UpgradeProposal.id)).filter(
            UpgradeProposal.status == PStatus.pending,
            UpgradeProposal.priority == ProposalPriority.critical,
        ).scalar() or 0
    except Exception:
        proposals_pending = proposals_critical = 0

    return {
        "rules": rules, "failure": failure, "voice": voice,
        "formula": formula, "episodes": episodes,
        "founder_overrides_7d": overrides_7d,
        "proposals_pending":  proposals_pending,
        "proposals_critical": proposals_critical,
        # Dashboard-specific fields
        "episodes_7d":    episodes_7d,
        "approval_rate":  approval_rate,
        "total_prompts":  total_prompts,
        "total_lessons":  total_lessons,
    }


# ═══════════════════════════════════════════════════════════════════════════════
# TẦNG 1 EXTENSION — REAL SYSTEM METRICS (API cost, pipeline queue)
# ═══════════════════════════════════════════════════════════════════════════════

# Gemini 2.5 Flash pricing (USD per 1M tokens, approximate)
_GEMINI_PRICE_INPUT_PER_1M  = 0.15
_GEMINI_PRICE_OUTPUT_PER_1M = 0.60


def get_api_metrics(db: Session, days: int = 7) -> dict:
    """
    Tầng 1 — Real API metrics from PromptLog data.

    Trả về:
      - Số lượng API calls hôm nay / tuần này
      - Chi phí ước tính ($) hôm nay / tuần này
      - Tỷ lệ lỗi (retry rate, parse fail rate, schema fail rate)
      - Token trend (growing / shrinking / stable)
      - Recommendations dựa trên data thực tế

    Alert thresholds:
      - Retry rate > 5%   → ⚠️ warning
      - Parse fail > 3%   → 🔴 critical
      - Cost trend tăng > 20% so với kỳ trước → 🔴 alert
    """
    from models.prompt_log import PromptLog

    now   = datetime.now(timezone.utc)
    today = now - timedelta(hours=24)
    week  = now - timedelta(days=days)

    logs_today = db.query(PromptLog).filter(PromptLog.created_at >= today).all()
    logs_week  = db.query(PromptLog).filter(PromptLog.created_at >= week).all()

    def _cost(logs) -> float:
        """Estimate USD cost from actual token counts (falls back to estimated)."""
        total = 0.0
        for l in logs:
            inp = l.actual_input_tokens  or (l.estimated_input_tokens  or 0)
            out = l.actual_output_tokens or (l.estimated_output_tokens or 0)
            total += (inp / 1_000_000) * _GEMINI_PRICE_INPUT_PER_1M
            total += (out / 1_000_000) * _GEMINI_PRICE_OUTPUT_PER_1M
        return round(total, 4)

    def _metrics(logs) -> dict:
        if not logs:
            return {"calls": 0, "cost_usd": 0.0, "retry_rate_pct": 0.0,
                    "parse_fail_pct": 0.0, "schema_fail_pct": 0.0,
                    "avg_input_tokens": 0, "avg_output_tokens": 0}
        n = len(logs)
        return {
            "calls":            n,
            "cost_usd":         _cost(logs),
            "retry_rate_pct":   round(sum(1 for l in logs if l.retry_count > 0) / n * 100, 1),
            "parse_fail_pct":   round(sum(1 for l in logs if l.parse_failed) / n * 100, 1),
            "schema_fail_pct":  round(sum(1 for l in logs if not l.schema_valid) / n * 100, 1),
            "avg_input_tokens": round(sum((l.actual_input_tokens or l.estimated_input_tokens or 0) for l in logs) / n),
            "avg_output_tokens": round(sum((l.actual_output_tokens or l.estimated_output_tokens or 0) for l in logs) / n),
        }

    today_m = _metrics(logs_today)
    week_m  = _metrics(logs_week)

    # Trend: compare first half vs second half of week
    trend = "insufficient_data"
    if len(logs_week) >= 4:
        mid    = len(logs_week) // 2
        first  = sum((l.actual_input_tokens or l.estimated_input_tokens or 0) for l in logs_week[:mid]) / mid
        second = sum((l.actual_input_tokens or l.estimated_input_tokens or 0) for l in logs_week[mid:]) / (len(logs_week) - mid)
        if second < first * 0.95:   trend = "shrinking"    # ✅
        elif second > first * 1.10: trend = "growing"      # ⚠️
        else:                       trend = "stable"       # 🟡

    # Alert level
    retry  = today_m["retry_rate_pct"]
    pfail  = today_m["parse_fail_pct"]
    alert  = "healthy"
    alerts = []
    if pfail > 3:
        alert = "critical"
        alerts.append(f"Parse fail rate {pfail}% > 3% — JSON output đang bị hỏng")
    if retry > 20:
        alert = "critical" if alert != "critical" else alert
        alerts.append(f"Retry rate {retry}% > 20% — schema validation đang fail")
    elif retry > 5:
        if alert == "healthy": alert = "warning"
        alerts.append(f"Retry rate {retry}% > 5% — nên kiểm tra schema")
    if trend == "growing":
        if alert == "healthy": alert = "warning"
        alerts.append("Token usage đang tăng — prompt đang bị phình to")

    return {
        "alert":       alert,
        "alerts":      alerts,
        "today":       today_m,
        "week":        week_m,
        "token_trend": trend,
        "pricing_note": f"Gemini 2.5 Flash: ${_GEMINI_PRICE_INPUT_PER_1M}/1M input · ${_GEMINI_PRICE_OUTPUT_PER_1M}/1M output",
        "thresholds":  {"retry_warn": "5%", "parse_critical": "3%", "retry_critical": "20%"},
    }


def get_pipeline_metrics(db: Session) -> dict:
    """
    Tầng 1 — FFmpeg pipeline monitoring.

    Theo dõi:
      - Bao nhiêu video đang trong queue (assembling)
      - Bao nhiêu rough_cut chờ review
      - Tổng episodes theo từng trạng thái
    """
    from models.universe import EpisodeStatus

    status_counts = {}
    for st in EpisodeStatus:
        count = db.query(func.count(Episode.id)).filter(Episode.status == st).scalar() or 0
        status_counts[st.value] = count

    assembling_count = status_counts.get("assembling", 0)
    rough_cut_count  = status_counts.get("rough_cut", 0)
    generating_count = status_counts.get("generating", 0)

    # Alert if queue is backed up
    alert = "healthy"
    alerts = []
    if assembling_count > 5:
        alert = "warning"
        alerts.append(f"{assembling_count} video đang chờ FFmpeg — queue có thể tắc nghẽn")
    if rough_cut_count > 10:
        alert = "warning"
        alerts.append(f"{rough_cut_count} rough_cut chờ review — nhân viên chưa xử lý kịp")
    if generating_count > 3:
        if alert == "healthy": alert = "warning"
        alerts.append(f"{generating_count} tập đang generate song song — có thể chậm")

    return {
        "alert":            alert,
        "alerts":           alerts,
        "by_status":        status_counts,
        "queue_assembling": assembling_count,
        "queue_rough_cut":  rough_cut_count,
        "queue_generating": generating_count,
        "note": "assembling = FFmpeg đang chạy | rough_cut = chờ nhân viên review",
    }


# ─── MODULE INDICATORS — Chỉ Báo Hoạt Động ──────────────────────────────────────
# Map 8 module key (từ get_health_snapshot) → section_sizes key trong PromptLog.
# rules nằm trong system prompt (không có section_sizes) → None.
MODULE_SECTION_MAP = {
    "rules":     None,
    "formula":   "formula",
    "technique": "technique",
    "platform":  "platform",
    "voice":     "voice",
    "failure":   "failure",
    "universe":  "arc_state",
    "rag":       "library_context",
}

# Section xuất hiện trong PromptLog nhưng không có trong health snapshot
# (các module narrative/context phụ). Key → label hiển thị.
EXTRA_SECTIONS = {
    "society":        "Xã Hội Vạn Vật",
    "lore_history":   "Lore & Timeline",
    "canvas":         "Canvas Intelligence",
    "archetype_hint": "Linh Hồn Nguyên Thủy",
    "emotion":        "Bản Đồ Cảm Xúc",
    "event":          "Radar Thực Tế",
    "ext_library":    "Kho Tư Liệu Thực Tế",
    "audience":       "Nhân Khẩu Học",
    "power":          "Quyền Lực & Giai Cấp",
    "evolution":      "Cơ Cấu Tiến Hóa",
    "drama":          "Drama & Âu",
    "sociology":      "Xã Hội Học",
    "open_system":    "Hệ Thống Mở",
    "truth":          "Giá Trị & Chân Lý",
    "unspoken_laws":  "Luật Ngầm",
    "community":      "Tín Hiệu Cộng Đồng",
    "char_block":     "Nhân Vật Hiện Tại",
    "library_context":"Memory / RAG",
    "arc_state":      "Dòng Thời Gian",
}


def _section_label(key: str) -> str:
    """Label tiếng Việt cho một section_sizes key."""
    return EXTRA_SECTIONS.get(key, key.replace("_", " ").title())


# ─── SUPPLEMENTAL CONFIG DETECTION ─────────────────────────────────────────────
# Các module context phụ trong Orchestrator (KHÔNG bắt buộc). Mỗi cái trả về "" nếu
# chưa setup → Orchestrator vẫn chạy nhưng thiếu chiều sâu. Indicator báo ĐỎ khi
# count == 0 để Founder nhận ra module nào chưa cấu hình.
# count = số đơn vị cấu hình (số vũ trụ có config, hoặc số bản ghi active toàn cục).
SUPPLEMENTAL_CONFIG_KEYS = (
    "drama", "sociology", "truth", "audience", "power",
    "evolution", "open_system", "event", "ext_library", "community",
)


def _count_sociology_configured(db: Session) -> int:
    """SociologyConfig có row VÀ có ≥1 active issue (active_issues là JSON)."""
    from models.sociology import SociologyConfig
    n = 0
    for r in db.query(SociologyConfig).all():
        issues = r.active_issues if isinstance(r.active_issues, list) else []
        if any(isinstance(i, dict) and i.get("is_active") for i in issues):
            n += 1
    return n


def _count_audience_configured(db: Session) -> int:
    """AudienceProfile đủ điều kiện inject block: confidence≥5 HOẶC có founder_summary."""
    from models.audience_profile import AudienceProfile
    return (
        db.query(AudienceProfile)
        .filter(or_(
            AudienceProfile.confidence_score >= 5,
            and_(AudienceProfile.founder_summary.isnot(None),
                 AudienceProfile.founder_summary != ""),
        ))
        .count()
    )


def count_supplemental_config(db: Session) -> dict:
    """
    Đếm mức cấu hình của 10 module context phụ. count==0 ⇒ chưa cấu hình.

    Quy ước count:
      - per-universe (drama/sociology/truth/audience/power/evolution): số vũ trụ đã cấu hình
      - global (open_system/event/ext_library/community): số bản ghi active toàn cục
    """
    from models.drama import DramaConfig
    from models.truth import UniverseValues
    from models.power_map import PowerMap
    from models.evolution_map import EvolutionMap
    from models.open_system import IdeaProposal
    from models.realworld_event import RealWorldEvent, EventStatus
    from models.ext_library import ExtLibraryItem, ExtItemStatus
    from models.community import CommunitySignal, SignalStatus

    event_count = (
        db.query(RealWorldEvent)
        .filter(RealWorldEvent.status.notin_([EventStatus.expired, EventStatus.rejected]))
        .count()
    )
    community_count = (
        db.query(CommunitySignal)
        .filter(CommunitySignal.status != SignalStatus.rejected)
        .count()
    )
    extlib_count = (
        db.query(ExtLibraryItem)
        .filter(ExtLibraryItem.status != ExtItemStatus.rejected)
        .count()
    )

    return {
        "drama":       db.query(DramaConfig).count(),                       # 1 row / universe
        "sociology":   _count_sociology_configured(db),
        "truth":       db.query(UniverseValues).count(),
        "audience":    _count_audience_configured(db),
        "power":       db.query(PowerMap).filter(PowerMap.confidence_score >= 10).count(),
        "evolution":   db.query(EvolutionMap).filter(EvolutionMap.confidence_score >= 10).count(),
        "open_system": db.query(IdeaProposal).filter(IdeaProposal.founder_verdict == "HAY").count(),
        "event":       event_count,
        "ext_library": extlib_count,
        "community":   community_count,
    }


def get_module_indicators(db: Session, hours: int = 24) -> dict:
    """
    Chỉ báo hoạt động module — module nào đang "chạy" trong orchestrator runs.

    Nguồn dữ liệu:
      - get_health_snapshot  → 8 module status/count
      - PromptLog.section_sizes → char-count từng section trong mỗi lần Orchestrator chạy
      - Episode.status → các tập đang mid-flow (running)

    Trả về indicators cho trang /indicator.
    """
    from models.prompt_log import PromptLog

    # 1. Health snapshot (8 module: rules, formula, technique, platform, voice, failure, universe, rag)
    health = get_health_snapshot(db)

    # 2. PromptLog trong window
    cutoff = datetime.now(timezone.utc) - timedelta(hours=hours)
    logs = db.query(PromptLog).filter(PromptLog.created_at >= cutoff).all()

    # 3. Per-section stats
    section_stats: dict[str, dict] = {}
    for lg in logs:
        sizes = lg.section_sizes or {}
        if not isinstance(sizes, dict):
            continue
        for sec_key, chars in sizes.items():
            try:
                chars_n = int(chars or 0)
            except (TypeError, ValueError):
                continue
            if chars_n <= 0:
                continue
            s = section_stats.setdefault(sec_key, {
                "calls": 0, "total_chars": 0, "total_duration_ms": 0,
                "parse_fail_count": 0, "last_activity_at": None,
                "last_activity_episode": None,
            })
            s["calls"] += 1
            s["total_chars"] += chars_n
            if lg.duration_ms:
                s["total_duration_ms"] += lg.duration_ms
            if lg.parse_failed:
                s["parse_fail_count"] += 1
            if lg.created_at:
                cur = s["last_activity_at"]
                if cur is None or lg.created_at > cur:
                    s["last_activity_at"] = lg.created_at
                    s["last_activity_episode"] = lg.episode_number

    def _module_obj(key, label, section_key, count, status):
        s = section_stats.get(section_key, {}) if section_key else {}
        calls = s.get("calls", 0)
        total_chars = s.get("total_chars", 0)
        total_dur = s.get("total_duration_ms", 0)
        parse_fail = s.get("parse_fail_count", 0)
        active = calls > 0 and status != "critical"
        return {
            "key":                  key,
            "label":                label,
            "section_key":          section_key,
            "status":               status,
            "count":                count,
            "calls":                calls,
            "last_activity_at":     s.get("last_activity_at").isoformat() if s.get("last_activity_at") else None,
            "last_activity_episode":s.get("last_activity_episode"),
            "avg_chars":            round(total_chars / calls) if calls else 0,
            "avg_duration_ms":      round(total_dur / calls) if calls else 0,
            "parse_fail_count":     parse_fail,
            "success_rate":         round(100 * (1 - parse_fail / calls)) if calls else None,
            "active":               active,
        }

    # 4. Lắp vào 8 health module
    modules = []
    health_by_key = {m["key"]: m for m in health.get("modules", [])}
    for key, section_key in MODULE_SECTION_MAP.items():
        hm = health_by_key.get(key, {})
        modules.append(_module_obj(
            key=key,
            label=hm.get("label", _section_label(key)),
            section_key=section_key,
            count=hm.get("count", 0),
            status=hm.get("status", "ok" if hm.get("count", 0) else "critical"),
        ))

    # 5a. Module context phụ CÓ THỂ CẤU HÌNH — luôn hiển thị, báo ĐỎ khi chưa setup.
    #     count = mức cấu hình (số vũ trụ hoặc số bản ghi active). calls vẫn lấy từ
    #     PromptLog section_sizes (nếu đã từng chạy trong 24h).
    supp_config = count_supplemental_config(db)
    for sec_key, cfg_count in supp_config.items():
        modules.append(_module_obj(
            key=sec_key,
            label=EXTRA_SECTIONS.get(sec_key, _section_label(sec_key)),
            section_key=sec_key,
            count=cfg_count,
            status="ok" if cfg_count > 0 else "critical",
        ))

    # 5b. Các section phụ còn lại (auto / luôn có sau khi chạy: canvas, emotion,
    #     archetype, unspoken_laws, char_block, library_context, arc_state, lore,
    #     society) — chỉ hiện khi đã thực sự chạy (calls > 0), vì chúng tự sinh.
    supp_keys = set(supp_config.keys())
    for sec_key in EXTRA_SECTIONS:
        if sec_key in supp_keys:
            continue
        s = section_stats.get(sec_key, {})
        if s.get("calls", 0) > 0:
            modules.append(_module_obj(
                key=sec_key,
                label=EXTRA_SECTIONS[sec_key],
                section_key=sec_key,
                count=0,
                status="ok",
            ))

    # 6. running[] — episodes đang mid-flow
    running_statuses = [
        EpisodeStatus.queued, EpisodeStatus.generating,
        EpisodeStatus.assembling, EpisodeStatus.rough_cut,
    ]
    running_eps = (
        db.query(Episode)
        .filter(Episode.status.in_(running_statuses))
        .order_by(Episode.created_at.desc())
        .all()
    )
    universe_ids = {e.universe_id for e in running_eps if e.universe_id}
    uni_map = {}
    if universe_ids:
        uni_rows = db.query(Universe).filter(Universe.id.in_(universe_ids)).all()
        uni_map = {u.id: u.name for u in uni_rows}

    now = datetime.now(timezone.utc)
    running = []
    for ep in running_eps:
        created = ep.created_at.replace(tzinfo=timezone.utc) if ep.created_at else now
        running.append({
            "id":             ep.id,
            "universe_id":    ep.universe_id,
            "universe_name":  uni_map.get(ep.universe_id, f"Universe #{ep.universe_id}"),
            "episode_number": ep.episode_number,
            "status":         ep.status.value if ep.status else None,
            "started_at":     ep.created_at.isoformat() if ep.created_at else None,
            "age_seconds":    int((now - created).total_seconds()),
        })

    # 7. recent_runs[] — 10 PromptLog mới nhất
    recent_logs = (
        db.query(PromptLog)
        .order_by(PromptLog.created_at.desc())
        .limit(10)
        .all()
    )
    recent_uni_ids = {l.universe_id for l in recent_logs if l.universe_id}
    recent_uni_map = {}
    if recent_uni_ids:
        recent_uni_rows = db.query(Universe).filter(Universe.id.in_(recent_uni_ids)).all()
        recent_uni_map = {u.id: u.name for u in recent_uni_rows}

    recent_runs = []
    for lg in recent_logs:
        sizes = lg.section_sizes if isinstance(lg.section_sizes, dict) else {}
        sections = [
            {"key": k, "label": _section_label(k), "chars": int(v or 0)}
            for k, v in sizes.items()
            if int(v or 0) > 0
        ]
        sections.sort(key=lambda x: x["chars"], reverse=True)
        recent_runs.append({
            "id":             lg.id,
            "episode_number": lg.episode_number,
            "universe_id":    lg.universe_id,
            "universe_name":  recent_uni_map.get(lg.universe_id, "—"),
            "created_at":     lg.created_at.isoformat() if lg.created_at else None,
            "duration_ms":    lg.duration_ms,
            "model_name":     lg.model_name,
            "schema_valid":   lg.schema_valid,
            "total_chars":    sum(s["chars"] for s in sections),
            "sections":       sections,
        })

    # Summary gauge chỉ đếm 8 module CORE (infra sức khỏe), không bị pha loãng bởi
    # các module phụ (configured-but-idle) — vì gauge đo "infra đang hoạt động".
    core_keys = set(MODULE_SECTION_MAP.keys())
    core_modules = [m for m in modules if m["key"] in core_keys]
    active_count = sum(1 for m in core_modules if m["active"])
    last_run_at = recent_logs[0].created_at.isoformat() if recent_logs else None

    return {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "system_status": health.get("system_status", "healthy"),
        "hours": hours,
        "summary": {
            "active_modules":  active_count,
            "total_modules":   len(core_modules),
            "running_episodes": len(running),
            "total_logs":      len(logs),
            "last_run_at":     last_run_at,
        },
        "modules":     modules,
        "running":     running,
        "recent_runs": recent_runs,
    }


# ═══════════════════════════════════════════════════════════════════════════════
# TẦNG 4 — UPGRADE PROPOSALS (Đề Xuất Nâng Cấp)
# ═══════════════════════════════════════════════════════════════════════════════

def _make_dedup_key(title: str) -> str:
    """Create a slug from title for deduplication."""
    import re
    return re.sub(r'[^a-z0-9_]', '_', title.lower().strip())[:200]


def get_proposals(
    db: Session,
    status: Optional[str] = None,
    priority: Optional[str] = None,
    limit: int = 50,
) -> dict:
    """List upgrade proposals with optional filters."""
    from models.upgrade_proposal import UpgradeProposal, ProposalStatus, ProposalPriority

    q = db.query(UpgradeProposal)
    if status:
        try:    q = q.filter(UpgradeProposal.status == ProposalStatus(status))
        except ValueError: pass
    if priority:
        try:    q = q.filter(UpgradeProposal.priority == ProposalPriority(priority))
        except ValueError: pass

    proposals = q.order_by(UpgradeProposal.created_at.desc()).limit(limit).all()

    def _p(p) -> dict:
        return {
            "id":               p.id,
            "title":            p.title,
            "problem":          p.problem,
            "root_cause":       p.root_cause,
            "proposal":         p.proposal,
            "priority":         p.priority.value if p.priority else None,
            "status":           p.status.value if p.status else None,
            "source":           p.source.value if p.source else None,
            "module_affected":  p.module_affected,
            "category":         p.category,
            "estimated_saving_usd_month": p.estimated_saving_usd_month,
            "estimated_speedup_pct":      p.estimated_speedup_pct,
            "estimated_token_saving_pct": p.estimated_token_saving_pct,
            "estimated_effort_hours":     p.estimated_effort_hours,
            "evidence":         safe_json_loads(p.evidence),
            "author":           p.author,
            "approved_by":      p.approved_by,
            "approved_at":      p.approved_at.isoformat() if p.approved_at else None,
            "rejected_reason":  p.rejected_reason,
            "implementation_notes": p.implementation_notes,
            "effectiveness_score":  p.effectiveness_score,
            "created_at":       p.created_at.isoformat() if p.created_at else None,
        }

    from models.upgrade_proposal import ProposalStatus as PStatus, ProposalPriority as PPri
    by_priority = {pr.value: 0 for pr in PPri}
    by_status   = {st.value: 0 for st in PStatus}
    for p in db.query(UpgradeProposal).all():
        if p.priority: by_priority[p.priority.value] = by_priority.get(p.priority.value, 0) + 1
        if p.status:   by_status[p.status.value]   = by_status.get(p.status.value, 0) + 1

    return {
        "proposals":   [_p(p) for p in proposals],
        "total":       len(proposals),
        "by_priority": by_priority,
        "by_status":   by_status,
    }


def approve_proposal(db: Session, proposal_id: int, author: str = "founder") -> dict:
    """Founder phê duyệt 1 đề xuất nâng cấp."""
    from models.upgrade_proposal import UpgradeProposal, ProposalStatus
    p = db.query(UpgradeProposal).filter(UpgradeProposal.id == proposal_id).first()
    if not p:
        raise ValueError(f"Proposal {proposal_id} not found")
    if p.status not in (ProposalStatus.pending,):
        raise ValueError(f"Proposal đang ở trạng thái {p.status.value} — chỉ có thể approve khi pending")
    p.status      = ProposalStatus.approved
    p.approved_by = author
    p.approved_at = datetime.now(timezone.utc)
    p.updated_at  = datetime.now(timezone.utc)
    db.commit()
    log_change(db, module=p.module_affected or "system", change_type=ChangeType.founder_override,
               entity_type="UpgradeProposal", entity_id=p.id, entity_title=p.title,
               new_value={"status": "approved"}, reason="Founder phê duyệt đề xuất nâng cấp",
               author=author)
    # Ghi learning — proposal được chấp nhận (không phải false positive)
    try:
        from models.review import ReviewLearning
        import re as _re, unicodedata as _ud
        def _slug(s: str) -> str:
            s = _ud.normalize("NFD", s.lower()); s = "".join(c for c in s if _ud.category(c) != "Mn")
            return _re.sub(r"[^a-z0-9]+", "-", s).strip("-")[:120]
        db.add(ReviewLearning(proposal_id=proposal_id, outcome="approved_fixed", false_positive=False,
               finding_summary=p.title, pattern_tag=_slug(p.title)))
        db.commit()
    except Exception:
        pass
    return {"ok": True, "proposal_id": proposal_id, "status": "approved",
            "message": f"Đề xuất '{p.title}' đã được phê duyệt. Implement và dùng PATCH /implement để đánh dấu hoàn thành."}


def reject_proposal(db: Session, proposal_id: int, reason: str = "", author: str = "founder") -> dict:
    """Founder từ chối 1 đề xuất."""
    from models.upgrade_proposal import UpgradeProposal, ProposalStatus
    p = db.query(UpgradeProposal).filter(UpgradeProposal.id == proposal_id).first()
    if not p:
        raise ValueError(f"Proposal {proposal_id} not found")
    p.status          = ProposalStatus.rejected
    p.rejected_reason = reason
    p.updated_at      = datetime.now(timezone.utc)
    db.commit()
    # Ghi learning — false positive để tránh lần sau
    try:
        from models.review import ReviewLearning
        import re as _re, unicodedata as _ud
        def _slug(s: str) -> str:
            s = _ud.normalize("NFD", s.lower()); s = "".join(c for c in s if _ud.category(c) != "Mn")
            return _re.sub(r"[^a-z0-9]+", "-", s).strip("-")[:120]
        db.add(ReviewLearning(proposal_id=proposal_id, outcome="rejected", false_positive=True,
               rejection_reason=reason, finding_summary=p.title, pattern_tag=_slug(p.title)))
        db.commit()
    except Exception:
        pass
    return {"ok": True, "proposal_id": proposal_id, "status": "rejected"}


def mark_proposal_implemented(
    db: Session,
    proposal_id: int,
    notes: str = "",
    result_before: Optional[dict] = None,
    result_after:  Optional[dict] = None,
) -> dict:
    """
    Đánh dấu đề xuất đã được implement.
    Ghi lại metrics trước/sau để đo lường hiệu quả.
    Nếu có result_before + result_after → tính effectiveness_score tự động.
    """
    from models.upgrade_proposal import UpgradeProposal, ProposalStatus
    p = db.query(UpgradeProposal).filter(UpgradeProposal.id == proposal_id).first()
    if not p:
        raise ValueError(f"Proposal {proposal_id} not found")

    p.status = ProposalStatus.implemented
    p.implementation_notes = notes
    p.updated_at = datetime.now(timezone.utc)
    if result_before:
        p.result_before = json.dumps(result_before, ensure_ascii=False)
    if result_after:
        p.result_after = json.dumps(result_after, ensure_ascii=False)

    # Auto-compute effectiveness score if both provided
    if result_before and result_after:
        try:
            # Simple metric: compare retry_rate or cost improvement
            before_retry = result_before.get("retry_rate_pct", 0)
            after_retry  = result_after.get("retry_rate_pct", 0)
            if before_retry > 0:
                score = max(0.0, min(1.0, 1.0 - (after_retry / before_retry)))
                p.effectiveness_score = round(score, 2)
        except Exception:
            pass

    db.commit()
    log_change(db, module=p.module_affected or "system", change_type=ChangeType.updated,
               entity_type="UpgradeProposal", entity_id=p.id, entity_title=p.title,
               new_value={"status": "implemented", "notes": notes},
               reason="Đề xuất đã được implement", author="system")
    return {"ok": True, "proposal_id": proposal_id, "status": "implemented",
            "effectiveness_score": p.effectiveness_score}


def auto_generate_proposals(db: Session) -> dict:
    """
    Tầng 4 — Tự động phân tích data thực tế → tạo UpgradeProposal.

    3 nguồn:
      Nguồn 1: monitoring data (prompt_logs retry rate, cost, token trend)
      Nguồn 2: pipeline data (FFmpeg queue, rough_cut backlog)
      Nguồn 3: content data (episode schema fail, long-term trend)

    Dedup: không tạo proposal trùng nếu đã có pending với cùng dedup_key.
    Trả về: số proposals mới được tạo + danh sách.
    """
    from models.upgrade_proposal import UpgradeProposal, ProposalPriority, ProposalStatus, ProposalSource
    from models.prompt_log import PromptLog

    new_proposals = []
    now  = datetime.now(timezone.utc)
    week = now - timedelta(days=7)

    def _exists(dedup_key: str) -> bool:
        return db.query(UpgradeProposal).filter(
            UpgradeProposal.dedup_key == dedup_key,
            UpgradeProposal.status.in_([ProposalStatus.pending, ProposalStatus.approved]),
        ).first() is not None

    def _create(
        title: str,
        problem: str,
        root_cause: str,
        proposal: str,
        priority: ProposalPriority,
        source: ProposalSource,
        module: str,
        category: str,
        evidence: dict,
        saving_usd: Optional[float] = None,
        speedup_pct: Optional[float] = None,
        token_saving_pct: Optional[float] = None,
        effort_hours: float = 2.0,
    ):
        key = _make_dedup_key(title)
        if _exists(key):
            return None
        p = UpgradeProposal(
            title=title, problem=problem, root_cause=root_cause, proposal=proposal,
            priority=priority, source=source, module_affected=module, category=category,
            evidence=json.dumps(evidence, ensure_ascii=False),
            estimated_saving_usd_month=saving_usd,
            estimated_speedup_pct=speedup_pct,
            estimated_token_saving_pct=token_saving_pct,
            estimated_effort_hours=effort_hours,
            dedup_key=key,
        )
        db.add(p)
        db.flush()
        return p

    # ── Nguồn 1: Prompt/API metrics ──────────────────────────────────────────
    logs_week = db.query(PromptLog).filter(PromptLog.created_at >= week).all()
    if logs_week:
        n = len(logs_week)
        retry_rate  = sum(1 for l in logs_week if l.retry_count > 0) / n
        parse_fail  = sum(1 for l in logs_week if l.parse_failed) / n
        schema_fail = sum(1 for l in logs_week if not l.schema_valid) / n
        avg_input   = sum((l.actual_input_tokens or l.estimated_input_tokens or 0) for l in logs_week) / n

        # Section analysis
        section_totals: dict[str, list] = {}
        for l in logs_week:
            for sec, sz in (l.section_sizes or {}).items():
                section_totals.setdefault(sec, []).append(sz)
        section_avg = {k: round(sum(v)/len(v)) for k, v in section_totals.items()}
        biggest = sorted(section_avg.items(), key=lambda x: -x[1])[:3] if section_avg else []

        # High retry rate
        if retry_rate > 0.20:
            p = _create(
                title="Giảm retry rate — schema validation đang fail cao",
                problem=f"Retry rate {round(retry_rate*100,1)}% trong 7 ngày qua. "
                        "Mỗi retry = gọi lại Gemini API = tốn gấp đôi token + chậm hơn.",
                root_cause="Schema JSON output của AI không khớp với required fields. "
                           "Thường do system prompt thiếu example output hoặc output parser quá strict.",
                proposal="1. Thêm ví dụ JSON output vào system prompt\n"
                         "2. Thêm partial parsing fallback (lấy những field có được thay vì reject hoàn toàn)\n"
                         "3. Giảm required fields chỉ còn episode_title + hook_text + scenes",
                priority=ProposalPriority.critical,
                source=ProposalSource.monitoring,
                module="orchestrator", category="reliability",
                evidence={"retry_rate_pct": round(retry_rate*100,1), "period_days": 7, "sample_size": n},
                saving_usd=round(retry_rate * n * 0.002, 2),   # rough estimate
                effort_hours=4.0,
            )
            if p: new_proposals.append(p)

        # High parse fail
        if parse_fail > 0.05:
            p = _create(
                title="Sửa JSON parse fail — output không đúng format",
                problem=f"Parse fail rate {round(parse_fail*100,1)}% — AI đang trả về text không phải JSON.",
                root_cause="Gemini đôi khi bọc JSON trong ```json ... ``` hoặc thêm text trước/sau JSON.",
                proposal="Thêm robust JSON extractor: dùng regex để tìm { } block thay vì json.loads() trực tiếp. "
                         "Xem prompt_optimizer_service.py — function này đã có, cần wire vào orchestrator.",
                priority=ProposalPriority.critical,
                source=ProposalSource.monitoring,
                module="orchestrator", category="reliability",
                evidence={"parse_fail_pct": round(parse_fail*100,1), "period_days": 7},
                effort_hours=2.0,
            )
            if p: new_proposals.append(p)

        # Bloated prompt
        if avg_input > 15000:
            biggest_name = biggest[0][0] if biggest else "unknown"
            biggest_size = biggest[0][1] if biggest else 0
            saving_pct   = round((avg_input - 12000) / avg_input * 100, 1) if avg_input > 12000 else 0
            cost_saving  = round(
                ((avg_input - 12000) / 1_000_000 * _GEMINI_PRICE_INPUT_PER_1M) * n * 4,  # * 4 weeks
                2
            )
            p = _create(
                title=f"Nén section '{biggest_name}' — prompt đang phình to",
                problem=f"Avg input token/call: {round(avg_input):,}. Section '{biggest_name}' "
                        f"chiếm avg {biggest_size:,} chars — lớn nhất trong prompt.",
                root_cause="Prompt đang mang tất cả context vào mọi lúc. "
                           "Nhiều section không cần thiết cho mọi loại tập.",
                proposal=f"1. Áp dụng compress_section() cho '{biggest_name}' — giới hạn {min(biggest_size, 3000)} chars\n"
                         "2. Dùng sections_within_budget() để giới hạn tổng prompt < 40K chars\n"
                         "3. Lazy-load sections: chỉ inject khi arc_stage phù hợp",
                priority=ProposalPriority.high,
                source=ProposalSource.monitoring,
                module="orchestrator", category="cost",
                evidence={"avg_input_tokens": round(avg_input), "biggest_section": biggest_name,
                          "biggest_size_chars": biggest_size, "period_days": 7},
                saving_usd=cost_saving,
                token_saving_pct=saving_pct,
                effort_hours=3.0,
            )
            if p: new_proposals.append(p)

    # ── Nguồn 2: Pipeline metrics ─────────────────────────────────────────────
    from models.universe import EpisodeStatus
    assembling = db.query(func.count(Episode.id)).filter(Episode.status == EpisodeStatus.assembling).scalar() or 0
    rough_cut  = db.query(func.count(Episode.id)).filter(Episode.status == EpisodeStatus.rough_cut).scalar() or 0

    if assembling > 5:
        p = _create(
            title="FFmpeg queue tắc nghẽn — quá nhiều video đang xử lý",
            problem=f"{assembling} video đang trong trạng thái 'assembling' — FFmpeg queue bị tắc.",
            root_cause="Không có giới hạn concurrent FFmpeg jobs. Mỗi job tốn nhiều CPU.",
            proposal="1. Thêm semaphore: max 2-3 FFmpeg jobs chạy đồng thời\n"
                     "2. Thêm job queue với priority (universe đang active trước)\n"
                     "3. Thêm timeout: nếu assembling > 30 phút → mark failed + retry",
            priority=ProposalPriority.high,
            source=ProposalSource.monitoring,
            module="production/ffmpeg", category="reliability",
            evidence={"assembling_count": assembling},
            effort_hours=6.0,
        )
        if p: new_proposals.append(p)

    if rough_cut > 8:
        p = _create(
            title="Review backlog — nhân viên không review kịp",
            problem=f"{rough_cut} rough_cut đang chờ review — backlog đang tích tụ.",
            root_cause="Không đủ nhân viên review hoặc workflow review quá phức tạp.",
            proposal="1. Tự động assign review tasks cho nhân viên ít việc nhất (round-robin)\n"
                     "2. Thêm SLA alert: nếu rough_cut > 48 tiếng chưa review → ping\n"
                     "3. Xem xét auto-approve nếu AI quality score > 8.5/10",
            priority=ProposalPriority.medium,
            source=ProposalSource.monitoring,
            module="production/review", category="reliability",
            evidence={"rough_cut_backlog": rough_cut},
            effort_hours=4.0,
        )
        if p: new_proposals.append(p)

    # ── Nguồn 3: Content quality ──────────────────────────────────────────────
    total_eps = db.query(func.count(Episode.id)).scalar() or 0
    published_eps = db.query(func.count(Episode.id)).filter(Episode.status == EpisodeStatus.published).scalar() or 0
    if total_eps > 10 and published_eps == 0:
        p = _create(
            title="Pipeline chưa xuất bản tập nào — kiểm tra bottleneck",
            problem=f"{total_eps} tập đã được tạo nhưng 0 tập được publish. "
                    "Pipeline đang bị chặn ở đâu đó.",
            root_cause="Có thể do: (1) thiếu quy trình approve → publish, "
                       "(2) nhân viên không biết flow review, hoặc (3) lỗi kỹ thuật chưa phát hiện.",
            proposal="1. Chạy GET /api/production/episodes?status=rough_cut — kiểm tra có tập nào cần review không\n"
                     "2. Nếu có rough_cut: assign review task và hướng dẫn nhân viên\n"
                     "3. Nếu không có rough_cut: chạy lại pipeline cho 1 tập test",
            priority=ProposalPriority.critical,
            source=ProposalSource.monitoring,
            module="production", category="reliability",
            evidence={"total_episodes": total_eps, "published_episodes": 0},
            effort_hours=1.0,
        )
        if p: new_proposals.append(p)

    db.commit()

    # Refresh to get IDs
    result_list = []
    for p in new_proposals:
        if p:
            db.refresh(p)
            result_list.append({"id": p.id, "title": p.title, "priority": p.priority.value})

    return {
        "generated": len(result_list),
        "proposals": result_list,
        "message": (
            f"Đã tạo {len(result_list)} đề xuất mới từ data thực tế."
            if result_list
            else "Không phát hiện vấn đề mới — hệ thống đang hoạt động tốt."
        ),
    }


# ═══════════════════════════════════════════════════════════════════════════════
# FULL DASHBOARD — Kết hợp cả 4 tầng
# ═══════════════════════════════════════════════════════════════════════════════

def get_full_dashboard(db: Session) -> dict:
    """
    Dashboard kỹ thuật đầy đủ cho Founder.

    Kết hợp:
      Tầng 1: content health + API metrics + pipeline metrics
      Tầng 2: evolution delta (7 ngày)
      Tầng 3: recent DNA diff (last 10 changes)
      Tầng 4: upgrade proposals (pending + critical)

    Trả về tất cả trong 1 call — frontend render dashboard trực tiếp.
    """
    now = datetime.now(timezone.utc)

    # Tầng 1
    health   = get_health_snapshot(db)
    api_m    = get_api_metrics(db, days=7)
    pipeline = get_pipeline_metrics(db)

    # Tầng 2
    try:
        evolution = get_evolution_report(db, days=7)
    except Exception:
        evolution = {}

    # Tầng 3 — last 10 changes
    try:
        dna = get_dna_diff(db, days=7, limit=10)
        recent_changes = []
        for module, items in (dna.get("by_module") or {}).items():
            for item in items[:2]:  # max 2 per module for dashboard
                recent_changes.append(item)
        recent_changes = sorted(recent_changes, key=lambda x: x.get("created_at", ""), reverse=True)[:10]
    except Exception:
        recent_changes = []

    # Tầng 4 — pending proposals
    try:
        from models.upgrade_proposal import UpgradeProposal, ProposalStatus, ProposalPriority
        pending = db.query(UpgradeProposal).filter(
            UpgradeProposal.status == ProposalStatus.pending,
        ).order_by(UpgradeProposal.created_at.desc()).limit(5).all()
        proposals_summary = [
            {
                "id":       p.id,
                "title":    p.title,
                "priority": p.priority.value if p.priority else None,
                "category": p.category,
                "saving":   p.estimated_saving_usd_month,
                "effort":   p.estimated_effort_hours,
            }
            for p in pending
        ]
        props_data = get_proposals(db, status="pending", limit=3)
        critical_count = props_data["by_priority"].get("critical", 0)
        high_count     = props_data["by_priority"].get("high", 0)
        medium_count   = props_data["by_priority"].get("medium", 0)
    except Exception:
        proposals_summary = []
        critical_count = high_count = medium_count = 0

    # Overall system status
    statuses = [health["system_status"], api_m["alert"], pipeline["alert"]]
    if "critical" in statuses:  overall = "critical"
    elif "warning" in statuses: overall = "warning"
    else:                        overall = "healthy"

    all_alerts = api_m.get("alerts", []) + pipeline.get("alerts", [])

    return {
        "generated_at":   now.isoformat(),
        "overall_status": overall,
        "all_alerts":     all_alerts,

        "layer1_health": {
            "content":  health,
            "api":      api_m,
            "pipeline": pipeline,
        },
        "layer2_evolution": evolution,
        "layer3_recent_changes": recent_changes,
        "layer4_proposals": {
            "pending_count":  len(proposals_summary),
            "critical_count": critical_count,
            "high_count":     high_count,
            "medium_count":   medium_count,
            "top_pending":    proposals_summary,
            "note": "Dùng POST /api/observe/proposals/{id}/approve để phê duyệt",
        },
        "quick_actions": [
            "POST /api/observe/proposals/generate — chạy phân tích tự động",
            "GET /api/observe/proposals?status=pending — xem tất cả đề xuất",
            "GET /api/observe/metrics — xem chi tiết API cost & pipeline",
        ],
    }
