"""
Module 16 — Open System Service (Hệ thống Mở)

5 nguồn ý tưởng:
  1. Va chạm ngành       (CROSS_INDUSTRY)    — lấy công thức ngành X áp vào content
  2. Nghịch lý           (PARADOX)           — đảo ngược hoàn toàn thứ đang làm
  3. Kết hợp không tưởng (COMBINATION)       — 2 thứ không liên quan → kết hợp
  4. Vùng ngoại vi       (PERIPHERAL)        — nhu cầu chưa có ai phục vụ
  5. Tương lai ngược     (FUTURE_BACKWARD)   — nhìn hiện tại từ 2034

Public API:
  list_signals(db, universe_id, source_type, status)
  add_signal(db, data)
  update_signal(db, signal_id, data)
  delete_signal(db, signal_id)
  list_proposals(db, universe_id, verdict)
  get_pending_count(db, universe_id)
  judge_proposal(db, proposal_id, verdict, note)
  link_proposal_to_universe(db, proposal_id, linked_universe_id)
  get_open_block(db, universe_id)          → Orchestrator injection string
  get_open_for_tool(db, universe_id)       → dict for tool phase
  ai_generate_proposals(db, universe_id, count)    → async
  ai_cross_combine(db, element_a, element_b, universe_id)  → async
  ai_apply_paradox(db, element, universe_id)       → async
  ai_future_backward(db, topic, target_year, universe_id)  → async
  ai_peripheral_scan(db, domain, universe_id)      → async
  list_domains()
  list_peripheral_zones()
"""

from __future__ import annotations
import datetime
import json
import logging
import re

from sqlalchemy.orm import Session

from models.open_system import IdeaSignal, IdeaProposal

logger = logging.getLogger(__name__)

# ══════════════════════════════════════════════════════════════════════════════
# CROSS-INDUSTRY DOMAINS CATALOG (Nguồn 1)
# ══════════════════════════════════════════════════════════════════════════════

CROSS_INDUSTRY_DOMAINS = {
    "game_theory": {
        "label": "Game Theory / Gamification",
        "applications": [
            "level progression — khán giả 'level up' cùng nhân vật",
            "achievement systems — milestone / reward / progression",
            "risk/reward loops — mỗi quyết định có stake thật",
            "player motivation — intrinsic vs extrinsic",
        ],
    },
    "logistics": {
        "label": "Logistics / Supply Chain",
        "applications": [
            "just-in-time content — không có waste, mọi cảnh đều có lý do",
            "lean production — loại bỏ mọi thứ không tạo giá trị",
            "zero waste creative process — mọi ý tưởng đều được dùng",
            "optimization under constraint — làm nhiều với ít",
        ],
    },
    "architecture": {
        "label": "Kiến trúc / Architecture",
        "applications": [
            "blueprint first — thiết kế toàn bộ Universe trước khi build",
            "load-bearing vs decoration — cái gì là cốt lõi, cái gì là trang trí",
            "space design psychology — cách không gian ảnh hưởng cảm xúc",
            "tension và resolution qua cấu trúc vật lý",
        ],
    },
    "military_strategy": {
        "label": "Chiến lược quân sự",
        "applications": [
            "Sun Tzu — biết mình biết địch",
            "guerrilla tactics — đánh nhỏ nhưng chính xác",
            "strategic retreat — lùi một bước để tiến hai bước",
            "information asymmetry — biết nhiều hơn đối thủ",
        ],
    },
    "behavioral_economics": {
        "label": "Kinh tế học hành vi",
        "applications": [
            "loss aversion — sợ mất mạnh hơn muốn được",
            "anchoring — con số đầu tiên định hình mọi thứ sau",
            "social proof — người khác làm thì mình cũng làm",
            "scarcity psychology — thứ khan hiếm trở nên quý giá",
        ],
    },
    "evolutionary_biology": {
        "label": "Sinh học tiến hóa",
        "applications": [
            "natural selection in content — chỉ thứ phù hợp mới sống sót",
            "mutation — thay đổi nhỏ tạo ra khác biệt lớn theo thời gian",
            "ecosystem dynamics — mọi thứ đều ảnh hưởng lẫn nhau",
            "fitness landscape — luôn có nhiều hướng tối ưu hóa",
        ],
    },
    "jazz_music": {
        "label": "Jazz / Âm nhạc ứng tấu",
        "applications": [
            "call and response — khán giả kỳ vọng → nội dung đáp lại",
            "improvisation within structure — tự do trong khuôn khổ",
            "tension and resolution — giữ căng thẳng trước khi giải tỏa",
            "ensemble dynamics — nhiều nhân vật, một harmony",
        ],
    },
    "cooking": {
        "label": "Ẩm thực / Nấu ăn",
        "applications": [
            "mise en place — chuẩn bị mọi thứ trước khi bắt đầu",
            "umami — tầng hương vị ẩn không nhận ra nhưng thiếu là thấy ngay",
            "fermentation — thời gian biến đổi thứ bình thường thành đặc biệt",
            "texture contrast — không phải mọi cảnh đều cần cùng một nhịp độ",
        ],
    },
    "sports_coaching": {
        "label": "Huấn luyện thể thao",
        "applications": [
            "peak performance psychology — làm thế nào để vào 'trạng thái dòng chảy'",
            "deliberate practice — luyện tập có chủ đích vs luyện tập thụ động",
            "team cohesion mechanics — nhóm nhân vật gắn kết như thế nào",
            "adversity response — nhân vật phản ứng thế nào khi mọi thứ sụp đổ",
        ],
    },
    "fashion": {
        "label": "Thời trang / Thiết kế",
        "applications": [
            "trend cycle — dự đoán cái gì sẽ hot trước khi nó hot",
            "signature vs versatile — Universe có DNA nhận ra ngay",
            "silhouette as first impression — thumbnail là silhouette của content",
            "subculture codes — ngôn ngữ riêng của từng cộng đồng",
        ],
    },
}

# ══════════════════════════════════════════════════════════════════════════════
# PERIPHERAL ZONES CATALOG (Nguồn 4)
# ══════════════════════════════════════════════════════════════════════════════

PERIPHERAL_ZONES = [
    {"zone": "Thế hệ Alpha (2010-2024)", "why_empty": "Chưa ai biết họ muốn gì", "latent_need": "Content cho người sinh ra cùng với AI"},
    {"zone": "Người cao tuổi dùng smartphone", "why_empty": "Marketer không coi trọng", "latent_need": "Hướng dẫn thế giới số không phán xét"},
    {"zone": "Lao động nhập cư và bản sắc kép", "why_empty": "Quá nhạy cảm để khai thác sai cách", "latent_need": "Được nhìn nhận mà không bị định nghĩa"},
    {"zone": "Người mắc bệnh mãn tính trẻ tuổi", "why_empty": "Không ai nghĩ đây là thị trường", "latent_need": "Thấy mình trong nhân vật — không cần thương hại"},
    {"zone": "Nghề nghiệp biến mất vì AI", "why_empty": "Quá gần với thực tế đau", "latent_need": "Không phải hướng dẫn mà là đồng hành"},
    {"zone": "Startup creator ở tỉnh lẻ", "why_empty": "Nội dung creator tập trung ở TP lớn", "latent_need": "Cách build audience không cần sống ở Hà Nội / HCM"},
    {"zone": "Thế hệ sandwich (chăm vừa con vừa cha mẹ già)", "why_empty": "Quá specific để scale", "latent_need": "Được thấy — không ai đang làm content cho họ"},
    {"zone": "Công nhân kỹ thuật số gig economy", "why_empty": "Không có lobby, không có đại diện", "latent_need": "Nhận dạng nghề nghiệp trong thế giới không có hợp đồng"},
    {"zone": "Người Việt thế hệ 1.5 (sinh ở VN, lớn ở nước ngoài)", "why_empty": "Quá niche với creator trong nước", "latent_need": "Không VN cũng không Tây — cần nhận dạng riêng"},
    {"zone": "Người sáng tạo nội dung burnout", "why_empty": "Không ai muốn thừa nhận", "latent_need": "Nói thật về cái giá của sự nổi tiếng"},
    {"zone": "Người nghỉ hưu sớm vì tài chính (FIRE)", "why_empty": "Tưởng chỉ dành cho giàu", "latent_need": "Cuộc sống sau khi đạt tự do tài chính trông như thế nào"},
    {"zone": "Học sinh THPT dưới áp lực thi đại học", "why_empty": "Parents là audience, không phải kids", "latent_need": "Có ai hiểu không — không phải giải pháp mà là đồng cảm"},
]


# ══════════════════════════════════════════════════════════════════════════════
# CRUD — SIGNALS
# ══════════════════════════════════════════════════════════════════════════════

def list_signals(
    db: Session,
    universe_id: int | None = None,
    source_type: str | None = None,
    status: str | None = None,
    limit: int = 50,
) -> list[dict]:
    q = db.query(IdeaSignal)
    if universe_id is not None:
        q = q.filter(
            (IdeaSignal.universe_id == universe_id) | (IdeaSignal.universe_id.is_(None))
        )
    if source_type:
        q = q.filter(IdeaSignal.source_type == source_type)
    if status:
        q = q.filter(IdeaSignal.status == status)
    return [_signal_to_dict(s) for s in q.order_by(IdeaSignal.created_at.desc()).limit(limit).all()]


def get_signal(db: Session, signal_id: int) -> dict | None:
    s = db.query(IdeaSignal).filter(IdeaSignal.id == signal_id).first()
    return _signal_to_dict(s) if s else None


def add_signal(db: Session, data: dict) -> dict:
    s = IdeaSignal(
        universe_id=data.get("universe_id"),
        source_type=data.get("source_type", "CROSS_INDUSTRY"),
        source_domain=data.get("source_domain"),
        title=data.get("title", ""),
        content=data.get("content", ""),
        tags=data.get("tags", []),
        status=data.get("status", "ABSORBED"),
        relevance_score=data.get("relevance_score", 5),
        origin=data.get("origin", "manual"),
    )
    db.add(s)
    db.commit()
    db.refresh(s)
    return _signal_to_dict(s)


def update_signal(db: Session, signal_id: int, data: dict) -> dict | None:
    s = db.query(IdeaSignal).filter(IdeaSignal.id == signal_id).first()
    if not s:
        return None
    for field in (
        "source_type", "source_domain", "title", "content",
        "tags", "status", "relevance_score", "origin", "universe_id",
    ):
        if field in data:
            setattr(s, field, data[field])
    s.updated_at = datetime.datetime.utcnow()
    db.commit()
    db.refresh(s)
    return _signal_to_dict(s)


def delete_signal(db: Session, signal_id: int) -> bool:
    s = db.query(IdeaSignal).filter(IdeaSignal.id == signal_id).first()
    if not s:
        return False
    db.delete(s)
    db.commit()
    return True


# ══════════════════════════════════════════════════════════════════════════════
# CRUD — PROPOSALS
# ══════════════════════════════════════════════════════════════════════════════

def list_proposals(
    db: Session,
    universe_id: int | None = None,
    verdict: str | None = None,
    limit: int = 50,
) -> list[dict]:
    q = db.query(IdeaProposal)
    if universe_id is not None:
        q = q.filter(
            (IdeaProposal.universe_id == universe_id) | (IdeaProposal.universe_id.is_(None))
        )
    if verdict:
        q = q.filter(IdeaProposal.founder_verdict == verdict)
    return [_proposal_to_dict(p) for p in q.order_by(IdeaProposal.created_at.desc()).limit(limit).all()]


def get_proposal(db: Session, proposal_id: int) -> dict | None:
    p = db.query(IdeaProposal).filter(IdeaProposal.id == proposal_id).first()
    return _proposal_to_dict(p) if p else None


def get_pending_count(db: Session, universe_id: int | None = None) -> int:
    q = db.query(IdeaProposal).filter(IdeaProposal.founder_verdict == "PENDING")
    if universe_id is not None:
        q = q.filter(
            (IdeaProposal.universe_id == universe_id) | (IdeaProposal.universe_id.is_(None))
        )
    return q.count()


def judge_proposal(
    db: Session,
    proposal_id: int,
    verdict: str,
    note: str | None = None,
) -> dict | None:
    """
    Founder verdict: HAY | KHONG_HAY | CHUA_PHAI_LUC
    Updates associated signal status accordingly.
    """
    p = db.query(IdeaProposal).filter(IdeaProposal.id == proposal_id).first()
    if not p:
        return None
    p.founder_verdict = verdict
    p.verdict_note = note
    p.updated_at = datetime.datetime.utcnow()
    # Propagate status to signal
    if p.signal_id:
        s = db.query(IdeaSignal).filter(IdeaSignal.id == p.signal_id).first()
        if s:
            if verdict == "HAY":
                s.status = "TESTING"
            elif verdict == "KHONG_HAY":
                s.status = "DISCARDED"
            elif verdict == "CHUA_PHAI_LUC":
                s.status = "INCUBATING"
            s.updated_at = datetime.datetime.utcnow()
    db.commit()
    db.refresh(p)
    return _proposal_to_dict(p)


def link_proposal_to_universe(
    db: Session,
    proposal_id: int,
    linked_universe_id: int,
) -> dict | None:
    """Mark a proposal as EVOLVED by linking it to the Universe it spawned."""
    p = db.query(IdeaProposal).filter(IdeaProposal.id == proposal_id).first()
    if not p:
        return None
    p.linked_universe_id = linked_universe_id
    p.updated_at = datetime.datetime.utcnow()
    if p.signal_id:
        s = db.query(IdeaSignal).filter(IdeaSignal.id == p.signal_id).first()
        if s:
            s.status = "EVOLVED"
            s.updated_at = datetime.datetime.utcnow()
    db.commit()
    db.refresh(p)
    return _proposal_to_dict(p)


# ══════════════════════════════════════════════════════════════════════════════
# ORCHESTRATOR INJECTION
# ══════════════════════════════════════════════════════════════════════════════

def get_open_block(db: Session, universe_id: int) -> str:
    """
    Returns formatted Open System creative spark block for Orchestrator injection.
    Only shows HAY (Founder-approved) proposals relevant to this universe or global.
    Returns empty string if nothing to show.
    """
    proposals = (
        db.query(IdeaProposal)
        .filter(
            IdeaProposal.founder_verdict == "HAY",
            (IdeaProposal.universe_id == universe_id) | (IdeaProposal.universe_id.is_(None)),
        )
        .order_by(IdeaProposal.ai_confidence.desc())
        .limit(3)
        .all()
    )
    if not proposals:
        return ""

    source_labels = {
        "CROSS_INDUSTRY":  "Va chạm ngành",
        "PARADOX":         "Nghịch lý",
        "COMBINATION":     "Kết hợp không tưởng",
        "PERIPHERAL":      "Vùng ngoại vi",
        "FUTURE_BACKWARD": "Tương lai ngược",
    }

    lines = [
        "╔══════════════════════════════════════════════════════════════════╗",
        "║  HỆ THỐNG MỞ — SPARK SÁNG TẠO (Module 16)                      ║",
        "║  Founder đã phê duyệt. Nguồn: va chạm ngành × xã hội học × ... ║",
        "╚══════════════════════════════════════════════════════════════════╝",
    ]
    for p in proposals:
        label = source_labels.get(p.source_type, p.source_type)
        lines.append(f"\n[{label}] {p.title} (confidence: {p.ai_confidence}/10)")
        lines.append(f"  → {p.potential_angle or p.description[:120]}")
        if p.inspiration_chain:
            lines.append(f"  💡 Va chạm: {p.inspiration_chain[:120]}")
    lines.append(
        "\n→ CÁCH DÙNG: Để spark này va chạm TỰ NHIÊN với kịch bản — KHÔNG áp đặt."
        " Nếu phù hợp: một góc nhìn khác, một kỹ thuật lạ từ ngành khác, một đảo ngược bất ngờ."
        " Đây là tầng khác biệt hóa — thứ không ai khác có."
    )
    return "\n".join(lines)


def get_open_for_tool(db: Session, universe_id: int) -> dict:
    """Dict for tool phase — gives Agent the active creative sparks."""
    hay_proposals = list_proposals(db, universe_id=universe_id, verdict="HAY", limit=5)
    incubating_signals = list_signals(db, universe_id=universe_id, status="INCUBATING", limit=8)
    absorbed_signals = list_signals(db, universe_id=universe_id, status="ABSORBED", limit=5)
    return {
        "universe_id": universe_id,
        "hay_proposals": hay_proposals,
        "incubating_signals": incubating_signals,
        "absorbed_signals": absorbed_signals,
        "available_domains": list(CROSS_INDUSTRY_DOMAINS.keys()),
        "peripheral_zones_sample": [z["zone"] for z in PERIPHERAL_ZONES[:5]],
        "source_types": list(
            {
                "CROSS_INDUSTRY": "Va chạm ngành — lấy công thức ngành khác áp vào content",
                "PARADOX": "Nghịch lý — đảo ngược hoàn toàn thứ đang làm",
                "COMBINATION": "Kết hợp — 2 thứ không liên quan → ý tưởng mới",
                "PERIPHERAL": "Ngoại vi — nhu cầu chưa ai phục vụ",
                "FUTURE_BACKWARD": "Tương lai ngược — nhìn hiện tại từ 2034",
            }.items()
        ),
    }


def list_domains() -> dict:
    return CROSS_INDUSTRY_DOMAINS


def list_peripheral_zones() -> list[dict]:
    return PERIPHERAL_ZONES


# ══════════════════════════════════════════════════════════════════════════════
# AI GENERATION — HELPER: gather cross-module context
# ══════════════════════════════════════════════════════════════════════════════

def _gather_system_context(db: Session, universe_id: int | None) -> str:
    """Pull live context from other modules to feed the creativity AI."""
    lines = []

    # Sociology active issues
    try:
        from services import sociology_service as _soc
        if universe_id:
            soc_data = _soc.get_sociology_for_tool(db, universe_id)
            if soc_data.get("active_issues"):
                active = [i["id"] for i in soc_data["active_issues"] if i.get("is_active")]
                if active:
                    lines.append(f"Xã hội học đang active: {', '.join(active)}")
    except Exception:
        pass

    # Drama pain points
    try:
        from services import drama_service as _dr
        if universe_id:
            from models.drama import DramaConfig
            dm = db.query(DramaConfig).filter(DramaConfig.universe_id == universe_id).first()
            if dm and dm.pain_points:
                pains = [p.get("pain", "") for p in dm.pain_points[:3]]
                if pains:
                    lines.append(f"Nỗi đau khán giả: {'; '.join(pains)}")
    except Exception:
        pass

    # Tech research recent entries
    try:
        from models.tech_research import TechEntry
        recent_tech = (
            db.query(TechEntry)
            .filter(TechEntry.is_active == True)  # noqa: E712
            .order_by(TechEntry.created_at.desc())
            .limit(4)
            .all()
        )
        if recent_tech:
            titles = [t.title for t in recent_tech if t.title]
            if titles:
                lines.append(f"Công nghệ mới nhất: {'; '.join(titles)}")
    except Exception:
        pass

    # Community signals
    try:
        from models.community import CommunitySignal
        q = db.query(CommunitySignal)
        if universe_id:
            q = q.filter(CommunitySignal.universe_id == universe_id)
        recent_sigs = q.order_by(CommunitySignal.created_at.desc()).limit(4).all()
        if recent_sigs:
            contents = [s.content[:60] for s in recent_sigs if getattr(s, "content", None)]
            if contents:
                lines.append(f"Tín hiệu cộng đồng: {'; '.join(contents)}")
    except Exception:
        pass

    # Failure library lessons
    try:
        from services import failure_service as _fail
        _block = _fail.get_failure_block(db=db, universe_id=universe_id or 0, hint="sáng tạo", top_k=2)
        if _block:
            lines.append(f"Bài học thất bại: {_block[:150]}")
    except Exception:
        pass

    return "\n".join(lines) if lines else "Chưa có dữ liệu từ các module khác."


# ══════════════════════════════════════════════════════════════════════════════
# AI GENERATION — Nguồn 1-5
# ══════════════════════════════════════════════════════════════════════════════

def _safe_confidence(value, default: int = 5) -> int:
    """Coerce an AI-returned ai_confidence field to an int in [0,10].
    The LLM occasionally returns a non-numeric value (e.g. null, "high") —
    without this, int(value) raises and the whole generation call 500s
    instead of falling back to a sane default."""
    try:
        return min(10, max(0, int(value)))
    except (TypeError, ValueError):
        return default


async def ai_generate_proposals(
    db: Session,
    universe_id: int | None = None,
    count: int = 3,
) -> list[dict]:
    """
    Bot chủ động: AI reads current signals + system context → generates proposals
    using all 5 techniques. Founder only needs to judge: HAY / KHONG_HAY / CHUA_PHAI_LUC.
    """
    from services.gemini_service import generate_text as _gen

    signals = list_signals(db, universe_id=universe_id, status="ABSORBED", limit=15)
    signals += list_signals(db, universe_id=universe_id, status="INCUBATING", limit=8)

    system_context = _gather_system_context(db, universe_id)

    signals_text = (
        "\n".join(
            f"  - [{s['source_type']}] {s['title']}: {s['content'][:80]}"
            for s in signals[:12]
        )
        if signals
        else "  (Chưa có signals — AI sẽ tạo từ các module hiện tại)"
    )

    domains_text = "\n".join(
        f"  • {k}: {v['label']} — {v['applications'][0]}"
        for k, v in list(CROSS_INDUSTRY_DOMAINS.items())[:6]
    )

    prompt = f"""Mày là hệ thống sáng tạo NOVIVO GENESIS — Module 16 Hệ thống Mở.

DỮ LIỆU HỆ THỐNG HIỆN TẠI:
{system_context}

SIGNALS ĐÃ HẤP THỤ (từ thế giới bên ngoài và cộng đồng):
{signals_text}

NGÀNH THAM KHẢO:
{domains_text}

NHIỆM VỤ: Tạo đúng {count} ý tưởng độc đáo, mỗi cái dùng 1 trong 5 kỹ thuật:
  1. CROSS_INDUSTRY — lấy công thức/nguyên lý từ 1 ngành KHÁC áp vào content NOVIVO GENESIS
  2. PARADOX — đảo ngược 1 thứ đang làm → xem điều thú vị gì xuất hiện
  3. COMBINATION — kết hợp 2 thứ KHÔNG ai nghĩ sẽ đi cùng nhau
  4. PERIPHERAL — vùng content trống, nhu cầu có nhưng chưa ai phục vụ
  5. FUTURE_BACKWARD — tưởng tượng năm 2034 → nhìn lại 2026, cái gì đột nhiên quý hiếm?

NGUYÊN TẮC:
  → Mỗi ý tưởng phải khiến người đọc nghĩ: "Tại sao không ai làm cái này trước đây?"
  → Không đề xuất thứ ai cũng đang làm
  → Kết hợp với dữ liệu thực từ hệ thống (sociology, drama, tech, community) khi có

Xuất ĐÚNG JSON (không markdown, không giải thích):
{{
  "proposals": [
    {{
      "source_type": "CROSS_INDUSTRY|PARADOX|COMBINATION|PERIPHERAL|FUTURE_BACKWARD",
      "title": "Tên ý tưởng — ngắn, gợi cảm hứng, dễ nhớ",
      "description": "Mô tả 2-3 câu — tại sao ý tưởng này hoạt động",
      "combination_elements": ["element_A", "element_B"],
      "inspiration_chain": "A từ ngành/module X gặp B từ NOVIVO GENESIS/thực tế → tạo ra C",
      "potential_angle": "Có thể trở thành Universe/content series/format gì cụ thể",
      "ai_confidence": 1
    }}
  ]
}}"""

    try:
        raw = await _gen(prompt, temperature=0.9)
        match = re.search(r"\{.*\}", raw, re.DOTALL)
        if not match:
            return []
        data = json.loads(match.group(0))
        proposals_data = data.get("proposals", [])
    except Exception as exc:
        logger.warning(f"[OpenSystem] ai_generate_proposals failed: {exc}")
        return []

    saved = []
    for pd in proposals_data[:count]:
        signal = IdeaSignal(
            universe_id=universe_id,
            source_type=pd.get("source_type", "COMBINATION"),
            title=str(pd.get("title", ""))[:200],
            content=str(pd.get("description", "")),
            status="EXPLODED",
            origin="ai_generated",
        )
        db.add(signal)
        db.flush()

        proposal = IdeaProposal(
            universe_id=universe_id,
            signal_id=signal.id,
            source_type=pd.get("source_type", "COMBINATION"),
            title=str(pd.get("title", ""))[:200],
            description=str(pd.get("description", "")),
            combination_elements=pd.get("combination_elements", []),
            inspiration_chain=pd.get("inspiration_chain"),
            potential_angle=pd.get("potential_angle"),
            founder_verdict="PENDING",
            ai_confidence=_safe_confidence(pd.get("ai_confidence", 5)),
        )
        db.add(proposal)
        db.flush()
        saved.append(_proposal_to_dict(proposal))

    db.commit()
    logger.info(f"[OpenSystem] Generated {len(saved)} proposals for universe={universe_id}")
    return saved


async def ai_cross_combine(
    db: Session,
    element_a: str,
    element_b: str,
    universe_id: int | None = None,
) -> dict:
    """
    Nguồn 3: Explicitly combine two unrelated things.
    [element_a] + [element_b] = ?
    """
    from services.gemini_service import generate_text as _gen

    prompt = f"""Mày là hệ thống sáng tạo NOVIVO GENESIS — kỹ thuật KẾT HỢP KHÔNG TƯỞNG (Nguồn 3).

Phần tử A: {element_a}
Phần tử B: {element_b}

Công thức: [{element_a}] + [{element_b}] = ??? (thứ chưa ai nghĩ đến)

NHIỆM VỤ:
1. Tìm điểm giao thoa không ngờ giữa A và B
2. Kết hợp → ý tưởng content/Universe chưa ai nghĩ đến
3. Giải thích tại sao kết hợp này hoạt động — và tại sao chưa ai làm

Xuất JSON:
{{
  "title": "Tên ý tưởng kết hợp",
  "description": "Mô tả 3-4 câu — cách A và B tạo ra thứ mới",
  "intersection": "Điểm giao thoa bất ngờ giữa A và B",
  "inspiration_chain": "A mang đến [X] → B mang đến [Y] → cộng lại tạo ra [Z]",
  "potential_angle": "Có thể trở thành Universe/content gì cụ thể",
  "why_surprising": "Tại sao không ai nghĩ đến kết hợp này trước đây",
  "ai_confidence": 1
}}"""

    try:
        raw = await _gen(prompt, temperature=0.92)
        match = re.search(r"\{.*\}", raw, re.DOTALL)
        if not match:
            return {"error": "no JSON returned"}
        data = json.loads(match.group(0))
    except Exception as exc:
        return {"error": str(exc)}

    signal = IdeaSignal(
        universe_id=universe_id,
        source_type="COMBINATION",
        title=str(data.get("title", f"{element_a} × {element_b}"))[:200],
        content=str(data.get("description", "")),
        status="EXPLODED",
        origin="manual_combine",
    )
    db.add(signal)
    db.flush()

    proposal = IdeaProposal(
        universe_id=universe_id,
        signal_id=signal.id,
        source_type="COMBINATION",
        title=str(data.get("title", f"{element_a} × {element_b}"))[:200],
        description=str(data.get("description", "")),
        combination_elements=[element_a, element_b],
        inspiration_chain=data.get("inspiration_chain"),
        potential_angle=data.get("potential_angle"),
        founder_verdict="PENDING",
        ai_confidence=_safe_confidence(data.get("ai_confidence", 5)),
    )
    db.add(proposal)
    db.commit()
    db.refresh(proposal)
    result = _proposal_to_dict(proposal)
    result["why_surprising"] = data.get("why_surprising")
    result["intersection"] = data.get("intersection")
    return result


async def ai_apply_paradox(
    db: Session,
    element: str,
    universe_id: int | None = None,
) -> dict:
    """
    Nguồn 2: Apply paradox inversion to something currently being done.
    Đảo ngược hoàn toàn → xem điều thú vị gì xuất hiện.
    """
    from services.gemini_service import generate_text as _gen

    prompt = f"""Mày là hệ thống sáng tạo NOVIVO GENESIS — kỹ thuật NGHỊCH LÝ CÓ CHỦ ĐÍCH (Nguồn 2).

Đang làm: {element}

NHIỆM VỤ: Đảo ngược hoàn toàn — theo 3 chiều:
  (1) Đảo ngược FORMAT/CẤU TRÚC — kể ngược, đọc ngược, cấu trúc ngược
  (2) Đảo ngược VAI TRÒ — ai là nhân vật chính, ai là khán giả
  (3) Đảo ngược MỤC TIÊU — nếu mục tiêu là X, thì làm -X dẫn đến đâu?

Xuất JSON:
{{
  "inversions": [
    {{
      "axis": "format|role|goal",
      "original": "đang làm gì",
      "inverted": "nếu đảo ngược thành gì",
      "discovery": "điều thú vị gì xuất hiện từ nghịch lý này"
    }}
  ],
  "best_inversion": "cái nào tiềm năng nhất và tại sao",
  "title": "Tên ý tưởng nghịch lý",
  "potential_angle": "Có thể trở thành gì",
  "ai_confidence": 1
}}"""

    try:
        raw = await _gen(prompt, temperature=0.88)
        match = re.search(r"\{.*\}", raw, re.DOTALL)
        if not match:
            return {"error": "no JSON returned"}
        data = json.loads(match.group(0))
    except Exception as exc:
        return {"error": str(exc)}

    signal = IdeaSignal(
        universe_id=universe_id,
        source_type="PARADOX",
        title=str(data.get("title", f"Nghịch lý: {element}"))[:200],
        content=str(data.get("best_inversion", "")),
        status="EXPLODED",
        origin="manual_paradox",
    )
    db.add(signal)
    db.flush()

    proposal = IdeaProposal(
        universe_id=universe_id,
        signal_id=signal.id,
        source_type="PARADOX",
        title=str(data.get("title", f"Nghịch lý: {element}"))[:200],
        description=str(data.get("best_inversion", "")),
        combination_elements=[element, "inversion"],
        inspiration_chain=json.dumps(data.get("inversions", []), ensure_ascii=False)[:500],
        potential_angle=data.get("potential_angle"),
        founder_verdict="PENDING",
        ai_confidence=_safe_confidence(data.get("ai_confidence", 5)),
    )
    db.add(proposal)
    db.commit()
    db.refresh(proposal)
    result = _proposal_to_dict(proposal)
    result["inversions"] = data.get("inversions", [])
    return result


async def ai_future_backward(
    db: Session,
    topic: str,
    target_year: int = 2034,
    universe_id: int | None = None,
) -> dict:
    """
    Nguồn 5: Future backward — see the present from future perspective.
    Tưởng tượng tương lai → nhìn lại hiện tại → cái bình thường đột nhiên quý hiếm.
    """
    from services.gemini_service import generate_text as _gen

    current_year = 2026

    prompt = f"""Mày là hệ thống sáng tạo NOVIVO GENESIS — kỹ thuật TƯƠNG LAI NGƯỢC (Nguồn 5).

Chủ đề: {topic}
Tương lai: Năm {target_year}
Hiện tại: Năm {current_year}

BƯỚC 1: Mô tả ngắn năm {target_year} — {topic} đã thay đổi thế nào?
BƯỚC 2: Nhìn lại năm {current_year} từ góc nhìn đó — cái gì đột nhiên trở nên quý hiếm/kỳ lạ/đáng ghi lại?
BƯỚC 3: Nội dung nào có thể làm năm {current_year} mà năm {target_year} sẽ cực kỳ có giá trị?
BƯỚC 4: Drama ẩn trong điều bình thường này là gì?

Xuất JSON:
{{
  "future_scenario": "Năm {target_year}: mô tả ngắn",
  "hidden_value_now": "Thứ bình thường năm {current_year} nhưng quý hiếm năm {target_year}",
  "content_opportunity": "Có thể làm content gì năm {current_year}?",
  "drama_found": "Drama/xung đột ẩn trong điều bình thường này",
  "title": "Tên ý tưởng tương lai ngược",
  "potential_angle": "Có thể trở thành Universe/content gì",
  "ai_confidence": 1
}}"""

    try:
        raw = await _gen(prompt, temperature=0.87)
        match = re.search(r"\{.*\}", raw, re.DOTALL)
        if not match:
            return {"error": "no JSON returned"}
        data = json.loads(match.group(0))
    except Exception as exc:
        return {"error": str(exc)}

    signal = IdeaSignal(
        universe_id=universe_id,
        source_type="FUTURE_BACKWARD",
        title=str(data.get("title", f"Tương lai ngược: {topic}"))[:200],
        content=str(data.get("content_opportunity", "")),
        status="EXPLODED",
        origin="manual_future_backward",
    )
    db.add(signal)
    db.flush()

    proposal = IdeaProposal(
        universe_id=universe_id,
        signal_id=signal.id,
        source_type="FUTURE_BACKWARD",
        title=str(data.get("title", f"Tương lai ngược: {topic}"))[:200],
        description=(
            f"[{current_year}→{target_year}] "
            f"{data.get('hidden_value_now', '')} | "
            f"{data.get('drama_found', '')}"
        ),
        combination_elements=[topic, f"year_{target_year}"],
        inspiration_chain=data.get("future_scenario"),
        potential_angle=data.get("potential_angle"),
        founder_verdict="PENDING",
        ai_confidence=_safe_confidence(data.get("ai_confidence", 5)),
    )
    db.add(proposal)
    db.commit()
    db.refresh(proposal)
    result = _proposal_to_dict(proposal)
    result["future_data"] = data
    return result


async def ai_peripheral_scan(
    db: Session,
    domain: str | None = None,
    universe_id: int | None = None,
) -> dict:
    """
    Nguồn 4: Scan peripheral zones for underserved niches.
    Chỗ nào không có content → chỗ đó là cơ hội.
    """
    from services.gemini_service import generate_text as _gen

    zones_text = "\n".join(
        f"  • {z['zone']}: {z['latent_need']}" for z in PERIPHERAL_ZONES
    )
    domain_str = f"Tập trung vào domain: {domain}" if domain else "Quét toàn bộ vùng ngoại vi"

    prompt = f"""Mày là hệ thống sáng tạo NOVIVO GENESIS — kỹ thuật LẮNG NGHE VÙNG NGOẠI VI (Nguồn 4).

{domain_str}

VÙNG NGOẠI VI TIỀM NĂNG:
{zones_text}

NGUYÊN TẮC: Nhu cầu tồn tại TRƯỚC content — không phải ngược lại.
Chỗ nào không có content → chỗ đó là cơ hội vì khán giả đang tự tìm mà không thấy.

NHIỆM VỤ: Tìm 3 vùng ngoại vi CÓ TIỀM NĂNG NHẤT cho NOVIVO GENESIS.

Xuất JSON:
{{
  "opportunities": [
    {{
      "zone": "Tên vùng ngoại vi cụ thể",
      "why_empty": "Tại sao creator khác không làm về đây",
      "latent_need": "Nhu cầu tiềm ẩn là gì — họ đang tìm gì mà không thấy",
      "content_angle": "Content cụ thể có thể làm — format, chủ đề, nhân vật",
      "audience_estimate": "Ước lượng cỡ khán giả Việt Nam",
      "competition": "low|medium|high",
      "ai_confidence": 1
    }}
  ]
}}"""

    try:
        raw = await _gen(prompt, temperature=0.85)
        match = re.search(r"\{.*\}", raw, re.DOTALL)
        if not match:
            return {"error": "no JSON returned"}
        data = json.loads(match.group(0))
    except Exception as exc:
        return {"error": str(exc)}

    saved = []
    for opp in data.get("opportunities", [])[:3]:
        signal = IdeaSignal(
            universe_id=universe_id,
            source_type="PERIPHERAL",
            title=str(opp.get("content_angle", opp.get("zone", "")))[:200],
            content=f"{opp.get('zone', '')}: {opp.get('latent_need', '')}",
            status="EXPLODED",
            origin="ai_peripheral",
        )
        db.add(signal)
        db.flush()

        proposal = IdeaProposal(
            universe_id=universe_id,
            signal_id=signal.id,
            source_type="PERIPHERAL",
            title=str(opp.get("content_angle", opp.get("zone", "")))[:200],
            description=f"[{opp.get('zone', '')}] {opp.get('latent_need', '')} — {opp.get('why_empty', '')}",
            combination_elements=[opp.get("zone", ""), "peripheral_listening"],
            inspiration_chain=f"Vùng trống: {opp.get('why_empty', '')}",
            potential_angle=opp.get("content_angle"),
            founder_verdict="PENDING",
            ai_confidence=_safe_confidence(opp.get("ai_confidence", 5)),
        )
        db.add(proposal)
        db.flush()
        saved.append(_proposal_to_dict(proposal))

    db.commit()
    return {
        "opportunities": data.get("opportunities", []),
        "saved_proposals": saved,
    }


# ══════════════════════════════════════════════════════════════════════════════
# INTERNAL HELPERS
# ══════════════════════════════════════════════════════════════════════════════

def _signal_to_dict(s: IdeaSignal) -> dict:
    return {
        "id":               s.id,
        "universe_id":      s.universe_id,
        "source_type":      s.source_type,
        "source_domain":    s.source_domain,
        "title":            s.title,
        "content":          s.content,
        "tags":             s.tags or [],
        "status":           s.status,
        "relevance_score":  s.relevance_score,
        "origin":           s.origin,
        "created_at":       s.created_at.isoformat() if s.created_at else None,
        "updated_at":       s.updated_at.isoformat() if s.updated_at else None,
    }


def _proposal_to_dict(p: IdeaProposal) -> dict:
    return {
        "id":                   p.id,
        "universe_id":          p.universe_id,
        "signal_id":            p.signal_id,
        "source_type":          p.source_type,
        "title":                p.title,
        "description":          p.description,
        "combination_elements": p.combination_elements or [],
        "inspiration_chain":    p.inspiration_chain,
        "potential_angle":      p.potential_angle,
        "founder_verdict":      p.founder_verdict,
        "verdict_note":         p.verdict_note,
        "ai_confidence":        p.ai_confidence,
        "linked_universe_id":   p.linked_universe_id,
        "created_at":           p.created_at.isoformat() if p.created_at else None,
        "updated_at":           p.updated_at.isoformat() if p.updated_at else None,
    }


# ══════════════════════════════════════════════════════════════════════════════
# AUTO-ABSORB: BƯỚC 1 của Creative Loop — hút dữ liệu từ các module khác vào
# ══════════════════════════════════════════════════════════════════════════════

def auto_absorb_signals(db: Session) -> int:
    """
    BƯỚC 1 — HẤP THỤ (Luôn mở):
    Automatically creates IdeaSignals from other modules' data:
      - Tech Research entries (source: tech_research) → CROSS_INDUSTRY / PERIPHERAL
      - Community signals (source: community)         → PERIPHERAL
      - Real World Events (source: realworld_event)   → COMBINATION
      - Sociology active issues (source: sociology)   → COMBINATION
      - Failure library lessons (source: failure)     → PARADOX

    Each signal is only created once (dedup by title+origin).
    Returns count of new signals created.
    """
    created = 0

    # ── 1. Tech Research entries → CROSS_INDUSTRY signals ──────────────────
    try:
        from models.tech_research import TechEntry
        recent_tech = (
            db.query(TechEntry)
            .filter(TechEntry.is_active == True)  # noqa: E712
            .order_by(TechEntry.created_at.desc())
            .limit(20)
            .all()
        )
        for t in recent_tech:
            title = f"[Tech] {t.title}"
            exists = db.query(IdeaSignal).filter(
                IdeaSignal.title == title,
                IdeaSignal.origin == "tech_research",
            ).first()
            if exists:
                continue
            sig = IdeaSignal(
                source_type="CROSS_INDUSTRY",
                source_domain="ai_technology",
                title=title,
                content=(
                    f"{t.description or ''}\n"
                    f"Tác động: {t.impact_assessment or ''}\n"
                    f"Ứng dụng content: {t.content_opportunity or ''}"
                ).strip(),
                tags=t.tags or [],
                status="ABSORBED",
                relevance_score=min(10, int((t.impact_score or 5))),
                origin="tech_research",
            )
            db.add(sig)
            created += 1
    except Exception as exc:
        logger.debug(f"[OpenSystem] Tech absorb failed: {exc}")

    # ── 2. Community signals → PERIPHERAL signals ───────────────────────────
    try:
        from models.community import CommunitySignal
        recent_comm = (
            db.query(CommunitySignal)
            .order_by(CommunitySignal.created_at.desc())
            .limit(15)
            .all()
        )
        for cs in recent_comm:
            if not getattr(cs, "content", None):
                continue
            title = f"[Community] {str(cs.content)[:80]}"
            exists = db.query(IdeaSignal).filter(
                IdeaSignal.title == title,
                IdeaSignal.origin == "community_signal",
            ).first()
            if exists:
                continue
            sig = IdeaSignal(
                universe_id=cs.universe_id if hasattr(cs, "universe_id") else None,
                source_type="PERIPHERAL",
                source_domain="community_listening",
                title=title,
                content=str(cs.content),
                status="ABSORBED",
                relevance_score=7,
                origin="community_signal",
            )
            db.add(sig)
            created += 1
    except Exception as exc:
        logger.debug(f"[OpenSystem] Community absorb failed: {exc}")

    # ── 3. Real World Events → COMBINATION signals ──────────────────────────
    try:
        from models.realworld_event import RealWorldEvent
        recent_events = (
            db.query(RealWorldEvent)
            .order_by(RealWorldEvent.created_at.desc())
            .limit(10)
            .all()
        )
        for ev in recent_events:
            if not getattr(ev, "title", None):
                continue
            title = f"[Event] {ev.title}"
            exists = db.query(IdeaSignal).filter(
                IdeaSignal.title == title,
                IdeaSignal.origin == "realworld_event",
            ).first()
            if exists:
                continue
            sig = IdeaSignal(
                universe_id=getattr(ev, "universe_id", None),
                source_type="COMBINATION",
                source_domain="real_world",
                title=title,
                content=(
                    f"{getattr(ev, 'description', '') or ''}\n"
                    f"Góc content: {getattr(ev, 'content_angle', '') or ''}"
                ).strip(),
                status="ABSORBED",
                relevance_score=8,
                origin="realworld_event",
            )
            db.add(sig)
            created += 1
    except Exception as exc:
        logger.debug(f"[OpenSystem] RealWorldEvent absorb failed: {exc}")

    # ── 4. Failure lessons → PARADOX signals ────────────────────────────────
    try:
        from models.universe import FailureEntry
        recent_failures = (
            db.query(FailureEntry)
            .order_by(FailureEntry.created_at.desc())
            .limit(8)
            .all()
        )
        for fl in recent_failures:
            if not getattr(fl, "title", None):
                continue
            title = f"[Failure] {fl.title}"
            exists = db.query(IdeaSignal).filter(
                IdeaSignal.title == title,
                IdeaSignal.origin == "failure_library",
            ).first()
            if exists:
                continue
            sig = IdeaSignal(
                universe_id=getattr(fl, "universe_id", None),
                source_type="PARADOX",
                source_domain="failure_insight",
                title=title,
                content=(
                    f"Bài học: {getattr(fl, 'lesson', '') or ''}\n"
                    f"Không bao giờ lại: {getattr(fl, 'never_again', '') or ''}"
                ).strip(),
                status="ABSORBED",
                relevance_score=6,
                origin="failure_library",
            )
            db.add(sig)
            created += 1
    except Exception as exc:
        logger.debug(f"[OpenSystem] Failure absorb failed: {exc}")

    if created > 0:
        db.commit()
        logger.info(f"[OpenSystem] Auto-absorbed {created} new signals from other modules")

    return created


async def daily_open_system_pulse(db: Session) -> dict:
    """
    BƯỚC 1-3 của Creative Loop — runs daily on startup:
      BƯỚC 1: auto_absorb_signals()  — hút từ tech, community, events, failures
      BƯỚC 2: (implicit) signals sit in ABSORBED/INCUBATING state
      BƯỚC 3: ai_generate_proposals() — nổ: va chạm → PENDING proposals

    Founder then judges: HAY / KHONG_HAY / CHUA_PHAI_LUC.
    Returns summary dict.
    """
    summary = {"absorbed": 0, "proposals_generated": 0}

    # BƯỚC 1 — HẤP THỤ
    try:
        absorbed = auto_absorb_signals(db)
        summary["absorbed"] = absorbed
    except Exception as exc:
        logger.warning(f"[OpenSystem] Absorb step failed: {exc}")

    # BƯỚC 3 — NỔ: only generate if we have enough signals (≥3) and few PENDING proposals
    try:
        pending = get_pending_count(db)
        absorbed_count = db.query(IdeaSignal).filter(
            IdeaSignal.status == "ABSORBED"
        ).count()
        if absorbed_count >= 3 and pending < 10:
            # Generate globally (universe_id=None means global/cross-universe)
            proposals = await ai_generate_proposals(db, universe_id=None, count=3)
            summary["proposals_generated"] = len(proposals)
            logger.info(
                f"[OpenSystem] Daily pulse complete — "
                f"absorbed={summary['absorbed']}, proposals={summary['proposals_generated']}"
            )
    except Exception as exc:
        logger.warning(f"[OpenSystem] Proposal generation step failed: {exc}")

    return summary

