import httpx
import time
import logging
from jwt import decode, DecodeError
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError
from database import get_db
from models.user import User, UserRole
from config import settings
from core import audit as _audit   # nhật ký thao tác + thu hồi tập trung 04/11/2026

logger = logging.getLogger("deps")

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/token")

NOVIVO_GENESIS_ME_URL = "https://api.novivo.net/api/auth/me"

# NOVIVO GENESIS roles that map to local admin
_ADMIN_ROLES = {"admin", "superadmin", "manager"}
# Vai trò NOVIVO được dùng Genesis (rà bảo mật 04/11/2026). Vai trò lạ = chặn. `customer`
# là khách ngoài: LUÔN chặn, kể cả nếu ai lỡ thêm nó vào danh sách cho phép.
_ALLOWED_NOVIVO_ROLES = frozenset({"superadmin", "admin", "accountant", "manager", "employee", "subaccount"})
_ALWAYS_DENIED_ROLES = frozenset({"customer"})

# ── Simple in-memory token cache (TTL = 5 min) ───────────────────────────────
_token_cache: dict[str, tuple[dict, float]] = {}
_CACHE_TTL = 300  # seconds


def _try_decode_local_jwt(token: str) -> dict:
    """
    Try to decode token as local JWT (for development/testing).
    Returns {'sub': user_id, ...} if successful, else None.
    """
    try:
        payload = decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        return payload
    except (DecodeError, Exception):
        return None


def _get_novivo_user(token: str) -> dict:
    """Validate token against NOVIVO GENESIS API with 5-minute cache."""
    now = time.time()
    cached = _token_cache.get(token)
    if cached and now - cached[1] < _CACHE_TTL:
        return cached[0]

    try:
        resp = httpx.get(
            NOVIVO_GENESIS_ME_URL,
            headers={"Authorization": f"Bearer {token}"},
            timeout=10,
        )
    except httpx.RequestError:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Cannot reach auth server",
        )

    if resp.status_code != 200:
        # Evict stale cache if any
        _token_cache.pop(token, None)
        logger.warning("NOVIVO GENESIS /auth/me returned %s: %s", resp.status_code, resp.text[:200])
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Could not validate credentials",
            headers={"WWW-Authenticate": "Bearer"},
        )

    try:
        data = resp.json()
    except Exception:
        logger.error("NOVIVO GENESIS /auth/me returned non-JSON 200: %s", resp.text[:200])
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Could not validate credentials",
            headers={"WWW-Authenticate": "Bearer"},
        )

    # Unwrap various NOVIVO GENESIS response shapes:
    # { user: {...} }  /  { data: { user: {...} } }  /  { data: {...} }  /  { ...flat... }
    info = data
    if isinstance(info, dict):
        if "data" in info:
            info = info["data"]
        if isinstance(info, dict) and "user" in info:
            info = info["user"]

    if not isinstance(info, dict):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Could not validate credentials",
            headers={"WWW-Authenticate": "Bearer"},
        )

    # Cache successful result
    _token_cache[token] = (info, now)
    # Evict entries older than 2× TTL to prevent unbounded growth
    stale = [k for k, (_, t) in _token_cache.items() if now - t > _CACHE_TTL * 2]
    for k in stale:
        _token_cache.pop(k, None)

    return info


def _novivo_role_to_local(novivo_role: str) -> UserRole:
    return UserRole.admin if novivo_role in _ADMIN_ROLES else UserRole.staff


def get_current_user(
    token: str = Depends(oauth2_scheme),
    db: Session = Depends(get_db),
) -> User:
    import traceback as _tb
    
    # 1. Try local JWT token first (for development/local auth)
    local_payload = _try_decode_local_jwt(token)
    if local_payload and not settings.LOCAL_PASSWORD_LOGIN_ENABLED:
        # Rà bảo mật 04/11/2026: JWT cục bộ chỉ do /api/auth/token phát — cửa đó đã tắt
        # (bao-mat-20261104) nhưng token cấp TRƯỚC khi tắt (hạn 24h) vẫn lọt qua nhánh này,
        # và tài khoản cục bộ không có novivoId nên thu hồi tập trung không với tới được.
        # Tắt đăng nhập cục bộ = không nhận JWT cục bộ nữa.
        _audit.local_jwt_rejected(local_payload.get("sub"), token)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Phiên đăng nhập nội bộ đã bị vô hiệu — hãy đăng nhập lại bằng tài khoản NOVIVO.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if local_payload:
        try:
            user_id = local_payload.get("sub")
            if user_id:
                user = db.query(User).filter(User.id == int(user_id)).first()
                if user and user.is_active:
                    logger.debug(f"[AUTH] Validated local JWT for user {user.username}")
                    _audit.set_actor(user, via="web")
                    return user
        except Exception as e:
            logger.warning(f"[AUTH] Local JWT validation failed: {e}")
    
    # 2. Fall back to NOVIVO GENESIS API validation (for production)
    try:
        info = _get_novivo_user(token)
    except HTTPException:
        raise
    except Exception as e:
        logger.error("_get_novivo_user crashed: %s\n%s", e, _tb.format_exc())
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Could not validate credentials",
            headers={"WWW-Authenticate": "Bearer"},
        )

    username: str = info.get("username") or info.get("userName") or ""
    if not username:
        logger.error("No username in NOVIVO GENESIS info: %s", info)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Could not validate credentials",
            headers={"WWW-Authenticate": "Bearer"},
        )

    novivo_role: str = (info.get("role") or "employee").lower()
    local_role = _novivo_role_to_local(novivo_role)
    email: str = info.get("email") or f"{username}@novivo.net"
    full_name: str = info.get("fullName") or info.get("full_name") or username

    # Thu hồi tập trung (04/11/2026): NOVIVO khoá tài khoản / "đăng xuất mọi nơi" ghi
    # control/revocations.json — chặn ngay, không chờ hết 5 phút cache /auth/me ở trên.
    novivo_id = str(info.get("id") or info.get("_id") or "") or None
    # Rà bảo mật 04/11/2026: chỉ vai trò NỘI BỘ được vào; `customer` (khách ngoài) và vai
    # trò lạ bị chặn ở MỌI request (token đã có cũng vậy) — trước đây thành staff.
    if novivo_role in _ALWAYS_DENIED_ROLES or novivo_role not in _ALLOWED_NOVIVO_ROLES:
        _audit.sso_role_denied(username, novivo_id, novivo_role, token)
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Tài khoản vai trò '{novivo_role}' không được phép dùng công cụ nội bộ này.",
        )
    _why = _audit.revoked_reason(novivo_id, token, username)
    if _why:
        _token_cache.pop(token, None)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=_why,
            headers={"WWW-Authenticate": "Bearer"},
        )
    _audit.set_actor_pre(username, local_role, novivo_id)

    try:
        # Find or auto-create a local shadow user
        user = db.query(User).filter(User.username == username).first()
        if user is None:
            # Ensure email is unique - fall back to a synthetic one if needed
            safe_email = email
            if db.query(User).filter(User.email == safe_email).first():
                safe_email = f"{username}__novivo@novivo.net"
            try:
                user = User(
                    username=username,
                    email=safe_email,
                    hashed_password="__novivo_sso__",
                    role=local_role,
                    full_name=full_name,
                    is_active=True,
                )
                db.add(user)
                db.commit()
                db.refresh(user)
            except IntegrityError:
                db.rollback()
                user = db.query(User).filter(User.username == username).first()
                if user is None:
                    try:
                        user = User(
                            username=username,
                            email=f"{username}__{int(time.time())}@novivo.net",
                            hashed_password="__novivo_sso__",
                            role=local_role,
                            full_name=full_name,
                            is_active=True,
                        )
                        db.add(user)
                        db.commit()
                        db.refresh(user)
                    except Exception:
                        db.rollback()
                        raise HTTPException(
                            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                            detail="Failed to create user record",
                        )
        else:
            changed = False
            if user.role != local_role:
                user.role = local_role
                changed = True
            if not user.is_active:
                user.is_active = True
                changed = True
            if changed:
                db.commit()
                db.refresh(user)
    except HTTPException:
        raise
    except Exception as e:
        logger.error("DB error in get_current_user for '%s': %s\n%s", username, e, _tb.format_exc())
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Database error: {e}",
        )

    _audit.set_actor(user, novivo_id)
    _audit.note_sso_enter(token, user, novivo_id, novivo_role)
    return user


def require_admin(current_user: User = Depends(get_current_user)) -> User:
    if current_user.role != UserRole.admin:
        _audit.role_denied(current_user, "require_admin")
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin access required",
        )
    return current_user


def require_tier(max_tier: int):
    """
    Factory that returns a FastAPI dependency enforcing company_tier.

    Tier 1 = Founder       — chỉnh được tất cả
    Tier 2 = Nhân sự chủ chốt — chỉnh trong phạm vi được giao
    Tier 3 = Nhân viên cấp cao — limited
    Tier 4 = Nhân viên cấp thấp — read-only + reports

    Usage:  _=Depends(require_tier(1))   # Founder only
            _=Depends(require_tier(2))   # Tier 1 or 2
    """
    def _check(current_user: User = Depends(get_current_user)) -> User:
        # Admins always pass
        if current_user.role == UserRole.admin:
            return current_user
        # Tier check: lower number = higher privilege
        if current_user.company_tier > max_tier:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Cần quyền hạn tối thiểu Cấp {max_tier}. "
                       f"Tài khoản của bạn: Cấp {current_user.company_tier}.",
            )
        return current_user
    return _check


def require_menu(menu_path: str):
    """
    Factory enforcing per-user menu permission (mền).

    Admin / Tier 1 luôn pass. Staff khác phải có `menu_path` BẬT trong
    permission merge (tier default + override) — đồng bộ với frontend
    `canAccessMenu` và tab Phân quyền trong Settings.

    Usage:  _=Depends(require_menu("/universe"))
            _=Depends(require_menu("/orchestrator"))
    """
    def _check(
        current_user: User = Depends(get_current_user),
        db: Session = Depends(get_db),
    ) -> User:
        if current_user.role == UserRole.admin or (current_user.company_tier or 4) <= 1:
            return current_user
        # Lazy import — control_center_service kéo theo nhiều model,
        # import top-level sẽ gây circular.
        from services.control_center_service import get_employee_permissions

        perms = get_employee_permissions(db, current_user.id)
        menus = (perms.get("permissions") or {}).get("menus") or {}
        if not menus.get(menu_path):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Bạn không có quyền truy cập tính năng này.",
            )
        return current_user
    return _check
