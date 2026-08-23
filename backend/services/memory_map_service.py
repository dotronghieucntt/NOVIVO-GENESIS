"""
BẢN ĐỒ KÝ ỨC — Memory Map Service

Mỗi khi một ý tưởng được duyệt đưa vào sản xuất (status="selected"),
AI tự trích xuất các sự kiện chính trong kịch bản → tạo node trong bản đồ ký ức
(LoreChronicleEvent, source="auto").

Các node có liên kết với nhau (linked_events) — tạo thành đồ thị ký ức.
Khi sinh ý tưởng cho tập sau, hệ thống tham chiếu bản đồ ký ức này để:
  - Không mâu thuẫn với sự kiện đã diễn ra
  - Tái nhân vật / địa điểm / vật phẩm / bí ẩn chưa giải
  - Gợi ý hướng phát triển dựa trên "dây chuyền nhân quả" đã thiết lập
"""

import json
import logging
import re
from typing import Optional

from sqlalchemy.orm import Session

logger = logging.getLogger(__name__)


# ── Quan hệ liên kết giữa các node ký ức ──────────────────────────────────────
RELATION_LABELS = {
    "causes":       "→ gây ra",
    "continues":    "↪ nối tiếp",
    "reveals":      "💡 làm lộ",
    "contradicts":  "⚡ mâu thuẫn",
    "parallels":    "≡ song song",
    "resolves":     "✓ giải quyết",
    "escalates":    "⬆ leo thang",
}


# ──────────────────────────────────────────────────────────────────────────────
# TRÍCH XUẤT SỰ KIỆN TỪ Ý TƯỞNG ĐƯỢC DUYỆT
# ──────────────────────────────────────────────────────────────────────────────

async def extract_events_from_idea(db: Session, idea) -> list:
    """
    AI đọc IdeaResult.body (kịch bản/concept), trích xuất 3-6 sự kiện chính.
    Tạo LoreChronicleEvent (source="auto", source_idea_id=idea.id) + index ChromaDB.
    Trả về danh sách event vừa tạo.

    Idempotent: nếu idea này đã trích xuất rồi (cùng source_idea_id), bỏ qua.
    """
    from models.int_library import LoreChronicleEvent
    from services.int_library_service import index_chronicle_event

    if not idea or not idea.body or not idea.body.strip():
        return []

    # Idempotent guard
    existing = db.query(LoreChronicleEvent).filter(
        LoreChronicleEvent.source_idea_id == idea.id
    ).count()
    if existing > 0:
        logger.info("[MemoryMap] idea #%d already extracted (%d events), skip", idea.id, existing)
        return []

    # Lấy episode_ref + số tập
    episode_ref = None
    if idea.master_prompt_id:
        from models.pool import MasterPrompt
        mp = db.query(MasterPrompt).filter(MasterPrompt.id == idea.master_prompt_id).first()
        if mp:
            episode_ref = mp.episode_ref

    episode_number = _parse_episode_number(episode_ref)

    # Lấy context vũ trụ
    from models.universe import Universe
    universe = db.query(Universe).filter(Universe.id == idea.universe_id).first() if idea.universe_id else None
    uni_name = universe.name if universe else "Universe"

    events = await _ai_extract_events(idea.body, uni_name, episode_number)
    if not events:
        logger.warning("[MemoryMap] idea #%d: AI trích xuất 0 sự kiện", idea.id)
        return []

    created = []
    max_order = db.query(LoreChronicleEvent).filter(
        LoreChronicleEvent.universe_id == idea.universe_id
    ).count()

    for i, ev in enumerate(events):
        event = LoreChronicleEvent(
            universe_id=idea.universe_id,
            title=(ev.get("title") or "Sự kiện không tên")[:512],
            description=ev.get("description") or "",
            event_type="episode_event",
            episode_number=episode_number,
            timeline_order=max_order + i + 1,
            importance=max(1, min(10, int(ev.get("importance", 5)))),
            source="auto",
            source_idea_id=idea.id,
            characters_involved=_as_list(ev.get("characters")),
            locations_involved=_as_list(ev.get("locations")),
            artifacts_involved=_as_list(ev.get("artifacts")),
            linked_events=[],
        )
        db.add(event)
        db.flush()
        try:
            index_chronicle_event(event)
        except Exception as exc:
            logger.warning("[MemoryMap] index event %d failed: %s", event.id, exc)
        created.append(event)

    db.commit()
    logger.info("[MemoryMap] idea #%d → trích xuất %d sự kiện vào ký ức", idea.id, len(created))

    # Sau khi tạo xong, tự động phát hiện liên kết với sự kiện cũ
    try:
        await link_related_events(db, idea.universe_id)
    except Exception as exc:
        logger.warning("[MemoryMap] auto-link failed: %s", exc)

    return created


async def _ai_extract_events(idea_body: str, uni_name: str, episode_number: Optional[int]) -> list:
    """Gọi AI (Gemini) trích xuất JSON các sự kiện từ kịch bản."""
    from services.gemini_service import generate_text

    ep_hint = f"tập {episode_number}" if episode_number else "(chưa rõ số tập)"

    prompt = f"""Bạn là AI quản lý "Bản đồ Ký ức" của vũ trụ «{uni_name}», {ep_hint}.

Đọc kịch bản/nội dung dưới đây và trích xuất 3-6 SỰ KIỆN QUAN TRỌNG nhất
— những chuyện THẬT SỰ DIỄN RA mà các tập sau phải nhớ để không mâu thuẫn.

KỊCH BẢN/Ý TƯỞNG ĐÃ DUYỆT:
─────────────────────
{idea_body[:6000]}
─────────────────────

Quy tắc trích xuất:
- Chỉ lấy sự kiện có TÁC ĐỘNG (thay đổi trạng thái, hé lộ bí mật, tạo xung đột, giết/bị thương, tìm vật phẩm...).
- Bỏ qua ý tưởng chung chung, định hướng, chú thích kỹ thuật.
- Mỗi sự kiện: tiêu đề ngắn gọn (dưới 80 ký tự), mô tả 1-2 câu.
- importance 1-10 (10 = thay đổi cả vũ trụ).
- characters/locations/artifacts: tên thực xuất hiện trong kịch bản, để rỗng nếu không rõ.

OUTPUT CHỈ JSON (không markdown, không giải thích):
{{
  "events": [
    {{
      "title": "...",
      "description": "...",
      "importance": 8,
      "characters": ["Tên NV"],
      "locations": ["Tên địa điểm"],
      "artifacts": ["Tên vật phẩm"]
    }}
  ]
}}"""

    try:
        raw = await generate_text(prompt, temperature=0.3)
    except Exception as exc:
        logger.error("[MemoryMap] AI extract failed: %s", exc)
        return []

    m = re.search(r'\{.*\}', raw, re.DOTALL)
    if not m:
        return []
    try:
        data = json.loads(m.group())
    except json.JSONDecodeError:
        return []
    return data.get("events", []) or []


# ──────────────────────────────────────────────────────────────────────────────
# XÂY DỰNG ĐỒ THỊ KÝ ỨC (nodes + edges)
# ──────────────────────────────────────────────────────────────────────────────

def build_memory_graph(db: Session, universe_id: int) -> dict:
    """
    Trả về đồ thị ký ức của 1 vũ trụ cho UI vẽ:
      {
        nodes: [{ id, title, description, episode_number, importance, source,
                  event_type, characters, locations, artifacts, created_at }],
        edges: [{ source, target, relation, note }],
        stats: { total, by_episode, auto, manual, unlinked }
      }
    """
    from models.int_library import LoreChronicleEvent

    events = db.query(LoreChronicleEvent).filter(
        LoreChronicleEvent.universe_id == universe_id
    ).order_by(
        LoreChronicleEvent.timeline_order.asc(),
        LoreChronicleEvent.episode_number.asc().nullslast(),
        LoreChronicleEvent.id.asc(),
    ).all()

    nodes = [_node_out(e) for e in events]

    # Edges: từ linked_events (chỉ giữ edge nếu target tồn tại trong tập node hiện tại)
    valid_ids = {n["id"] for n in nodes}
    edges = []
    seen = set()
    for e in events:
        for link in (e.linked_events or []):
            if not isinstance(link, dict):
                continue
            tid = link.get("target_id")
            rel = link.get("relation", "continues")
            if tid in valid_ids:
                key = (e.id, tid)
                if key in seen:
                    continue
                seen.add(key)
                edges.append({
                    "source": e.id,
                    "target": tid,
                    "relation": rel,
                    "label": RELATION_LABELS.get(rel, rel),
                    "note": link.get("note") or "",
                })

    by_episode = {}
    auto_count = 0
    manual_count = 0
    linked_node_ids = {e["source"] for e in edges} | {e["target"] for e in edges}
    for n in nodes:
        ep = n["episode_number"]
        by_episode[ep] = by_episode.get(ep, 0) + 1
        if n["source"] == "auto":
            auto_count += 1
        else:
            manual_count += 1

    return {
        "universe_id": universe_id,
        "nodes": nodes,
        "edges": edges,
        "stats": {
            "total": len(nodes),
            "auto": auto_count,
            "manual": manual_count,
            "edges": len(edges),
            "unlinked": len(nodes) - len(linked_node_ids) if nodes else 0,
            "episodes": dict(sorted((str(k), v) for k, v in by_episode.items())),
        },
    }


def _node_out(e) -> dict:
    return {
        "id": e.id,
        "title": e.title,
        "description": e.description or "",
        "event_type": e.event_type,
        "episode_number": e.episode_number,
        "timeline_order": e.timeline_order,
        "importance": e.importance,
        "source": e.source,
        "source_idea_id": e.source_idea_id,
        "characters": e.characters_involved or [],
        "locations": e.locations_involved or [],
        "artifacts": e.artifacts_involved or [],
        "linked_events": e.linked_events or [],
        "created_at": e.created_at.isoformat() if e.created_at else None,
    }


# ──────────────────────────────────────────────────────────────────────────────
# TỰ ĐỘNG PHÁT HIỆN & TẠO LIÊN KẾT GIỮA CÁC NODE
# ──────────────────────────────────────────────────────────────────────────────

async def link_related_events(db: Session, universe_id: int) -> dict:
    """
    AI duyệt toàn bộ sự kiện, phát hiện quan hệ nhân quả / nối tiếp / mâu thuẫn.
    Ghi vào linked_events của từng node. Trả về số edge đã thiết lập.

    Chạy background-safe: mỗi node lưu max ~8 link để không phình.
    """
    from models.int_library import LoreChronicleEvent

    events = db.query(LoreChronicleEvent).filter(
        LoreChronicleEvent.universe_id == universe_id
    ).order_by(LoreChronicleEvent.timeline_order.asc()).all()

    if len(events) < 2:
        return {"edges": 0}

    pairs = await _ai_detect_links(events)

    # Reset + apply (idempotent — chạy lại sẽ thay thế liên kết cũ)
    id_to_event = {e.id: e for e in events}
    applied = 0
    seen = set()
    for p in pairs:
        a, b = p.get("from"), p.get("to")
        rel, note = p.get("relation", "continues"), p.get("note", "")
        if a not in id_to_event or b not in id_to_event or a == b:
            continue
        key = tuple(sorted([a, b])) + (rel,)
        if key in seen:
            continue
        seen.add(key)

        ea, eb = id_to_event[a], id_to_event[b]
        _append_link(ea, b, rel, note)
        # Liên kết đối xứng (note khác nhau nhưng cùng cạnh trong đồ thị vô hướng UI)
        _append_link(eb, a, rel, note)
        applied += 1

    db.commit()
    logger.info("[MemoryMap] link_related_events u=%s → %d edges", universe_id, applied)
    return {"edges": applied}


def _append_link(event, target_id: int, relation: str, note: str, max_links: int = 8):
    links = list(event.linked_events or [])
    # Bỏ trùng target+relation
    links = [l for l in links if not (l.get("target_id") == target_id and l.get("relation") == relation)]
    links.append({"target_id": target_id, "relation": relation, "note": note or ""})
    # Giữ max — bỏ liên kết cũ nhất
    if len(links) > max_links:
        links = links[-max_links:]
    event.linked_events = links


async def _ai_detect_links(events: list) -> list:
    """Gọi AI phát hiện quan hệ giữa các sự kiện. Trả về list of {from,to,relation,note}."""
    from services.gemini_service import generate_text

    # Giới hạn ~30 sự kiện gần nhất để giữ prompt nhỏ
    subset = events[-30:]
    catalog = "\n".join(
        f"[#{e.id}|T{e.episode_number or '?'}|imp{e.importance}] {e.title}: {(e.description or '')[:120]}"
        for e in subset
    )

    prompt = f"""Phân tích các sự kiện trong bản đồ ký ức dưới đây và tìm QUAN HỆ giữa chúng.

SỰ KIỆN:
{catalog}

Tìm các cặp sự kiện có quan hệ (ưu tiên nối tiếp theo thời gian, nhân quả, hé lộ, mâu thuẫn, giải quyết, leo thang).
relation chỉ nhận 1 trong: causes, continues, reveals, contradicts, parallels, resolves, escalates.

OUTPUT CHỈ JSON (không markdown):
{{
  "links": [
    {{"from": <id>, "to": <id>, "relation": "continues", "note": "lý do ngắn 1 câu"}}
  ]
}}

Chỉ đưa các cặp thực sự có ý nghĩa narrative (5-20 cặp)."""

    try:
        raw = await generate_text(prompt, temperature=0.3)
    except Exception as exc:
        logger.warning("[MemoryMap] AI detect-links failed, fallback rule-based: %s", exc)
        return _rule_based_links(events)

    if not isinstance(raw, str):
        return _rule_based_links(events)
    m = re.search(r'\{.*\}', raw, re.DOTALL)
    if not m:
        return _rule_based_links(events)
    try:
        data = json.loads(m.group())
        links = data.get("links", []) or []
        return links if links else _rule_based_links(events)
    except json.JSONDecodeError:
        return _rule_based_links(events)


def _rule_based_links(events: list) -> list:
    """Fallback không-AI: nối tiếp theo timeline_order + chung nhân vật/địa điểm."""
    links = []
    by_ep = {}
    for e in events:
        by_ep.setdefault(e.episode_number, []).append(e)
    for ep, evs in sorted(by_ep.items(), key=lambda kv: (kv[0] is None, kv[0])):
        evs_sorted = sorted(evs, key=lambda e: e.timeline_order)
        # Nối tiếp trong cùng tập
        for i in range(len(evs_sorted) - 1):
            links.append({"from": evs_sorted[i].id, "to": evs_sorted[i + 1].id,
                          "relation": "continues", "note": "Nối tiếp trong tập"})
    # Chung nhân vật giữa các node
    id_to_chars = {e.id: set(c.lower() for c in (e.characters_involved or []) if c) for e in events}
    for i, a in enumerate(events):
        for b in events[i + 1:]:
            shared = id_to_chars[a.id] & id_to_chars[b.id]
            if shared and a.id != b.id:
                links.append({"from": a.id, "to": b.id, "relation": "parallels",
                              "note": "Cùng nhân vật: " + ", ".join(list(shared)[:3])})
    return links


# ──────────────────────────────────────────────────────────────────────────────
# THAM CHIẾU KÝ ỨC CHO TẬP SAU (inject vào Orchestrator / Pool)
# ──────────────────────────────────────────────────────────────────────────────

def memory_context_block(db: Optional[Session], universe_id: int, n_recent: int = 12) -> str:
    """
    Block ngữ cảnh "Bản đồ Ký ức" — đưa vào prompt sinh ý tưởng cho tập sau.
    Nhấn mạnh: đây là THỰC TẾ ĐÃ DIỄN RA → không được mâu thuẫn, và là chất liệu sáng tạo.
    db=None → tự mở session tạm.
    """
    from models.int_library import LoreChronicleEvent

    own_session = False
    if db is None:
        from database import SessionLocal
        db = SessionLocal()
        own_session = True
    try:
        events = db.query(LoreChronicleEvent).filter(
            LoreChronicleEvent.universe_id == universe_id
        ).order_by(
            LoreChronicleEvent.episode_number.desc().nullslast(),
            LoreChronicleEvent.timeline_order.desc(),
        ).limit(n_recent).all()
    finally:
        if own_session:
            db.close()

    if not events:
        return ""

    lines = [
        "╔═══════════════════════════════════════════════════════════════",
        "║ 🧠 BẢN ĐỒ KÝ ỨC — Đã diễn ra (KHÔNG ĐƯỢC mâu thuẫn)",
        "║ Agent: Đây là THỰC TẾ của các tập trước. Dựa vào để sáng tạo, không để trùng/phản logic.",
        "╚═══════════════════════════════════════════════════════════════",
    ]
    # Đảo ngược lại để theo thứ tự thời gian cũ→mới khi hiển thị
    for e in reversed(events):
        ep = f"T{e.episode_number}" if e.episode_number else "T?"
        chars = ", ".join((e.characters_involved or [])[:3])
        char_part = f" | NV: {chars}" if chars else ""
        lines.append(f"  • [{ep}|imp{e.importance}] {e.title} — {(e.description or '')[:180]}{char_part}")

    return "\n".join(lines)


# ─── CRUD cho UI ──────────────────────────────────────────────────────────────

def get_event(db: Session, event_id: int):
    from models.int_library import LoreChronicleEvent
    return db.query(LoreChronicleEvent).filter(LoreChronicleEvent.id == event_id).first()


def update_event(db: Session, event_id: int, data: dict):
    from models.int_library import LoreChronicleEvent
    e = db.query(LoreChronicleEvent).filter(LoreChronicleEvent.id == event_id).first()
    if not e:
        return None
    allowed = ("title", "description", "event_type", "episode_number", "timeline_order",
               "importance", "characters_involved", "locations_involved",
               "artifacts_involved", "linked_events")
    for k, v in data.items():
        if k in allowed and v is not None:
            if k in ("characters_involved", "locations_involved", "artifacts_involved", "linked_events"):
                v = _as_list(v)
            setattr(e, k, v)
    db.commit()
    db.refresh(e)
    try:
        from services.int_library_service import index_chronicle_event
        index_chronicle_event(e)
    except Exception:
        pass
    return e


def delete_event(db: Session, event_id: int) -> bool:
    from models.int_library import LoreChronicleEvent
    e = db.query(LoreChronicleEvent).filter(LoreChronicleEvent.id == event_id).first()
    if not e:
        return False
    # Dọn liên kết trỏ tới node bị xoá
    all_events = db.query(LoreChronicleEvent).filter(
        LoreChronicleEvent.universe_id == e.universe_id
    ).all()
    for other in all_events:
        if not other.linked_events:
            continue
        new_links = [l for l in other.linked_events if l.get("target_id") != event_id]
        if len(new_links) != len(other.linked_events):
            other.linked_events = new_links
    db.delete(e)
    db.commit()
    return True


def add_manual_event(db: Session, universe_id: int, data: dict):
    from models.int_library import LoreChronicleEvent
    from services.int_library_service import index_chronicle_event
    max_order = db.query(LoreChronicleEvent).filter(
        LoreChronicleEvent.universe_id == universe_id
    ).count()
    e = LoreChronicleEvent(
        universe_id=universe_id,
        title=(data.get("title") or "Sự kiện mới")[:512],
        description=data.get("description") or "",
        event_type=data.get("event_type") or "world_event",
        episode_number=data.get("episode_number"),
        timeline_order=data.get("timeline_order") or (max_order + 1),
        importance=max(1, min(10, int(data.get("importance", 5)))),
        source="manual",
        characters_involved=_as_list(data.get("characters_involved")),
        locations_involved=_as_list(data.get("locations_involved")),
        artifacts_involved=_as_list(data.get("artifacts_involved")),
        linked_events=[],
    )
    db.add(e)
    db.flush()
    try:
        index_chronicle_event(e)
    except Exception:
        pass
    db.commit()
    db.refresh(e)
    return e


def add_link(db: Session, from_id: int, to_id: int, relation: str, note: str = ""):
    from models.int_library import LoreChronicleEvent
    a = db.query(LoreChronicleEvent).filter(LoreChronicleEvent.id == from_id).first()
    if not a or to_id == from_id:
        return False
    _append_link(a, to_id, relation or "continues", note)
    db.commit()
    return True


# ─── Helpers ──────────────────────────────────────────────────────────────────

def _as_list(value) -> list:
    if value is None:
        return []
    if isinstance(value, list):
        return value
    if isinstance(value, str):
        return [v.strip() for v in value.replace("\n", ",").split(",") if v.strip()]
    return [value]


def _parse_episode_number(episode_ref: Optional[str]) -> Optional[int]:
    if not episode_ref:
        return None
    m = re.search(r'(\d+)', str(episode_ref))
    return int(m.group(1)) if m else None
