from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from contextlib import asynccontextmanager
import traceback
import logging
import sys
import io

# Ensure stdout/stderr use UTF-8 in frozen exe (Windows cp1252 default breaks emoji)
if hasattr(sys.stdout, 'reconfigure'):
    try: sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    except Exception: pass
if hasattr(sys.stderr, 'reconfigure'):
    try: sys.stderr.reconfigure(encoding='utf-8', errors='replace')
    except Exception: pass

logging.basicConfig(level=logging.INFO)
# Suppress noisy third-party loggers
for _noisy in ("httpx", "httpcore", "google", "google_genai", "google.genai", "asyncio"):
    logging.getLogger(_noisy).setLevel(logging.WARNING)
from sqlalchemy.exc import IntegrityError
from core.enum_guard import InvalidEnumValue, install as install_enum_guard
from database import init_db
from models.user import User, UserRole
from database import SessionLocal
from core.security import get_password_hash
from routers import (
    auth_router, planning_router, chat_router, content_router,
    admin_router, settings_router,
    universe_router, orchestrator_router, production_router, analytics_router,
    training_router, formula_router, technique_router, graph_router, platform_router,
    founder_voice_router, failure_router, observability_router,
    canvas_router, learning_router, academy_router, trail_router,
    realworld_event_router, audience_router, power_map_router,
    evolution_map_router, arc_router, society_router,
    distribution_router, thumbnail_router, community_router, budget_router,
    compliance_router, sop_router, drama_router, tech_research_router, sociology_router,
    open_system_router,
    employee_workflow_router,
    control_center_router,
    timeline_router,
    review_router,
    department_router,
    ext_library_router,
    int_library_router,
    truth_router,
    pool_router,
    calendar_router,
    memory_map_router,
    link_tracker_router,
)
from config import settings


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: initialize DB and seed defaults
    install_enum_guard()
    init_db()
    _seed_admin()
    _seed_viral_rules()
    _seed_compliance_rules()
    _seed_universal_truths()
    # Disabled startup ChromaDB warmup: it can segfault on Windows and kill uvicorn
    # before the frontend can create universes. Indexing can still be run manually later.
    # import threading as _threading
    # _threading.Thread(target=_warmup_memory, daemon=True).start()
    _daily_canvas_pulse()
    _daily_learning_loop()
    _seed_employee_badges()
    import asyncio as _asyncio
    _asyncio.create_task(_async_learning_maintenance())
    _asyncio.create_task(_async_tech_scan())
    _asyncio.create_task(_async_open_system_pulse())
    _asyncio.create_task(_async_review_scheduler())
    _asyncio.create_task(_async_trend_monitor_scheduler())
    _asyncio.create_task(_async_ext_library_crawler_scheduler())
    _asyncio.create_task(_async_link_tracker_scheduler())
    _asyncio.create_task(_daily_job_supervisor())
    yield


def _seed_admin():
    """Create default admin if none exists.

    bao-mat-20261104: the bootstrap admin is SSO-only (no local password). It used
    to be seeded with the fixed password "Admin@123", reachable through the public
    /api/auth/token. Admins sign in through NOVIVO SSO (role admin/superadmin/manager).
    """
    from core.security import SSO_ONLY_PASSWORD_SENTINEL
    db = SessionLocal()
    try:
        if not db.query(User).filter(User.role == UserRole.admin).first():
            admin = User(
                username="admin",
                email="admin@company.com",
                hashed_password=SSO_ONLY_PASSWORD_SENTINEL,
                full_name="Administrator",
                role=UserRole.admin,
            )
            db.add(admin)
            db.commit()
            print("[OK] Default admin created (SSO-only, no local password)")
    finally:
        db.close()





def _seed_viral_rules():
    """Seed Bộ Luật Máu (Viral DNA Rules) if none exist."""
    from models.universe import ViralRule, RuleCategory
    _DEFAULT_RULES = [
        {
            "category": RuleCategory.hook,
            "title": "Luật 3 Giây Đầu",
            "description": "Câu mở đầu phải gây shock, tranh cãi hoặc tò mò. Bắt buộc có âm thanh giật mình, hình ảnh phóng to hoặc câu hỏi gây shock trong 3 giây đầu tiên.",
            "constraint": {"max_hook_seconds": 3, "require_sound_or_zoom": True},
            "priority": 10,
        },
        {
            "category": RuleCategory.retention,
            "title": "Luật Giữ Chân — Không Khung Hình Đứng Yên",
            "description": "Không khung hình nào được đứng im quá 2.5 giây. Mọi cảnh phải có chuyển động: zoom, pan, cut hoặc animation overlay.",
            "constraint": {"max_still_seconds": 2.5},
            "priority": 9,
        },
        {
            "category": RuleCategory.pacing,
            "title": "Luật Nhịp Độ — Dead Air = 0ms",
            "description": "Khoảng trống giữa các câu thoại (Dead air) = 0 mili-giây. Voice AI phải được cắt và ghép liền mạch không có khoảng lặng.",
            "constraint": {"max_dead_air_ms": 0},
            "priority": 9,
        },
        {
            "category": RuleCategory.structure,
            "title": "Luật Cliffhanger",
            "description": "Mỗi tập phải để lại đúng 1 câu hỏi chưa được trả lời ở cuối để ép người xem xem tập tiếp theo.",
            "constraint": {"require_cliffhanger": True, "max_cliffhangers": 1},
            "priority": 8,
        },
        {
            "category": RuleCategory.engagement,
            "title": "Luật Tranh Cãi",
            "description": "Mỗi tập phải lồng ghép ít nhất 1 yếu tố gây tranh cãi hoặc ý kiến trái chiều để ép khán giả comment.",
            "constraint": {"require_controversy": True},
            "priority": 7,
        },
        {
            "category": RuleCategory.audio,
            "title": "Luật Âm Thanh Mở Đầu",
            "description": "3 giây đầu phải có âm thanh giật mình (notification sound, whoosh, hoặc âm hiệu đặc trưng của vũ trụ).",
            "constraint": {"require_hook_sfx": True, "hook_duration_ms": 3000},
            "priority": 8,
        },
        {
            "category": RuleCategory.visual,
            "title": "Luật Định Dạng Dọc",
            "description": "Tất cả video xuất ở định dạng 9:16 (1080x1920) cho Shorts/Reels. Chủ thể chính luôn nằm ở 1/3 trên của màn hình.",
            "constraint": {"width": 1080, "height": 1920, "aspect_ratio": "9:16"},
            "priority": 6,
        },
    ]
    db = SessionLocal()
    try:
        if db.query(ViralRule).count() == 0:
            for rule_data in _DEFAULT_RULES:
                db.add(ViralRule(**rule_data))
            db.commit()
            print(f"[OK] Seeded {len(_DEFAULT_RULES)} default Viral DNA rules")
    finally:
        db.close()


def _seed_compliance_rules():
    """Seed default ComplianceRules if none exist."""
    from models.compliance import ComplianceRule, ComplianceCategory, ComplianceSeverity
    _DEFAULTS = [
        {
            "category": ComplianceCategory.copyright,
            "title": "Không dùng nhạc có bản quyền chưa được cấp phép",
            "description": "Tất cả âm nhạc trong video phải có giấy phép hợp lệ (royalty-free, CC0, hoặc đã mua bản quyền). Dùng nhạc bản quyền mà không có giấy phép có thể bị gỡ video hoặc kênh bị strike.",
            "severity": ComplianceSeverity.critical,
            "platform": None,
        },
        {
            "category": ComplianceCategory.ai_asset,
            "title": "Ghi rõ nội dung do AI tạo ra nếu platform yêu cầu",
            "description": "YouTube và TikTok yêu cầu khai báo nội dung được tạo bởi AI (hình ảnh, giọng nói, video). Không khai báo có thể dẫn đến gỡ video hoặc hạn chế phân phối.",
            "severity": ComplianceSeverity.high,
            "platform": None,
        },
        {
            "category": ComplianceCategory.platform_policy,
            "title": "Không vi phạm chính sách cộng đồng YouTube",
            "description": "Nội dung không được chứa: bạo lực cực đoan, ngôn từ thù địch, nội dung người lớn không được gắn nhãn, thông tin sai lệch nguy hiểm. Vi phạm dẫn đến strike kênh.",
            "severity": ComplianceSeverity.critical,
            "platform": "youtube",
        },
        {
            "category": ComplianceCategory.platform_policy,
            "title": "Không vi phạm chính sách cộng đồng TikTok",
            "description": "TikTok cấm nội dung nguy hiểm, kích động, thông tin sai lệch về sức khỏe và bầu cử. Nội dung cho người lớn phải gắn nhãn đúng cách.",
            "severity": ComplianceSeverity.critical,
            "platform": "tiktok",
        },
        {
            "category": ComplianceCategory.channel_safety,
            "title": "Không để kênh tích lũy quá 2 strikes",
            "description": "Mỗi kênh có ngưỡng an toàn tối đa 2 strikes trong 90 ngày. Strike thứ 3 dẫn đến xóa kênh vĩnh viễn. Cần theo dõi trạng thái strikes định kỳ.",
            "severity": ComplianceSeverity.critical,
            "platform": "youtube",
        },
        {
            "category": ComplianceCategory.style_risk,
            "title": "Tránh thumbnail gây hiểu nhầm (clickbait độc hại)",
            "description": "Thumbnail và tiêu đề phải phản ánh đúng nội dung video. Clickbait gây hiểu nhầm nghiêm trọng có thể bị đánh dấu và hạ điểm phân phối.",
            "severity": ComplianceSeverity.medium,
            "platform": None,
        },
    ]
    db = SessionLocal()
    try:
        if db.query(ComplianceRule).count() == 0:
            for rule_data in _DEFAULTS:
                db.add(ComplianceRule(**rule_data))
            db.commit()
            print(f"[OK] Seeded {len(_DEFAULTS)} default compliance rules")
    finally:
        db.close()


def _seed_universal_truths():
    """Seed Kho Chân Lý — Universal Truth Library (Giá Trị & Chân Lý module)."""
    try:
        from services.truth_service import seed_universal_truths as _seed_truths
        db = SessionLocal()
        try:
            n = _seed_truths(db)
            if n:
                print(f"[OK] Seeded {n} universal truths (Giá Trị & Chân Lý)")
        finally:
            db.close()
    except Exception as e:
        print(f"[WARN] Universal truths seed failed (non-fatal): {e}")


def _seed_employee_badges():
    """Seed default badge definitions for Module 24 — Employee Workflow."""
    try:
        from services.employee_workflow_service import seed_default_badges, mark_overdue_assignments, auto_apply_behavior_suggestions
        db = SessionLocal()
        try:
            seed_default_badges(db)
            overdue = mark_overdue_assignments(db)
            applied = auto_apply_behavior_suggestions(db)
            print(f"[OK] Employee badges seeded; {overdue} overdue marked; {applied} step hints applied")
        finally:
            db.close()
    except Exception as e:
        print(f"[WARN] Employee badge seed failed (non-fatal): {e}")


def _warmup_memory():
    """Index all existing ViralRules + ViralFormulas into ChromaDB on startup (idempotent)."""
    try:
        from services.universe_memory_service import index_all_viral_rules
        db = SessionLocal()
        try:
            count = index_all_viral_rules(db)
            print(f"[OK] Universe Memory: indexed {count} viral rules into RAG")
        finally:
            db.close()
    except Exception as e:
        print(f"[WARN] Universe Memory warmup failed (non-fatal): {e}")
    try:
        from services.formula_service import reindex_all_formulas
        db = SessionLocal()
        try:
            count = reindex_all_formulas(db)
            print(f"[OK] Formula Library: indexed {count} viral formulas into ChromaDB")
        finally:
            db.close()
    except Exception as e:
        print(f"[WARN] Formula Library warmup failed (non-fatal): {e}")
    try:
        from services.technique_service import reindex_all_techniques, seed_default_techniques
        db = SessionLocal()
        try:
            seed_default_techniques(db)
            reindex_all_techniques(db)
        finally:
            db.close()
    except Exception as e:
        print(f"[WARN] Technique Library warmup failed (non-fatal): {e}")
    try:
        from services.platform_service import seed_default_rules
        db = SessionLocal()
        try:
            seed_default_rules(db)
        finally:
            db.close()
    except Exception as e:
        print(f"[WARN] Platform rules seed failed (non-fatal): {e}")
    try:
        from services.compliance_service import seed_default_rules as seed_default_compliance_rules
        db = SessionLocal()
        try:
            seed_default_compliance_rules(db)
        finally:
            db.close()
    except Exception as e:
        print(f"[WARN] Compliance rules seed failed (non-fatal): {e}")
    try:
        from services.founder_voice_service import reindex_all as reindex_voice
        from services.failure_service import reindex_all as reindex_failure
        db = SessionLocal()
        try:
            reindex_voice(db)
            reindex_failure(db)
        finally:
            db.close()
    except Exception as e:
        print(f"[WARN] Voice/Failure library warmup failed (non-fatal): {e}")


def _daily_canvas_pulse(quiet: bool = False):
    """
    Record daily canvas pulse (Mảnh 3 — time passage).
    Uses a simple file-based lock so it only runs once per calendar day
    even if the server restarts multiple times.
    """
    import os, sys
    try:
        from datetime import date
        flag_path = os.path.join(os.path.dirname(__file__), ".canvas_pulse_date")
        today_str = str(date.today())
        if os.path.exists(flag_path):
            with open(flag_path) as f:
                if f.read().strip() == today_str:
                    if not quiet:
                        print("[Canvas] Daily pulse already recorded today — skipping")
                    return
        from services.canvas_service import record_daily_pulse
        db = SessionLocal()
        try:
            n = record_daily_pulse(db)
            print(f"[Canvas] Daily pulse recorded for {n} active universes")
            with open(flag_path, "w") as f:
                f.write(today_str)
        finally:
            db.close()
    except Exception as e:
        print(f"[WARN] Canvas daily pulse failed (non-fatal): {e}")


def _daily_learning_loop(quiet: bool = False):
    """
    Sync learning loop maintenance (runs on startup, file-locked once per day):
      - Expire check-ins overdue by > 14 days
    The async parts (generate_questions, check_and_promote) run via _async_learning_maintenance().
    """
    import os
    try:
        from datetime import date, datetime, timezone, timedelta
        flag_path = os.path.join(os.path.dirname(__file__), ".learning_loop_date")
        today_str = str(date.today())
        if os.path.exists(flag_path):
            with open(flag_path) as f:
                if f.read().strip() == today_str:
                    if not quiet:
                        print("[Learning] Daily loop already ran today — skipping")
                    return

        from models.learning import EpisodeCheckIn, CheckInStatus
        from services.settings_service import get_int
        db = SessionLocal()
        try:
            now = datetime.now(timezone.utc)
            cutoff = now - timedelta(days=get_int("checkin_overdue_days", 14))
            expired = db.query(EpisodeCheckIn).filter(
                EpisodeCheckIn.status == CheckInStatus.pending,
                EpisodeCheckIn.due_at <= cutoff,
            ).all()
            for ci in expired:
                ci.status = CheckInStatus.expired
            if expired:
                db.commit()
            print(f"[Learning] Expired {len(expired)} overdue check-ins")
            with open(flag_path, "w") as f:
                f.write(today_str)
        finally:
            db.close()
    except Exception as e:
        print(f"[WARN] Learning daily loop failed (non-fatal): {e}")


async def _async_learning_maintenance():
    """
    Startup kick-off; _daily_job_supervisor() repeats it hourly:
      1. Generate questions for due check-ins that don't have any yet
      2. Run check_and_promote() — auto-elevate lessons → ViralRules
    """
    import asyncio
    await asyncio.sleep(5)  # Give the server a moment to fully start
    await _async_learning_maintenance_once()


async def _async_learning_maintenance_once():
    """The maintenance pass itself, minus the startup delay."""
    from services.learning_service import get_due_checkins, generate_questions, check_and_promote
    db = SessionLocal()
    try:
        due = get_due_checkins(db)
        generated = 0
        for ci in due:
            if not ci.questions:
                try:
                    await generate_questions(db, ci.id)
                    generated += 1
                except Exception as _qe:
                    import logging
                    logging.getLogger(__name__).warning(
                        "[Learning] Question gen failed for checkin %s: %s", ci.id, _qe
                    )
        try:
            events = await check_and_promote(db)
            promoted = len(events)
        except Exception as _pe:
            import logging
            logging.getLogger(__name__).warning("[Learning] Promotion failed: %s", _pe)
            promoted = 0
        print(f"[Learning] Async maintenance: {generated} questions generated, {promoted} lessons promoted")
    except Exception as e:
        print(f"[WARN] Learning async maintenance failed: {e}")
    finally:
        db.close()


async def _async_tech_scan():
    """
    Startup kick-off for the daily tech scan. _daily_job_supervisor() re-runs it
    every hour so it also fires on days the process never restarted; the
    file-based date lock keeps it to at most one scan per calendar day.
    """
    import asyncio
    await asyncio.sleep(15)  # let server fully start before crawling
    await _async_tech_scan_once()


async def _async_tech_scan_once(quiet: bool = False):
    """The scan itself, minus the startup delay. Safe to call any time."""
    import os
    from datetime import date
    try:
        flag_path = os.path.join(os.path.dirname(__file__), ".tech_scan_date")
        today_str = str(date.today())
        if os.path.exists(flag_path):
            with open(flag_path) as _f:
                if _f.read().strip() == today_str:
                    if not quiet:
                        print("[TechScan] Daily scan already ran today — skipping")
                    return
        from services.tech_research_service import daily_auto_scan
        db = SessionLocal()
        try:
            n = await daily_auto_scan(db)
            print(f"[TechScan] Daily auto-scan complete — {n} new entries discovered")
            with open(flag_path, "w") as _f:
                _f.write(today_str)
        finally:
            db.close()
    except Exception as e:
        print(f"[WARN] Tech daily scan failed (non-fatal): {e}")


async def _async_open_system_pulse():
    """
    Async background task — Module 16 Hệ thống Mở daily creative pulse:
      BƯỚC 1: Hấp thụ — absorb new signals from tech_research, community, events, failures
      BƯỚC 3: Nổ     — AI generates PENDING proposals for Founder to judge

    Bot chủ động: Founder wakes up to new PENDING proposals. Kicked off at startup and
    re-checked hourly by _daily_job_supervisor(); the file-based date lock keeps it
    to at most one pulse per calendar day.
    """
    import asyncio
    await asyncio.sleep(25)  # after tech scan (15s), give extra 10s
    await _async_open_system_pulse_once()


async def _async_open_system_pulse_once(quiet: bool = False):
    """The pulse itself, minus the startup delay. Safe to call any time."""
    import os
    from datetime import date
    try:
        flag_path = os.path.join(os.path.dirname(__file__), ".open_system_pulse_date")
        today_str = str(date.today())
        if os.path.exists(flag_path):
            with open(flag_path) as _f:
                if _f.read().strip() == today_str:
                    if not quiet:
                        print("[OpenSystem] Daily pulse already ran today — skipping")
                    return
        from services.open_system_service import daily_open_system_pulse
        db = SessionLocal()
        try:
            summary = await daily_open_system_pulse(db)
            print(
                f"[OpenSystem] Daily pulse complete — "
                f"absorbed={summary.get('absorbed', 0)} signals, "
                f"generated={summary.get('proposals_generated', 0)} proposals"
            )
            with open(flag_path, "w") as _f:
                _f.write(today_str)
        finally:
            db.close()
    except Exception as e:
        print(f"[WARN] Open system daily pulse failed (non-fatal): {e}")


async def _daily_job_supervisor():
    """Re-run the once-a-day jobs when the calendar day rolls over.

    Every job below already refuses to work twice in one day (file-based date
    flag), but they were only ever called from the startup hook. This process is
    kept alive for days by the watchdog, so from day two on there was no canvas
    pulse, no check-in expiry, no tech scan and no Open System proposals waiting
    in the morning. Poll hourly and let each job's own flag decide.
    """
    import asyncio
    while True:
        await asyncio.sleep(3600)
        try:
            _daily_canvas_pulse(quiet=True)
            _daily_learning_loop(quiet=True)
            await _async_learning_maintenance_once()
            await _async_tech_scan_once(quiet=True)
            await _async_open_system_pulse_once(quiet=True)
        except Exception as exc:
            print(f"[WARN] Daily job supervisor iteration failed (non-fatal): {exc}")


async def _async_review_scheduler():
    """
    3-Tầng AI Code Review — scheduler chạy mỗi REVIEW_CYCLE_HOURS giờ.

    Tầng 1 (Worker)    — Gemini Flash đọc từng file code/log
    Tầng 2 (Aggregator) — Gemini Flash tổng hợp findings
    Tầng 3 (Judge)     — Gemini Flash kết luận + tạo proposals + Telegram

    Chờ 60 giây sau startup để server ổn định trước khi chạy lần đầu.
    Sau đó chạy mỗi REVIEW_CYCLE_HOURS giờ liên tục.
    """
    import asyncio, os
    from config import settings as _cfg
    from services import review_worker_service as _worker
    from services import review_aggregator_service as _aggregator
    from services import review_judge_service as _judge
    from routers.settings import get_setting
    from services.settings_service import get_int

    # Chờ server ổn định (đọc từ DB, default 60s)
    await asyncio.sleep(get_int("review_startup_delay_sec", 60))
    print("[AIReview] Scheduler started — reading enabled/cycle from DB each iteration")

    while True:
        try:
            db = SessionLocal()
            try:
                # Đọc cài đặt từ DB mỗi chu trình (để UI toggle có hiệu lực ngay)
                _enabled_str = get_setting(db, "review_enabled") or str(_cfg.REVIEW_ENABLED)
                _enabled = _enabled_str.lower() not in ("false", "0", "")
                _cycle_str = get_setting(db, "review_cycle_hours") or str(_cfg.REVIEW_CYCLE_HOURS)
                _cycle_hours = float(_cycle_str) if _cycle_str else _cfg.REVIEW_CYCLE_HOURS

                if not _enabled:
                    print("[AIReview] Disabled via settings — skipping this cycle")
                else:
                    cycle_id = await _worker.run_worker_cycle(db)
                    if cycle_id and cycle_id != -1:
                        summary_id = await _aggregator.run_aggregator(db, cycle_id)
                        if summary_id:
                            await _judge.run_judge(db, cycle_id)
            finally:
                db.close()
        except Exception as _e:
            print(f"[AIReview] Scheduler error (non-fatal): {_e}")
            _cycle_hours = _cfg.REVIEW_CYCLE_HOURS

        # Ngủ đến chu trình tiếp theo
        await asyncio.sleep(_cycle_hours * 3600)


async def _async_trend_monitor_scheduler():
    """
    Phong Ban AI — Trend Spotter ngam.
    Quet xu huong cho tat ca universe dang hoat dong moi DEPT_TREND_CHECK_HOURS gio.
    Chay hoan toan ngam — Founder khong can trigger thu cong.
    Đọc enabled + cycle từ DB mỗi vòng để UI toggle có hiệu lực ngay.
    """
    import asyncio
    from config import settings as _cfg
    from services import trend_monitor_service as _trend
    from services.settings_service import get_int
    from routers.settings import get_setting

    # Cho server on định
    await asyncio.sleep(get_int("trend_startup_delay_sec", 120))

    while True:
        try:
            db = SessionLocal()
            try:
                _enabled_str = get_setting(db, "dept_enabled") or str(_cfg.DEPT_ENABLED)
                _enabled = _enabled_str.lower() not in ("false", "0", "")
                if not _enabled:
                    print("[TrendMonitor] Department disabled via settings — skipping this cycle")
                else:
                    total = await _trend.scan_all_universes(db)
                    print(f"[TrendMonitor] Quet xong — {total} xu huong moi")
            finally:
                db.close()
        except Exception as _e:
            print(f"[TrendMonitor] Scheduler error (non-fatal): {_e}")

        _cycle_hours = get_int("dept_trend_check_hours", _cfg.DEPT_TREND_CHECK_HOURS)
        await asyncio.sleep(max(1, _cycle_hours) * 3600)


async def _async_ext_library_crawler_scheduler():
    """
    KHO TƯ LIỆU THỰC TẾ — Tự động crawl + xử lý AI theo lịch của từng Universe.
    Chu kỳ crawl đọc từ DB (ext_library_crawl_hours, default 6h) mỗi vòng.
    """
    import asyncio
    from services import ext_library_service as _ext_svc
    from services.settings_service import get_int
    from models.universe import Universe, UniverseStatus

    # Delay khởi động (đọc từ DB, default 180s — sau review + trend schedulers)
    await asyncio.sleep(get_int("ext_library_startup_delay_sec", 180))
    print("[ExtLibrary] Auto-crawler scheduler started")

    while True:
        try:
            db = SessionLocal()
            try:
                universes = (
                    db.query(Universe)
                    .filter(Universe.status == UniverseStatus.active)
                    .all()
                )
                for uni in universes:
                    try:
                        await _ext_svc.crawl_for_universe(uni.id, db)
                    except Exception as _ue:
                        print(f"[ExtLibrary] Universe {uni.id} crawl error (non-fatal): {_ue}")
                    await asyncio.sleep(2)  # Pace between universes
                print(f"[ExtLibrary] Scheduler cycle done — {len(universes)} universes scanned")
            finally:
                db.close()
        except Exception as _e:
            print(f"[ExtLibrary] Scheduler error (non-fatal): {_e}")

        _crawl_hours = max(1, get_int("ext_library_crawl_hours", 6))
        await asyncio.sleep(_crawl_hours * 3600)


async def _async_link_tracker_scheduler():
    """
    Link Tracker — tự phân tích lại tất cả link active theo chu kỳ.
    Chu kỳ đọc từ DB (link_tracking_cycle_hours, default 24h). Toggle qua link_tracking_enabled.
    """
    import asyncio
    from services import link_tracker_service as _lt_svc
    from services.settings_service import get_int
    from routers.settings import get_setting

    await asyncio.sleep(get_int("link_tracker_startup_delay_sec", 240))
    print("[LinkTracker] Auto-scheduler started")

    while True:
        _cycle_hours = 24
        try:
            db = SessionLocal()
            try:
                _enabled_str = get_setting(db, "link_tracking_enabled") or "true"
                _enabled = _enabled_str.lower() not in ("false", "0", "")
                _cycle_hours = max(1, get_int("link_tracking_cycle_hours", 24))
                if not _enabled:
                    print("[LinkTracker] Disabled via settings — skipping this cycle")
                else:
                    res = await _lt_svc.run_daily_cycle(db)
                    print(f"[LinkTracker] Cycle done — {res}")
            finally:
                db.close()
        except Exception as _e:
            print(f"[LinkTracker] Scheduler error (non-fatal): {_e}")

        await asyncio.sleep(_cycle_hours * 3600)


app = FastAPI(
    title=settings.APP_NAME,
    version="1.0.0",
    description="NOVIVO GENESIS API — Powered by Gemini",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5174",
        "http://localhost:3000",
        "http://127.0.0.1:5174",
        "http://127.0.0.1:8001",
        "tauri://localhost",
        "null",          # Electron file:// origin
    ],
    allow_origin_regex=r"file://.*",   # catch all file:// variants
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Nhật ký thao tác NOVIVO AUDIT (nhật ký thao tác 04/11/2026): middleware ASGI + nghe ORM
# của phiên request. Chỉ bật khi chạy uvicorn/exe; xem core/audit.py.
from core import audit as _novivo_audit  # noqa: E402
_novivo_audit.install(app)

app.include_router(auth_router)
app.include_router(planning_router)
app.include_router(chat_router)
app.include_router(content_router)
app.include_router(admin_router)
app.include_router(settings_router)
# Universe Engine (5-layer content factory)
app.include_router(universe_router)
app.include_router(orchestrator_router)
app.include_router(production_router)
app.include_router(analytics_router)
# Training Chatbot
app.include_router(training_router)
# Công Nghệ Lõi — Viral Formula DB (Module 5)
app.include_router(formula_router)
# Kỹ Xảo — Cinematic Technique Library (Module 6)
app.include_router(technique_router)
# Knowledge Graph — System Self-Map + Readiness Guard (Module 7)
app.include_router(graph_router)
# Thuật Toán Nền Tảng — Platform Algorithm Layer (Module 8)
app.include_router(platform_router)
# Founder Voice — Triết lý thẩm mỹ của Founder
app.include_router(founder_voice_router)
# Failure Library — Học từ thất bại có hệ thống
app.include_router(failure_router)
# Observability Layer — Kính hiển vi của hệ thống
app.include_router(observability_router)
# Canvas Intelligence — Bức tranh ghép
app.include_router(canvas_router)
# Active Learning Loop — Vòng lặp học tập chủ động
app.include_router(learning_router)
# Staff Training Academy — Học viện đào tạo nhân sự
app.include_router(academy_router)
# Activity Trail — Dấu vết hoạt động
app.include_router(trail_router)
# Real World Events — Radar thế giới thực
app.include_router(realworld_event_router)
# Audience Demographics — Nhân khẩu học (Module 18)
app.include_router(audience_router)
# Power Map — Chính Trị / Quyền Lực / Giai Cấp (Module 19)
app.include_router(power_map_router)
# Evolution Map — Cơ Cấu Tiến Hóa (Module 20)
app.include_router(evolution_map_router)
# Dòng Thời Gian — MacroArc + SeasonArc (3rd Orchestrator prompt layer)
app.include_router(arc_router)
# Xã Hội Vạn Vật — 7-tier Society (4th Orchestrator prompt layer)
app.include_router(society_router)
# Phân Phối — Distribution Scheduler
app.include_router(distribution_router)
# Thumbnail & Tiêu Đề — Click Trigger
app.include_router(thumbnail_router)
# Cộng Đồng — Community Signal → Ý tưởng từ khán giả
app.include_router(community_router)
# Ngân Sách & ROI — Budget tracking & ROI report
app.include_router(budget_router)
# Compliance — Legal & copyright guidance
app.include_router(compliance_router)
# SOP — Standard Operating Procedures (Người Giao Việc)
app.include_router(sop_router)
app.include_router(drama_router)
app.include_router(tech_research_router)
app.include_router(sociology_router)  # Module 15 — Xã hội học
app.include_router(open_system_router)       # Module 16 — Hệ thống Mở
app.include_router(employee_workflow_router) # Module 24 — Giao diện Nhân viên
app.include_router(control_center_router)    # Anti-Hardcore Control Center — /api/control
app.include_router(timeline_router)          # Mạng Lưới Sống — Living Timeline — /api/timeline
app.include_router(review_router)            # 3-Tầng AI Code Review — /api/review
app.include_router(department_router)        # Phòng Ban AI — /api/department
app.include_router(ext_library_router)       # KHO TƯ LIỆU THỰC TẾ — /api/ext-library
app.include_router(int_library_router)       # KHO NỘI BỘ 7 NGĂN — /api/int-library
app.include_router(truth_router)             # Giá Trị & Chân Lý — /api/truth
app.include_router(pool_router)              # Hồ Tổng Hợp — Pooling Idea Engine — /api/pool
app.include_router(calendar_router)          # Lịch Vũ Trụ — Universe Calendar (xương sống) — /api/calendar
app.include_router(memory_map_router)        # Bản Đồ Ký Ức — Memory Map (graph sự kiện theo tập) — /api/memory-map
app.include_router(link_tracker_router)     # Link Tracker — dán link video, AI tự phân tích rút bài học — /api/link-tracker


@app.get('/health', include_in_schema=False)
async def health_check():
    return {'status': 'ok', 'app': settings.APP_NAME}


@app.exception_handler(InvalidEnumValue)
async def invalid_enum_handler(request: Request, exc: InvalidEnumValue):
    """A value outside a declared enum was about to be written.

    Before the guard existed this reached the DB verbatim and every later read of
    that table answered 500 forever; now it is a normal validation error.
    """
    return JSONResponse(status_code=422, content={"detail": str(exc)})


@app.exception_handler(IntegrityError)
async def integrity_error_handler(request: Request, exc: IntegrityError):
    """DB constraint violations are client errors, not server crashes."""
    raw = str(getattr(exc, "orig", exc))
    if "UNIQUE constraint" in raw:
        status_code, detail = 409, "Dữ liệu đã tồn tại (trùng khóa duy nhất)."
    elif "NOT NULL constraint" in raw:
        status_code, detail = 422, "Thiếu trường bắt buộc."
    elif "FOREIGN KEY constraint" in raw:
        status_code, detail = 422, "Tham chiếu tới bản ghi không tồn tại."
    else:
        status_code, detail = 400, "Yêu cầu vi phạm ràng buộc dữ liệu."
    if settings.DEBUG:
        detail = f"{detail} [{raw}]"
    print(f"[INTEGRITY ERROR] {request.method} {request.url}", flush=True)
    return JSONResponse(status_code=status_code, content={"detail": detail})


@app.exception_handler(ValueError)
async def value_error_handler(request: Request, exc: ValueError):
    """Service layer signals "bad request" / "not found" by raising ValueError.

    Most routers already translate it, but a handful never did and the message -
    usually a ready-to-show Vietnamese sentence like "Không tìm thấy tập" - reached the
    user as a bare "Internal server error" 500 instead.
    """
    if isinstance(exc, InvalidEnumValue):       # has its own 422 handler
        raise exc
    msg = str(exc)
    low = msg.lower()
    not_found = "not found" in low or "không tìm thấy" in low
    print(f"[VALUE ERROR] {request.method} {request.url} -> {msg}", flush=True)
    return JSONResponse(status_code=404 if not_found else 400, content={"detail": msg})


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    from fastapi import HTTPException as FastHTTPException
    from starlette.exceptions import HTTPException as StarletteHTTPException
    # Don't intercept HTTPExceptions - let FastAPI handle them normally
    if isinstance(exc, (FastHTTPException, StarletteHTTPException)):
        raise exc
    tb = traceback.format_exc()
    print(f"[UNHANDLED ERROR] {request.method} {request.url}\n{tb}", flush=True)
    # Exception text can carry SQL, file paths and row contents - only echo it
    # back to the caller when the server is explicitly running in debug mode.
    detail = (
        f"Internal server error: {type(exc).__name__}: {exc}"
        if settings.DEBUG
        else "Lỗi hệ thống. Vui lòng thử lại hoặc xem log server."
    )
    return JSONResponse(status_code=500, content={"detail": detail})


if __name__ == "__main__":
    import uvicorn
    import sys as _sys
    if getattr(_sys, 'frozen', False):
        # Frozen exe (PyInstaller): pass app object directly so uvicorn never
        # tries to import via string (which triggers watchfiles reloader).
        # reload=False is mandatory – watchfiles restarts the exe endlessly.
        uvicorn.run(app, host="127.0.0.1", port=8001, reload=False)
    else:
        uvicorn.run("main:app", host="127.0.0.1", port=8001, reload=settings.DEBUG)
