"""Nhật ký thao tác NOVIVO AUDIT cho NOVIVO GENESIS (genesis.novivo.net) — nhật ký thao tác 04/11/2026.

Đặc tả: C:\\NOVIVO-AUDIT\\SPEC.md. Thư viện `core/novivo_audit.py` là bản chép NGUYÊN VĂN từ
C:\\NOVIVO-AUDIT\\lib — đừng sửa riêng ở đó. Tệp này nối thư viện với FastAPI + SQLAlchemy:

  - http  : AuditASGI (ASGI thuần) — mọi POST/PUT/PATCH/DELETE + vài GET nhạy cảm
            (GET /api/settings trả nguyên khoá API cho quản trị, tải bản sao lưu CSDL).
  - người : core.deps.get_current_user gọi `set_actor()` — dependency đồng bộ chạy trong
            threadpool vẫn thấy dict ngữ cảnh dùng chung mà middleware đã mở.
  - data  : install_sqlalchemy trên `database.RequestSession` (phiên của get_db) — chỉ phiên
            của request. Tác vụ nền (lịch crawl, trend, review AI, phòng ban AI…) mở
            SessionLocal riêng -> lưu lượng máy không vào nhật ký. Bỏ thêm bảng ồn (NOISY).
  - admin : bảng users (đổi vai trò / cấp / quyền / khoá) + system_settings (cài đặt — giá trị
            khoá API luôn che, vì cột tên là `value` nên mẫu che chung của thư viện không bắt).
  - auth  : sso.enter (token NOVIVO lần đầu tới), session.blocked (thu hồi tập trung,
            control/revocations.json), role.denied (require_admin từ chối).

Genesis KHÔNG chuyển mật khẩu: trang đăng nhập gọi thẳng NOVIVO qua proxy Vite
(/novivo-genesis-api -> api.novivo.net) rồi gửi token NOVIVO cho backend. Vì vậy
login.success / login.fail / 2FA nằm ở nhật ký của NOVIVO, không ở đây.

Chỉ BẬT khi chạy máy chủ (uvicorn main:app / exe đóng gói); script / test nạp `main` thì
không ghi. Ép bật/tắt: NOVIVO_AUDIT=1 / NOVIVO_AUDIT=0. Thu hồi tập trung LUÔN chạy.
Mọi lỗi ở đây đều bị nuốt — ghi nhật ký hỏng không được làm hỏng request.
"""
from __future__ import annotations

import hashlib
import os
import re
import sys
import threading
import time

from .novivo_audit import SECRET_KEY, Audit, AuditASGI, check_revoked, install_sqlalchemy, redact


def _want_enabled() -> bool:
    flag = (os.environ.get("NOVIVO_AUDIT") or "").strip().lower()
    if flag in ("0", "false", "off", "no"):
        return False
    if flag in ("1", "true", "on", "yes"):
        return True
    if getattr(sys, "frozen", False):
        return True
    argv = [str(a).replace("\\", "/").lower() for a in sys.argv]
    return any("uvicorn" in a or a.endswith("main:app") for a in argv) or (bool(argv) and argv[0].endswith("/main.py"))


ENABLED = _want_enabled()
AUDIT = Audit("genesis", stream="api")

# Bảng ồn: nhật ký AI / hội thoại / số đo / việc máy sinh — không phải thao tác của người.
# system_settings tách riêng (giá trị khoá API phải che) — xem _settings_event.
NOISY_TABLES = (
    "system_settings", "prompt_logs", "chat_messages", "training_messages", "behavior_logs",
    "trail_events", "self_correction_logs", "system_change_log", "production_jobs",
    "performance_metrics", "review_cycles", "review_findings", "review_summaries", "review_verdicts",
    "review_learnings", "dept_sessions", "dept_tasks", "trend_alerts", "tech_scans", "ext_crawl_jobs",
    "idea_signals", "pool_signals", "employee_streaks", "badge_awards", "skill_observations",
)
IGNORE_COLUMNS = ("updated_at", "last_seen_at", "heartbeat_at", "last_login", "last_active_at")
# GET nhạy cảm: GET /api/settings trả NGUYÊN khoá API cho quản trị; tải bản sao lưu CSDL.
ALSO_LOG = re.compile(r"^/api/settings/?$|^/api/admin/backups/.+")
_SKIP = re.compile(r"^/health$")


def _log(kind: str, action: str, **fields) -> None:
    if not ENABLED:
        return
    try:
        getattr(AUDIT, kind)(action, **fields)
    except Exception:  # noqa: BLE001
        pass


def _role(user) -> str | None:
    r = getattr(user, "role", None)
    return getattr(r, "value", r)


def actor_of(user, novivo_id: str | None = None, via: str = "sso") -> dict:
    a = {"id": getattr(user, "id", None), "name": getattr(user, "username", None), "role": _role(user),
         "via": via}
    if novivo_id:
        a["novivoId"] = str(novivo_id)
    return a


def set_actor(user, novivo_id: str | None = None, via: str = "sso") -> None:
    try:
        Audit.set_actor(actor_of(user, novivo_id, via))
    except Exception:  # noqa: BLE001
        pass


def set_actor_pre(username: str, role, novivo_id: str | None) -> None:
    """Người làm tạm (chưa có users.id) — để lượt tự tạo tài khoản bóng cũng có tên người."""
    try:
        Audit.set_actor({"id": None, "name": username, "role": getattr(role, "value", role), "via": "sso",
                         **({"novivoId": str(novivo_id)} if novivo_id else {})})
    except Exception:  # noqa: BLE001
        pass


# ─────────────────────────────────────────────────────────────────────────────
# Thu hồi tập trung + vào bằng SSO
# ─────────────────────────────────────────────────────────────────────────────
def _th(token: str) -> str:
    return hashlib.sha256((token or "").encode("utf-8")).hexdigest()[:32]


def token_iat(token: str) -> float | None:
    """`iat` của JWT NOVIVO (chỉ ĐỌC, không kiểm chữ ký — chữ ký đã do NOVIVO /auth/me xác nhận)."""
    try:
        import jwt as _pyjwt
        p = _pyjwt.decode(token, options={"verify_signature": False, "verify_exp": False})
        return float(p["iat"]) if p.get("iat") else None
    except Exception:  # noqa: BLE001
        return None


_seen_lock = threading.Lock()
_blocked_seen: dict = {}
_sso_seen: dict = {}
_SSO_TTL = 7 * 24 * 3600


def revoked_reason(novivo_id: str | None, token: str, username: str = "") -> str | None:
    """None = cho đi tiếp; chuỗi = lý do chặn (đã ghi `auth session.blocked`, ≤1 dòng/phút/token).
    Đọc tệp hỏng -> cho qua (thư viện tự nuốt lỗi), không khoá nhầm người dùng."""
    if not novivo_id:
        return None
    try:
        res = check_revoked(str(novivo_id), token_iat(token))
    except Exception:  # noqa: BLE001
        return None
    if not res.get("blocked"):
        return None
    key, now = _th(token), time.time()
    with _seen_lock:
        fresh = now - _blocked_seen.get(key, 0) >= 60
        if fresh:
            _blocked_seen[key] = now
            if len(_blocked_seen) > 5000:
                _blocked_seen.clear()
    if fresh:
        _log("auth", "session.blocked", outcome="denied", reason=res.get("reason"),
             actor={"id": None, "name": username or None, "role": None, "via": "sso", "novivoId": str(novivo_id)},
             note="Thu hồi tập trung (control/revocations.json)")
    return res.get("reason") or "Phiên đã bị thu hồi"


def note_sso_enter(token: str, user, novivo_id: str | None, novivo_role: str | None = None) -> None:
    """`auth sso.enter` — lần ĐẦU backend thấy một token NOVIVO (không lặp mỗi 5 phút cache)."""
    if not ENABLED:
        return
    key, now = _th(token), time.time()
    with _seen_lock:
        if now - _sso_seen.get(key, 0) < _SSO_TTL:
            return
        _sso_seen[key] = now
        if len(_sso_seen) > 5000:
            for k in [k for k, t in _sso_seen.items() if now - t > _SSO_TTL] or list(_sso_seen)[:2500]:
                _sso_seen.pop(k, None)
    _log("auth", "sso.enter", outcome="ok", actor=actor_of(user, novivo_id),
         target={"kind": "users", "id": getattr(user, "id", None), "label": getattr(user, "username", None)},
         note=f"Token NOVIVO (vai trò NOVIVO: {novivo_role})" if novivo_role else "Token NOVIVO")


def role_denied(user, what: str) -> None:
    _log("security", "admin.denied", outcome="denied", actor=actor_of(user),
         note=f"{what} — tài khoản không phải quản trị")


def _once_per_min(tag: str, token: str) -> bool:
    key, now = tag + _th(token), time.time()
    with _seen_lock:
        if now - _blocked_seen.get(key, 0) < 60:
            return False
        _blocked_seen[key] = now
        if len(_blocked_seen) > 5000:
            _blocked_seen.clear()
    return True


def sso_role_denied(username: str, novivo_id: str | None, novivo_role: str, token: str) -> None:
    """`auth role.denied` — token NOVIVO hợp lệ nhưng vai trò không được vào (customer / lạ).
    Chặn ở MỌI request nên ghi tối đa 1 dòng/phút/token (rà bảo mật 04/11/2026)."""
    if _once_per_min("role:", token):
        _log("auth", "role.denied", outcome="denied", reason=f"novivo_role={novivo_role}",
             actor={"id": None, "name": username or None, "role": novivo_role, "via": "sso",
                    **({"novivoId": str(novivo_id)} if novivo_id else {})},
             note="Vai trò NOVIVO không được dùng Genesis (chỉ nội bộ)")


def local_jwt_rejected(sub, token: str) -> None:
    """JWT cục bộ (do /api/auth/token phát trước khi tắt) bị từ chối vì đăng nhập cục bộ đã tắt."""
    if _once_per_min("ljwt:", token):
        _log("security", "local_jwt.rejected", outcome="denied",
             actor={"id": sub, "name": None, "role": None, "via": "web"},
             note="JWT nội bộ cũ — LOCAL_PASSWORD_LOGIN_ENABLED=false nên không còn nhận")


# ─────────────────────────────────────────────────────────────────────────────
# Sự kiện quản trị từ ORM: users + system_settings
# ─────────────────────────────────────────────────────────────────────────────
_USER_FIELDS = ("username", "email", "full_name", "role", "is_active", "company_tier", "permissions")


def _changes(st, ignore=IGNORE_COLUMNS) -> dict:
    ch = {}
    for a in st.mapper.column_attrs:
        k = a.key
        if k in ignore:
            continue
        hist = st.attrs[k].history
        if hist.has_changes():
            if SECRET_KEY.search(k):
                ch[k] = {"from": "[ẩn]", "to": "[ẩn]"}
            else:
                ch[k] = {"from": redact(hist.deleted[0] if hist.deleted else None, 1, k),
                         "to": redact(hist.added[0] if hist.added else None, 1, k)}
    return ch


def _user_event(op: str, obj, st) -> None:
    target = {"kind": "users", "id": getattr(obj, "id", None), "label": getattr(obj, "username", None)}
    if op == "create":
        sso = getattr(obj, "hashed_password", "") == "__novivo_sso__"
        _log("admin", "user.create", outcome="ok", target=target,
             after={k: getattr(obj, k, None) for k in _USER_FIELDS},
             note="Tự tạo tài khoản bóng khi đăng nhập SSO lần đầu" if sso else None)
        return
    if op == "delete":
        _log("admin", "user.delete", outcome="ok", target=target,
             before={k: getattr(obj, k, None) for k in ("id",) + _USER_FIELDS})
        return
    ch = _changes(st)
    if not ch:
        return
    if "role" in ch:
        act = "role.change"
    elif "company_tier" in ch or "permissions" in ch:
        act = "permission.change"
    elif "is_active" in ch:
        act = "user.unlock" if getattr(obj, "is_active", False) else "user.lock"
    else:
        act = "user.update"
    _log("admin", act, outcome="ok", target=target, changes=ch)
    if "hashed_password" in ch:
        _log("auth", "password.reset", outcome="ok", target=target)


def _settings_event(op: str, obj, st) -> None:
    key = str(getattr(obj, "key", "") or "")
    secret = bool(SECRET_KEY.search(key))
    hist = st.attrs["value"].history
    if op == "update" and not hist.has_changes():
        return
    if op == "create":
        frm, to = None, getattr(obj, "value", None)
    elif op == "delete":
        frm, to = getattr(obj, "value", None), None
    else:
        frm = hist.deleted[0] if hist.deleted else None
        to = hist.added[0] if hist.added else None
    if secret:
        frm, to = ("[ẩn]" if frm else frm), ("[ẩn]" if to else to)
    _log("admin", "settings.change", outcome="ok", target={"kind": "system_settings", "id": key},
         changes={key: {"from": frm, "to": to}})


def _install_admin_listener(session_target) -> None:
    from sqlalchemy import event
    from sqlalchemy import inspect as sa_inspect

    @event.listens_for(session_target, "after_flush")
    def _admin_after_flush(session, _flush_ctx):  # noqa: ANN001
        try:
            for op, objs in (("create", session.new), ("update", session.dirty), ("delete", session.deleted)):
                for obj in list(objs):
                    try:
                        tbl = getattr(obj, "__tablename__", "")
                        if tbl == "users":
                            _user_event(op, obj, sa_inspect(obj))
                        elif tbl == "system_settings":
                            _settings_event(op, obj, sa_inspect(obj))
                    except Exception:  # noqa: BLE001
                        pass
        except Exception:  # noqa: BLE001
            pass


def install(app) -> None:
    """Gắn middleware + nghe ORM. Gọi ở main.py lúc dựng app (trước khi máy chủ chạy)."""
    if not ENABLED:
        return
    from database import RequestSession
    app.add_middleware(AuditASGI, audit=AUDIT, skip=lambda m, p: bool(_SKIP.search(p)), also_log=ALSO_LOG)
    install_sqlalchemy(AUDIT, session_target=RequestSession, exclude_tables=NOISY_TABLES,
                       ignore_columns=IGNORE_COLUMNS)
    _install_admin_listener(RequestSession)
