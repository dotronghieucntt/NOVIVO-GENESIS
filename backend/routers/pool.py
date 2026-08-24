"""
NOVIVO GENESIS Universe Engine — Pool Router (Hồ Tổng Hợp / Pooling Idea)
Prefix: /api/pool
"""

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from typing import Optional

from core.deps import get_db, get_current_user
from core.http_errors import from_value_error
from models.user import User, UserRole
from services import pool_service

router = APIRouter(prefix="/api/pool", tags=["pool"])


def _can_edit(user: User) -> bool:
    return user.role == UserRole.admin or (user.company_tier or 4) <= 2


def _call_service(fn, *args, **kwargs):
    try:
        return fn(*args, **kwargs)
    except ValueError as exc:
        raise HTTPException(422, str(exc))


# ──────────────────────────────────────────────
# MODULE METADATA
# ──────────────────────────────────────────────

@router.get("/modules")
def get_module_list(_: User = Depends(get_current_user)):
    """Danh sách tất cả module có thể push tín hiệu vào Pool."""
    return {
        "modules": pool_service.MODULE_LABELS,
        "signal_types": {
            "co_hoi":    "Cơ Hội — Có thể làm điều gì đó hay ở đây",
            "canh_bao":  "Cảnh Báo — Có gì đó đang sai hoặc sắp sai",
            "yeu_cau":   "Yêu Cầu — Khán giả / hệ thống đang cần điều này",
            "ghi_nhan":  "Ghi Nhận — Điều này đang hoạt động tốt",
            "mau_thuan": "Mâu Thuẫn — Điều này đang xung đột với điều kia",
            "tiem_nang": "Tiềm Năng — Chưa ai làm nhưng có thể rất hay",
        },
        "urgency_levels": {
            "khan_cap":   "🔴 Khẩn cấp — Cần xử lý ngay hôm nay",
            "quan_trong": "🟡 Quan trọng — Cần xử lý trong tuần",
            "tham_khao":  "🟢 Tham khảo — Lưu để tham khảo",
        },
    }


# ──────────────────────────────────────────────
# DASHBOARD STATS
# ──────────────────────────────────────────────

@router.get("/stats")
def get_stats(
    universe_id: Optional[int] = Query(None),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """Thống kê nhanh: tổng signals, khẩn cấp, master prompt gần nhất."""
    return pool_service.get_stats(db, universe_id)


# ──────────────────────────────────────────────
# SIGNALS CRUD
# ──────────────────────────────────────────────

@router.get("/signals")
def list_signals(
    universe_id: Optional[int] = Query(None),
    status: Optional[str] = Query(None),
    loai: Optional[str] = Query(None),
    do_khan_cap: Optional[str] = Query(None),
    nguon_module: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(100, le=500),
    offset: int = Query(0),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    signals = _call_service(pool_service.get_signals, db, universe_id=universe_id, status=status,
                            loai=loai, do_khan_cap=do_khan_cap,
                            nguon_module=nguon_module,
                            search=search,
                            limit=limit, offset=offset)
    return [pool_service._signal_out(s) for s in signals]


@router.post("/signals", status_code=201)
def push_signal(
    body: dict,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """
    Đẩy tín hiệu mới vào Pool.
    Body: { universe_id, nguon_module, loai_tin_hieu, noi_dung,
            do_khan_cap?, de_xuat_hanh_dong?, du_lieu_ho_tro?, tags?, is_real_time? }
    """
    required = ["nguon_module", "loai_tin_hieu", "noi_dung"]
    for f in required:
        if not body.get(f):
            raise HTTPException(400, f"Thiếu trường: {f}")

    signal = _call_service(
        pool_service.push_signal,
        db=db,
        universe_id=body.get("universe_id"),
        nguon_module=body["nguon_module"],
        loai_tin_hieu=body["loai_tin_hieu"],
        noi_dung=body["noi_dung"],
        do_khan_cap=body.get("do_khan_cap", "tham_khao"),
        de_xuat_hanh_dong=body.get("de_xuat_hanh_dong"),
        du_lieu_ho_tro=body.get("du_lieu_ho_tro"),
        tags=body.get("tags", []),
        is_real_time=body.get("is_real_time", False),
    )
    return pool_service._signal_out(signal)


@router.get("/signals/{signal_id}")
def get_signal(
    signal_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    s = pool_service.get_signal(db, signal_id)
    if not s:
        raise HTTPException(404, "Không tìm thấy tín hiệu")
    return pool_service._signal_out(s)


@router.patch("/signals/{signal_id}/status")
def update_signal_status(
    signal_id: int,
    body: dict,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """Cập nhật trạng thái tín hiệu: pending/processed/used/archived/failed"""
    new_status = body.get("status")
    if not new_status:
        raise HTTPException(400, "Thiếu trường: status")
    s = _call_service(pool_service.update_signal_status, db, signal_id, new_status)
    if not s:
        raise HTTPException(404, "Không tìm thấy tín hiệu")
    return pool_service._signal_out(s)


@router.patch("/signals/{signal_id}")
def update_signal(
    signal_id: int,
    body: dict,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """Chỉnh sửa nội dung tín hiệu: noi_dung, de_xuat_hanh_dong, do_khan_cap, loai_tin_hieu, tags, is_real_time"""
    allowed_fields = {"noi_dung", "de_xuat_hanh_dong", "do_khan_cap", "loai_tin_hieu", "tags", "is_real_time"}
    data = {k: v for k, v in body.items() if k in allowed_fields}
    if not data:
        raise HTTPException(400, "Không có trường hợp lệ để cập nhật")
    s = _call_service(pool_service.update_signal, db, signal_id, data)
    if not s:
        raise HTTPException(404, "Không tìm thấy tín hiệu")
    return pool_service._signal_out(s)


@router.delete("/signals/{signal_id}", status_code=204)
def delete_signal(
    signal_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if not _can_edit(current_user):
        raise HTTPException(403, "Chỉ admin/cấp quản lý mới có thể xóa tín hiệu")
    if not pool_service.delete_signal(db, signal_id):
        raise HTTPException(404, "Không tìm thấy tín hiệu")


@router.post("/signals/batch-status")
def batch_update_status(
    body: dict,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """
    Cập nhật hàng loạt trạng thái. Body: { signal_ids: [int], status: str }
    """
    ids = body.get("signal_ids", [])
    new_status = body.get("status")
    if not ids or not new_status:
        raise HTTPException(400, "Cần signal_ids và status")
    count = _call_service(pool_service.batch_update_status, db, ids, new_status)
    return {"updated": count}


@router.delete("/signals/archived/cleanup", status_code=200)
def cleanup_archived(
    universe_id: Optional[int] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Xóa hết các tín hiệu đã lưu trữ (địn rác). Chỉ admin."""
    if current_user.role.value != "admin":
        raise HTTPException(403, "Chỉ admin mới có thể dọn rác")
    count = pool_service.delete_archived(db, universe_id)
    return {"deleted": count}


# ──────────────────────────────────────────────
# MASTER PROMPTS
# ──────────────────────────────────────────────

@router.get("/master-prompts")
def list_master_prompts(
    universe_id: Optional[int] = Query(None),
    limit: int = Query(20, le=100),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    mps = pool_service.get_master_prompts(db, universe_id=universe_id, limit=limit)
    return [pool_service._mp_out(mp) for mp in mps]


@router.get("/master-prompts/{mp_id}")
def get_master_prompt(
    mp_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    mp = pool_service.get_master_prompt(db, mp_id)
    if not mp:
        raise HTTPException(404, "Không tìm thấy MasterPrompt")
    result = pool_service._mp_out(mp)
    result["ideas"] = [pool_service._idea_out(i) for i in (mp.ideas or [])]
    return result


@router.delete("/master-prompts/{mp_id}", status_code=204)
def delete_master_prompt(
    mp_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Xóa Master Prompt và tất cả ý tưởng liên quan. Chỉ admin/cấp quản lý."""
    if not _can_edit(current_user):
        raise HTTPException(403, "Chỉ admin/cấp quản lý mới có thể xóa Master Prompt")
    if not pool_service.delete_master_prompt(db, mp_id):
        raise HTTPException(404, "Không tìm thấy MasterPrompt")


@router.get("/recent-activity")
def get_recent_activity(
    universe_id: Optional[int] = Query(None),
    limit: int = Query(15, le=50),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """Dòng thời gian hoạt động gần đây: signals + ideas mới nhất."""
    return pool_service.get_recent_activity(db, universe_id=universe_id, limit=limit)


@router.post("/synthesize")
async def synthesize(
    body: dict,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """
    Bước 3: Tổng hợp signals thành MasterPrompt.
    Body: { universe_id, episode_ref?, signal_ids? }
    """
    universe_id = body.get("universe_id")
    if not universe_id:
        raise HTTPException(400, "Cần cung cấp universe_id")
    try:
        mp = await pool_service.synthesize_master_prompt(
            db,
            universe_id=universe_id,
            signal_ids=body.get("signal_ids"),
            episode_ref=body.get("episode_ref"),
        )
        return pool_service._mp_out(mp)
    except ValueError as e:
        raise HTTPException(400, str(e))


@router.post("/master-prompts/{mp_id}/generate-ideas")
async def generate_ideas(
    mp_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """
    Bước 4: Từ MasterPrompt, sinh ý tưởng qua multi-agent.
    Returns list of IdeaResult.
    """
    try:
        ideas = await pool_service.generate_ideas(db, mp_id)
        return [pool_service._idea_out(i) for i in ideas]
    except ValueError as e:
        # 404 chỉ đúng khi bản ghi không tồn tại; giá trị sai phải là 422.
        raise from_value_error(e)


@router.post("/run-engine")
async def run_engine(
    body: dict,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """
    Chạy toàn bộ 4 bước pipeline trong 1 lần:
    Thu thập → Lọc → MasterPrompt → Sinh Ý Tưởng.
    Body: { universe_id, episode_ref?, signal_ids? }
    """
    universe_id = body.get("universe_id")
    if not universe_id:
        raise HTTPException(400, "Cần cung cấp universe_id")
    try:
        result = await pool_service.run_full_engine(
            db,
            universe_id=universe_id,
            episode_ref=body.get("episode_ref"),
            signal_ids=body.get("signal_ids"),
        )
        return result
    except ValueError as e:
        raise HTTPException(400, str(e))


@router.post("/collect")
def collect_signals(
    body: dict,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """
    Bước 1 THU THẬP — quét các module đã setup, tự đẩy tín hiệu vào Pool.
    Body: { universe_id, force? }
    Trả về: { collected, skipped, by_module, total_pending }
    """
    universe_id = body.get("universe_id")
    if not universe_id:
        raise HTTPException(400, "Cần cung cấp universe_id")
    return pool_service.collect_signals(
        db, universe_id=universe_id, force=bool(body.get("force", False))
    )


# ──────────────────────────────────────────────
# IDEAS
# ──────────────────────────────────────────────

@router.get("/ideas")
def list_ideas(
    universe_id: Optional[int] = Query(None),
    status: Optional[str] = Query(None),
    concept_label: Optional[str] = Query(None),
    episode_ref: Optional[str] = Query(None),
    limit: int = Query(30, le=200),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    ideas = pool_service.get_ideas(db, universe_id=universe_id, status=status,
                                   concept_label=concept_label, episode_ref=episode_ref, limit=limit)
    return [pool_service._idea_out(i) for i in ideas]


@router.delete("/ideas/{idea_id}", status_code=204)
def delete_idea(
    idea_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Xóa ý tưởng vĩnh viễn (chỉ admin/cấp quản lý)."""
    if not _can_edit(current_user):
        raise HTTPException(403, "Chỉ admin/cấp quản lý mới có thể xóa ý tưởng")
    if not pool_service.delete_idea(db, idea_id):
        raise HTTPException(404, "Không tìm thấy ý tưởng")


@router.post("/ideas/{idea_id}/generate-script")
async def generate_script_from_idea(
    idea_id: int,
    body: dict,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Tạo bản nháp tập từ Pool idea để Bộ Não Điều Phối duyệt; chưa đẩy Kanban."""
    try:
        episode = await pool_service.create_episode_from_idea(
            db=db,
            idea_id=idea_id,
            duration_seconds=body.get("duration_seconds", 60),
            channel=body.get("channel") or "",
            target_model=body.get("target_model") or "",
            style_notes=body.get("style_notes") or "",
            target_episode_number=body.get("target_episode_number"),
        )
    except ValueError as e:
        raise HTTPException(422, str(e))
    return {
        "episode_id": episode.id,
        "episode_number": episode.episode_number,
        "script": (episode.script_json or {}).get("draft_script_data") or episode.script_json,
        "episode_ref": str(episode.episode_number),
        "pool_idea_id": (episode.script_json or {}).get("pool_idea_id"),
        "pending_review": True,
    }


@router.patch("/ideas/{idea_id}/status")
def set_idea_status(
    idea_id: int,
    body: dict,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """Chọn / từ chối / đánh dấu đã dùng idea. Body: { status, why? }"""
    new_status = body.get("status")
    if not new_status:
        raise HTTPException(400, "Thiếu trường: status")
    idea = _call_service(pool_service.set_idea_status, db, idea_id, new_status, body.get("why"))
    if not idea:
        raise HTTPException(404, "Không tìm thấy ý tưởng")
    return pool_service._idea_out(idea)
