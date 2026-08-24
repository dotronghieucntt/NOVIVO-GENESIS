"""
Mạng Lưới Sống — Living Timeline Router

Prefix: /api/timeline

Endpoints:
  GET  /universe/{id}                   — cây timeline đầy đủ
  GET  /universe/{id}/current           — node hiện tại + hướng tiếp theo
  GET  /universe/{id}/power-balance     — kiểm tra cán cân quyền lực
  GET  /universe/{id}/seeds             — hạt giống cần gieo / thu hoạch
  POST /universe/{id}/nodes             — tạo node mới (Founder)
  POST /universe/{id}/generate-potentials — AI sinh 2-3 hướng tiếp theo
  PATCH /nodes/{node_id}/complete       — đánh dấu node đã xảy ra
  PATCH /nodes/{node_id}/choose         — chọn 1 hướng potential → main
  PATCH /nodes/{node_id}               — sửa node (title, seeds, etc.)
  DELETE /nodes/{node_id}              — xóa node (admin only)
  GET  /universe/{id}/block             — preview prompt block cho Orchestrator
"""

from typing import Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, ConfigDict
from sqlalchemy.orm import Session

from core.deps import get_db, get_current_user, require_admin
from core.http_errors import from_value_error
from models.user import User
from models.timeline_node import NodeType, NodeStatus
from services import timeline_service as svc

router = APIRouter(prefix="/api/timeline", tags=["timeline"])


# ─── Schemas ──────────────────────────────────────────────────────────────────

class Seed(BaseModel):
    """One planted / harvested story seed.

    These land in the `seeds_planted` / `seeds_harvested` JSON columns and every
    consumer treats the entries as dicts (`s.get("detail")`, `h.get("seed_id")`).
    The fields used to be plain `list`, so a caller could store ["abc"] there and
    every later read of that universe's timeline crashed with
    AttributeError: 'str' object has no attribute 'get'.
    """
    model_config = ConfigDict(extra="allow")

    detail:         Optional[str] = None
    seed_id:        Optional[str] = None
    target_episode: Optional[int] = None


class CreateNodeRequest(BaseModel):
    title: str
    node_type: NodeType
    description: Optional[str] = None
    parent_id: Optional[int] = None
    primary_emotion: Optional[str] = None
    probability_pct: int = Field(default=50, ge=0, le=100)
    agent_reasoning: Optional[str] = None
    power_balance_before: Optional[str] = None
    seeds_planted: Optional[list[Seed]] = None
    consequences: Optional[str] = None
    episode_from: Optional[int] = None
    episode_to: Optional[int] = None
    status: Optional[NodeStatus] = NodeStatus.potential
    order_hint: int = 0


class UpdateNodeRequest(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    primary_emotion: Optional[str] = None
    probability_pct: Optional[int] = Field(default=None, ge=0, le=100)
    agent_reasoning: Optional[str] = None
    power_balance_before: Optional[str] = None
    power_balance_after: Optional[str] = None
    seeds_planted: Optional[list[Seed]] = None
    seeds_harvested: Optional[list[Seed]] = None
    consequences: Optional[str] = None
    episode_from: Optional[int] = None
    episode_to: Optional[int] = None
    order_hint: Optional[int] = None


class CompleteNodeRequest(BaseModel):
    episode_from: int
    episode_to: int
    power_balance_after: Optional[str] = None
    consequences: Optional[str] = None
    seeds_planted: Optional[list[Seed]] = None
    auto_generate: bool = True   # Tự động sinh 2-3 potential nodes


class ChooseBranchRequest(BaseModel):
    new_type: NodeType = NodeType.main


class GeneratePotentialsRequest(BaseModel):
    parent_node_id: int
    count: int = Field(default=3, ge=1, le=5)


# ─── READ ENDPOINTS ────────────────────────────────────────────────────────────

@router.get("/universe/{universe_id}")
def get_timeline(
    universe_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """
    Toàn bộ cây timeline của Universe.
    Trả về: flat list + tree structure + stats + current node + pending potentials.
    """
    return svc.get_universe_timeline(db, universe_id)


@router.get("/universe/{universe_id}/current")
def get_current(
    universe_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """
    Node hiện tại (đã xảy ra gần nhất) + các hướng tiếp theo (potential).
    Đây là màn hình chính của Mạng Lưới Sống UI.
    """
    current = svc.get_current_node(db, universe_id)
    potentials = svc.get_pending_potentials(db, universe_id)

    return {
        "universe_id":       universe_id,
        "current_node":      svc._node_to_dict(current) if current else None,
        "next_potentials":   [svc._node_to_dict(n) for n in potentials],
        "total_potentials":  len(potentials),
        "message": (
            "Chọn 1 hướng tiếp theo bằng PATCH /nodes/{id}/choose "
            "hoặc để Agent tự chọn bằng POST /universe/{id}/generate-potentials"
        ) if potentials else (
            "Chưa có hướng nào — hãy POST /universe/{id}/generate-potentials để AI đề xuất"
        ),
    }


@router.get("/universe/{universe_id}/power-balance")
def get_power_balance(
    universe_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """
    Quy tắc 3 — Cán cân quyền lực.
    Cảnh báo nếu 1 phe > 80% (câu chuyện đang chết).
    """
    return svc.check_power_balance(db, universe_id)


@router.get("/universe/{universe_id}/seeds")
def get_seeds(
    universe_id: int,
    current_episode: int = 1,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """
    Quy tắc 2 — Hạt giống Chekhov's Gun.
    plant_now: hạt cần gieo trong tập sắp tới.
    about_to_ripen: hạt cần thu hoạch (reveal) trong 5 tập tới.
    """
    return svc.get_seeds_to_plant(db, universe_id, current_episode)


@router.get("/universe/{universe_id}/block")
def get_timeline_prompt_block(
    universe_id: int,
    current_episode: int = 1,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """
    Preview block text sẽ được inject vào Orchestrator prompt.
    Dùng để debug / kiểm tra Agent sẽ nhận thông tin gì về timeline.
    """
    block = svc.get_timeline_block(db, universe_id, current_episode)
    return {
        "universe_id":    universe_id,
        "current_episode": current_episode,
        "block_text":     block,
        "char_count":     len(block),
        "is_empty":       not bool(block),
    }


def _seeds(items) -> Optional[list[dict]]:
    """Seed models -> plain dicts for the JSON column."""
    if items is None:
        return None
    return [i.model_dump() for i in items]


# ─── CREATE ────────────────────────────────────────────────────────────────────

@router.post("/universe/{universe_id}/nodes", status_code=201)
def create_node(
    universe_id: int,
    body: CreateNodeRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Tạo node mới trong timeline.
    ROOT: chỉ được có 1 per Universe.
    Các loại khác: cần parent_id trỏ đến node cha.
    """
    try:
        return svc.create_node(
            db=db,
            universe_id=universe_id,
            title=body.title,
            node_type=body.node_type,
            description=body.description,
            parent_id=body.parent_id,
            primary_emotion=body.primary_emotion,
            probability_pct=body.probability_pct,
            agent_reasoning=body.agent_reasoning,
            power_balance_before=body.power_balance_before,
            seeds_planted=_seeds(body.seeds_planted),
            consequences=body.consequences,
            episode_from=body.episode_from,
            episode_to=body.episode_to,
            status=body.status or NodeStatus.potential,
            created_by=current_user.username,
            order_hint=body.order_hint,
        )
    except ValueError as e:
        raise HTTPException(400, str(e))


@router.post("/universe/{universe_id}/generate-potentials")
async def generate_potential_nodes(
    universe_id: int,
    body: GeneratePotentialsRequest,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """
    Vòng Lặp Sinh — AI (Gemini) sinh 2-3 hướng tiếp theo từ 1 node cha.

    Sử dụng khi:
      - Founder muốn AI đề xuất hướng đi sau node vừa hoàn thành
      - Muốn có thêm lựa chọn để chọn
      - PATCH /nodes/{id}/complete với auto_generate=True cũng gọi hàm này

    Returns: danh sách node tiềm năng vừa được tạo.
    """
    try:
        generated = await svc.auto_generate_potential_nodes(
            db=db,
            universe_id=universe_id,
            parent_node_id=body.parent_node_id,
            count=body.count,
        )
        return {
            "universe_id": universe_id,
            "parent_node_id": body.parent_node_id,
            "generated": generated,
            "count":     len(generated),
            "message":   f"AI đã sinh {len(generated)} hướng tiếp theo. Dùng PATCH /nodes/{{id}}/choose để chọn.",
        }
    except ValueError as e:
        # 404 chỉ đúng khi bản ghi không tồn tại; giá trị sai phải là 422.
        raise from_value_error(e)


# ─── UPDATE ────────────────────────────────────────────────────────────────────

@router.patch("/nodes/{node_id}/complete")
async def complete_node(
    node_id: int,
    body: CompleteNodeRequest,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """
    Đánh dấu node này đã xảy ra trong tập ep_from → ep_to.

    Sau khi mark happened:
      - Nếu auto_generate=True: AI tự sinh 2-3 potential nodes mới (Vòng Lặp Sinh)
      - Kiểm tra cán cân quyền lực → cảnh báo nếu >80%
    """
    # Determine universe_id from node
    node = db.query(__import__("models.timeline_node", fromlist=["TimelineNode"]).TimelineNode).filter_by(id=node_id).first()
    if not node:
        raise HTTPException(404, "Node not found")

    try:
        return await svc.complete_node(
            db=db,
            node_id=node_id,
            universe_id=node.universe_id,
            episode_from=body.episode_from,
            episode_to=body.episode_to,
            power_balance_after=body.power_balance_after,
            consequences=body.consequences,
            seeds_planted=_seeds(body.seeds_planted),
            auto_generate=body.auto_generate,
        )
    except ValueError as e:
        raise HTTPException(400, str(e))


@router.patch("/nodes/{node_id}/choose")
def choose_branch(
    node_id: int,
    body: ChooseBranchRequest,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """
    Founder chọn 1 potential node làm hướng câu chuyện tiếp theo.

    - Chosen node: upgrade node_type → body.new_type (main mặc định)
    - Siblings: đánh dấu status → skipped

    Sau đó hệ thống sinh kịch bản theo hướng này khi Orchestrator chạy.
    """
    node = db.query(__import__("models.timeline_node", fromlist=["TimelineNode"]).TimelineNode).filter_by(id=node_id).first()
    if not node:
        raise HTTPException(404, "Node not found")

    try:
        return svc.choose_branch(
            db=db,
            universe_id=node.universe_id,
            chosen_node_id=node_id,
            new_type=body.new_type,
        )
    except ValueError as e:
        raise HTTPException(400, str(e))


@router.patch("/nodes/{node_id}")
def update_node(
    node_id: int,
    body: UpdateNodeRequest,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """Cập nhật thông tin node (title, seeds, consequences, etc.)."""
    node = db.query(__import__("models.timeline_node", fromlist=["TimelineNode"]).TimelineNode).filter_by(id=node_id).first()
    if not node:
        raise HTTPException(404, "Node not found")

    data = body.model_dump(exclude_none=True)
    result = svc.update_node(db, node_id, node.universe_id, data)
    if not result:
        raise HTTPException(404, "Node not found")
    return result


@router.delete("/nodes/{node_id}", status_code=204)
def delete_node(
    node_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    """Xóa node (admin only). Node root không thể xóa nếu còn con."""
    from models.timeline_node import TimelineNode
    node = db.query(TimelineNode).filter(TimelineNode.id == node_id).first()
    if not node:
        raise HTTPException(404, "Node not found")
    if node.node_type == NodeType.root and node.children:
        raise HTTPException(400, "Không thể xóa ROOT node khi còn node con")
    db.delete(node)
    db.commit()
