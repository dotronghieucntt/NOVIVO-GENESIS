"""One place to see — and rebuild — every semantic-search index.

Each module keeps its own ChromaDB collection and its own ``reindex_*`` function,
which works fine until something invalidates the store as a whole. Renaming the
project did exactly that: the collections were renamed ``novivo_*`` ->
``novivo_genesis_*``, the compatibility copy in ``chroma_compat`` could not read
the old ones any more, and every new collection was left empty. The SQL rows still
carried their ``chroma_id`` so nothing looked broken, but every semantic search
quietly returned nothing.

There was no way to notice that from the app (each page just showed no results)
and no single control to fix it — the founder would have had to find and press six
separate per-module reindex buttons. So: report vectors-vs-rows per module, and
rebuild them all in one call.
"""
from __future__ import annotations

import logging

from sqlalchemy.orm import Session

logger = logging.getLogger(__name__)


def _safe_count(get_collection) -> int | None:
    """Vector count for a collection, or None when the store is unreachable."""
    try:
        col = get_collection()
        if col is None:
            return None
        return col.count()
    except Exception as exc:
        logger.warning("[RAG] count failed: %s", exc)
        return None


def _modules():
    """(key, label, get_collection, count_rows, reindex) for every indexed module."""
    from models.universe import (
        ViralFormula, CinematicTechnique, FounderVoiceEntry, FailureEntry,
    )
    from models.learning import StructuredLesson
    from models.ext_library import ExtLibraryItem

    from services import (
        founder_voice_service, failure_service, formula_service,
        technique_service, learning_service, ext_library_service,
        universe_memory_service,
    )

    return [
        (
            "founder_voice", "Tiếng nói Founder",
            founder_voice_service._get_collection,
            lambda db: db.query(FounderVoiceEntry).filter(FounderVoiceEntry.is_active == True).count(),
            lambda db: founder_voice_service.reindex_all(db),
        ),
        (
            "failure", "Thư viện thất bại",
            failure_service._get_collection,
            lambda db: db.query(FailureEntry).filter(FailureEntry.is_active == True).count(),
            lambda db: failure_service.reindex_all(db),
        ),
        (
            "formula", "Công thức viral",
            formula_service._get_formula_collection,
            lambda db: db.query(ViralFormula).filter(ViralFormula.is_active == True).count(),
            lambda db: formula_service.reindex_all_formulas(db),
        ),
        (
            "technique", "Kỹ xảo",
            technique_service._get_technique_collection,
            lambda db: db.query(CinematicTechnique).filter(CinematicTechnique.is_active == True).count(),
            lambda db: technique_service.reindex_all_techniques(db),
        ),
        (
            "lesson", "Bài học (Learning Loop)",
            learning_service._get_collection,
            lambda db: db.query(StructuredLesson).count(),
            _reindex_lessons,
        ),
        (
            "ext_library", "Kho tư liệu thực tế",
            ext_library_service._get_ext_collection,
            lambda db: db.query(ExtLibraryItem).count(),
            lambda db: ext_library_service.embed_processed_items(db),
        ),
        (
            "universe_memory", "Bộ nhớ vũ trụ (RAG)",
            universe_memory_service._get_collection,
            _count_memory_rows,
            _reindex_memory,
        ),
    ]


def _reindex_lessons(db: Session) -> int:
    """learning_service has an indexer but never had a bulk rebuild."""
    from models.learning import StructuredLesson
    from services import learning_service

    if learning_service._get_collection() is None:
        return 0
    lessons = db.query(StructuredLesson).all()
    for lesson in lessons:
        if not getattr(lesson, "chroma_id", None):
            lesson.chroma_id = f"lesson_{lesson.id}"
        learning_service._index_lesson(lesson)
    db.commit()
    return len(lessons)


def _count_memory_rows(db: Session) -> int:
    from models.universe import Episode
    return db.query(Episode).count()


def _reindex_memory(db: Session) -> int:
    from models.universe import Universe
    from services import universe_memory_service

    total = 0
    for (universe_id,) in db.query(Universe.id).all():
        try:
            counts = universe_memory_service.reindex_universe(db, universe_id)
            total += sum(v for v in counts.values() if isinstance(v, int))
        except Exception as exc:
            logger.warning("[RAG] memory reindex failed for universe %s: %s", universe_id, exc)
    return total


def get_status(db: Session) -> dict:
    """Rows in SQL vs vectors in ChromaDB, per module."""
    modules = []
    stale = 0
    unreachable = 0
    for key, label, get_col, count_rows, _ in _modules():
        try:
            rows = count_rows(db)
        except Exception as exc:
            logger.warning("[RAG] row count failed for %s: %s", key, exc)
            rows = None
        vectors = _safe_count(get_col)
        if vectors is None:
            state = "unreachable"
            unreachable += 1
        elif rows and vectors < rows:
            state = "stale"
            stale += 1
        else:
            state = "ok"
        modules.append({"key": key, "label": label, "rows": rows, "vectors": vectors, "state": state})
    return {
        "modules": modules,
        "stale_count": stale,
        "unreachable_count": unreachable,
        "healthy": stale == 0 and unreachable == 0,
    }


def reindex_all(db: Session) -> dict:
    """Rebuild every index from SQL. Slow (one embedding call per row) but idempotent."""
    results = {}
    for key, label, _, _, reindex in _modules():
        try:
            n = reindex(db)
            results[key] = {"ok": True, "indexed": n if isinstance(n, int) else None}
        except Exception as exc:
            logger.exception("[RAG] reindex failed for %s", key)
            results[key] = {"ok": False, "error": str(exc)[:200]}
    return {"results": results, "status": get_status(db)}
