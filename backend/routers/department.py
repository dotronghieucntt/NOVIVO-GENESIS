"""
NOVIVO GENESIS — Phong Ban AI (Department Router)

Endpoints:
  POST /api/department/run/{universe_id}     — Chay full phien lam viec cho 1 universe
  GET  /api/department/sessions              — Danh sach phien (co filter theo universe)
  GET  /api/department/sessions/{id}         — Chi tiet phien + output tung persona
  GET  /api/department/sessions/{id}/tasks   — Danh sach task trong phien
  GET  /api/department/trends                — Danh sach TrendAlert
  GET  /api/department/trends/{universe_id}  — Xu huong cua 1 universe
  POST /api/department/trends/scan           — Quet xu huong thu cong (tat ca universes)
  POST /api/department/trends/scan/{uid}     — Quet xu huong thu cong (1 universe)
  GET  /api/department/personas              — Danh sach persona + mo ta vai tro
"""
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session

from core.deps import get_current_user, require_admin
from database import get_db
from models.department import DeptSession, DeptTask, TrendAlert, PersonaRole
from models.universe import Universe
from models.user import User
from services import department_service as dept
from services import trend_monitor_service as trend_mon

router = APIRouter(prefix="/api/department", tags=["department"])


# ─── SCHEMAS ──────────────────────────────────────────────────────────────────

class RunSessionRequest(BaseModel):
    force_escalate: bool = False   # ep buoc escalate len Creative Director du khong phai tap moc


# ─── SERIALIZERS ──────────────────────────────────────────────────────────────

def _session_out(s: DeptSession, include_outputs: bool = False) -> dict:
    out = {
        "id":            s.id,
        "universe_id":   s.universe_id,
        "session_date":  s.session_date,
        "status":        s.status.value,
        "escalated_to_director": s.escalated_to_director,
        "episode_id_created":    s.episode_id_created,
        "total_input_tokens":    s.total_input_tokens,
        "total_output_tokens":   s.total_output_tokens,
        "started_at":   s.started_at.isoformat() if s.started_at else None,
        "completed_at": s.completed_at.isoformat() if s.completed_at else None,
        "error_msg":     s.error_msg,
    }
    if include_outputs:
        out["trend_report"]    = s.trend_report
        out["research_report"] = s.research_report
        out["writer_draft"]    = s.writer_draft
        out["qc_result"]       = s.qc_result
        out["creative_brief"]  = s.creative_brief
        out["director_notes"]  = s.director_notes
    return out


def _task_out(t: DeptTask) -> dict:
    return {
        "id":           t.id,
        "session_id":   t.session_id,
        "persona_role": t.persona_role.value,
        "task_name":    t.task_name,
        "status":       t.status.value,
        "input_tokens": t.input_tokens,
        "output_tokens":t.output_tokens,
        "duration_ms":  t.duration_ms,
        "output_text":  t.output_text,
        "created_at":   t.created_at.isoformat() if t.created_at else None,
        "completed_at": t.completed_at.isoformat() if t.completed_at else None,
    }


def _alert_out(a: TrendAlert) -> dict:
    return {
        "id":                 a.id,
        "universe_id":        a.universe_id,
        "trend_title":        a.trend_title,
        "trend_description":  a.trend_description,
        "opportunity_score":  a.opportunity_score,
        "universe_fit":       a.universe_fit,
        "recommended_action": a.recommended_action,
        "scanned_at":         a.scanned_at.isoformat() if a.scanned_at else None,
        "used_in_session_id": a.used_in_session_id,
    }


# ─── PERSONA INFO (Static) ────────────────────────────────────────────────────

_PERSONA_INFO = [
    {
        "role": "creative_director",
        "display_name": "Creative Director — Giam Doc Sang Tao",
        "personality": "Kho tinh, bao ve ban sac Vu tru, hoi 'Tai sao' truoc 'Nhu the nao'",
        "when_used": "Tap moc (boi 10), tap dac biet, khi Content Manager escalate",
        "model_note": "Gemini Flash — dung it nhat, chi khi can thiet",
        "temperature": 0.3,
    },
    {
        "role": "content_manager",
        "display_name": "Content Manager — Truong Phong Noi Dung",
        "personality": "Thuc dung, can bang sang tao va deadline, dieu phoi ca team",
        "when_used": "Moi phien — tong hop brief tu tat ca output",
        "model_note": "Gemini Flash — chay hang ngay",
        "temperature": 0.5,
    },
    {
        "role": "senior_writer",
        "display_name": "Senior Writer — Bien Kich Cao Cap",
        "personality": "Cau toan, muon hieu context, viet co chieu sau",
        "when_used": "Moi phien — viet draft kịch ban",
        "model_note": "Gemini Flash — context window lon, tot cho noi dung dai",
        "temperature": 0.85,
    },
    {
        "role": "research_analyst",
        "display_name": "Research Analyst — Nhan Vien Nghien Cuu",
        "personality": "Chinh xac, ki luong, bao cao ngan gon",
        "when_used": "Moi phien — phan tich khan gia, doi thu, co hoi",
        "model_note": "Gemini Flash — nhanh, xu ly nhieu query song song",
        "temperature": 0.4,
    },
    {
        "role": "trend_spotter",
        "display_name": "Trend Spotter — Nhan Vien Xu Huong",
        "personality": "Nhanh nhen, bang tieng, chi bao cao viec quan trong",
        "when_used": "Moi phien + scheduler ngam moi 6h",
        "model_note": "Gemini Flash — cuc re, chay lien tuc",
        "temperature": 0.5,
    },
    {
        "role": "qc",
        "display_name": "QC — Kiem Soat Chat Luong",
        "personality": "Nghiem tuc, chi Pass/Fail voi ly do cu the, khong bien luan",
        "when_used": "Moi phien — sau khi Senior Writer viet xong draft",
        "model_note": "Gemini Flash — structured output, temperature thap",
        "temperature": 0.1,
    },
]


# ─── ENDPOINTS ────────────────────────────────────────────────────────────────

@router.post("/run/{universe_id}")
async def run_department_session(
    universe_id: int,
    body: RunSessionRequest,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    """
    Chay full workflow phong ban cho 1 universe.

    Workflow (chay background):
      1. Trend Spotter — tim xu huong
      2. Research Analyst — phan tich
      3. Senior Writer — viet draft
      4. QC — kiem tra
      5. Content Manager — tong hop brief
      6. (neu can) Creative Director — phe duyet
      7. run_orchestrator() — tao Episode

    Returns: session_id de theo doi.
    """
    universe = db.query(Universe).filter(Universe.id == universe_id).first()
    if not universe:
        raise HTTPException(status_code=404, detail="Universe not found")

    # Tao session truoc de co session_id (background_task se chay tiep)
    from datetime import datetime, timezone
    from models.department import DeptSession, DeptSessionStatus

    # Chan 2 phien chay song song cho cung 1 universe (double-click / 2 tab) —
    # workflow ket thuc bang run_orchestrator(), chay chong cheo se tranh nhau
    # cung 1 episode_number va lang phi token AI.
    active_session = db.query(DeptSession).filter(
        DeptSession.universe_id == universe_id,
        DeptSession.status.in_([DeptSessionStatus.running, DeptSessionStatus.escalated]),
    ).first()
    if active_session:
        raise HTTPException(
            status_code=409,
            detail=f"Phòng ban đang chạy phiên #{active_session.id} cho universe này — vui lòng đợi hoàn thành trước khi chạy phiên mới.",
        )

    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    session = DeptSession(
        universe_id=universe_id,
        session_date=today,
        status=DeptSessionStatus.running,
        started_at=datetime.now(timezone.utc),
    )
    db.add(session)
    db.commit()
    db.refresh(session)
    session_id = session.id

    async def _bg_run():
        from database import SessionLocal
        bg_db = SessionLocal()
        try:
            # Lay lai session tu DB moi
            bg_session = bg_db.query(DeptSession).filter(DeptSession.id == session_id).first()
            if not bg_session:
                return
            # Xoa session tam thoi, de run_department_session tao moi
            bg_db.delete(bg_session)
            bg_db.commit()
            # Chay chinh thuc
            await dept.run_department_session(
                universe_id=universe_id,
                db=bg_db,
                force_escalate=body.force_escalate,
            )
        except Exception as e:
            import logging
            logging.getLogger(__name__).error(f"[Dept BG] Session failed: {e}")
        finally:
            bg_db.close()

    background_tasks.add_task(_bg_run)

    return {
        "ok": True,
        "message": f"Phong ban dang lam viec cho '{universe.name}'. Dung GET /api/department/sessions de theo doi.",
        "universe_id": universe_id,
        "universe_name": universe.name,
        "note": "Session se duoc tao trong vai giay. Dung GET /sessions de xem ket qua.",
    }


@router.get("/sessions")
def list_sessions(
    universe_id: Optional[int] = Query(None),
    limit: int = Query(20, le=100),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """Danh sach phien lam viec, co filter theo universe."""
    sessions = dept.get_sessions(db, universe_id=universe_id, limit=limit)
    return {"sessions": [_session_out(s) for s in sessions], "total": len(sessions)}


@router.get("/sessions/{session_id}")
def get_session(
    session_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """Chi tiet 1 phien — bao gom output cua tung persona."""
    s = dept.get_session(db, session_id)
    if not s:
        raise HTTPException(status_code=404, detail="Session not found")
    return _session_out(s, include_outputs=True)


@router.get("/sessions/{session_id}/tasks")
def get_session_tasks(
    session_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """Danh sach task cua 1 phien — log tung buoc cua tung persona."""
    tasks = dept.get_session_tasks(db, session_id)
    return {"tasks": [_task_out(t) for t in tasks], "total": len(tasks)}


@router.get("/trends")
def list_trends(
    universe_id: Optional[int] = Query(None),
    min_score: float = Query(0.0),
    limit: int = Query(20, le=100),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """Danh sach TrendAlert — co filter theo universe va opportunity_score."""
    alerts = trend_mon.get_recent_alerts(
        db, universe_id=universe_id, min_score=min_score, limit=limit
    )
    return {"alerts": [_alert_out(a) for a in alerts], "total": len(alerts)}


@router.get("/trends/{universe_id}")
def list_trends_for_universe(
    universe_id: int,
    min_score: float = Query(5.0),
    limit: int = Query(20, le=50),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """Xu huong moi nhat cua 1 universe cu the."""
    universe = db.query(Universe).filter(Universe.id == universe_id).first()
    if not universe:
        raise HTTPException(status_code=404, detail="Universe not found")
    alerts = trend_mon.get_recent_alerts(
        db, universe_id=universe_id, min_score=min_score, limit=limit
    )
    return {
        "universe_id": universe_id,
        "universe_name": universe.name,
        "alerts": [_alert_out(a) for a in alerts],
        "total": len(alerts),
    }


@router.post("/trends/scan")
async def scan_all_trends(
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    """Quet xu huong thu cong cho tat ca universe dang hoat dong."""
    async def _bg():
        from database import SessionLocal
        bg_db = SessionLocal()
        try:
            total = await trend_mon.scan_all_universes(bg_db)
            import logging
            logging.getLogger(__name__).info(f"[TrendScan] {total} alerts saved")
        finally:
            bg_db.close()

    background_tasks.add_task(_bg)
    return {"ok": True, "message": "Trend scan dang chay background. Xem ket qua tai /api/department/trends."}


@router.post("/trends/scan/{universe_id}")
async def scan_trends_for_one(
    universe_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    """Quet xu huong thu cong cho 1 universe cu the (sync — tra ket qua lien)."""
    universe = db.query(Universe).filter(Universe.id == universe_id).first()
    if not universe:
        raise HTTPException(status_code=404, detail="Universe not found")

    alerts = await trend_mon.scan_trends_for_universe(universe, db)
    return {
        "ok": True,
        "universe_id": universe_id,
        "universe_name": universe.name,
        "alerts_saved": len(alerts),
        "alerts": [_alert_out(a) for a in alerts],
    }


@router.get("/personas")
def list_personas(
    _: User = Depends(get_current_user),
):
    """
    Danh sach cac persona AI trong phong ban — vai tro, tinh cach, khi nao duoc goi.
    Dung de hieu cach phong ban van hanh.
    """
    return {
        "philosophy": (
            "Khong phai goi 1 AI lam tat ca. "
            "Ma xay ca phong ban: moi AI co vai tro rieng, diem manh rieng, "
            "lam viec voi nhau theo quy trinh. Founder chi nhan ket qua cuoi."
        ),
        "personas": _PERSONA_INFO,
        "workflow_summary": [
            "Buoc 1: Trend Spotter quet xu huong",
            "Buoc 2: Research Analyst phan tich khan gia + doi thu",
            "Buoc 3: Senior Writer viet draft kịch ban",
            "Buoc 4: QC kiem tra draft theo 10-diem checklist",
            "Buoc 5: Content Manager tong hop creative brief",
            "Buoc 6: Creative Director phe duyet (neu tap moc hoac escalate)",
            "Buoc 7: Orchestrator tao Episode tu creative brief",
        ],
    }
