"""Delete everything belonging to a universe — and find what was already left behind.

SQLite runs here without ``PRAGMA foreign_keys=ON`` and only a handful of models
wire a cascade back to ``Universe``, so deleting a universe used to leave its rows
alive in every table the delete route did not name by hand. That list covered 4
modules out of the 49 tables carrying a ``universe_id``, plus 17 more that hang off
those tables indirectly (``episodes`` -> ``performance_metrics`` and so on).

Rather than growing a hand-written list every time a module is added, walk the
mapper metadata: any table with a ``universe_id`` column is a direct child, and
anything reachable from one of those by a foreign key is an indirect child. New
modules are covered the moment their model is registered.
"""
from __future__ import annotations

import logging

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from database import Base

logger = logging.getLogger(__name__)

# Rows here belong to a person or to the whole system, never to one universe.
_NEVER_CASCADE = {"users", "universes", "system_settings", "badge_definitions"}


def _direct_tables():
    return [
        t for t in Base.metadata.sorted_tables
        if t.name not in _NEVER_CASCADE and "universe_id" in t.columns
    ]


def _fk_edges():
    """(child_table, fk_column, parent_table) for every FK we may follow downward."""
    edges = []
    for table in Base.metadata.sorted_tables:
        if table.name in _NEVER_CASCADE:
            continue
        for col in table.columns:
            for fk in col.foreign_keys:
                parent = fk.column.table
                if parent.name in _NEVER_CASCADE:
                    continue
                edges.append((table, col, parent))
    return edges


def _levels():
    """Tables grouped by distance from a universe.

    Level 0: tables with ``universe_id``.
    Level n: tables pointing at a table in level n-1, as (table, fk_column, parent).
    A table is only assigned to the first level that reaches it, so the graph is
    walked once and cycles cannot loop.
    """
    direct = _direct_tables()
    out: list[list] = [[(t, None, None) for t in direct]]
    edges = _fk_edges()
    seen = {t.name for t in direct}
    while True:
        parents = {t.name for t, _, _ in out[-1]}
        nxt = [
            (child, fk_col, parent)
            for child, fk_col, parent in edges
            if parent.name in parents and child.name not in seen
        ]
        if not nxt:
            break
        for child, _, _ in nxt:
            seen.add(child.name)
        out.append(nxt)
    return out


def _row_selectors(universe_ids: list[int]):
    """{table_name: (table, condition)} for every row owned by these universes."""
    selectors: dict[str, tuple] = {}
    for depth, level in enumerate(_levels()):
        for table, fk_col, parent in level:
            if depth == 0:
                cond = table.c.universe_id.in_(universe_ids)
            else:
                parent_entry = selectors.get(parent.name)
                if parent_entry is None or "id" not in parent.columns:
                    continue
                parent_table, parent_cond = parent_entry
                cond = fk_col.in_(select(parent_table.c.id).where(parent_cond))
            selectors[table.name] = (table, cond)
    return selectors


def _ordered_deletions(universe_ids: list[int]):
    """(table, condition) deepest-child-first, so nothing is referenced after removal."""
    selectors = _row_selectors(universe_ids)
    ordered = []
    for level in reversed(_levels()):
        for table, _, _ in level:
            entry = selectors.get(table.name)
            if entry is not None:
                ordered.append(entry)
    return ordered


def _sweep(db: Session, universe_ids: list[int], dry_run: bool) -> dict[str, int]:
    if not universe_ids:
        return {}
    report: dict[str, int] = {}
    for table, cond in _ordered_deletions(universe_ids):
        n = db.execute(select(func.count()).select_from(table).where(cond)).scalar() or 0
        if not n:
            continue
        report[table.name] = report.get(table.name, 0) + n
        if not dry_run:
            db.execute(table.delete().where(cond))
    return report


def purge_universe_children(db: Session, universe_id: int, dry_run: bool = False) -> dict[str, int]:
    """Remove every row belonging to `universe_id`, except the universe row itself.

    The caller still deletes the ``Universe`` row afterwards (and keeps whatever ORM
    cascades are wired). Safe to call immediately before that delete.
    """
    report = _sweep(db, [universe_id], dry_run)
    if report and not dry_run:
        logger.info("[UniversePurge] universe %s: removed %s", universe_id, report)
    return report


def find_orphans(db: Session) -> dict:
    """Rows still pointing at a universe id that no longer exists."""
    universes = Base.metadata.tables["universes"]
    alive = {row[0] for row in db.execute(select(universes.c.id)).fetchall()}
    orphan_ids: set[int] = set()
    for table in _direct_tables():
        rows = db.execute(
            select(table.c.universe_id).where(table.c.universe_id.isnot(None)).distinct()
        ).fetchall()
        orphan_ids.update(uid for (uid,) in rows if uid not in alive)
    if not orphan_ids:
        return {"orphan_universe_ids": [], "rows": {}, "total": 0}
    rows = _sweep(db, sorted(orphan_ids), dry_run=True)
    return {
        "orphan_universe_ids": sorted(orphan_ids),
        "rows": rows,
        "total": sum(rows.values()),
    }


def purge_orphans(db: Session) -> dict:
    """Delete what find_orphans() reports."""
    found = find_orphans(db)
    if not found["orphan_universe_ids"]:
        return {"deleted": {}, "total": 0, "orphan_universe_ids": []}
    deleted = _sweep(db, found["orphan_universe_ids"], dry_run=False)
    db.commit()
    logger.info("[UniversePurge] orphan sweep removed %s", deleted)
    return {
        "deleted": deleted,
        "total": sum(deleted.values()),
        "orphan_universe_ids": found["orphan_universe_ids"],
    }
