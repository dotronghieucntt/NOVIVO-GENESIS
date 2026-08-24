from datetime import datetime, timedelta, timezone
from typing import Optional
from jose import JWTError, jwt
import bcrypt
from config import settings


# Sentinel stored in `users.hashed_password` for accounts provisioned through the
# external NOVIVO GENESIS SSO (see core/deps.py). Such accounts have no local
# password and must never be able to authenticate via /api/auth/token.
SSO_ONLY_PASSWORD_SENTINEL = "__novivo_sso__"


def verify_password(plain_password: str, hashed_password: str) -> bool:
    # SSO-only accounts (and any row whose hash is not a real bcrypt digest) must
    # fail closed with a normal "wrong credentials" answer. bcrypt.checkpw raises
    # ValueError("Invalid salt") on a non-bcrypt string, which used to escape the
    # login route as a 500 and made local login unusable for every SSO account.
    if not plain_password or not hashed_password:
        return False
    if hashed_password == SSO_ONLY_PASSWORD_SENTINEL:
        return False
    try:
        return bcrypt.checkpw(plain_password.encode(), hashed_password.encode())
    except (ValueError, TypeError):
        return False


def get_password_hash(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()


def create_access_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + (
        expires_delta or timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    )
    to_encode["exp"] = expire
    return jwt.encode(to_encode, settings.SECRET_KEY, algorithm=settings.ALGORITHM)


def decode_access_token(token: str) -> Optional[dict]:
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        return payload
    except JWTError:
        return None
