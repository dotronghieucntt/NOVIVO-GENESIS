"""
NOVIVO GENESIS Universe Engine — Knowledge Graph Service (Module 7)

Module 7 does NOT generate content. Its sole purpose:
  - Map what data exists across all 6 modules for every Universe
  - Auto-detect gaps (missing MacroArc, Society, Characters, Formulas, Techniques…)
  - Return a structured readiness report per Universe
  - Block the Orchestrator from running if BLOCKER conditions exist

Completeness levels per Universe:
  BLOCKER   → Orchestrator cannot run. Must fix before episode generation.
  WARNING   → Non-blocking. Recommended to fill for better output quality.
  OK        → Present and populated.

The 7 readiness checks:
  [1] QUY TẮC     — At least 1 active ViralRule exists globally
  [2] THƯ VIỆN    — At least 1 lore document indexed in ChromaDB for this universe
  [3] DÒNG THGIAN — MacroArc exists for this universe
  [4] XÃ HỘI      — UniverseSociety exists + at least 1 character tagged protagonist OR antagonist
  [5] NHÂN VẬT    — Both protagonist AND antagonist characters present
  [6] LÕI         — At least 1 active ViralFormula (universe-specific or global)
  [7] KỸ XẢO      — At least 1 active CinematicTechnique (ke_chuyen, universe-specific or global)

Readiness summary:
  "ready"    → 0 blockers, 0 warnings
  "warning"  → 0 blockers, ≥1 warnings
  "blocked"  → ≥1 blockers
"""

import logging
from typing import Optional
from sqlalchemy.orm import Session
from sqlalchemy import or_, func

from services.chroma_compat import get_collection_with_legacy_fallback
from models.universe import (
    Universe, UniverseSociety, MacroArc, SeasonArc,
    UniverseCharacter, CharacterRole,
    ViralRule, ViralFormula, CinematicTechnique, TechniqueTang,
    PlatformRule,
    Episode, EpisodeStatus,
)

logger = logging.getLogger(__name__)

# ── Severity constants ─────────────────────────────────────────────────────────
BLOCKER = "blocker"
WARNING = "warning"
OK      = "ok"


def _check(status: str, label: str, detail: str, module: str, action: str = "") -> dict:
    return {
        "status": status,
        "label": label,
        "detail": detail,
        "module": module,
        "action": action,
    }


def _count_lore(universe_id: int) -> int:
    """Count lore documents indexed in ChromaDB for a given universe."""
    try:
        import chromadb
        from config import settings
        from services.chroma_ef import get_embedding_function
        client = chromadb.PersistentClient(path=settings.CHROMA_PERSIST_DIR)
        col = get_collection_with_legacy_fallback(
            client,
            name="novivo_genesis_universe_memory",
            legacy_name="novivo" + "_universe_memory",
            embedding_function=get_embedding_function(),
        )
        results = col.get(
            where={"universe_id": universe_id},
            include=[],  # only IDs, no data
        )
        return len(results.get("ids", []))
    except Exception as e:
        logger.debug("[Graph] ChromaDB lore count failed: %s", e)
        return -1  # -1 = unknown (ChromaDB unavailable)


def audit_universe(db: Session, universe: Universe) -> dict:
    """
    Run all 7 readiness checks for a single Universe.
    Returns a structured readiness report.
    """
    uid = universe.id
    checks = []

    # ─ [1] QUY TẮC — Global ViralRules ───────────────────────────────────────
    rule_count = db.query(ViralRule).filter(ViralRule.is_active == True).count()
    if rule_count == 0:
        checks.append(_check(BLOCKER, "Quy Tắc", "Chưa có Bộ Luật Máu nào được kích hoạt.",
                             "quy_tac", "Vào Admin → Quy tắc → Kích hoạt hoặc thêm luật"))
    else:
        checks.append(_check(OK, "Quy Tắc", f"{rule_count} luật đang hoạt động.", "quy_tac"))

    # ─ [2] THƯ VIỆN — ChromaDB lore ──────────────────────────────────────────
    lore_count = _count_lore(uid)
    if lore_count == 0:
        checks.append(_check(WARNING, "Thư Viện", "Chưa có ký ức lore nào được lưu cho vũ trụ này.",
                             "thu_vien", "Vào Tàng Kinh Các → Tab Lore → Thêm tài liệu"))
    elif lore_count < 0:
        checks.append(_check(WARNING, "Thư Viện", "Không thể kiểm tra ChromaDB (non-fatal).", "thu_vien"))
    else:
        checks.append(_check(OK, "Thư Viện", f"{lore_count} tài liệu lore đã index.", "thu_vien"))

    # ─ [3] DÒNG THỜI GIAN — MacroArc ────────────────────────────────────────
    arc = db.query(MacroArc).filter(MacroArc.universe_id == uid).first()
    if arc is None:
        checks.append(_check(BLOCKER, "Dòng Thời Gian",
                             "Vũ trụ chưa có MacroArc — Agent không biết đang ở giai đoạn nào của hành trình.",
                             "dong_thoi_gian", "Vào Tàng Kinh Các → Tab Arc → Tạo MacroArc"))
    else:
        season_count = db.query(SeasonArc).filter(SeasonArc.universe_id == uid).count()
        stage_label = arc.current_stage.value if arc.current_stage else "?"
        msg = f"Giai đoạn hiện tại: {stage_label}"
        if season_count == 0:
            checks.append(_check(WARNING, "Dòng Thời Gian",
                                 f"{msg}. Chưa có Season Arc nào.",
                                 "dong_thoi_gian", "Tạo ít nhất 1 Season Arc"))
        else:
            checks.append(_check(OK, "Dòng Thời Gian",
                                 f"{msg} | {season_count} season arc.", "dong_thoi_gian"))

    # ─ [4] XÃ HỘI VẠN VẬT — Society ────────────────────────────────────────
    society = db.query(UniverseSociety).filter(UniverseSociety.universe_id == uid).first()
    if society is None:
        checks.append(_check(BLOCKER, "Xã Hội Vạn Vật",
                             "Chưa có cấu trúc xã hội — Agent không biết ai cai trị, ai bị trị, ai là kẻ thù.",
                             "xa_hoi", "Vào Tàng Kinh Các → Tab Xã Hội → Điền 7 tầng"))
    else:
        checks.append(_check(OK, "Xã Hội Vạn Vật", "Cấu trúc xã hội 7 tầng đã có.", "xa_hoi"))

    # ─ [5] NHÂN VẬT — Characters ────────────────────────────────────────────
    all_chars = db.query(UniverseCharacter).filter(UniverseCharacter.universe_id == uid).all()
    has_protagonist = any(c.role == CharacterRole.protagonist for c in all_chars)
    has_antagonist  = any(c.role == CharacterRole.antagonist  for c in all_chars)

    if len(all_chars) == 0:
        checks.append(_check(BLOCKER, "Nhân Vật",
                             "Vũ trụ chưa có nhân vật nào — Agent không có ai để viết câu chuyện.",
                             "nhan_vat", "Vào Tàng Kinh Các → Tab Nhân Vật → Thêm nhân vật"))
    elif not has_protagonist:
        checks.append(_check(BLOCKER, "Nhân Vật",
                             f"{len(all_chars)} nhân vật nhưng chưa có Nhân vật chính (protagonist).",
                             "nhan_vat", "Vào Nhân Vật → Đặt role = protagonist cho ít nhất 1 nhân vật"))
    elif not has_antagonist:
        checks.append(_check(WARNING, "Nhân Vật",
                             f"{len(all_chars)} nhân vật. Chưa có Kẻ thù (antagonist) — xung đột sẽ mờ nhạt.",
                             "nhan_vat", "Thêm ít nhất 1 nhân vật vai antagonist"))
    else:
        checks.append(_check(OK, "Nhân Vật",
                             f"{len(all_chars)} nhân vật (có protagonist + antagonist).", "nhan_vat"))

    # ─ [6] CÔNG NGHỆ LÕI — ViralFormula ────────────────────────────────────
    formula_count = db.query(ViralFormula).filter(
        ViralFormula.is_active == True,
        or_(ViralFormula.universe_id == None, ViralFormula.universe_id == uid),
    ).count()
    if formula_count == 0:
        checks.append(_check(WARNING, "Công Nghệ Lõi",
                             "Chưa có công thức viral nào — Orchestrator sẽ chạy nhưng thiếu Layer 5.",
                             "cong_nghe_loi", "Vào Công Nghệ Lõi → Nhập công thức qua chatbot"))
    else:
        checks.append(_check(OK, "Công Nghệ Lõi",
                             f"{formula_count} công thức viral đang hoạt động.", "cong_nghe_loi"))

    # ─ [7] KỸ XẢO — CinematicTechnique ─────────────────────────────────────
    technique_count = db.query(CinematicTechnique).filter(
        CinematicTechnique.is_active == True,
        CinematicTechnique.tang == TechniqueTang.ke_chuyen,
        or_(CinematicTechnique.universe_id == None, CinematicTechnique.universe_id == uid),
    ).count()
    if technique_count == 0:
        checks.append(_check(WARNING, "Kỹ Xảo",
                             "Chưa có kỹ xảo kể chuyện nào — Orchestrator thiếu Layer 6.",
                             "ky_xao", "Vào Kỹ Xảo → Nhập kỹ xảo qua chatbot"))
    else:
        checks.append(_check(OK, "Kỹ Xảo",
                             f"{technique_count} kỹ xảo kể chuyện đang hoạt động.", "ky_xao"))

    # ─ [8] THUẬT TOÁN NỀN TẢNG — PlatformRule ────────────────────────────────
    platform_rule_count = db.query(PlatformRule).filter(
        PlatformRule.is_active == True,
    ).count()
    universe_has_platform = bool(universe.target_platform)
    if not universe_has_platform:
        checks.append(_check(WARNING, "Thuật Toán Nền Tảng",
                             "Universe chưa chọn platform mục tiêu — Layer 8 sẽ không được của.",
                             "platform", "Vào cài đặt Universe → chọn target_platform"))
    elif platform_rule_count == 0:
        checks.append(_check(WARNING, "Thuật Toán Nền Tảng",
                             f"Platform đã chọn nhưng chưa có quy tắc nào — vào Platform → cài đặt lá tào.",
                             "platform", "Vào Thuật Toán Nền Tảng → khởi động lại app để seed"))
    else:
        checks.append(_check(OK, "Thuật Toán Nền Tảng",
                             f"Platform: {universe.target_platform.value} | {platform_rule_count} quy tắc đang hoạt động.",
                             "platform"))

    # ─ Aggregate ──────────────────────────────────────────────────────────────
    blockers = [c for c in checks if c["status"] == BLOCKER]
    warnings = [c for c in checks if c["status"] == WARNING]

    if blockers:
        readiness = "blocked"
    elif warnings:
        readiness = "warning"
    else:
        readiness = "ready"

    # Episode count
    ep_count = db.query(Episode).filter(Episode.universe_id == uid).count()
    last_ep  = (
        db.query(Episode)
        .filter(Episode.universe_id == uid)
        .order_by(Episode.episode_number.desc())
        .first()
    )

    return {
        "universe_id":   uid,
        "universe_name": universe.name,
        "universe_slug": universe.name.lower().replace(" ", "_"),
        "genre":         universe.genre,
        "status":        universe.status.value if universe.status else "active",
        "readiness":     readiness,
        "blocker_count": len(blockers),
        "warning_count": len(warnings),
        "ok_count":      len([c for c in checks if c["status"] == OK]),
        "episode_count": ep_count,
        "last_episode":  last_ep.episode_number if last_ep else None,
        "checks":        checks,
    }


def audit_all(db: Session) -> list:
    """Run completeness audit for every Universe."""
    universes = db.query(Universe).order_by(Universe.id).all()
    return [audit_universe(db, u) for u in universes]


def get_system_overview(db: Session) -> dict:
    """
    High-level system health summary — all universes + global module counts.
    Used by the Dashboard banner.
    """
    reports = audit_all(db)
    ready_count   = sum(1 for r in reports if r["readiness"] == "ready")
    warning_count = sum(1 for r in reports if r["readiness"] == "warning")
    blocked_count = sum(1 for r in reports if r["readiness"] == "blocked")

    global_rules      = db.query(ViralRule).filter(ViralRule.is_active == True).count()
    global_formulas   = db.query(ViralFormula).filter(ViralFormula.is_active == True).count()
    global_techniques = db.query(CinematicTechnique).filter(CinematicTechnique.is_active == True).count()
    global_platform   = db.query(PlatformRule).filter(PlatformRule.is_active == True).count()

    return {
        "total_universes": len(reports),
        "ready":           ready_count,
        "warning":         warning_count,
        "blocked":         blocked_count,
        "global": {
            "rules":      global_rules,
            "formulas":   global_formulas,
            "techniques": global_techniques,
            "platform_rules": global_platform,
        },
        "universes": reports,
    }


def check_universe_ready_for_orchestrator(db: Session, universe_id: int) -> dict:
    """
    Lightweight check called by the Orchestrator BEFORE generating an episode.
    Returns {"ready": True} or {"ready": False, "blockers": [...]}
    """
    universe = db.query(Universe).filter(Universe.id == universe_id).first()
    if universe is None:
        return {"ready": False, "blockers": [{"label": "Universe", "detail": f"Universe {universe_id} không tồn tại."}]}

    report = audit_universe(db, universe)
    blockers = [c for c in report["checks"] if c["status"] == BLOCKER]

    return {
        "ready":    len(blockers) == 0,
        "readiness": report["readiness"],
        "blockers": blockers,
        "warnings": [c for c in report["checks"] if c["status"] == WARNING],
    }
