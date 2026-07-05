"""
Module 16 — Hệ thống Mở Router

Prefix: /api/open

Signals (external world input):
  GET    /api/open/signals             — list signals
  POST   /api/open/signals             — add signal manually
  PUT    /api/open/signals/{id}        — update signal
  DELETE /api/open/signals/{id}        — delete signal
  GET    /api/open/signals/{id}        — get single signal

Proposals (AI-generated creative ideas):
  GET    /api/open/proposals           — list proposals (filter by verdict, universe)
  GET    /api/open/proposals/{id}      — get single proposal
  GET    /api/open/pending-count       — count PENDING proposals (for UI badge)
  POST   /api/open/generate            — AI generates proposals from current state
  PUT    /api/open/proposals/{id}/judge — Founder verdict: HAY / KHONG_HAY / CHUA_PHAI_LUC
  PUT    /api/open/proposals/{id}/link  — Link proposal to a Universe it spawned

5-Source generators:
  POST   /api/open/cross-combine       — Nguồn 3: combine two elements explicitly
  POST   /api/open/paradox             — Nguồn 2: paradox inversion
  POST   /api/open/future-backward     — Nguồn 5: future backward technique
  POST   /api/open/peripheral-scan     — Nguồn 4: scan underserved niches

Reference:
  GET    /api/open/domains             — cross-industry domains catalog
  GET    /api/open/peripheral-zones    — peripheral zones catalog
"""

from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks
from pydantic import BaseModel
from sqlalchemy.orm import Session
from typing import Optional

from core.deps import get_db, get_current_user, require_admin
from services import open_system_service as svc

router = APIRouter(prefix="/api/open", tags=["open_system"])


# ─── Request bodies ────────────────────────────────────────────────────────────

class SignalCreate(BaseModel):
    universe_id:     Optional[int]  = None
    source_type:     str            = "CROSS_INDUSTRY"
    source_domain:   Optional[str]  = None
    title:           str
    content:         str
    tags:            list           = []
    status:          str            = "ABSORBED"
    relevance_score: int            = 5
    origin:          str            = "manual"


class SignalUpdate(BaseModel):
    source_type:     Optional[str]  = None
    source_domain:   Optional[str]  = None
    title:           Optional[str]  = None
    content:         Optional[str]  = None
    tags:            Optional[list] = None
    status:          Optional[str]  = None
    relevance_score: Optional[int]  = None
    origin:          Optional[str]  = None
    universe_id:     Optional[int]  = None


class GenerateRequest(BaseModel):
    universe_id: Optional[int] = None
    count:       int           = 3


class JudgeRequest(BaseModel):
    verdict: str            # HAY | KHONG_HAY | CHUA_PHAI_LUC
    note:    Optional[str]  = None


class LinkRequest(BaseModel):
    linked_universe_id: int


class CrossCombineRequest(BaseModel):
    element_a:   str
    element_b:   str
    universe_id: Optional[int] = None


class ParadoxRequest(BaseModel):
    element:     str
    universe_id: Optional[int] = None


class FutureBackwardRequest(BaseModel):
    topic:       str
    target_year: int            = 2034
    universe_id: Optional[int]  = None


class PeripheralScanRequest(BaseModel):
    domain:      Optional[str]  = None
    universe_id: Optional[int]  = None


# ─── Signals ──────────────────────────────────────────────────────────────────

@router.get("/signals")
def list_signals(
    universe_id:  Optional[int] = None,
    source_type:  Optional[str] = None,
    status:       Optional[str] = None,
    limit:        int           = 50,
    db: Session = Depends(get_db),
    _           = Depends(get_current_user),
):
    return svc.list_signals(db, universe_id=universe_id, source_type=source_type,
                            status=status, limit=limit)


@router.get("/signals/{signal_id}")
def get_signal(
    signal_id: int,
    db: Session = Depends(get_db),
    _           = Depends(get_current_user),
):
    sig = svc.get_signal(db, signal_id)
    if sig is None:
        raise HTTPException(status_code=404, detail="Signal not found")
    return sig


@router.post("/signals", status_code=201)
def add_signal(
    body: SignalCreate,
    db: Session = Depends(get_db),
    _           = Depends(get_current_user),
):
    return svc.add_signal(db, body.model_dump())


@router.put("/signals/{signal_id}")
def update_signal(
    signal_id: int,
    body: SignalUpdate,
    db: Session = Depends(get_db),
    _           = Depends(get_current_user),
):
    result = svc.update_signal(db, signal_id, body.model_dump(exclude_none=True))
    if result is None:
        raise HTTPException(status_code=404, detail="Signal not found")
    return result


@router.delete("/signals/{signal_id}")
def delete_signal(
    signal_id: int,
    db: Session = Depends(get_db),
    _           = Depends(require_admin),
):
    ok = svc.delete_signal(db, signal_id)
    if not ok:
        raise HTTPException(status_code=404, detail="Signal not found")
    return {"deleted": signal_id}


# ─── Proposals ────────────────────────────────────────────────────────────────

@router.get("/proposals")
def list_proposals(
    universe_id: Optional[int] = None,
    verdict:     Optional[str] = None,
    limit:       int           = 50,
    db: Session = Depends(get_db),
    _           = Depends(get_current_user),
):
    return svc.list_proposals(db, universe_id=universe_id, verdict=verdict, limit=limit)


@router.get("/pending-count")
def pending_count(
    universe_id: Optional[int] = None,
    db: Session = Depends(get_db),
    _           = Depends(get_current_user),
):
    """Quick count of PENDING proposals — used for UI notification badge."""
    return {"pending": svc.get_pending_count(db, universe_id=universe_id)}


@router.get("/proposals/{proposal_id}")
def get_proposal(
    proposal_id: int,
    db: Session = Depends(get_db),
    _           = Depends(get_current_user),
):
    p = svc.get_proposal(db, proposal_id)
    if p is None:
        raise HTTPException(status_code=404, detail="Proposal not found")
    return p


@router.post("/generate")
async def generate_proposals(
    body: GenerateRequest,
    db: Session = Depends(get_db),
    _           = Depends(get_current_user),
):
    """
    Bot chủ động: AI generates creative proposals from current system state.
    Founder judges each: HAY / KHONG_HAY / CHUA_PHAI_LUC.
    """
    proposals = await svc.ai_generate_proposals(
        db, universe_id=body.universe_id, count=body.count
    )
    return {"generated": len(proposals), "proposals": proposals}


@router.put("/proposals/{proposal_id}/judge")
def judge_proposal(
    proposal_id: int,
    body: JudgeRequest,
    db: Session = Depends(get_db),
    _           = Depends(get_current_user),
):
    """Founder verdict: HAY | KHONG_HAY | CHUA_PHAI_LUC"""
    valid_verdicts = ("HAY", "KHONG_HAY", "CHUA_PHAI_LUC")
    if body.verdict not in valid_verdicts:
        raise HTTPException(
            status_code=400,
            detail=f"verdict phải là một trong: {valid_verdicts}",
        )
    result = svc.judge_proposal(db, proposal_id, body.verdict, body.note)
    if result is None:
        raise HTTPException(status_code=404, detail="Proposal not found")
    return result


@router.put("/proposals/{proposal_id}/link")
def link_proposal(
    proposal_id: int,
    body: LinkRequest,
    db: Session = Depends(get_db),
    _           = Depends(get_current_user),
):
    """Mark proposal as EVOLVED by linking it to the Universe it spawned."""
    result = svc.link_proposal_to_universe(db, proposal_id, body.linked_universe_id)
    if result is None:
        raise HTTPException(status_code=404, detail="Proposal not found")
    return result


# ─── 5-Source Generators ──────────────────────────────────────────────────────

@router.post("/cross-combine")
async def cross_combine(
    body: CrossCombineRequest,
    db: Session = Depends(get_db),
    _           = Depends(get_current_user),
):
    """
    Nguồn 3: Kết hợp không tưởng.
    [element_a] + [element_b] = thứ chưa ai nghĩ đến.
    """
    if not body.element_a.strip() or not body.element_b.strip():
        raise HTTPException(status_code=400, detail="element_a và element_b không được trống")
    return await svc.ai_cross_combine(
        db, body.element_a, body.element_b, universe_id=body.universe_id
    )


@router.post("/paradox")
async def apply_paradox(
    body: ParadoxRequest,
    db: Session = Depends(get_db),
    _           = Depends(get_current_user),
):
    """
    Nguồn 2: Nghịch lý có chủ đích.
    Đảo ngược hoàn toàn thứ đang làm → xem điều thú vị gì xuất hiện.
    """
    if not body.element.strip():
        raise HTTPException(status_code=400, detail="element không được trống")
    return await svc.ai_apply_paradox(db, body.element, universe_id=body.universe_id)


@router.post("/future-backward")
async def future_backward(
    body: FutureBackwardRequest,
    db: Session = Depends(get_db),
    _           = Depends(get_current_user),
):
    """
    Nguồn 5: Tương lai ngược.
    Tưởng tượng {target_year} → nhìn lại {current_year} → cái bình thường trở nên quý hiếm.
    """
    if not body.topic.strip():
        raise HTTPException(status_code=400, detail="topic không được trống")
    if body.target_year <= 2026:
        raise HTTPException(status_code=400, detail="target_year phải sau 2026")
    return await svc.ai_future_backward(
        db, body.topic, target_year=body.target_year, universe_id=body.universe_id
    )


@router.post("/peripheral-scan")
async def peripheral_scan(
    body: PeripheralScanRequest,
    db: Session = Depends(get_db),
    _           = Depends(get_current_user),
):
    """
    Nguồn 4: Lắng nghe vùng ngoại vi.
    Scan underserved niches — nhu cầu tồn tại trước content.
    """
    return await svc.ai_peripheral_scan(
        db, domain=body.domain, universe_id=body.universe_id
    )


# ─── Reference ────────────────────────────────────────────────────────────────

@router.get("/domains")
def get_domains(_=Depends(get_current_user)):
    """Cross-industry domains catalog (Nguồn 1)."""
    return svc.list_domains()


@router.get("/peripheral-zones")
def get_peripheral_zones(_=Depends(get_current_user)):
    """Peripheral zones catalog (Nguồn 4)."""
    return svc.list_peripheral_zones()
