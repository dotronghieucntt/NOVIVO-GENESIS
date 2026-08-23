"""
NOVIVO GENESIS — Knowledge Graph Router (Module 7)

Endpoints:
  GET  /api/graph/overview           — Full system health (all universes)
  GET  /api/graph/universe/{id}      — Single universe readiness audit
  GET  /api/graph/universe/{id}/ready — Lightweight check (used by Orchestrator)
"""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from core.deps import get_db, get_current_user
from services import graph_service

router = APIRouter(prefix="/api/graph", tags=["graph"])


@router.get("/overview")
def system_overview(db: Session = Depends(get_db), _=Depends(get_current_user)):
    """Full health summary — all universes with readiness status."""
    return graph_service.get_system_overview(db)


@router.get("/universe/{universe_id}")
def universe_audit(universe_id: int, db: Session = Depends(get_db), _=Depends(get_current_user)):
    """Detailed readiness audit for a single universe."""
    from models.universe import Universe
    u = db.query(Universe).filter(Universe.id == universe_id).first()
    if u is None:
        raise HTTPException(status_code=404, detail="Universe not found")
    return graph_service.audit_universe(db, u)


@router.get("/universe/{universe_id}/ready")
def universe_ready(universe_id: int, db: Session = Depends(get_db), _=Depends(get_current_user)):
    """Lightweight check — is this universe ready for Orchestrator?"""
    return graph_service.check_universe_ready_for_orchestrator(db, universe_id)
