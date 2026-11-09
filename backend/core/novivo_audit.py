"""
NOVIVO AUDIT — nhật ký thao tác thống nhất cho mọi app *.novivo.net (bản Python; bản chuẩn ở C:\\NOVIVO-AUDIT\\lib, đặc tả SPEC.md).
Sao chép NGUYÊN VĂN vào app (đừng sửa riêng). Cùng định dạng dòng với novivo-audit.cjs để bộ xem kiểm chung:
  thân = JSON không có "hash" (kết thúc bằng "}") · hash = sha256(prev + thân) · dòng ghi = thân[:-1] + ',"hash":"<hex>"}'
Tệp: <ROOT>\\logs\\<app>\\<YYYY-MM-DD giờ VN>_<stream>_<pid>.jsonl. Không bao giờ ném lỗi vào luồng xử lý của app.
"""
from __future__ import annotations

import contextvars
import datetime as _dt
import hashlib
import json
import os
import re
import sys
import threading
import time
from typing import Any, Callable, Optional
from urllib.parse import parse_qs

ROOT = os.environ.get("NOVIVO_AUDIT_DIR", r"C:\NOVIVO-AUDIT")
SECRET_KEY = re.compile(r"(pass(word|wd)?|pwd|secret|token|cookie|authorization|api[-_]?key|apikey|otp|session(id)?|credential|private[-_]?key|signature|jwt|refresh|bearer|hatch_sess|cvv|card[-_]?number|totp|2fa|twofa|two_?factor|mfa|backup_?codes?|recovery_?codes?)", re.I)
SECRET_VAL = re.compile(r"^(Bearer\s+\S{12,}|eyJ[\w-]{8,}\.[\w-]{8,}\.|sk-[\w-]{16,}|tskey-|pd_live_|ghp_|github_pat_|xox[abp]-|AKIA[0-9A-Z]{12})")
MAX_STR, MAX_KEYS, MAX_ARR, MAX_DEPTH, MAX_LINE, MAX_BODY = 300, 60, 20, 5, 256 * 1024, 16 * 1024
SNAP_STR = 20000  # chuỗi trong ảnh chụp before/after (nội dung bài, ghi chú…) — đủ để khôi phục
# ảnh chụp before/after (max_str > MAX_STR) giữ gần đủ bản ghi lớn để khôi phục; phần khác giữ giới hạn gọn
NORM_LIM = {"depth": MAX_DEPTH, "arr": MAX_ARR, "keys": MAX_KEYS}
SNAP_LIM = {"depth": 8, "arr": 200, "keys": 300}


def _proc_name(stream: str) -> str:
    """Tên tiến trình khi không có ngữ cảnh yêu cầu: "python -m uvicorn" có argv[0] = …/uvicorn/__main__.py → "uvicorn"."""
    a0 = sys.argv[0] if sys.argv and sys.argv[0] else "python"
    base = os.path.basename(a0)
    if base in ("__main__.py", "-c", "-m", ""):
        base = os.path.basename(os.path.dirname(a0)) or "python"
    return f"{stream}:{base}"


MUTATING = {"POST", "PUT", "PATCH", "DELETE"}
# Chuỗi cookie trình duyệt ("sessionid=…; ttwid=…"), chuỗi kiểu query có mật khẩu, dòng proxy host:port:user:pass — dù trường tên vô hại.
SECRET_INSIDE = re.compile(r"((^|[;\s])(sessionid(_ss)?|sid_tt|sid_guard|uid_tt|hatch_sess|ttwid|passport_csrf_token|odin_tt|msToken|__Secure-[\w-]+|SAPISID|APISID|HSID|SSID|SID)=[^;\s]{6,}|(^|[&?;\s])(pass(word)?|pwd|token|secret|api_?key|access_token)=[^&\s]{4,})", re.I)
PROXY_LINE = re.compile(r"^[\w.-]+:\d{2,5}:[^:\s]+:[^:\s]+$")
CODE_KEY = re.compile(r"(^|[_-])(code|pin|passcode)$|[a-z](Code|Pin|Passcode)$", re.I)
_DIGITS = re.compile(r"^\s*\d{4,16}\s*$")
# Tên có hậu tố này là mã/đếm/cờ (cookieId, tokenVersion, COOKIE_SECURE, TOKEN_TTL…) chứ không phải bí mật; riêng sessionId/session_id vẫn là bí mật.
NOT_SECRET_SNAKE = re.compile(r"[_.-](id|ids|version|count|ttl|at|expires|expiry|enabled|secure|type|status|name|names|length|len|mode|source|kind|label|policy|days|hours|ms|limit|url)$", re.I)
NOT_SECRET_CAMEL = re.compile(r"[a-z0-9](Id|Ids|Version|Count|Ttl|TTL|At|Expires|Expiry|Enabled|Secure|Type|Status|Name|Names|Length|Len|Mode|Source|Kind|Label|Policy|Days|Hours|Ms|Limit|Url)$")


def is_secret_key(k: str) -> bool:
    k = str(k or "")
    if not k or not SECRET_KEY.search(k):
        return False
    return bool(re.fullmatch(r"session_?id", k, re.I)) or not (NOT_SECRET_SNAKE.search(k) or NOT_SECRET_CAMEL.search(k))


def _secret_string(s: str) -> bool:
    return bool(SECRET_VAL.search(s) or SECRET_INSIDE.search(s) or PROXY_LINE.search(s.strip()))


# Mật khẩu trong chuỗi kết nối / URL (postgres://user:MẬT_KHẨU@host, http://u:p@proxy) → thay bằng ***
URL_CRED = re.compile(r"(\b[a-z][a-z0-9+.-]*://[^/\s:@]+:)[^@\s/]+@", re.I)

# Ngữ cảnh một yêu cầu: dict dùng chung (đổi phần tử dict thì thấy được cả từ threadpool/dependency đồng bộ).
_ctx: contextvars.ContextVar[Optional[dict]] = contextvars.ContextVar("novivo_audit_ctx", default=None)


def _vn_date(ts: float) -> str:
    return _dt.datetime.fromtimestamp(ts + 7 * 3600, _dt.timezone.utc).strftime("%Y-%m-%d")


def _iso(ts: float) -> str:
    return _dt.datetime.fromtimestamp(ts, _dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.") + f"{int(ts * 1000) % 1000:03d}Z"


def redact(v: Any, depth: int = 0, key: str = "", max_str: int = MAX_STR) -> Any:
    """Che bí mật (theo tên trường + dạng giá trị), cắt chuỗi dài (max_str), giới hạn độ sâu."""
    if is_secret_key(key):
        if v is None or v == "" or isinstance(v, bool):
            return v
        if isinstance(v, dict) and v and set(v.keys()) <= {"from", "to"}:  # {from,to} của diff: vẫn thấy "trường bí mật ĐÃ ĐỔI"
            return {k2: (None if x is None else "[ẩn]") for k2, x in v.items()}
        return "[ẩn]"
    # mã số (OTP/mã mở khoá/PIN) gửi dưới tên code/pin/passcode/*_code
    if key and CODE_KEY.search(str(key)) and isinstance(v, (int, str)) and not isinstance(v, bool) and _DIGITS.match(str(v)):
        return "[ẩn]"
    if v is None or isinstance(v, (bool, int, float)):
        return v
    if isinstance(v, str):
        if _secret_string(v):
            return "[ẩn]"
        if "@" in v:
            v = URL_CRED.sub(r"\1***@", v)
        return v if len(v) <= max_str else v[:max_str] + f"…(+{len(v) - max_str})"
    if isinstance(v, (bytes, bytearray)):
        return f"[bytes {len(v)}B]"
    if isinstance(v, (_dt.datetime, _dt.date)):
        return v.isoformat()
    lim = SNAP_LIM if max_str > MAX_STR else NORM_LIM
    if depth >= lim["depth"]:
        return "[…]"
    if isinstance(v, (list, tuple, set)):
        v = list(v)
        out = [redact(x, depth + 1, "", max_str) for x in v[: lim["arr"]]]
        if len(v) > lim["arr"]:
            out.append(f"…(+{len(v) - lim['arr']})")
        return out
    if isinstance(v, dict):
        # đối tượng cookie trình duyệt {name, value, domain|path} → giá trị luôn là bí mật
        cookie_obj = "name" in v and "value" in v and ("domain" in v or "path" in v)
        out = {}
        for i, (k, x) in enumerate(v.items()):
            if i >= lim["keys"]:
                out["…"] = f"+{len(v) - lim['keys']} trường"
                break
            out[str(k)] = ("[ẩn]" if x else x) if (cookie_obj and k == "value") else redact(x, depth + 1, str(k), max_str)
        return out
    if hasattr(v, "model_dump"):  # pydantic v2
        try:
            return redact(v.model_dump(), depth, "", max_str)
        except Exception:
            pass
    return redact(str(v), depth, "", max_str)


def diff(before: Optional[dict], after: Optional[dict], ignore: tuple = ()) -> dict:
    """{trường: {from, to}} giữa hai bản ghi; trường bí mật chỉ ghi "[ẩn]"."""
    b, a = before or {}, after or {}
    out = {}
    for k in list(dict.fromkeys(list(b.keys()) + list(a.keys()))):
        if k in ignore:
            continue
        x, y = b.get(k), a.get(k)
        try:
            eq = json.dumps(x, default=str, sort_keys=True) == json.dumps(y, default=str, sort_keys=True)
        except Exception:
            eq = x == y
        if eq:
            continue
        out[k] = {"from": None if x is None else "[ẩn]", "to": None if y is None else "[ẩn]"} if is_secret_key(k) else {"from": redact(x, 1, k), "to": redact(y, 1, k)}
    return out


def _headers(scope: dict) -> dict:
    return {k.decode("latin-1").lower(): v.decode("latin-1") for k, v in scope.get("headers") or []}


def ip_of_headers(h: dict, fallback: str = "") -> str:
    xf = (h.get("x-forwarded-for") or "").split(",")[0].strip()
    return (h.get("cf-connecting-ip") or xf or fallback or "").replace("::ffff:", "")


class Audit:
    """Audit(app="adsend", stream="api") → .log() .auth() .admin() .security() .data() · .asgi() · .wsgi()"""

    def __init__(self, app: str, stream: str = "web", root: Optional[str] = None):
        if not re.fullmatch(r"[a-z0-9-]+", app or ""):
            raise ValueError('novivo_audit: app phải là chữ thường, vd "adsend"')
        self.app, self.stream = app, stream
        self.base = os.path.join(root or ROOT, "logs", app)
        self._lock = threading.Lock()
        self._day, self._file, self._prev, self._seq = "", "", "GENESIS", 0
        self._fh, self._fh_path = None, ""
        self.stats = {"written": 0, "errors": 0, "last_error": None}
        try:
            os.makedirs(self.base, exist_ok=True)
        except Exception as e:  # noqa: BLE001
            self.stats["errors"] += 1
            self.stats["last_error"] = str(e)

    # ---------- ghi ----------
    def log(self, ev: dict) -> None:
        try:
            now = time.time()
            e = {k: v for k, v in ev.items() if v is not None}
            ctx = _ctx.get()
            if "actor" not in ev:
                e["actor"] = (ctx or {}).get("actor") if ctx else {"via": "system", "name": _proc_name(self.stream)}
            if ctx and ctx.get("ip") and not e.get("ip"):
                for k in ("ip", "country", "ua"):
                    if ctx.get(k) and not e.get(k):
                        e[k] = ctx[k]
            with self._lock:
                d = _vn_date(now)
                if d != self._day:
                    self._day, self._seq = d, 0
                    self._file = os.path.join(self.base, f"{d}_{self.stream}_{os.getpid()}.jsonl")
                obj = {"v": 1, "ts": _iso(now), "app": self.app, "stream": self.stream, "pid": os.getpid(), "seq": self._seq + 1}
                for k, v in e.items():
                    # ảnh chụp before/after giữ chuỗi dài hơn (để khôi phục nguyên bài/ghi chú), phần khác cắt 300
                    obj[k] = redact(v, 0, k, SNAP_STR if k in ("before", "after") else MAX_STR)
                obj["prev"] = self._prev
                body = _dumps(obj)
                if len(body) > MAX_LINE:  # quá lớn: hạ ảnh chụp về 300 ký tự/chuỗi trước, vẫn quá thì mới bỏ
                    obj["truncated"] = True
                    for k in ("before", "after"):
                        if k in e:
                            obj[k] = redact(e[k], 0, k, MAX_STR)
                    body = _dumps(obj)
                if len(body) > MAX_LINE:
                    obj.pop("before", None)
                    obj.pop("after", None)
                    if "changes" in obj:
                        obj["changes"] = "[quá lớn]"
                    if isinstance(obj.get("req"), dict):
                        obj["req"].pop("body", None)
                    body = _dumps(obj)
                h = hashlib.sha256((self._prev + body).encode("utf-8")).hexdigest()
                line = body[:-1] + ',"hash":"' + h + '"}\n'
                # giữ tệp mở (không mở/đóng mỗi dòng → Defender không quét lại), flush ngay để dòng xuống đĩa theo đúng thứ tự
                try:
                    if self._fh is None or self._fh_path != self._file:
                        if self._fh is not None:
                            try:
                                self._fh.close()
                            except Exception:  # noqa: BLE001
                                pass
                        self._fh = open(self._file, "a", encoding="utf-8", newline="\n")
                        self._fh_path = self._file
                    self._fh.write(line)
                    self._fh.flush()
                except Exception:
                    try:
                        if self._fh is not None:
                            self._fh.close()
                    except Exception:  # noqa: BLE001
                        pass
                    self._fh = None
                    raise
                self._seq += 1
                self._prev = h
                self.stats["written"] += 1
        except Exception as e:  # noqa: BLE001
            self.stats["errors"] += 1
            self.stats["last_error"] = str(e)

    def auth(self, action: str, **fields) -> None:
        self.log({"type": "auth", "action": action, **fields})

    def admin(self, action: str, **fields) -> None:
        self.log({"type": "admin", "action": action, **fields})

    def security(self, action: str, **fields) -> None:
        self.log({"type": "security", "action": action, **fields})

    def data(self, op: str, **fields) -> None:
        """data("update", target={"kind","id","label"}, changes=diff(...)) · data("delete", target=..., before={...})"""
        self.log({"type": "data", "action": op, **fields})

    # ---------- ngữ cảnh ----------
    @staticmethod
    def set_actor(actor: Optional[dict]) -> None:
        """Gọi trong dependency/middleware đăng nhập khi đã biết người dùng."""
        c = _ctx.get()
        if c is not None:
            c["actor"] = actor

    @staticmethod
    def current() -> Optional[dict]:
        return _ctx.get()

    # ---------- ASGI (FastAPI/Starlette) ----------
    def asgi(self, app, get_actor: Optional[Callable[[dict], Optional[dict]]] = None,
             skip: Optional[Callable[[str, str], bool]] = None, also_log: Optional[re.Pattern] = None, capture_body: bool = True):
        """app.add_middleware không cần: bọc thẳng app = audit.asgi(app, ...) hoặc dùng class AuditASGI bên dưới."""
        return AuditASGI(app, audit=self, get_actor=get_actor, skip=skip, also_log=also_log, capture_body=capture_body)

    # ---------- WSGI (Flask…) ----------
    def wsgi(self, app, get_actor: Optional[Callable[[dict], Optional[dict]]] = None,
             skip: Optional[Callable[[str, str], bool]] = None, also_log: Optional[re.Pattern] = None):
        audit = self

        def mw(environ, start_response):
            method, path = environ.get("REQUEST_METHOD", "GET"), environ.get("PATH_INFO", "")
            want = (method in MUTATING or (also_log and also_log.search(path))) and not (skip and _safe(lambda: skip(method, path)))
            h = {k[5:].replace("_", "-").lower(): v for k, v in environ.items() if k.startswith("HTTP_")}
            holder = {"actor": None, "ip": ip_of_headers(h, environ.get("REMOTE_ADDR", "")), "country": h.get("cf-ipcountry"), "ua": (h.get("user-agent") or "")[:200], "environ": environ}
            tok = _ctx.set(holder)
            t0, status = time.time(), {"code": 0}
            body_note = None
            if want:
                try:
                    n = int(environ.get("CONTENT_LENGTH") or 0)
                    ctype = environ.get("CONTENT_TYPE", "")
                    if 0 < n <= MAX_BODY and ("json" in ctype or "x-www-form-urlencoded" in ctype):
                        import io
                        raw = environ["wsgi.input"].read(n)
                        environ["wsgi.input"] = io.BytesIO(raw)
                        body_note = _parse_body(raw, ctype)
                    elif n:
                        body_note = f"[{ctype.split(';')[0] or 'body'} {n}B]"
                except Exception:  # noqa: BLE001
                    pass

            def sr(st, headers, exc_info=None):
                try:
                    status["code"] = int(str(st).split()[0])
                except Exception:  # noqa: BLE001
                    pass
                return start_response(st, headers, exc_info) if exc_info else start_response(st, headers)

            try:
                return app(environ, sr)
            finally:
                if want:
                    actor = holder.get("actor") or (get_actor and _safe(lambda: get_actor(environ))) or None
                    audit._http(method, path, status["code"], t0, actor, holder, parse_qs(environ.get("QUERY_STRING", "")), body_note)
                _ctx.reset(tok)

        return mw

    def _http(self, method, path, code, t0, actor, holder, query, body):
        q = {k: (v[0] if len(v) == 1 else v) for k, v in (query or {}).items()}
        self.log({
            "type": "http", "action": f"{method} {holder.get('route') or path}", "actor": actor,
            "ip": holder.get("ip"), "country": holder.get("country"), "ua": holder.get("ua"),
            "req": {"method": method, "path": path, "status": code, "ms": int((time.time() - t0) * 1000), "query": q or None, "body": body},
            "outcome": "ok" if 0 < code < 400 else ("denied" if code in (401, 403, 429) else "error"),
        })


def _dumps(obj: dict) -> str:
    # U+2028/U+2029 hợp lệ trong JSON nhưng splitlines()/regex coi là xuống dòng -> luôn escape (giống bản Node).
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":"), default=str).replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")


def _parse_body(raw: bytes, ctype: str) -> Any:
    try:
        if "json" in ctype:
            return json.loads(raw.decode("utf-8") or "null")
        if "x-www-form-urlencoded" in ctype:
            return {k: (v[0] if len(v) == 1 else v) for k, v in parse_qs(raw.decode("utf-8")).items()}
    except Exception:  # noqa: BLE001
        return f"[body {len(raw)}B]"
    return f"[body {len(raw)}B]"


def _safe(fn):
    try:
        return fn()
    except Exception:  # noqa: BLE001
        return None


class AuditASGI:
    """Middleware ASGI thuần (không dùng BaseHTTPMiddleware để contextvar/dict dùng chung chạy đúng).
    FastAPI: app.add_middleware(AuditASGI, audit=AUDIT, get_actor=..., skip=...)
    Dependency đăng nhập gọi Audit.set_actor({...}) (hoặc request.state.audit_actor = {...})."""

    def __init__(self, app, audit: Audit, get_actor=None, skip=None, also_log=None, capture_body=True):
        self.app, self.audit, self.get_actor, self.skip, self.also_log, self.capture_body = app, audit, get_actor, skip, also_log, capture_body

    async def __call__(self, scope, receive, send):
        if scope.get("type") != "http":
            return await self.app(scope, receive, send)
        method, path = scope.get("method", "GET"), scope.get("path", "")
        want = (method in MUTATING or (self.also_log and self.also_log.search(path))) and not (self.skip and _safe(lambda: self.skip(method, path)))
        h = _headers(scope)
        client = (scope.get("client") or ("", 0))[0]
        holder = {"actor": None, "ip": ip_of_headers(h, client), "country": h.get("cf-ipcountry"), "ua": (h.get("user-agent") or "")[:200], "scope": scope}
        tok = _ctx.set(holder)
        status = {"code": 0}
        chunks: list = []
        size = [0]
        ctype = h.get("content-type", "")
        t0 = time.time()

        async def recv():
            msg = await receive()
            if want and self.capture_body and msg.get("type") == "http.request":
                b = msg.get("body", b"") or b""
                if size[0] < MAX_BODY:
                    chunks.append(b[: MAX_BODY - size[0]])
                size[0] += len(b)
            return msg

        async def snd(msg):
            if msg.get("type") == "http.response.start":
                status["code"] = msg.get("status", 0)
            await send(msg)

        try:
            await self.app(scope, recv if want else receive, snd)
        finally:
            if want:
                try:
                    st = scope.get("state") or {}
                    actor = holder.get("actor") or (st.get("audit_actor") if isinstance(st, dict) else None) or (self.get_actor and _safe(lambda: self.get_actor(scope))) or None
                    route = scope.get("route")
                    if route is not None and getattr(route, "path", None):
                        holder["route"] = route.path
                    body = None
                    if size[0]:
                        if size[0] <= MAX_BODY and ("json" in ctype or "x-www-form-urlencoded" in ctype):
                            body = _parse_body(b"".join(chunks), ctype)
                        else:
                            body = f"[{ctype.split(';')[0] or 'body'} {size[0]}B]"
                    self.audit._http(method, path, status["code"], t0, actor, holder, parse_qs(scope.get("query_string", b"").decode("latin-1")), body)
                except Exception:  # noqa: BLE001
                    pass
            _ctx.reset(tok)


def install_sqlalchemy(audit: Audit, session_target=None, exclude_tables=(), ignore_columns=("updated_at", "last_seen_at", "heartbeat_at")):
    """Ghi create/update/delete của ORM SQLAlchemy (kèm trường đổi + ảnh chụp bản ghi bị xoá) — ai làm lấy từ ngữ cảnh yêu cầu.
    session_target: class Session / sessionmaker của app (mặc định mọi Session)."""
    from sqlalchemy import event
    from sqlalchemy import inspect as sa_inspect
    from sqlalchemy.orm import Session

    excl = set(exclude_tables)

    def pk_of(st):
        try:
            return "/".join(str(st.dict.get(c.key)) for c in st.mapper.primary_key)  # type: ignore[attr-defined]
        except Exception:  # noqa: BLE001
            return None

    def cols(st):
        return [a.key for a in st.mapper.column_attrs]

    @event.listens_for(session_target or Session, "after_flush")
    def _after_flush(session, _ctx_flush):  # noqa: ANN001
        try:
            for op, objs in (("create", session.new), ("update", session.dirty), ("delete", session.deleted)):
                for obj in list(objs):
                    try:
                        st = sa_inspect(obj)
                        tbl = getattr(obj, "__tablename__", type(obj).__name__)
                        if tbl in excl:
                            continue
                        target = {"kind": tbl, "id": pk_of(st)}
                        if op == "update":
                            ch = {}
                            for k in cols(st):
                                if k in ignore_columns:
                                    continue
                                hist = st.attrs[k].history
                                if hist.has_changes():
                                    ch[k] = {"from": "[ẩn]", "to": "[ẩn]"} if is_secret_key(k) else {
                                        "from": redact(hist.deleted[0] if hist.deleted else None, 1, k),
                                        "to": redact(hist.added[0] if hist.added else None, 1, k)}
                            if ch:
                                audit.data("update", target=target, changes=ch)
                        else:
                            snap = {k: st.dict.get(k) for k in cols(st) if k in st.dict}
                            audit.data(op, target=target, **({"after": snap} if op == "create" else {"before": snap}))
                    except Exception:  # noqa: BLE001
                        pass
        except Exception:  # noqa: BLE001
            pass

    @event.listens_for(session_target or Session, "do_orm_execute")
    def _bulk(state):  # noqa: ANN001
        """update()/delete() hàng loạt (kể cả query.update()/query.delete()) không qua flush → ghi riêng:
        điều kiện WHERE, giá trị đặt, số dòng; xoá thì chụp trước tối đa 200 dòng để khôi phục."""
        try:
            if not (state.is_update or state.is_delete):
                return None
            stmt = state.statement
            table = getattr(stmt, "table", None)
            tbl = getattr(table, "name", None) or "?"
            if tbl in excl:
                return None
            op = "delete" if state.is_delete else "update"
            where = getattr(stmt, "whereclause", None)
            try:
                where_txt = str(where.compile(compile_kwargs={"literal_binds": True})) if where is not None else "(toàn bảng)"
            except Exception:  # noqa: BLE001
                where_txt = str(where)
            meta = {"bulk": True, "where": redact(where_txt, 0, "", 1000)}
            if op == "update":
                try:
                    meta["set"] = redact({str(k): v for k, v in stmt.compile().params.items()}, 0)
                except Exception:  # noqa: BLE001
                    pass
            before = None
            if op == "delete" and table is not None:
                try:
                    from sqlalchemy import select
                    q = select(table)
                    if where is not None:
                        q = q.where(where)
                    before = [dict(r) for r in state.session.execute(q.limit(200)).mappings().all()]
                except Exception:  # noqa: BLE001
                    before = None
        except Exception:  # noqa: BLE001
            return None
        result = state.invoke_statement()  # lỗi của chính câu lệnh thì để nổi lên như bình thường
        try:
            meta["rows"] = getattr(result, "rowcount", None)
            audit.data(op, target={"kind": tbl, "id": None}, meta=meta, **({"before": before} if before else {}))
        except Exception:  # noqa: BLE001
            pass
        return result


_rev = {"at": 0.0, "mtime": 0.0, "data": None}


def read_revocations() -> dict:
    now = time.time()
    if now - _rev["at"] < 3 and _rev["data"] is not None:
        return _rev["data"]
    _rev["at"] = now
    try:
        f = os.path.join(ROOT, "control", "revocations.json")
        m = os.path.getmtime(f)
        if m != _rev["mtime"] or _rev["data"] is None:
            with open(f, encoding="utf-8") as fh:
                d = json.load(fh)
            _rev["data"] = d if isinstance(d, dict) and isinstance(d.get("users"), dict) else {"users": {}}
            _rev["mtime"] = m
    except Exception:  # noqa: BLE001
        if _rev["data"] is None:
            _rev["data"] = {"users": {}}
    return _rev["data"]


def check_revoked(novivo_user_id: Optional[str], issued_at_sec: Optional[float]) -> dict:
    """Thu hồi tập trung (NOVIVO ghi control/revocations.json) → {"blocked": bool, "reason": str}"""
    if not novivo_user_id:
        return {"blocked": False}
    u = ((read_revocations() or {}).get("users") or {}).get(str(novivo_user_id))
    if not isinstance(u, dict):
        return {"blocked": False}
    if u.get("locked"):
        return {"blocked": True, "reason": "Tài khoản đã bị khoá" + (": " + u["reason"] if u.get("reason") else "")}
    try:
        rv = _dt.datetime.fromisoformat(str(u.get("revokedAt", "")).replace("Z", "+00:00")).timestamp()
    except Exception:  # noqa: BLE001
        rv = 0
    if rv and (not issued_at_sec or float(issued_at_sec) < rv):
        return {"blocked": True, "reason": "Phiên đã bị thu hồi — đăng nhập lại"}
    return {"blocked": False}
