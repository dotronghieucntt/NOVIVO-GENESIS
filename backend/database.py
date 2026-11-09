import shutil
from pathlib import Path

from sqlalchemy import create_engine
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import Session, sessionmaker
from config import settings


def _sqlite_path_from_url(database_url: str) -> Path | None:
    prefix = "sqlite:///"
    if not database_url.startswith(prefix):
        return None

    raw_path = database_url[len(prefix):]
    if raw_path.startswith("./"):
        return Path(raw_path[2:])
    return Path(raw_path)


def _ensure_sqlite_legacy_fallback(database_url: str) -> None:
    """Copy the legacy database into the NOVIVO GENESIS database path when needed."""
    target = _sqlite_path_from_url(database_url)
    if target is None or target.name != "novivo_genesis.db" or target.exists():
        return

    legacy = target.with_name("content" + "_planner.db")
    fallback_legacy = Path("content" + "_planner.db")
    if legacy.exists():
        shutil.copy2(legacy, target)
    elif fallback_legacy.exists():
        shutil.copy2(fallback_legacy, target)


_ensure_sqlite_legacy_fallback(settings.DATABASE_URL)

engine_kwargs = {}
if settings.DATABASE_URL.startswith("sqlite"):
    engine_kwargs["connect_args"] = {"check_same_thread": False}

engine = create_engine(settings.DATABASE_URL, **engine_kwargs)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


class RequestSession(Session):
    """Phiên của request (get_db) — y hệt Session, chỉ khác tên lớp.

    Nhật ký thao tác 04/11/2026 (core/audit.py) chỉ nghe lớp này: thay đổi qua phiên của
    request là việc của người; tác vụ nền mở SessionLocal() riêng là việc của máy.
    """


RequestSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine, class_=RequestSession)


def get_db():
    db = RequestSessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db():
    """Create all tables and seed default admin user."""
    from models import user, content, script, setting  # noqa: F401
    from models import universe, training  # noqa: F401  ← ensures MacroArc/SeasonArc/ViralFormula/CinematicTechnique are registered
    from models import budget             # noqa: F401  ← BudgetEntry
    from models import community          # noqa: F401  ← CommunitySignal
    from models import compliance         # noqa: F401  ← ComplianceRule
    from models import learning  # noqa: F401  ← EpisodeCheckIn, StructuredLesson
    from models import academy  # noqa: F401  ← StaffProfile, SkillObservation, StaffExercise, ExerciseSubmission
    from models import trail          # noqa: F401  ← TrailEvent
    from models import realworld_event  # noqa: F401  ← RealWorldEvent
    from models import audience_profile   # noqa: F401  ← AudienceProfile
    from models import power_map          # noqa: F401  ← PowerMap
    from models import evolution_map      # noqa: F401  ← EvolutionMap
    from models import sop                # noqa: F401  ← SOP, SOPAssignment
    from models import drama               # noqa: F401  ← DramaConfig
    from models import tech_research        # noqa: F401  ← TechEntry, TechScan
    from models import sociology             # noqa: F401  ← SociologyConfig
    from models import open_system           # noqa: F401  ← IdeaSignal, IdeaProposal
    from models import employee_workflow       # noqa: F401  ← TaskTemplate, TaskStep, TaskAssignment, StepCompletion, EmployeeStreak, BadgeDefinition, BadgeAward, BehaviorLog
    from models import prompt_log              # noqa: F401  ← PromptLog (Tầng 5: token usage self-learning)
    from models import timeline_node              # noqa: F401  ← TimelineNode (Mạng Lưới Sống)
    from models import upgrade_proposal           # noqa: F401  ← UpgradeProposal (Tầng 4 Observability)
    from models import review                     # noqa: F401  ← ReviewCycle/Finding/Summary/Verdict/Learning (3-Tầng AI Review)
    from models import department                  # noqa: F401  ← DeptSession/DeptTask/TrendAlert (Phòng Ban AI)
    from models import ext_library                 # noqa: F401  ← ExtLibraryItem/ExtCrawlConfig/ExtCrawlJob (KHO TƯ LIỆU THỰC TẾ)
    from models import int_library                  # noqa: F401  ← LoreLocation/LoreArtifact/LoreMystery/LoreChronicleEvent (KHO NỘI BỘ 7 NGĂN)
    from models import truth                         # noqa: F401  ← UniversalTruth/UniverseTruthValue (Truth Engine)
    from models import pool                          # noqa: F401  ← SignalPool/MasterPlan/IdeaQueue
    from models import calendar                      # noqa: F401  ← ContentCalendar/CalendarEvent
    from models import link_tracker                  # noqa: F401  ← LinkTracker/LinkTrackerLesson (Analytics auto-track link)
    Base.metadata.create_all(bind=engine)
    # Migration: add source_id column to knowledge_documents if not already present
    from sqlalchemy import text
    try:
        with engine.connect() as conn:
            conn.execute(text(
                "ALTER TABLE knowledge_documents ADD COLUMN source_id INTEGER REFERENCES knowledge_sources(id)"
            ))
            conn.commit()
    except Exception:
        pass  # Column already exists — ignore
    # Migration: add dislikes + negative_comment_count to performance_metrics
    _alter_migrations = [
        "ALTER TABLE performance_metrics ADD COLUMN dislikes INTEGER DEFAULT 0",
        "ALTER TABLE performance_metrics ADD COLUMN negative_comment_count INTEGER DEFAULT 0",
        "ALTER TABLE viral_rules ADD COLUMN universe_id INTEGER REFERENCES universes(id)",
        "ALTER TABLE community_signals ADD COLUMN archetype_signal VARCHAR(64)",
        "ALTER TABLE universes ADD COLUMN unspoken_laws TEXT DEFAULT '[]'",
        "ALTER TABLE users ADD COLUMN company_tier INTEGER DEFAULT 4",
        "ALTER TABLE users ADD COLUMN permissions TEXT DEFAULT NULL",
        # Tầng 1 Observability — track API response time per Orchestrator call
        "ALTER TABLE prompt_logs ADD COLUMN duration_ms INTEGER DEFAULT NULL",
        # Memory Map — liên kết sự kiện + nguồn idea
        "ALTER TABLE lore_chronicle_events ADD COLUMN source_idea_id INTEGER",
        "ALTER TABLE lore_chronicle_events ADD COLUMN linked_events TEXT DEFAULT '[]'",
        "ALTER TABLE scripts ADD COLUMN episode_ref VARCHAR(32)",
        "ALTER TABLE scripts ADD COLUMN pool_idea_id INTEGER",
        "ALTER TABLE content_history ADD COLUMN source VARCHAR(64) DEFAULT 'planning' NOT NULL",
        "ALTER TABLE audience_profiles ADD COLUMN target_country_code VARCHAR(16)",
        "ALTER TABLE audience_profiles ADD COLUMN target_country_name VARCHAR(100)",
        "ALTER TABLE audience_profiles ADD COLUMN target_market VARCHAR(150)",
        "ALTER TABLE audience_profiles ADD COLUMN primary_language VARCHAR(50)",
        "ALTER TABLE audience_profiles ADD COLUMN local_references JSON DEFAULT '[]'",
        "ALTER TABLE audience_profiles ADD COLUMN local_slang JSON DEFAULT '[]'",
        "ALTER TABLE audience_profiles ADD COLUMN cultural_taboos JSON DEFAULT '[]'",
        "ALTER TABLE audience_profiles ADD COLUMN localization_notes TEXT",
    ]
    for _sql in _alter_migrations:
        try:
            with engine.connect() as conn:
                conn.execute(text(_sql))
                conn.commit()
        except Exception:
            pass  # Column already exists — ignore
