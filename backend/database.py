from sqlalchemy import create_engine
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker
from config import settings

engine_kwargs = {}
if settings.DATABASE_URL.startswith("sqlite"):
    engine_kwargs["connect_args"] = {"check_same_thread": False}

engine = create_engine(settings.DATABASE_URL, **engine_kwargs)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def get_db():
    db = SessionLocal()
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
    ]
    for _sql in _alter_migrations:
        try:
            with engine.connect() as conn:
                conn.execute(text(_sql))
                conn.commit()
        except Exception:
            pass  # Column already exists — ignore
