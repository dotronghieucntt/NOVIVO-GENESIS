"""
Mạng Lưới Sống — Living Timeline Service

Câu chuyện không bao giờ có điểm kết thúc vì:
  - Mỗi node completed → tự sinh 2-3 potential node mới (AI)
  - Cán cân quyền lực luôn được theo dõi (quy tắc 60-40)
  - Hạt giống (seeds) được gieo từ sớm và thu hoạch sau
  - Agent đọc timeline trước khi sinh kịch bản (injected vào prompt)

Key functions:
  get_universe_timeline()         — cây node đầy đủ
  create_node()                   — tạo node mới
  complete_node()                 — đánh dấu đã xảy ra → tự sinh potential nodes
  choose_branch()                 — chọn 1 potential → main, các nhánh khác → skipped
  get_timeline_block()            — block text cho orchestrator prompt
  auto_generate_potential_nodes() — Gemini AI sinh 2-3 hướng tiếp theo
  check_power_balance()           — cảnh báo nếu 1 phe > 80%
  get_seeds_to_plant()            — seeds cần gieo trong tập sắp tới
  update_node_after_publish()     — đánh dấu node happened sau khi tập đăng
"""

import json
import logging
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy.orm import Session

from models.timeline_node import TimelineNode, NodeType, NodeStatus

logger = logging.getLogger(__name__)


# ═══════════════════════════════════════════════════════════════════════════════
# SERIALIZATION HELPERS
# ═══════════════════════════════════════════════════════════════════════════════

def _node_to_dict(node: TimelineNode, include_children: bool = False) -> dict:
    d = {
        "id":               node.id,
        "universe_id":      node.universe_id,
        "parent_id":        node.parent_id,
        "title":            node.title,
        "description":      node.description,
        "node_type":        node.node_type.value,
        "status":           node.status.value,
        "emoji":            node.emoji,
        "ep_label":         node.ep_label,
        "episode_from":     node.episode_from,
        "episode_to":       node.episode_to,
        "primary_emotion":  node.primary_emotion,
        "probability_pct":  node.probability_pct,
        "agent_reasoning":  node.agent_reasoning,
        "power_balance_before": node.power_balance_before,
        "power_balance_after":  node.power_balance_after,
        "seeds_planted":    node.seeds_planted or [],
        "seeds_harvested":  node.seeds_harvested or [],
        "consequences":     node.consequences,
        "created_by":       node.created_by,
        "order_hint":       node.order_hint,
        "created_at":       node.created_at.isoformat() if node.created_at else None,
    }
    if include_children:
        d["children"] = [_node_to_dict(c, include_children=True) for c in node.children]
    return d


# ═══════════════════════════════════════════════════════════════════════════════
# READ — TIMELINE TREE
# ═══════════════════════════════════════════════════════════════════════════════

def get_universe_timeline(db: Session, universe_id: int) -> dict:
    """
    Lấy toàn bộ cây timeline của 1 Universe.
    Trả về cây phẳng (flat) + cây cấu trúc (root → children → grandchildren).
    """
    all_nodes = (
        db.query(TimelineNode)
        .filter(TimelineNode.universe_id == universe_id)
        .order_by(TimelineNode.order_hint, TimelineNode.id)
        .all()
    )

    # Build flat list
    flat = [_node_to_dict(n) for n in all_nodes]

    # Build tree: find roots (parent_id is None)
    roots = [n for n in all_nodes if n.parent_id is None]
    tree = [_node_to_dict(r, include_children=True) for r in roots]

    # Stats
    total = len(all_nodes)
    by_status = {
        NodeStatus.happened.value:  sum(1 for n in all_nodes if n.status == NodeStatus.happened),
        NodeStatus.potential.value: sum(1 for n in all_nodes if n.status == NodeStatus.potential),
        NodeStatus.skipped.value:   sum(1 for n in all_nodes if n.status == NodeStatus.skipped),
    }
    by_type = {t.value: sum(1 for n in all_nodes if n.node_type == t) for t in NodeType}

    # Current node = last happened (highest episode_from)
    happened_nodes = [n for n in all_nodes if n.status == NodeStatus.happened]
    current_node = None
    if happened_nodes:
        current_node = max(happened_nodes, key=lambda n: n.episode_from or 0)

    # Pending potentials
    pending_potentials = [
        _node_to_dict(n)
        for n in all_nodes
        if n.status == NodeStatus.potential
        and n.node_type in (NodeType.potential, NodeType.branch, NodeType.main, NodeType.secondary)
    ]

    return {
        "universe_id":      universe_id,
        "total_nodes":      total,
        "stats":            {"by_status": by_status, "by_type": by_type},
        "current_node":     _node_to_dict(current_node) if current_node else None,
        "pending_potentials": pending_potentials,
        "tree":             tree,
        "flat":             flat,
    }


def get_current_node(db: Session, universe_id: int) -> Optional[TimelineNode]:
    """Lấy node đang active nhất (happened, episode_from cao nhất)."""
    happened = (
        db.query(TimelineNode)
        .filter(
            TimelineNode.universe_id == universe_id,
            TimelineNode.status == NodeStatus.happened,
        )
        .order_by(TimelineNode.episode_from.desc().nullslast())
        .first()
    )
    return happened


def get_pending_potentials(db: Session, universe_id: int) -> list:
    """Lấy các node potential chưa xảy ra — hướng câu chuyện tiếp theo."""
    return (
        db.query(TimelineNode)
        .filter(
            TimelineNode.universe_id == universe_id,
            TimelineNode.status == NodeStatus.potential,
        )
        .order_by(TimelineNode.probability_pct.desc())
        .all()
    )


# ═══════════════════════════════════════════════════════════════════════════════
# CREATE / UPDATE NODES
# ═══════════════════════════════════════════════════════════════════════════════

def create_node(
    db: Session,
    universe_id: int,
    title: str,
    node_type: NodeType,
    description: Optional[str] = None,
    parent_id: Optional[int] = None,
    primary_emotion: Optional[str] = None,
    probability_pct: int = 50,
    agent_reasoning: Optional[str] = None,
    power_balance_before: Optional[str] = None,
    seeds_planted: Optional[list] = None,
    consequences: Optional[str] = None,
    episode_from: Optional[int] = None,
    episode_to: Optional[int] = None,
    status: NodeStatus = NodeStatus.potential,
    created_by: str = "founder",
    order_hint: int = 0,
) -> dict:
    """
    Tạo node mới trong timeline.
    Node ROOT: chỉ được có 1 per Universe, parent_id=None.
    Node tiếp theo: parent_id trỏ đến node trước đó.
    """
    # Enforce 1 root per universe
    if node_type == NodeType.root:
        existing_root = db.query(TimelineNode).filter(
            TimelineNode.universe_id == universe_id,
            TimelineNode.node_type == NodeType.root,
        ).first()
        if existing_root:
            raise ValueError(
                f"Universe {universe_id} đã có ROOT node (id={existing_root.id}). "
                "Chỉ được có 1 ROOT per Universe."
            )

    node = TimelineNode(
        universe_id=universe_id,
        parent_id=parent_id,
        title=title,
        description=description,
        node_type=node_type,
        status=status if node_type == NodeType.root else status,
        primary_emotion=primary_emotion,
        probability_pct=probability_pct,
        agent_reasoning=agent_reasoning,
        power_balance_before=power_balance_before,
        seeds_planted=seeds_planted or [],
        consequences=consequences,
        episode_from=episode_from,
        episode_to=episode_to,
        created_by=created_by,
        order_hint=order_hint,
    )

    # ROOT is always "happened" immediately
    if node_type == NodeType.root:
        node.status = NodeStatus.happened

    db.add(node)
    db.commit()
    db.refresh(node)
    logger.info(f"[Timeline] Created {node.emoji} node #{node.id}: '{title}' (universe {universe_id})")
    return _node_to_dict(node)


def update_node(db: Session, node_id: int, universe_id: int, data: dict) -> Optional[dict]:
    """Cập nhật fields của 1 node (không thay đổi type/status)."""
    node = db.query(TimelineNode).filter(
        TimelineNode.id == node_id,
        TimelineNode.universe_id == universe_id,
    ).first()
    if not node:
        return None
    allowed = {
        "title", "description", "primary_emotion", "probability_pct",
        "agent_reasoning", "power_balance_before", "power_balance_after",
        "seeds_planted", "seeds_harvested", "consequences", "order_hint",
        "episode_from", "episode_to",
    }
    for k, v in data.items():
        if k in allowed:
            setattr(node, k, v)
    node.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(node)
    return _node_to_dict(node)


# ═══════════════════════════════════════════════════════════════════════════════
# COMPLETE NODE → Auto-generate potentials (Vòng Lặp Sinh)
# ═══════════════════════════════════════════════════════════════════════════════

async def complete_node(
    db: Session,
    node_id: int,
    universe_id: int,
    episode_from: int,
    episode_to: int,
    power_balance_after: Optional[str] = None,
    consequences: Optional[str] = None,
    seeds_planted: Optional[list] = None,
    auto_generate: bool = True,
) -> dict:
    """
    Đánh dấu node này đã xảy ra.

    Vòng Lặp Sinh:
      Sau khi mark happened → tự động gọi auto_generate_potential_nodes()
      để AI sinh 2-3 hướng tiếp theo từ node này.

    Returns: {node, generated_potentials}
    """
    node = db.query(TimelineNode).filter(
        TimelineNode.id == node_id,
        TimelineNode.universe_id == universe_id,
    ).first()
    if not node:
        raise ValueError(f"Node {node_id} not found in Universe {universe_id}")
    if node.status == NodeStatus.happened:
        return {"node": _node_to_dict(node), "generated_potentials": [], "note": "Already happened"}

    node.status       = NodeStatus.happened
    node.episode_from = episode_from
    node.episode_to   = episode_to
    if power_balance_after:
        node.power_balance_after = power_balance_after
    if consequences:
        node.consequences = consequences
    if seeds_planted is not None:
        node.seeds_planted = seeds_planted
    node.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(node)

    generated = []
    if auto_generate:
        try:
            generated = await auto_generate_potential_nodes(db, universe_id, node_id)
        except Exception as e:
            logger.warning(f"[Timeline] auto_generate failed (non-fatal): {e}")

    _check_power_balance_warn(db, universe_id)

    return {
        "node":                _node_to_dict(node),
        "generated_potentials": generated,
        "message": f"Node '{node.title}' đã được đánh dấu hoàn thành. {len(generated)} hướng mới được sinh ra.",
    }


async def auto_generate_potential_nodes(
    db: Session,
    universe_id: int,
    parent_node_id: int,
    count: int = 3,
) -> list:
    """
    Vòng Lặp Sinh: AI (Gemini) sinh 2-3 node tiềm năng từ node vừa hoàn thành.

    Context đưa cho AI:
      - Tên Universe + thể loại
      - Node vừa xảy ra (title + consequences + power_balance_after)
      - 3 node cha gần nhất (lịch sử)
      - Seeds đã được gieo nhưng chưa thu hoạch
      - Mức conflict hiện tại
    """
    from services.gemini_service import generate_text
    from models.universe import Universe, MacroArc

    universe = db.query(Universe).filter(Universe.id == universe_id).first()
    parent = db.query(TimelineNode).filter(TimelineNode.id == parent_node_id).first()
    if not universe or not parent:
        return []

    # Build context: recent history (last 5 happened nodes)
    recent_happened = (
        db.query(TimelineNode)
        .filter(
            TimelineNode.universe_id == universe_id,
            TimelineNode.status == NodeStatus.happened,
        )
        .order_by(TimelineNode.episode_from.desc().nullslast())
        .limit(5)
        .all()
    )

    history_text = "\n".join(
        f"  - [{n.emoji}] {n.title} ({n.ep_label})"
        + (f": {n.consequences[:120]}..." if n.consequences else "")
        for n in reversed(recent_happened)
    ) or "  (Chưa có lịch sử)"

    # Unresolved seeds (gieo nhưng chưa thu hoạch)
    # Rows written before the request body was typed can hold non-dict entries;
    # every reader below calls .get() on them, so filter once here.
    all_seeds = []
    for n in recent_happened:
        for s in (n.seeds_planted or []):
            if isinstance(s, dict):
                all_seeds.append(s)

    seeds_text = ""
    if all_seeds:
        seeds_text = "HẠT GIỐNG CHƯA THU HOẠCH (chi tiết đã gieo, cần dùng đến):\n" + "\n".join(
            f"  - {s.get('detail', '?')} (target: tập {s.get('target_episode', '?')})"
            for s in all_seeds[-5:]
        )

    # Power balance
    macro = db.query(MacroArc).filter(MacroArc.universe_id == universe_id).first()
    arc_stage = macro.current_stage.value if macro else "khai_sinh"
    conflict = universe.conflict_level or 0
    power_after = parent.power_balance_after or "Chưa xác định"

    prompt = f"""Mày là AI sinh kịch bản cho hệ thống "Mạng Lưới Sống" — timeline phi tuyến tính.

UNIVERSE: {universe.name}
Thể loại: {universe.genre or "không rõ"}
Giai đoạn: {arc_stage}
Mức xung đột: {conflict}/10
Tập hiện tại: {universe.episode_count}

NODE VỪA HOÀN THÀNH:
  [{parent.emoji}] {parent.title}
  Mô tả: {parent.description or "(không có)"}
  Hệ quả: {parent.consequences or "(không có)"}
  Cán cân sau: {power_after}

LỊCH SỬ GẦN ĐÂY:
{history_text}

{seeds_text}

QUY TẮC BẮT BUỘC:
1. Mỗi kết thúc là 1 đầu mới — hệ quả tạo xung đột mới
2. Cán cân luôn dịch chuyển — không bao giờ 1 phe thắng hoàn toàn
3. Mỗi hướng phải gieo ít nhất 1 hạt giống cho 10-20 tập sau

YÊU CẦU:
Sinh ra ĐÚNG {count} hướng tiếp theo có thể xảy ra.
Mỗi hướng là 1 node với format JSON.
Hướng có xác suất khác nhau (tổng = 100%).
Nếu conflict >= 7: bắt buộc có 1 hướng drama cao.
Nếu 1 phe đang thống trị (power > 70%): bắt buộc có 1 hướng cân bằng lại.

Trả về JSON array (không giải thích thêm):
[
  {{
    "title": "Tên sự kiện ngắn gọn",
    "description": "Mô tả 2-3 câu về sự kiện",
    "node_type": "main|secondary|branch",
    "primary_emotion": "Tên cảm xúc chủ đạo",
    "probability_pct": 40,
    "agent_reasoning": "Tại sao AI đề xuất hướng này (1-2 câu)",
    "power_balance_before": "{power_after}",
    "consequences": "Nếu hướng này xảy ra thì hệ quả tiếp theo sẽ là gì",
    "seeds_planted": [
      {{"detail": "Chi tiết nhỏ cần gieo", "target_episode": {universe.episode_count + 15}, "seed_id": "seed_001"}}
    ]
  }}
]"""

    try:
        raw = await generate_text(prompt)
        raw = raw.strip()
        if raw.startswith("```"):
            parts = raw.split("```")
            raw = parts[1] if len(parts) > 1 else raw
            if raw.startswith("json"):
                raw = raw[4:]
        candidates = json.loads(raw.strip())
        if not isinstance(candidates, list):
            return []
    except Exception as e:
        logger.warning(f"[Timeline] Gemini parse failed: {e}")
        # Fallback: create generic potentials without AI
        candidates = _fallback_potential_nodes(parent, conflict)

    # Save to DB
    created = []
    for i, c in enumerate(candidates[:count]):
        node_type_str = c.get("node_type", "potential")
        try:
            nt = NodeType(node_type_str)
        except ValueError:
            nt = NodeType.potential

        n = TimelineNode(
            universe_id=universe_id,
            parent_id=parent_node_id,
            title=c.get("title", f"Hướng {i+1}"),
            description=c.get("description"),
            node_type=nt,
            status=NodeStatus.potential,
            primary_emotion=c.get("primary_emotion"),
            probability_pct=c.get("probability_pct", 33),
            agent_reasoning=c.get("agent_reasoning"),
            power_balance_before=c.get("power_balance_before", power_after),
            consequences=c.get("consequences"),
            seeds_planted=c.get("seeds_planted", []),
            created_by="agent",
            order_hint=i,
        )
        db.add(n)
        created.append(n)

    db.commit()
    for n in created:
        db.refresh(n)

    logger.info(f"[Timeline] Generated {len(created)} potential nodes from node #{parent_node_id}")
    return [_node_to_dict(n) for n in created]


def _fallback_potential_nodes(parent: TimelineNode, conflict: int) -> list:
    """Nếu AI fail, trả về 3 hướng generic."""
    base = parent.title
    return [
        {
            "title": f"Hệ quả trực tiếp — {base}",
            "description": "Hệ quả tự nhiên từ sự kiện vừa xảy ra.",
            "node_type": "main",
            "primary_emotion": "Bàng hoàng",
            "probability_pct": 50,
            "agent_reasoning": "Hướng tự nhiên nhất theo logic nhân quả.",
            "consequences": "Tạo xung đột mới cần giải quyết.",
            "seeds_planted": [],
        },
        {
            "title": f"Bước ngoặt — {base}",
            "description": "Một yếu tố bất ngờ thay đổi cục diện.",
            "node_type": "secondary" if conflict < 6 else "branch",
            "primary_emotion": "Bất ngờ",
            "probability_pct": 30,
            "agent_reasoning": "Tránh câu chuyện đi quá tuyến tính.",
            "consequences": "Tái cân bằng quyền lực.",
            "seeds_planted": [],
        },
        {
            "title": f"Bình lặng trước bão — {base}",
            "description": "Giai đoạn yên lặng tích lũy nội lực trước xung đột lớn hơn.",
            "node_type": "secondary",
            "primary_emotion": "Lo lắng",
            "probability_pct": 20,
            "agent_reasoning": "Cân bằng nhịp độ — không thể luôn ở đỉnh cao tension.",
            "consequences": "Setup cho drama lớn hơn ở tập sau.",
            "seeds_planted": [],
        },
    ]


# ═══════════════════════════════════════════════════════════════════════════════
# CHOOSE BRANCH (Founder chọn hướng đi)
# ═══════════════════════════════════════════════════════════════════════════════

def choose_branch(
    db: Session,
    universe_id: int,
    chosen_node_id: int,
    new_type: NodeType = NodeType.main,
) -> dict:
    """
    Founder chọn 1 potential node làm hướng chính.

    - Chosen node: status=potential → node_type=new_type (main/secondary), status stays potential
      (status sẽ → happened khi episode được publish)
    - Sibling potentials sharing same parent: status → skipped

    NOTE: chỉ skip siblings cùng cha — không skip các node ở nhánh khác.
    """
    chosen = db.query(TimelineNode).filter(
        TimelineNode.id == chosen_node_id,
        TimelineNode.universe_id == universe_id,
    ).first()
    if not chosen:
        raise ValueError(f"Node {chosen_node_id} not found")
    if chosen.status == NodeStatus.happened:
        raise ValueError("Node đã xảy ra rồi, không thể chọn lại")

    # Upgrade to chosen type
    chosen.node_type = new_type
    chosen.updated_at = datetime.now(timezone.utc)

    # Skip siblings (same parent, same universe, still potential)
    if chosen.parent_id:
        siblings = db.query(TimelineNode).filter(
            TimelineNode.universe_id == universe_id,
            TimelineNode.parent_id == chosen.parent_id,
            TimelineNode.id != chosen_node_id,
            TimelineNode.status == NodeStatus.potential,
        ).all()
        for s in siblings:
            s.status = NodeStatus.skipped
            s.updated_at = datetime.now(timezone.utc)
    else:
        siblings = []

    db.commit()
    db.refresh(chosen)

    return {
        "chosen_node":    _node_to_dict(chosen),
        "skipped_count":  len(siblings),
        "message": (
            f"Đã chọn hướng '{chosen.title}' ({new_type.value}). "
            f"{len(siblings)} nhánh khác đã được đánh dấu bỏ qua."
        ),
    }


# ═══════════════════════════════════════════════════════════════════════════════
# POWER BALANCE (Quy tắc 3: Cán cân luôn dịch chuyển)
# ═══════════════════════════════════════════════════════════════════════════════

def check_power_balance(db: Session, universe_id: int) -> dict:
    """
    Kiểm tra cán cân quyền lực dựa trên:
      1. PowerMap (nếu có) — faction_a vs faction_b
      2. conflict_level của Universe
      3. power_balance_after của node happened gần nhất

    Cảnh báo nếu 1 phe > 80% (câu chuyện đang chết).
    """
    from models.universe import Universe

    universe = db.query(Universe).filter(Universe.id == universe_id).first()
    conflict = universe.conflict_level if universe else 0

    # Try to get PowerMap balance
    power_note = None
    faction_a_pct = 50
    faction_b_pct = 50
    try:
        from models.power_map import PowerMap
        pm = db.query(PowerMap).filter(PowerMap.universe_id == universe_id).first()
        if pm and pm.conflict_balance:
            power_note = pm.conflict_balance
            # Try to parse "65-35" format
            parts = pm.conflict_balance.replace(" ", "").split("-")
            if len(parts) == 2:
                try:
                    faction_a_pct = int(parts[0])
                    faction_b_pct = int(parts[1])
                except ValueError:
                    pass
    except Exception:
        pass

    # Fallback: read from latest happened node
    if power_note is None:
        latest = (
            db.query(TimelineNode)
            .filter(
                TimelineNode.universe_id == universe_id,
                TimelineNode.status == NodeStatus.happened,
                TimelineNode.power_balance_after.isnot(None),
            )
            .order_by(TimelineNode.episode_from.desc().nullslast())
            .first()
        )
        if latest and latest.power_balance_after:
            power_note = latest.power_balance_after
            parts = latest.power_balance_after.replace(" ", "").split("-")
            if len(parts) >= 2:
                try:
                    faction_a_pct = int(parts[0])
                    faction_b_pct = int(parts[1])
                except ValueError:
                    pass

    dominant = max(faction_a_pct, faction_b_pct)
    is_critical = dominant >= 80
    is_warning  = dominant >= 70 and not is_critical
    is_healthy  = dominant < 70

    recommendation = None
    if is_critical:
        recommendation = (
            f"⚠️ CÁN CÂN NGUY HIỂM ({dominant}%): Câu chuyện đang mất tension. "
            "Agent nên đề xuất node cân bằng lại ngay (phản công, nội chiến, kẻ thứ ba xuất hiện)."
        )
    elif is_warning:
        recommendation = (
            f"⚠️ Cán cân đang lệch ({dominant}%). "
            "Nên có 1-2 node làm yếu phe mạnh hơn trong 10 tập tới."
        )
    else:
        recommendation = f"✅ Cán cân khỏe mạnh ({faction_a_pct}-{faction_b_pct}). Tension được duy trì tốt."

    # Giai đoạn arc thật của Vũ trụ. Trang Timeline vẽ dải giai đoạn nhưng chưa
    # từng có dữ liệu này nên luôn tô sáng ô đầu tiên bất kể Vũ trụ đang ở đâu.
    arc_stage = None
    try:
        from models.universe import MacroArc as _MacroArc
        _arc = db.query(_MacroArc).filter(_MacroArc.universe_id == universe_id).first()
        if _arc and _arc.current_stage:
            arc_stage = getattr(_arc.current_stage, "value", _arc.current_stage)
    except Exception:
        pass

    return {
        "universe_id":   universe_id,
        "arc_stage":     arc_stage,
        "conflict_level": conflict,
        "power_balance": power_note or f"{faction_a_pct}-{faction_b_pct}",
        "faction_a_pct": faction_a_pct,
        "faction_b_pct": faction_b_pct,
        "dominant_pct":  dominant,
        "status":        "critical" if is_critical else ("warning" if is_warning else "healthy"),
        "recommendation": recommendation,
        "ideal_range":   "55-45 đến 65-35 — tension tốt nhất",
    }


def _check_power_balance_warn(db: Session, universe_id: int) -> None:
    """Non-blocking check after complete_node — logs warning only."""
    try:
        result = check_power_balance(db, universe_id)
        if result["status"] == "critical":
            logger.warning(
                f"[Timeline] Power balance CRITICAL for universe {universe_id}: "
                f"{result['power_balance']} — Agent should rebalance."
            )
    except Exception:
        pass


# ═══════════════════════════════════════════════════════════════════════════════
# SEEDS — Quy tắc 2: Gieo Hạt Trước Khi Cần
# ═══════════════════════════════════════════════════════════════════════════════

def get_seeds_to_plant(db: Session, universe_id: int, current_episode: int) -> dict:
    """
    Lấy danh sách hạt giống cần được gieo trong tập sắp tới.

    Logic:
      - Nodes happened trong 30 tập gần nhất có seeds_planted
      - Filter seeds chưa bị thu hoạch (không có node nào seeds_harvested chứa seed_id đó)
      - Prioritize: target_episode gần nhất với current_episode

    Cũng trả về seeds SẮP CHÍN (target_episode trong 5 tập tới) để Agent chuẩn bị thu hoạch.
    """
    all_happened = (
        db.query(TimelineNode)
        .filter(
            TimelineNode.universe_id == universe_id,
            TimelineNode.status == NodeStatus.happened,
        )
        .order_by(TimelineNode.episode_from.desc().nullslast())
        .limit(50)
        .all()
    )

    # Collect all seeds + their node info
    all_planted: list[dict] = []
    for n in all_happened:
        for s in (n.seeds_planted or []):
            if isinstance(s, dict):
                all_planted.append({**s, "planted_by_node_id": n.id, "planted_by_title": n.title})

    # Collect all harvested seed_ids
    all_harvested_ids: set[str] = set()
    for n in all_happened:
        for h in (n.seeds_harvested or []):
            sid = h.get("seed_id") if isinstance(h, dict) else None
            if sid:
                all_harvested_ids.add(sid)

    # Filter: not yet harvested
    unresolved = [
        s for s in all_planted
        if s.get("seed_id") not in all_harvested_ids or not s.get("seed_id")
    ]

    # Seeds to plant NOW (target_episode = current+5 to current+20)
    to_plant_now = [
        s for s in unresolved
        if current_episode + 5 <= (s.get("target_episode") or 9999) <= current_episode + 20
    ]

    # Seeds almost ready (target_episode in next 5 eps)
    about_to_ripen = [
        s for s in unresolved
        if (s.get("target_episode") or 0) <= current_episode + 5
        and (s.get("target_episode") or 0) >= current_episode
    ]

    return {
        "current_episode":   current_episode,
        "total_unresolved":  len(unresolved),
        "plant_now":         sorted(to_plant_now, key=lambda s: s.get("target_episode", 9999)),
        "about_to_ripen":    sorted(about_to_ripen, key=lambda s: s.get("target_episode", 0)),
        "note": (
            "plant_now = hạt giống nên xuất hiện trong tập này để chuẩn bị cho tương lai. "
            "about_to_ripen = hạt giống cần được 'thu hoạch' (reveal) trong 5 tập tới."
        ),
    }


# ═══════════════════════════════════════════════════════════════════════════════
# TIMELINE BLOCK — Inject vào Orchestrator prompt
# ═══════════════════════════════════════════════════════════════════════════════

def get_timeline_block(db: Session, universe_id: int, current_episode: int) -> str:
    """
    Tạo block text để inject vào Orchestrator prompt (như arc_state_block).
    Đây là LAYER MỚI trong prompt, đến sau arc_state_block.

    Trả về string đã format sẵn — Agent đọc và tuân theo.
    """
    all_nodes = (
        db.query(TimelineNode)
        .filter(TimelineNode.universe_id == universe_id)
        .order_by(TimelineNode.episode_from.desc().nullslast(), TimelineNode.id)
        .limit(30)
        .all()
    )

    if not all_nodes:
        return ""   # Không có timeline nodes → không inject (không bắt buộc)

    happened_nodes = [n for n in all_nodes if n.status == NodeStatus.happened]
    potential_nodes = [n for n in all_nodes if n.status == NodeStatus.potential]

    # Current node (most recent happened)
    current = happened_nodes[0] if happened_nodes else None

    # Build timeline history (last 5 happened)
    history_lines = []
    for n in happened_nodes[:5]:
        ep_info = f" ({n.ep_label})" if n.episode_from else ""
        balance = f" | Cán cân: {n.power_balance_after}" if n.power_balance_after else ""
        history_lines.append(
            f"  {n.emoji} [{n.node_type.value.upper()}]{ep_info} {n.title}"
            + (f"\n     Hệ quả: {n.consequences[:100]}..." if n.consequences and len(n.consequences) > 20 else "")
            + balance
        )

    history_text = "\n".join(history_lines) if history_lines else "  (Chưa có node nào xảy ra)"

    # Upcoming potentials (top 3 by probability)
    top_potentials = sorted(potential_nodes, key=lambda n: n.probability_pct, reverse=True)[:3]
    potential_lines = []
    for n in top_potentials:
        potential_lines.append(
            f"  {n.emoji} Hướng {n.probability_pct}%: {n.title}"
            + (f"\n     {n.agent_reasoning}" if n.agent_reasoning else "")
        )
    potential_text = "\n".join(potential_lines) if potential_lines else "  (Chưa có hướng nào được đề xuất)"

    # Seeds to plant now
    seeds_data = get_seeds_to_plant(db, universe_id, current_episode)
    seeds_lines = []
    for s in seeds_data["plant_now"][:3]:
        seeds_lines.append(f"  🌱 Gieo hạt: {s.get('detail', '?')} (dùng đến tập {s.get('target_episode', '?')})")
    for s in seeds_data["about_to_ripen"][:2]:
        seeds_lines.append(f"  🌾 Thu hoạch: {s.get('detail', '?')} (hạt từ node #{s.get('planted_by_node_id', '?')})")
    seeds_text = "\n".join(seeds_lines) if seeds_lines else "  (Không có hạt giống nào cần xử lý)"

    # Power balance check
    pb = check_power_balance(db, universe_id)
    balance_warning = ""
    if pb["status"] == "critical":
        balance_warning = f"\n  ⚠️ CẢNH BÁO: Cán cân {pb['power_balance']} — PHẢI cân bằng lại trong tập này!"
    elif pb["status"] == "warning":
        balance_warning = f"\n  ⚠️ Cán cân đang lệch {pb['power_balance']} — nên có nét đảo chiều."

    current_node_text = ""
    if current:
        current_node_text = (
            f"\nNODE HIỆN TẠI: {current.emoji} [{current.node_type.value.upper()}] {current.title}"
            f"\n  Hệ quả: {current.consequences or '(chưa ghi nhận)'}"
            f"\n  Cảm xúc: {current.primary_emotion or '?'}"
            f"\n  Cán cân hiện tại: {current.power_balance_after or pb['power_balance']}"
        )

    block = f"""=== MẠNG LƯỚI SỐNG — LIVING TIMELINE ===
{current_node_text}

LỊCH SỬ (gần đây nhất → cũ hơn):
{history_text}

HƯỚNG TIẾP THEO (Agent đề xuất):
{potential_text}

HẠT GIỐNG (Quy tắc 2 — Chekhov's Gun):
{seeds_text}
{balance_warning}

QUY TẮC BẮT BUỘC CHO TẬP NÀY:
  1. Tiến câu chuyện đúng 1 bước từ node hiện tại — không nhảy cóc
  2. Gieo ít nhất 1 chi tiết nhỏ sẽ quan trọng sau 10-20 tập
  3. Không được giải quyết xung đột HOÀN TOÀN — luôn để lại mâu thuẫn mới
  4. Nếu hướng tiếp theo đã được Founder chọn → tập này PHẢI đi theo hướng đó
======================================"""

    return block.strip()


# ═══════════════════════════════════════════════════════════════════════════════
# AUTO-UPDATE AFTER PUBLISH
# ═══════════════════════════════════════════════════════════════════════════════

def update_node_after_publish(db: Session, universe_id: int, episode_number: int) -> Optional[dict]:
    """
    Sau khi episode được publish:
      1. Tìm potential node nào có episode_from <= ep <= episode_to (nếu đã assign)
      2. Hoặc tìm main/secondary node mới nhất chưa happened với episode_from = ep
      3. Mark as happened → trigger auto_generate

    Gọi từ: production.py publish_episode (non-blocking).
    """
    # Find node assigned to this episode (if founder pre-assigned)
    assigned_node = (
        db.query(TimelineNode)
        .filter(
            TimelineNode.universe_id == universe_id,
            TimelineNode.episode_from == episode_number,
            TimelineNode.status == NodeStatus.potential,
            TimelineNode.node_type.in_([NodeType.main, NodeType.secondary]),
        )
        .first()
    )

    if not assigned_node:
        # No pre-assigned node — nothing to auto-update
        return None

    try:
        result = complete_node(
            db=db,
            node_id=assigned_node.id,
            universe_id=universe_id,
            episode_from=episode_number,
            episode_to=episode_number,
            auto_generate=True,
        )
        return result
    except Exception as e:
        logger.warning(f"[Timeline] update_node_after_publish failed: {e}")
        return None


def get_timeline_summary(db: Session, universe_id: int) -> dict:
    """Lightweight summary for /overview endpoints."""
    all_nodes = (
        db.query(TimelineNode)
        .filter(TimelineNode.universe_id == universe_id)
        .all()
    )
    happened = [n for n in all_nodes if n.status == NodeStatus.happened]
    potential = [n for n in all_nodes if n.status == NodeStatus.potential]
    current = max(happened, key=lambda n: n.episode_from or 0) if happened else None

    return {
        "total_nodes":     len(all_nodes),
        "happened":        len(happened),
        "potential":       len(potential),
        "skipped":         len(all_nodes) - len(happened) - len(potential),
        "current_node":    {"id": current.id, "title": current.title, "emoji": current.emoji} if current else None,
        "next_potentials": len(potential),
    }
