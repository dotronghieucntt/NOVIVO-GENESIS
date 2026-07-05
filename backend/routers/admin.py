from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import func
from pydantic import BaseModel, EmailStr
from database import get_db
from models.user import User, UserRole
from core.deps import require_admin, get_current_user
from core.security import get_password_hash
from fastapi.responses import FileResponse
from services import backup_service

router = APIRouter(prefix="/api/admin", tags=["admin"])


# ─── Users ───────────────────────────────────────────────────────────────────

class UserCreate(BaseModel):
    username: str
    email: EmailStr
    password: str
    full_name: str = ""
    role: UserRole = UserRole.staff


class UserUpdate(BaseModel):
    is_active: bool | None = None
    role: UserRole | None = None
    full_name: str | None = None


@router.get("/users")
def list_users(db: Session = Depends(get_db), _: User = Depends(require_admin)):
    users = db.query(User).all()
    return [
        {
            "id": u.id,
            "username": u.username,
            "email": u.email,
            "full_name": u.full_name,
            "role": u.role,
            "is_active": u.is_active,
            "created_at": u.created_at.isoformat(),
            "last_login": u.last_login.isoformat() if u.last_login else None,
        }
        for u in users
    ]


@router.post("/users", status_code=201)
def create_user(
    data: UserCreate,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    if db.query(User).filter(User.username == data.username).first():
        raise HTTPException(status_code=400, detail="Username đã tồn tại")
    user = User(
        username=data.username,
        email=data.email,
        hashed_password=get_password_hash(data.password),
        full_name=data.full_name,
        role=data.role,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return {"id": user.id, "username": user.username, "role": user.role}


@router.patch("/users/{user_id}")
def update_user(
    user_id: int,
    data: UserUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User không tồn tại")
    for field, value in data.model_dump(exclude_none=True).items():
        setattr(user, field, value)
    db.commit()
    return {"updated": True}







@router.post("/backup")
def create_backup(
    _: User = Depends(require_admin),
):
    backup_info = backup_service.create_backup()
    return {"ok": True, "backup": backup_info}


@router.get("/backups")
def list_backups(
    _: User = Depends(require_admin),
):
    return {"ok": True, "backups": backup_service.list_backups()}


@router.get("/backups/{filename}")
def download_backup(
    filename: str,
    _: User = Depends(require_admin),
):
    path = backup_service.get_backup_file_path(filename)
    return FileResponse(path, filename=filename, media_type='application/zip')


# ─── Stats ───────────────────────────────────────────────────────────────────

@router.get("/stats")
def get_stats(db: Session = Depends(get_db), _: User = Depends(require_admin)):
    from models.script import Script
    from models.content import ContentHistory
    return {
        "total_users": db.query(User).count(),
        "total_scripts": db.query(Script).count(),
        "total_topics": db.query(ContentHistory).count(),
        "scripts_by_status": {
            s: db.query(Script).filter(Script.status == s).count()
            for s in ["Ý tưởng", "Đang quay", "Đã dựng", "Đã đăng"]
        },
    }
