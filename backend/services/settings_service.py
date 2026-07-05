"""
Settings Service — typed getters over the system_settings table.
Centralises DB reads so services/schedulers don't repeat SessionLocal boilerplate.
Giá trị mặc định truyền vào để gọi hàm tự contained (không phụ thuộc router).
"""
from typing import Optional


def get_raw(key: str) -> Optional[str]:
    try:
        from database import SessionLocal
        from models.setting import SystemSetting
        db = SessionLocal()
        try:
            row = db.query(SystemSetting).filter(SystemSetting.key == key).first()
            return row.value if (row and row.value) else None
        finally:
            db.close()
    except Exception:
        return None


def get_str(key: str, default: str) -> str:
    v = get_raw(key)
    return v if v else default


def get_int(key: str, default: int) -> int:
    v = get_raw(key)
    try:
        return int(v) if v is not None else default
    except (TypeError, ValueError):
        return default


def get_float(key: str, default: float) -> float:
    v = get_raw(key)
    try:
        return float(v) if v is not None else default
    except (TypeError, ValueError):
        return default
