"""
NOVIVO GENESIS — Compliance & Legal Router

Prefix: /api/compliance
Endpoints:
  GET  /rules                  — List active compliance rules
  POST /rules                  — Create rule (admin)
  PATCH /rules/{id}            — Update rule (admin)
  DELETE /rules/{id}           — Delete rule (admin)
  GET  /checklist              — AI-powered legal checklist for a platform/episode
  POST /scan                   — AI scans content for compliance violations
  GET  /stats                  — Compliance rule statistics
"""

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from typing import Optional
from sqlalchemy.orm import Session

from core.deps import get_db, get_current_user, require_admin
from services import compliance_service

router = APIRouter(prefix="/api/compliance", tags=["compliance"])


class RuleCreate(BaseModel):
    platform:       Optional[str] = None
    category:       str
    title:          str
    description:    str
    severity:       Optional[str] = "medium"
    source:         Optional[str] = "default"
    is_active:      Optional[bool] = True


class RuleUpdate(BaseModel):
    platform:       Optional[str] = None
    category:       Optional[str] = None
    title:          Optional[str] = None
    description:    Optional[str] = None
    severity:       Optional[str] = None
    is_active:      Optional[bool] = None


class ChecklistRequest(BaseModel):
    platform:         Optional[str] = None
    episode_title:    Optional[str] = None
    episode_summary:  Optional[str] = None


class ScanRequest(BaseModel):
    content:          str
    platform:         Optional[str] = None
    content_type:     Optional[str] = "script"   # script | title | description | caption


@router.get("/rules")
def list_rules(
    platform: Optional[str] = None,
    db: Session = Depends(get_db),
    _=Depends(get_current_user),
):
    rules = compliance_service.list_rules(db, platform)
    return [
        {
            "id": r.id,
            "platform": r.platform,
            "category": r.category.value,
            "title": r.title,
            "description": r.description,
            "severity": r.severity.value,
            "source": r.source,
            "is_active": r.is_active,
            "created_at": r.created_at.isoformat() if r.created_at else None,
            "updated_at": r.updated_at.isoformat() if r.updated_at else None,
        }
        for r in rules
    ]


@router.post("/rules", status_code=201)
def create_rule(body: RuleCreate, db: Session = Depends(get_db), _=Depends(require_admin)):
    rule = compliance_service.create_rule(db, body.model_dump())
    return {"ok": True, "id": rule.id}


@router.patch("/rules/{rule_id}")
def update_rule(rule_id: int, body: RuleUpdate, db: Session = Depends(get_db), _=Depends(require_admin)):
    rule = compliance_service.update_rule(db, rule_id, body.model_dump(exclude_none=True))
    if not rule:
        raise HTTPException(status_code=404, detail="Rule not found")
    return {"ok": True}


@router.delete("/rules/{rule_id}", status_code=204)
def delete_rule(rule_id: int, db: Session = Depends(get_db), _=Depends(require_admin)):
    if not compliance_service.delete_rule(db, rule_id):
        raise HTTPException(status_code=404, detail="Rule not found")


@router.get("/checklist")
async def get_checklist(
    platform: Optional[str] = None,
    episode_title: Optional[str] = None,
    episode_summary: Optional[str] = None,
    db: Session = Depends(get_db),
    _=Depends(get_current_user),
):
    checklist = await compliance_service.get_compliance_guidance_ai(
        db=db,
        platform=platform,
        episode_title=episode_title,
        episode_summary=episode_summary,
    )
    return {"checklist": checklist}


@router.post("/scan")
async def scan_content(
    body: ScanRequest,
    db: Session = Depends(get_db),
    _=Depends(get_current_user),
):
    """AI scans raw content for compliance violations."""
    if not body.content or not body.content.strip():
        raise HTTPException(status_code=422, detail="Nội dung không được để trống")
    result = await compliance_service.scan_content(
        db=db,
        content=body.content,
        platform=body.platform,
        content_type=body.content_type or "script",
    )
    return result


@router.get("/stats")
def get_stats(db: Session = Depends(get_db), _=Depends(get_current_user)):
    """Return compliance rule statistics."""
    return compliance_service.get_stats(db)
