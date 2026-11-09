from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.orm import Session
from pydantic import BaseModel, EmailStr, field_validator
from datetime import datetime, timezone
from database import get_db
from models.user import User, UserRole
from core.security import verify_password, get_password_hash, create_access_token
from core.deps import get_current_user, require_admin

router = APIRouter(prefix="/api/auth", tags=["auth"])


class UserCreate(BaseModel):
    username: str
    email: EmailStr
    password: str
    full_name: str = ""
    role: UserRole = UserRole.staff


class UserOut(BaseModel):
    id: int
    username: str
    email: str
    full_name: str | None
    role: UserRole
    is_active: bool
    created_at: datetime
    # Local shadow fields (NOVIVO GENESIS SSO vẫn là nguồn role/full_name; local bổ sung tier + permissions)
    company_tier: int = 4
    permissions: dict = {}

    class Config:
        from_attributes = True

    # `users.permissions` is a nullable TEXT column holding JSON, and `company_tier`
    # can be NULL on rows created before that column existed. Building UserOut
    # straight off the ORM row (login / register) therefore used to raise a
    # ValidationError -> 500. Normalise both here so every construction path
    # behaves like /api/auth/me already did.
    @field_validator("permissions", mode="before")
    @classmethod
    def _coerce_permissions(cls, v):
        if v is None or v == "":
            return {"menus": {}, "features": {}}
        if isinstance(v, str):
            import json as _json
            try:
                parsed = _json.loads(v)
            except (ValueError, TypeError):
                return {"menus": {}, "features": {}}
            return parsed if isinstance(parsed, dict) else {"menus": {}, "features": {}}
        return v if isinstance(v, dict) else {"menus": {}, "features": {}}

    @field_validator("company_tier", mode="before")
    @classmethod
    def _default_tier(cls, v):
        return 4 if v is None else v


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


@router.post("/token", response_model=TokenOut)
def login(form: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    # bao-mat-20261104: local password login is disabled unless explicitly enabled.
    # The app UI authenticates via NOVIVO SSO; this public endpoint was a brute-force
    # target (and the seeded admin used a fixed default password).
    from config import settings as _settings
    if not _settings.LOCAL_PASSWORD_LOGIN_ENABLED:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Đăng nhập bằng mật khẩu nội bộ đã tắt. Hãy đăng nhập qua tài khoản NOVIVO.",
        )
    user = db.query(User).filter(User.username == form.username).first()
    if not user or not verify_password(form.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Tên đăng nhập hoặc mật khẩu không đúng",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if not user.is_active:
        raise HTTPException(status_code=400, detail="Tài khoản đã bị vô hiệu hóa")
    user.last_login = datetime.now(timezone.utc)
    db.commit()
    token = create_access_token({"sub": str(user.id)})
    return TokenOut(access_token=token, user=UserOut.from_orm(user))


@router.post("/register", response_model=UserOut, status_code=201)
def register(data: UserCreate, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    # NOTE: this local endpoint is unreachable from the app's own UI (account creation goes
    # through the external NOVIVO GENESIS SSO — see authApi.register in frontend/src/lib/api.js),
    # but it stays live on the backend and previously had NO auth check at all — anyone with
    # network access could self-register a local account, then log in via /api/auth/token and
    # use the resulting local JWT to bypass the external SSO gate on every protected endpoint.
    # Bootstrap admin is created separately by main.py's _seed_admin(), so gating this behind
    # require_admin does not create a chicken-and-egg lockout.
    if db.query(User).filter(User.username == data.username).first():
        raise HTTPException(status_code=400, detail="Username đã tồn tại")
    if db.query(User).filter(User.email == data.email).first():
        raise HTTPException(status_code=400, detail="Email đã tồn tại")
    # Only allow self-registration as staff; admin must be created by seeding
    user = User(
        username=data.username,
        email=data.email,
        hashed_password=get_password_hash(data.password),
        full_name=data.full_name,
        role=UserRole.staff,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return UserOut.from_orm(user)


@router.get("/me", response_model=UserOut)
def get_me(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    # Gộp company_tier + permissions merge từ local shadow user
    from services.control_center_service import get_employee_permissions
    perms = get_employee_permissions(db, current_user.id)
    return UserOut(
        id=current_user.id,
        username=current_user.username,
        email=current_user.email,
        full_name=current_user.full_name,
        role=current_user.role,
        is_active=current_user.is_active,
        created_at=current_user.created_at,
        company_tier=current_user.company_tier or 4,
        permissions=perms.get("permissions", {"menus": {}, "features": {}}),
    )
