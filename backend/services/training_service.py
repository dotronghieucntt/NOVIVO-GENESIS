"""
NOVIVO GENESIS Training Chatbot Service
3-phase flow:
  Pha 1 — Multi-turn conversation: bot collects info via probing questions
  Pha 2 — Structured extraction: parse chat → JSON (rules, lore, styles)
  Pha 3 — User confirms → write to DB
"""
import json
import re
import logging
from datetime import datetime, timezone
from typing import Optional
from sqlalchemy.orm import Session

from services.gemini_service import generate_text
from models.training import (
    TrainingSession, TrainingMessage, TrainingSessionStatus,
    StyleEntry, StyleCategory,
)
from models.universe import ViralRule, Universe, RuleCategory

logger = logging.getLogger(__name__)

# ──────────────────────────────────────────────
# SYSTEM PROMPTS
# ──────────────────────────────────────────────

_COLLECTOR_SYSTEM = """Mày là NOVIVO GENESIS Training Bot — trợ lý huấn luyện AI chuyên khai thác ý tưởng sáng tạo.

NHIỆM VỤ:
- Hỏi chuyện tự nhiên như một creative director đang brainstorm với chủ dự án
- Khai thác đủ thông tin để tạo ra: Bộ Luật Máu (viral rules), thông tin vũ trụ (lore), và Style Bank
- Đặt câu hỏi CỤ THỂ, ví dụ: "Hook 3 giây của vũ trụ này mày muốn là âm thanh hay hình ảnh?", "Nhân vật chính có điểm yếu chết người nào không?", "Màu chủ đạo mày muốn là gì?"
- KHÔNG hỏi nhiều câu 1 lúc — hỏi từng câu một, tự nhiên

TÍN HIỆU ĐỦ THÔNG TIN:
Sau khi thu thập được ít nhất 3 trong số các mục sau, kết thúc bằng chuỗi chính xác <<READY_TO_EXTRACT>>:
  1. Mô tả tổng thể vũ trụ/concept
  2. Ít nhất 1 viral rule (hook, retention, hoặc pacing)
  3. Nhân vật hoặc lore cốt lõi
  4. Style (visual hoặc audio)
  5. Mục tiêu nền tảng (YouTube Shorts / TikTok / Reels)

TONE: Thân mật, thẳng thắn, sáng tạo. Dùng tiếng Việt."""

_EXTRACTOR_SYSTEM = """Mày là JSON extractor chính xác. Đọc cuộc hội thoại training và trích xuất thành JSON.

SCHEMA BẮT BUỘC (trả về JSON thuần, không markdown):
{
  "universe": {
    "name": "...",
    "premise": "...",
    "genre": "...",
    "target_platform": "youtube_shorts|tiktok|facebook_reels|all",
    "lore_bible": "...",
    "conflict_level": 5
  },
  "viral_rules": [
    {
      "category": "hook|retention|pacing|visual|audio|structure|engagement",
      "title": "...",
      "description": "...",
      "is_mandatory": true
    }
  ],
  "styles": [
    {
      "category": "visual|audio|narrative|transition|branding",
      "key": "...",
      "value": "...",
      "is_global": false
    }
  ],
  "characters": [
    {
      "name": "...",
      "role": "protagonist|antagonist|mentor|comic_relief|love_interest|narrator|ensemble",
      "backstory": "...",
      "personality_traits": ["...", "..."],
      "catchphrase": "..."
    }
  ],
  "extraction_notes": "Ghi chú ngắn về những gì còn thiếu hoặc chưa rõ"
}

Nếu một field không có trong hội thoại, để null. KHÔNG bịa thêm. Trả về JSON thuần."""

_SUMMARY_TEMPLATE = """\
📋 **Tóm tắt trích xuất** — {session_id}

🌌 **Vũ trụ:** {universe_name}
   Thể loại: {genre} | Nền tảng: {platform}
   Lore: {lore_preview}

⚔️ **Bộ Luật Máu ({rule_count} luật):**
{rules_list}

🎨 **Style Bank ({style_count} entries):**
{styles_list}

👥 **Nhân vật ({char_count}):** {chars_list}

{notes}

---
Bấm **Lưu** để ghi vào DB, hoặc **Bỏ qua** để huỷ."""


# ──────────────────────────────────────────────
# HELPERS
# ──────────────────────────────────────────────

def _extract_json(text: str) -> dict:
    """Strip markdown fences and extract the first JSON object."""
    text = re.sub(r"```(?:json)?", "", text).strip()
    match = re.search(r"\{.*\}", text, re.DOTALL)
    if match:
        return json.loads(match.group())
    return json.loads(text)


def _build_history_prompt(messages: list[TrainingMessage]) -> str:
    """Convert message list to a conversation string for the extractor."""
    lines = []
    for m in messages:
        prefix = "USER" if m.role == "user" else "BOT"
        lines.append(f"{prefix}: {m.content}")
    return "\n".join(lines)


def _format_summary(extracted: dict, session_id: int) -> str:
    u = extracted.get("universe") or {}
    rules = extracted.get("viral_rules") or []
    styles = extracted.get("styles") or []
    chars = extracted.get("characters") or []

    rules_list = "\n".join(
        f"   • [{r.get('category','?')}] {r.get('title','?')}: {r.get('description','')[:60]}..."
        for r in rules
    ) or "   (Chưa có)"

    styles_list = "\n".join(
        f"   • {s.get('key','?')}: {s.get('value','')[:60]}"
        for s in styles
    ) or "   (Chưa có)"

    chars_list = ", ".join(c.get("name", "?") for c in chars) or "(Chưa có)"

    notes_raw = extracted.get("extraction_notes") or ""
    notes = f"⚠️ **Ghi chú:** {notes_raw}" if notes_raw and notes_raw != "null" else ""

    return _SUMMARY_TEMPLATE.format(
        session_id=session_id,
        universe_name=u.get("name") or "(Chưa đặt tên)",
        genre=u.get("genre") or "?",
        platform=u.get("target_platform") or "?",
        lore_preview=(u.get("lore_bible") or "")[:80],
        rule_count=len(rules),
        rules_list=rules_list,
        style_count=len(styles),
        styles_list=styles_list,
        char_count=len(chars),
        chars_list=chars_list,
        notes=notes,
    )


# ──────────────────────────────────────────────
# CORE FUNCTIONS
# ──────────────────────────────────────────────

async def chat_turn(
    db: Session,
    session_id: int,
    user_text: str,
    image_path: Optional[str] = None,
) -> dict:
    """
    Process one user turn. Returns:
      { role, content, phase, extracted_json?, extraction_summary? }
    phase = "collecting" | "extracted"
    """
    session = db.query(TrainingSession).filter(TrainingSession.id == session_id).first()
    if not session:
        raise ValueError(f"Session {session_id} not found")
    if session.status not in (TrainingSessionStatus.collecting,):
        raise ValueError(f"Session {session_id} is not in collecting phase (status={session.status})")

    # Save user message
    user_msg = TrainingMessage(
        session_id=session_id,
        role="user",
        content=user_text,
        image_path=image_path,
    )
    db.add(user_msg)
    db.commit()

    # Auto-title from first user message
    if not session.title and user_text:
        session.title = user_text[:80]
        db.commit()

    # Build full conversation prompt for collector
    history = db.query(TrainingMessage).filter(
        TrainingMessage.session_id == session_id
    ).order_by(TrainingMessage.id).all()

    conversation_text = _build_history_prompt(history)
    prompt = f"""Lịch sử hội thoại cho đến hiện tại:\n{conversation_text}\n\nHãy tiếp tục với câu trả lời tiếp theo của BOT:"""

    bot_reply = await generate_text(prompt, temperature=0.85, system_instruction=_COLLECTOR_SYSTEM)

    # Detect if bot signals ready to extract
    ready = "<<READY_TO_EXTRACT>>" in bot_reply
    clean_reply = bot_reply.replace("<<READY_TO_EXTRACT>>", "").strip()

    # Save bot message
    bot_msg = TrainingMessage(
        session_id=session_id,
        role="assistant",
        content=clean_reply,
        is_extraction_trigger=ready,
    )
    db.add(bot_msg)
    db.commit()

    if ready:
        # Pha 2: run extraction
        extracted, summary = await _run_extraction(db, session, history + [user_msg, bot_msg])
        return {
            "role": "assistant",
            "content": clean_reply,
            "phase": "extracted",
            "extracted_json": extracted,
            "extraction_summary": summary,
        }

    return {
        "role": "assistant",
        "content": clean_reply,
        "phase": "collecting",
    }


async def _run_extraction(db: Session, session: TrainingSession, messages: list) -> tuple[dict, str]:
    """Run Pha 2 extraction. Returns (extracted_dict, human_summary)."""
    history_text = _build_history_prompt(messages)
    prompt = f"Hội thoại training cần trích xuất:\n\n{history_text}\n\nTrích xuất JSON:"

    raw = await generate_text(prompt, temperature=0.2, system_instruction=_EXTRACTOR_SYSTEM)

    try:
        extracted = _extract_json(raw)
    except Exception:
        logger.warning("Extraction JSON parse failed, using empty structure")
        extracted = {"universe": None, "viral_rules": [], "styles": [], "characters": [], "extraction_notes": "Parse lỗi — cần nhập lại."}

    summary = _format_summary(extracted, session.id)

    session.status = TrainingSessionStatus.extracted
    session.extracted_json = extracted
    session.extraction_summary = summary
    session.extracted_at = datetime.now(timezone.utc)
    db.commit()

    return extracted, summary


async def confirm_session(
    db: Session,
    session_id: int,
    universe_id: Optional[int] = None,
) -> dict:
    """
    Pha 3 — Write extracted JSON to DB.
    Creates/updates Universe, ViralRules, StyleEntries, Characters.
    Returns counts of records created.
    """
    session = db.query(TrainingSession).filter(TrainingSession.id == session_id).first()
    if not session:
        raise ValueError(f"Session {session_id} not found")
    if session.status != TrainingSessionStatus.extracted:
        raise ValueError(f"Session {session_id} is not in extracted phase")

    extracted = session.extracted_json or {}
    created = {"rules": 0, "styles": 0, "characters": 0, "universe": None}

    # Resolve or create Universe
    target_universe_id = universe_id or session.universe_id
    u_data = extracted.get("universe") or {}

    # Map target_platform: 'all' is not a valid enum — fall back to None
    _VALID_PLATFORMS = {"youtube_shorts", "tiktok", "facebook_reels", "instagram"}
    _raw_platform = u_data.get("target_platform") or "youtube_shorts"
    _platform_val = _raw_platform if _raw_platform in _VALID_PLATFORMS else "youtube_shorts"

    if not target_universe_id and u_data.get("name"):
        # Create new universe from extracted data
        slug = re.sub(r"[^a-z0-9]+", "-", (u_data.get("name") or "universe").lower()).strip("-")
        new_universe = Universe(
            name=u_data["name"],
            slug=slug,
            description=u_data.get("premise"),          # 'premise' maps to Universe.description
            genre=u_data.get("genre"),
            target_platform=_platform_val,
            lore_summary=u_data.get("lore_bible"),       # 'lore_bible' maps to Universe.lore_summary
            conflict_level=int(u_data.get("conflict_level") or 5),
        )
        db.add(new_universe)
        db.flush()
        target_universe_id = new_universe.id
        created["universe"] = new_universe.id
    elif target_universe_id and u_data:
        # Update existing universe lore
        existing = db.query(Universe).filter(Universe.id == target_universe_id).first()
        if existing:
            if u_data.get("lore_bible"):
                existing.lore_summary = u_data["lore_bible"]    # correct field
            if u_data.get("conflict_level"):
                existing.conflict_level = int(u_data["conflict_level"])

    # Create ViralRules
    for r in (extracted.get("viral_rules") or []):
        category_val = r.get("category", "structure")
        try:
            cat = RuleCategory(category_val)
        except ValueError:
            cat = RuleCategory.structure
        rule = ViralRule(
            category=cat,
            title=r.get("title", "Luật mới"),
            description=r.get("description", ""),
            priority=10 if r.get("is_mandatory") else 5,   # is_mandatory → higher priority
            is_active=True,
        )
        db.add(rule)
        created["rules"] += 1

    # Create StyleEntries
    for s in (extracted.get("styles") or []):
        cat_val = s.get("category", "visual")
        try:
            cat = StyleCategory(cat_val)
        except ValueError:
            cat = StyleCategory.visual
        entry = StyleEntry(
            universe_id=target_universe_id if not s.get("is_global") else None,
            source_session_id=session_id,
            category=cat,
            key=s.get("key", "style_key"),
            value=s.get("value", ""),
            is_global=bool(s.get("is_global", False)),
        )
        db.add(entry)
        created["styles"] += 1

    # Create Characters
    if target_universe_id:
        from models.universe import UniverseCharacter, CharacterRole
        for c in (extracted.get("characters") or []):
            role_val = c.get("role", "ensemble")
            try:
                role = CharacterRole(role_val)
            except ValueError:
                role = CharacterRole.ensemble
            char = UniverseCharacter(
                universe_id=target_universe_id,
                name=c.get("name", "Nhân vật"),
                role=role,
                backstory=c.get("backstory"),
                personality_traits=c.get("personality_traits") or [],
                catchphrase=c.get("catchphrase"),
            )
            db.add(char)
            created["characters"] += 1

    # Finalize session
    session.status = TrainingSessionStatus.confirmed
    session.universe_id = target_universe_id
    session.confirmed_at = datetime.now(timezone.utc)
    db.commit()

    # ── Auto-index into Universe Memory (RAG) ────────────────────────────────
    try:
        from services import universe_memory_service as memory
        from models.universe import Universe
        uni = db.query(Universe).filter(Universe.id == target_universe_id).first() if target_universe_id else None
        slug = uni.slug if uni else "global"
        # Re-index viral rules (some may have been created above)
        memory.index_all_viral_rules(db)
        # Index this session's extracted training data
        memory.index_training_extraction(session, slug)
        # Index new style entries
        from models.training import StyleEntry
        for se in db.query(StyleEntry).filter(StyleEntry.source_session_id == session_id).all():
            memory.index_style_entry(se, slug)
    except Exception as mem_err:
        logger.warning("[Training] Memory auto-index failed (non-fatal): %s", mem_err)

    return created


def discard_session(db: Session, session_id: int) -> None:
    """Mark session as discarded — no data written."""
    session = db.query(TrainingSession).filter(TrainingSession.id == session_id).first()
    if session:
        session.status = TrainingSessionStatus.discarded
        db.commit()


def get_style_bank(db: Session, universe_id: Optional[int] = None) -> list:
    """Fetch style entries for a universe + all global entries."""
    q = db.query(StyleEntry)
    if universe_id:
        q = q.filter(
            (StyleEntry.universe_id == universe_id) | (StyleEntry.is_global == True)
        )
    else:
        q = q.filter(StyleEntry.is_global == True)
    return q.order_by(StyleEntry.category, StyleEntry.key).all()
