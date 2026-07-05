"""Safe JSON helpers for legacy text JSON and LLM output."""

from __future__ import annotations

import json
import re
from typing import Any


def safe_json_loads(value: Any, default: Any = None) -> Any:
    if value is None or value == "":
        return default
    if isinstance(value, (dict, list)):
        return value
    try:
        return json.loads(value)
    except Exception:
        return default


def _strip_fences(text: Any) -> str:
    raw = "" if text is None else str(text)
    cleaned = re.sub(r"```(?:json)?\s*", "", raw, flags=re.IGNORECASE).strip()
    return cleaned.rstrip("`").strip()


def extract_json_object(text: Any, default: Any = None) -> Any:
    cleaned = _strip_fences(text)
    parsed = safe_json_loads(cleaned, None)
    if isinstance(parsed, dict):
        return parsed
    match = re.search(r"\{.*\}", cleaned, re.DOTALL)
    if not match:
        return default
    parsed = safe_json_loads(match.group(0), None)
    return parsed if isinstance(parsed, dict) else default


def extract_json_array(text: Any, default: Any = None) -> Any:
    cleaned = _strip_fences(text)
    parsed = safe_json_loads(cleaned, None)
    if isinstance(parsed, list):
        return parsed
    match = re.search(r"\[.*\]", cleaned, re.DOTALL)
    if not match:
        return default
    parsed = safe_json_loads(match.group(0), None)
    return parsed if isinstance(parsed, list) else default
