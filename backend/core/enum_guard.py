"""Reject (or coerce) invalid enum values at persist time.

SQLAlchemy's ``Enum`` type defaults to ``validate_strings=False``: a plain string
that is not a member of the Python enum is written to the database verbatim. The
column then blows up on every *read* with

    LookupError: 'xxx' is not among the defined enum values

which means a single bad POST permanently bricks every endpoint that lists that
table — the page just answers 500 forever and only manual DB surgery fixes it.

Flipping ``validate_strings=True`` on the columns is not the right lever: the same
code path is used for SELECT criteria, so filtering by an unknown string would
start raising instead of simply matching nothing.

So validate in a mapper-level ``before_insert`` / ``before_update`` hook, which
only fires for actual persistence:

* a string equal to a member *name* or a member *value* is coerced to the member
  (``"Ý tưởng"`` -> ``ContentStatus.idea``),
* anything else raises :class:`InvalidEnumValue`, surfaced as a 422 by the
  handler registered in ``main.py``.
"""
from __future__ import annotations

import enum as _enum

import sqlalchemy as sa
from sqlalchemy import event, inspect as sa_inspect
from sqlalchemy.orm import Mapper


class InvalidEnumValue(ValueError):
    """A value outside the declared enum was about to be persisted."""

    def __init__(self, table: str, column: str, value, allowed: list[str]):
        self.table, self.column, self.value, self.allowed = table, column, value, allowed
        super().__init__(
            f"Giá trị '{value}' không hợp lệ cho '{table}.{column}'. "
            f"Chỉ chấp nhận: {', '.join(allowed)}"
        )


_CACHE: dict = {}


def _enum_columns(mapper: Mapper):
    """[(attribute_key, column_name, enum_class)] for this mapper, cached."""
    key = mapper.class_
    cached = _CACHE.get(key)
    if cached is not None:
        return cached
    out = []
    for prop in mapper.column_attrs:
        col = prop.columns[0]
        if isinstance(col.type, sa.Enum) and col.type.enum_class is not None:
            out.append((prop.key, col.name, col.type.enum_class))
    _CACHE[key] = out
    return out


def _coerce(value, enum_class):
    """Return the matching member, or None when `value` is not one."""
    if isinstance(value, enum_class):
        return value
    if not isinstance(value, str):
        return None
    for member in enum_class:
        if value == member.name or value == str(member.value):
            return member
    return None


def _check(mapper, connection, target):
    columns = _enum_columns(mapper)
    if not columns:
        return
    state = sa_inspect(target)
    for attr_key, col_name, enum_class in columns:
        # Only look at attributes actually loaded/assigned on this instance —
        # untouched columns keep whatever is already stored.
        if attr_key not in state.dict:
            continue
        value = state.dict[attr_key]
        if value is None:
            continue
        member = _coerce(value, enum_class)
        if member is None:
            raise InvalidEnumValue(
                mapper.local_table.name if mapper.local_table is not None else str(mapper.class_),
                col_name,
                value,
                [m.name for m in enum_class],
            )
        if member is not value:
            setattr(target, attr_key, member)


def install():
    """Register the guard for every mapped class. Idempotent."""
    if getattr(install, "_installed", False):
        return
    event.listen(Mapper, "before_insert", _check)
    event.listen(Mapper, "before_update", _check)
    install._installed = True
