"""
Router: Module Cộng Đồng — Community Signal
Cào comment → AI phân tích → hàng đợi ý tưởng → Orchestrator ưu tiên.
"""
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session
from database import get_db
from core.http_errors import from_value_error
from core.deps import get_current_user, require_admin
from models.user import User
from services import community_service as comm_svc

router = APIRouter(prefix="/api/community", tags=["Community"])


class CommentItem(BaseModel):
    text:   str
    author: Optional[str]  = None
    likes:  Optional[int]  = 0
    count:  Optional[int]  = 1    # Số comment tương tự gộp lại


class IngestBody(BaseModel):
    universe_id: int
    episode_id:  Optional[int]  = None
    platform:    Optional[str]  = "manual"
    comments:    list[CommentItem]


class IngestUrlsBody(BaseModel):
    universe_id: int
    episode_id:  Optional[int] = None
    urls:        list[str]


# ─── Ingest + Analysis ────────────────────────────────────────────────────────

@router.post("/ingest", status_code=201)
def ingest_comments(
    body: IngestBody,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """
    Nạp batch comments vào hệ thống.
    Trạng thái ban đầu: raw — cần analyze mới thấy ý tưởng.
    """
    comments = [c.model_dump() for c in body.comments]
    result = comm_svc.ingest_comments(
        db,
        universe_id=body.universe_id,
        comments=comments,
        episode_id=body.episode_id,
        platform=body.platform or "manual",
    )
    return {"created": len(result), "signals": result}


@router.post("/ingest-urls")
async def ingest_urls(
    body: IngestUrlsBody,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """
    Dán danh sách link → hệ thống tự vào từng link đọc comment/nội dung
    → ingest như tín hiệu thô → tự chạy AI phân tích.

    Mỗi URL fetch theo platform:
      - youtube/tiktok: yt-dlp
      - facebook/tiktok fallback: AI best-effort
      - webpage: crawler HTML tĩnh
    """
    from services import comment_fetcher_service as fetcher

    clean_urls = [u.strip() for u in body.urls if u and u.strip().startswith("http")]
    if not clean_urls:
        raise HTTPException(400, "Không có link hợp lệ (cần bắt đầu bằng http)")
    if len(clean_urls) > 20:
        raise HTTPException(400, f"Tối đa 20 link mỗi lần (đã dán {len(clean_urls)}) — hãy chia nhỏ và thử lại")

    url_results = []
    total_comments = 0

    for url in clean_urls:
        try:
            comments, platform, error = await fetcher.fetch_from_url(url)
        except Exception as exc:
            url_results.append({"url": url, "ok": False, "fetched_count": 0, "error": str(exc)})
            continue

        if error or not comments:
            url_results.append({
                "url": url,
                "ok": False,
                "fetched_count": 0,
                "error": error or "Không lấy được comment",
                "platform": platform,
            })
            continue

        try:
            comm_svc.ingest_comments(
                db,
                universe_id=body.universe_id,
                comments=comments,
                episode_id=body.episode_id,
                platform=platform,
            )
        except Exception as exc:
            db.rollback()  # session có thể còn transaction dở dang — dọn sạch trước khi xử lý link tiếp theo
            url_results.append({"url": url, "ok": False, "fetched_count": 0, "error": f"Lưu comment thất bại: {exc}", "platform": platform})
            continue
        total_comments += len(comments)
        url_results.append({"url": url, "ok": True, "fetched_count": len(comments), "platform": platform})

    # Auto-analyze sau khi ingest xong
    analyzed = 0
    if total_comments > 0:
        try:
            res = await comm_svc.analyze_patterns(db, body.universe_id)
            analyzed = res.get("analyzed", 0)
        except Exception:
            pass

    ok_count = sum(1 for r in url_results if r["ok"])
    return {
        "total_urls":      len(clean_urls),
        "ok_urls":         ok_count,
        "total_comments":  total_comments,
        "analyzed":        analyzed,
        "url_results":     url_results,
    }


@router.post("/universe/{universe_id}/analyze")
async def analyze_patterns(
    universe_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """
    AI phân tích tất cả raw signals của Universe:
    - Nhận diện pattern (Muốn thấy X, Hỏi về Y)
    - Tóm tắt thành ý tưởng kịch bản
    - Tính priority_score
    """
    return await comm_svc.analyze_patterns(db, universe_id)


# ─── List + Filter ────────────────────────────────────────────────────────────

@router.get("/universe/{universe_id}/stats")
def get_stats(
    universe_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """Thống kê nhanh: số tín hiệu theo status + archetype breakdown."""
    return comm_svc.get_stats(db, universe_id)


@router.get("/signals")
def get_signals(
    universe_id: Optional[int] = Query(None),
    status:      Optional[str] = Query(None),
    platform:    Optional[str] = Query(None),
    episode_id:  Optional[int] = Query(None),
    search:      Optional[str] = Query(None),
    skip:        int = Query(0, ge=0),
    limit:       int = Query(50, le=200),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """Danh sách signals, filter theo universe, status, platform, episode, search."""
    return comm_svc.list_signals(
        db, universe_id=universe_id, status=status,
        platform=platform, episode_id=episode_id,
        search=search, skip=skip, limit=limit,
    )


@router.get("/universe/{universe_id}/queue")
def get_idea_queue(
    universe_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """Trả về hàng đợi ý tưởng đã được duyệt cho Universe."""
    block = comm_svc.get_idea_queue(db, universe_id)
    signals = comm_svc.list_signals(db, universe_id=universe_id, status="queued")
    return {"universe_id": universe_id, "queue_size": len(signals), "signals": signals, "orchestrator_block": block}


# ─── Moderation ───────────────────────────────────────────────────────────────

@router.post("/signals/{signal_id}/queue")
def promote_to_queue(
    signal_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Duyệt signal vào hàng đợi ý tưởng — Orchestrator sẽ ưu tiên khi sinh kịch bản."""
    try:
        return comm_svc.promote_to_queue(db, signal_id, user.id)
    except ValueError as e:
        # 404 chỉ đúng khi bản ghi không tồn tại; giá trị sai phải là 422.
        raise from_value_error(e)


@router.post("/signals/{signal_id}/reject")
def reject_signal(
    signal_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """Từ chối signal — không dùng vào ý tưởng."""
    try:
        return comm_svc.reject_signal(db, signal_id)
    except ValueError as e:
        # 404 chỉ đúng khi bản ghi không tồn tại; giá trị sai phải là 422.
        raise from_value_error(e)


@router.post("/signals/{signal_id}/restore")
def restore_signal(
    signal_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """Khôi phục tín hiệu bị từ chối → analyzed."""
    try:
        return comm_svc.restore_signal(db, signal_id)
    except ValueError as e:
        # 404 chỉ đúng khi bản ghi không tồn tại; giá trị sai phải là 422.
        raise from_value_error(e)
