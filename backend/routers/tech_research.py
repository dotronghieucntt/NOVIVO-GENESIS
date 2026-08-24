"""
Module 14 — Nghiên Cứu Công Nghệ Router

Endpoints:
  GET  /api/tech/reference               — domain catalog, status flow, module map
  GET  /api/tech/stats                   — counts by status & domain
  GET  /api/tech/entries                 — list (filter by domain, status)
  POST /api/tech/entries                 — create entry manually
  GET  /api/tech/entries/{id}            — get single
  PATCH /api/tech/entries/{id}           — update
  DELETE /api/tech/entries/{id}          — soft delete

  AI evaluation:
  POST /api/tech/entries/{id}/evaluate   — AI fills evaluation JSON
  POST /api/tech/entries/{id}/test-plan  — AI generates test plan
  POST /api/tech/entries/{id}/impact     — AI maps to affected NOVIVO GENESIS modules
  POST /api/tech/entries/{id}/test-result— record a sandbox test result
  POST /api/tech/entries/{id}/integrate  — mark as integrated + set affected modules

  Chatbot workflow:
  POST /api/tech/chatbot/parse           — AI parses free text → draft
  POST /api/tech/chatbot/confirm         — confirm draft → save entry
"""

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional

from core.deps import get_db, get_current_user
from core.http_errors import from_value_error
from services import tech_research_service as svc

router = APIRouter(prefix="/api/tech", tags=["tech-research"])


# ─── Schemas ──────────────────────────────────────────────────────────────────

class EntryCreate(BaseModel):
    name:             str
    domain:           str   # production|platform|storytelling|analytics
    status:           Optional[str]  = "discovered"
    description:      Optional[str]  = None
    url:              Optional[str]  = None
    why_interesting:  Optional[str]  = None
    potential_use:    Optional[str]  = None
    evaluation:       Optional[dict] = None
    test_plan:        Optional[dict] = None
    affected_modules: Optional[list] = None
    needs_training:   Optional[bool] = False
    training_notes:   Optional[str]  = None
    priority:         Optional[int]  = 5
    tags:             Optional[list] = []


class EntryUpdate(BaseModel):
    name:             Optional[str]  = None
    domain:           Optional[str]  = None
    status:           Optional[str]  = None
    description:      Optional[str]  = None
    url:              Optional[str]  = None
    why_interesting:  Optional[str]  = None
    potential_use:    Optional[str]  = None
    evaluation:       Optional[dict] = None
    test_plan:        Optional[dict] = None
    affected_modules: Optional[list] = None
    needs_training:   Optional[bool] = None
    training_notes:   Optional[str]  = None
    priority:         Optional[int]  = None
    tags:             Optional[list] = None


class TestResultBody(BaseModel):
    metric:    str
    baseline:  Optional[float] = None
    result:    Optional[float] = None
    video_id:  Optional[str]   = None
    notes:     Optional[str]   = None


class IntegrateBody(BaseModel):
    affected_modules: Optional[list] = None


class ChatbotParseBody(BaseModel):
    text: str


class ChatbotConfirmBody(BaseModel):
    scan_id:   int
    overrides: Optional[dict] = None


class ScanUrlBody(BaseModel):
    url:         str
    domain_hint: Optional[str] = None


class ConfirmScanEntryBody(BaseModel):
    scan_id:   int
    entry_idx: int
    overrides: Optional[dict] = None


# ─── Static Reference ─────────────────────────────────────────────────────────

@router.get("/reference")
def get_reference(_user=Depends(get_current_user)):
    """
    Static reference data:
    - Domain catalog (4 domains with sub-areas)
    - Status flow (lifecycle transitions)
    - Module map (which NOVIVO GENESIS modules exist)
    - Domain → default affected modules mapping
    """
    return {
        "domain_catalog":     svc.DOMAIN_CATALOG,
        "status_flow":        svc.STATUS_FLOW,
        "status_labels":      svc.STATUS_LABELS,
        "module_map":         svc.MODULE_MAP,
        "domain_to_modules":  svc.DOMAIN_TO_MODULES,
        "test_protocol": {
            "step1": "Sandbox test — thử trên 1 video không quan trọng",
            "step2": "Đánh giá kết quả so với baseline",
            "step3": "Nếu tốt hơn 20%+ → test thêm 3 video",
            "step4": "Nếu vẫn tốt hơn → tích hợp vào hệ thống",
            "step5": "Ghi lại vào Thư viện công nghệ",
            "step6": "Đào tạo nhân viên nếu cần",
            "threshold_default_pct": 20,
        },
        "philosophy": (
            "Sáng tạo không phải từ hư không — "
            "sáng tạo là kết hợp những thứ chưa ai kết hợp trước mày. "
            "Module này đảm bảo mày luôn có nguyên liệu mới để kết hợp."
        ),
    }


# ─── Stats ────────────────────────────────────────────────────────────────────

@router.get("/stats")
def get_stats(
    db: Session = Depends(get_db),
    _user=Depends(get_current_user),
):
    return svc.get_stats(db)


# ─── List ─────────────────────────────────────────────────────────────────────

@router.get("/entries")
def list_entries(
    domain: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    skip:   int = Query(0, ge=0),
    limit:  int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
    _user=Depends(get_current_user),
):
    return svc.list_entries(db, domain=domain, status=status, skip=skip, limit=limit)


# ─── Get Single ───────────────────────────────────────────────────────────────

@router.get("/entries/{entry_id}")
def get_entry(
    entry_id: int,
    db: Session = Depends(get_db),
    _user=Depends(get_current_user),
):
    entry = svc.get_entry(db, entry_id)
    if not entry:
        raise HTTPException(404, "Tech entry not found")
    return entry


# ─── Create ───────────────────────────────────────────────────────────────────

@router.post("/entries", status_code=201)
def create_entry(
    body: EntryCreate,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    return svc.create_entry(db, body.dict(), user_id=user.id)


# ─── Update ───────────────────────────────────────────────────────────────────

@router.patch("/entries/{entry_id}")
def update_entry(
    entry_id: int,
    body: EntryUpdate,
    db: Session = Depends(get_db),
    _user=Depends(get_current_user),
):
    data = {k: v for k, v in body.dict().items() if v is not None}
    try:
        return svc.update_entry(db, entry_id, data)
    except ValueError as e:
        # 404 chỉ đúng khi bản ghi không tồn tại; giá trị sai phải là 422.
        raise from_value_error(e)


# ─── Delete ───────────────────────────────────────────────────────────────────

@router.delete("/entries/{entry_id}", status_code=204)
def delete_entry(
    entry_id: int,
    db: Session = Depends(get_db),
    _user=Depends(get_current_user),
):
    try:
        svc.delete_entry(db, entry_id)
    except ValueError as e:
        # 404 chỉ đúng khi bản ghi không tồn tại; giá trị sai phải là 422.
        raise from_value_error(e)


# ─── AI Evaluation ────────────────────────────────────────────────────────────

@router.post("/entries/{entry_id}/evaluate")
async def evaluate_entry(
    entry_id: int,
    db: Session = Depends(get_db),
    _user=Depends(get_current_user),
):
    """
    AI answers 4 evaluation questions for this entry:
    1. Có thể áp vào NOVIVO GENESIS không?
    2. Output có tốt hơn không?
    3. Chi phí có xứng không?
    4. Đối thủ đã dùng chưa?
    → Auto-advances status based on recommendation.
    """
    try:
        return await svc.evaluate_entry(db, entry_id)
    except ValueError as e:
        # 404 chỉ đúng khi bản ghi không tồn tại; giá trị sai phải là 422.
        raise from_value_error(e)


@router.post("/entries/{entry_id}/test-plan")
async def generate_test_plan(
    entry_id: int,
    db: Session = Depends(get_db),
    _user=Depends(get_current_user),
):
    """
    AI generates a concrete sandbox test plan.
    Status auto-advances to sandbox_testing.
    """
    try:
        return await svc.generate_test_plan(db, entry_id)
    except ValueError as e:
        # 404 chỉ đúng khi bản ghi không tồn tại; giá trị sai phải là 422.
        raise from_value_error(e)


@router.post("/entries/{entry_id}/impact")
async def assess_module_impact(
    entry_id: int,
    db: Session = Depends(get_db),
    _user=Depends(get_current_user),
):
    """
    AI identifies which NOVIVO GENESIS modules are affected by this technology.
    Returns updated affected_modules with specific impact descriptions.
    """
    try:
        return await svc.assess_module_impact(db, entry_id)
    except ValueError as e:
        # 404 chỉ đúng khi bản ghi không tồn tại; giá trị sai phải là 422.
        raise from_value_error(e)


# ─── Test Results ─────────────────────────────────────────────────────────────

@router.post("/entries/{entry_id}/test-result")
def add_test_result(
    entry_id: int,
    body: TestResultBody,
    db: Session = Depends(get_db),
    _user=Depends(get_current_user),
):
    """
    Record a sandbox test result.
    Auto-calculates improvement_pct vs baseline.
    Auto-sets pass=True if improvement >= success_threshold_pct (default 20%).
    """
    try:
        return svc.add_test_result(db, entry_id, body.dict())
    except ValueError as e:
        # 404 chỉ đúng khi bản ghi không tồn tại; giá trị sai phải là 422.
        raise from_value_error(e)


# ─── Integrate ────────────────────────────────────────────────────────────────

@router.post("/entries/{entry_id}/integrate")
def integrate_entry(
    entry_id: int,
    body: IntegrateBody,
    db: Session = Depends(get_db),
    _user=Depends(get_current_user),
):
    """
    Mark a tech entry as integrated into NOVIVO GENESIS system.
    Sets status=integrated, integrated_at=now.
    Optionally update affected_modules with action_taken=True.
    """
    try:
        return svc.mark_integrated(db, entry_id, affected_modules=body.affected_modules)
    except ValueError as e:
        # 404 chỉ đúng khi bản ghi không tồn tại; giá trị sai phải là 422.
        raise from_value_error(e)


# ─── Chatbot Workflow ─────────────────────────────────────────────────────────

@router.post("/chatbot/parse")
async def chatbot_parse(
    body: ChatbotParseBody,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    """
    Chatbot research workflow — Step 1: Parse.

    User says: "Tao vừa thấy tool X có thể tạo video từ text cực nhanh"
    Bot:
    → Extracts: name, domain, url, why_interesting, potential_use
    → Evaluates: 4 questions
    → Suggests: recommendation
    → Maps: affected NOVIVO GENESIS modules
    → Proposes: test plan if applicable
    
    Returns scan_id + parsed draft for user to review.
    """
    if not body.text or len(body.text.strip()) < 5:
        raise HTTPException(422, "Cần mô tả công nghệ / tool (tối thiểu 5 ký tự)")
    return await svc.chatbot_parse(db, body.text.strip(), user_id=user.id)


@router.post("/chatbot/confirm", status_code=201)
async def chatbot_confirm(
    body: ChatbotConfirmBody,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    """
    Chatbot research workflow — Step 2: Confirm.
    
    User reviews AI draft, optionally edits fields, then confirms.
    Creates TechEntry from the TechScan draft.
    """
    try:
        return await svc.chatbot_confirm(
            db, body.scan_id, overrides=body.overrides, user_id=user.id
        )
    except ValueError as e:
        # 404 chỉ đúng khi bản ghi không tồn tại; giá trị sai phải là 422.
        raise from_value_error(e)


# ─── Scan History ─────────────────────────────────────────────────────────────

@router.get("/scans")
def list_scans(
    skip:  int = Query(0, ge=0),
    limit: int = Query(30, ge=1, le=100),
    db: Session = Depends(get_db),
    _user=Depends(get_current_user),
):
    """List all scan records (chatbot + crawl + auto_scan), newest first."""
    return svc.list_scans(db, skip=skip, limit=limit)


# ─── URL Crawl Scan ───────────────────────────────────────────────────────────

@router.post("/scan/url")
async def scan_url(
    body: ScanUrlBody,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    """
    Crawl a URL → AI extracts tech discoveries → returns scan draft.

    Workflow:
    1. POST /api/tech/scan/url  {"url": "https://..."}
    2. Review entries in response
    3. POST /api/tech/scan/confirm  {"scan_id": ..., "entry_idx": 0}  for each entry to save
    """
    url = (body.url or "").strip()
    if not url.startswith("http"):
        raise HTTPException(422, "URL không hợp lệ — phải bắt đầu bằng http:// hoặc https://")
    try:
        return await svc.scan_url(db, url, user_id=user.id, domain_hint=body.domain_hint)
    except ValueError as e:
        raise HTTPException(422, str(e))


@router.post("/scan/confirm", status_code=201)
async def confirm_scan_entry(
    body: ConfirmScanEntryBody,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    """
    Save one entry from a URL scan by its index.
    Optionally override any fields before saving.
    """
    try:
        return await svc.confirm_scan_entry(
            db, body.scan_id, body.entry_idx,
            overrides=body.overrides, user_id=user.id
        )
    except ValueError as e:
        # 404 chỉ đúng khi bản ghi không tồn tại; giá trị sai phải là 422.
        raise from_value_error(e)
