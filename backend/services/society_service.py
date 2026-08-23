"""
NOVIVO GENESIS Universe Engine — Society Service (Xã Hội Vạn Vật — Module 4)

This is the 4th prompt layer. The complete 4-layer architecture:

  System Prompt  = QUY TẮC          (rules — all, never filtered)
  User Message:
    [Layer 1]    = DÒNG THỜI GIAN   (arc state — where are we in the story)
    [Layer 2]    = XÃ HỘI VẠN VẬT  (society — who is who, what's the law, who are enemies)  ← HERE
    [Layer 3]    = THƯ VIỆN         (RAG library — top-K lore/style/metrics)
    [Layer 4]    = NHÂN VẬT + HOT MEMORY + YÊU CẦU

Society is a STATE QUERY, not RAG. The entire block is always injected.
It prevents the Orchestrator from ever:
  - Violating the social hierarchy (a thợ never gives orders to a tướng)
  - Breaking the supreme taboo without massive dramatic consequence
  - Ignoring active enemies
  - Forgetting the prophet character exists

Modeled after the Bible's 7-layer society blueprint, adapted for short video universes.
"""

import logging
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy.orm import Session

from models.universe import Universe, UniverseSociety, UniverseCharacter, CharacterRole

logger = logging.getLogger(__name__)


# ──────────────────────────────────────────────
# ENSURE SOCIETY EXISTS
# ──────────────────────────────────────────────

def ensure_society(db: Session, universe: Universe) -> UniverseSociety:
    """Get or auto-create the UniverseSociety for a universe (empty but valid)."""
    soc = db.query(UniverseSociety).filter(UniverseSociety.universe_id == universe.id).first()
    if soc is None:
        soc = UniverseSociety(
            universe_id=universe.id,
            social_hierarchy=[],
            laws_normal=[],
        )
        db.add(soc)
        db.commit()
        db.refresh(soc)
        logger.info(f"[Society] Auto-created empty UniverseSociety for universe {universe.id}")
    return soc


# ──────────────────────────────────────────────
# STATE QUERY — CORE FUNCTION
# ──────────────────────────────────────────────

def get_society_block(db: Session, universe_id: int) -> str:
    """
    Returns the XÃ HỘI VẠN VẬT block for injection into the Orchestrator user message.

    This is NOT RAG — the entire block is always returned regardless of episode topic.
    Explicitly labels all 7 universal tiers so the Orchestrator understands the full
    social operating system regardless of the universe type (insects/humans/objects/nature…).

    The Orchestrator MUST respect this social structure in every episode.
    """
    universe = db.query(Universe).filter(Universe.id == universe_id).first()
    if not universe:
        return ""

    soc = ensure_society(db, universe)

    # Check if society is essentially empty — skip block to avoid noise.
    # Also count characters with society-relevant roles (angel / prophet / supreme / protagonist / antagonist).
    _relevant_roles = {"angel", "prophet", "supreme", "protagonist", "antagonist"}
    char_count = (
        db.query(UniverseCharacter)
        .filter(
            UniverseCharacter.universe_id == universe_id,
            UniverseCharacter.role.in_(_relevant_roles),
        )
        .count()
    )
    has_content = char_count > 0 or any([
        soc.supreme_name,
        soc.social_hierarchy,
        soc.laws_normal,
        soc.laws_supreme_taboo,
        soc.enemy_external,
        soc.enemy_internal,
        soc.enemy_invisible,
        soc.prophet_description,
        soc.angel_tier_notes,
        soc.protagonist_tier_notes,
    ])
    if not has_content:
        return ""

    lines = [
        "╔══════════════════════════════════════════════════════════════╗",
        "║        XÃ HỘI VẠN VẬT — KHUÔN MẪU PHỔ QUÁT 7 TẦNG         ║",
        "║  Cấu trúc xã hội bất biến. BẮT BUỘC tôn trọng trong mọi   ║",
        "║  kịch bản — bất kể vũ trụ là côn trùng, người, hay vật.    ║",
        "╚══════════════════════════════════════════════════════════════╝",
    ]

    # ── TẦNG 1: Thượng Đế ───────────────────────────────────────────────────
    lines.append("")
    if soc.supreme_name:
        lines.append(f"TẦNG 1 — THƯỢNG ĐẾ (Nguồn quyền lực tối cao): {soc.supreme_name}")
        lines.append(f"  {soc.supreme_description or 'Ẩn mình. Không ai tiếp cận trực tiếp. Chỉ cảm nhận qua mệnh lệnh.'}")
    else:
        lines.append("TẦNG 1 — THƯỢNG ĐẾ: (Chưa định nghĩa)")

    # ── TẦNG 2: Thiên Thần ──────────────────────────────────────────────────
    angels = (
        db.query(UniverseCharacter)
        .filter(UniverseCharacter.universe_id == universe_id, UniverseCharacter.role == CharacterRole.angel)
        .all()
    )
    lines.append("")
    lines.append("TẦNG 2 — THIÊN THẦN (Tầng lớp thừa hành — trung thành nhưng có cá tính riêng, là nguồn drama):")
    if soc.angel_tier_notes:
        lines.append(f"  {soc.angel_tier_notes}")
    for a in angels:
        status = f" | {a.last_status}" if a.last_status else ""
        lines.append(f"  • {a.name}: {a.description or ''}{status}")
    if not angels and not soc.angel_tier_notes:
        lines.append("  (Chưa định nghĩa)")

    # ── TẦNG 3: Con Người / Nhân Vật Chính ──────────────────────────────────
    protagonists = (
        db.query(UniverseCharacter)
        .filter(UniverseCharacter.universe_id == universe_id, UniverseCharacter.role == CharacterRole.protagonist)
        .all()
    )
    lines.append("")
    lines.append("TẦNG 3 — CON NGƯỜI (Nhân vật chính — có ý chí tự do, sự lựa chọn của họ tạo ra xung đột):")
    if soc.protagonist_tier_notes:
        lines.append(f"  {soc.protagonist_tier_notes}")
    for p in protagonists:
        alive = "" if p.is_alive else " ⚠️ ĐÃ CHẾT/MẤT TÍCH"
        status = f" | {p.last_status}" if p.last_status else ""
        lines.append(f"  • {p.name}: {p.description or ''}{status}{alive}")
    if not protagonists and not soc.protagonist_tier_notes:
        lines.append("  (Chưa định nghĩa)")

    # ── TẦNG 4: Giai Cấp ────────────────────────────────────────────────────
    lines.append("")
    lines.append("TẦNG 4 — GIAI CẤP (Phân tầng xã hội — nguồn xung đột vô tận):")
    if soc.social_hierarchy:
        for tier in soc.social_hierarchy:
            if isinstance(tier, dict):
                t_name  = tier.get("name", "?")
                t_desc  = tier.get("description", "")
                t_count = tier.get("count", "")
                count_str = f" (~{t_count})" if t_count else ""
                desc_str  = f" — {t_desc}" if t_desc else ""
                lines.append(f"  [{tier.get('tier', '?')}] {t_name}{count_str}{desc_str}")
            else:
                lines.append(f"  • {tier}")
        lines.append("  ⚠️ Cấp dưới KHÔNG ra lệnh cấp trên. Vi phạm hierarchy = xung đột lớn.")
    else:
        lines.append("  (Chưa định nghĩa)")

    # ── TẦNG 5: Luật Lệ ─────────────────────────────────────────────────────
    lines.append("")
    lines.append("TẦNG 5 — LUẬT LỆ (Điều được làm và điều tuyệt đối bị cấm):")
    if soc.laws_normal:
        lines.append("  Luật thông thường:")
        for law in soc.laws_normal:
            lines.append(f"    • {law}")
    if soc.laws_supreme_taboo:
        lines += [
            "",
            f"  🔴 ĐIỀU CẤM KỴ TỐI THƯỢNG: {soc.laws_supreme_taboo}",
            "  → Vi phạm điều này = sự kiện kịch tính LỚN NHẤT trong tập đó.",
            "  → KHÔNG được để vi phạm xảy ra ngẫu nhiên hoặc không có hậu quả nghiêm trọng.",
        ]
    if not soc.laws_normal and not soc.laws_supreme_taboo:
        lines.append("  (Chưa định nghĩa)")

    # ── TẦNG 6: Kẻ Thù ──────────────────────────────────────────────────────
    lines.append("")
    lines.append("TẦNG 6 — KẺ THÙ (Luôn hiện diện ngầm — ít nhất 1 phải tác động đến mỗi tập):")
    if soc.enemy_external:
        lines.append(f"  🗡️ BÊN NGOÀI: {soc.enemy_external}")
    if soc.enemy_internal:
        lines.append(f"  🗡️ BÊN TRONG (kẻ phản bội nội bộ): {soc.enemy_internal}")
    if soc.enemy_invisible:
        lines.append(f"  🗡️ VÔ HÌNH (tự nhiên / bệnh dịch / lực lượng ẩn): {soc.enemy_invisible}")
    if not any([soc.enemy_external, soc.enemy_internal, soc.enemy_invisible]):
        lines.append("  (Chưa định nghĩa)")

    # ── TẦNG 7: Tiên Tri ────────────────────────────────────────────────────
    prophets = (
        db.query(UniverseCharacter)
        .filter(UniverseCharacter.universe_id == universe_id, UniverseCharacter.role == CharacterRole.prophet)
        .all()
    )
    lines.append("")
    lines.append("TẦNG 7 — TIÊN TRI (Biết trước tương lai — nhưng không ai tin, đây là tension dài hạn):")
    if soc.prophet_description:
        lines.append(f"  {soc.prophet_description}")
    for p in prophets:
        alive = "" if p.is_alive else " ⚠️ ĐÃ CHẾT/MẤT TÍCH"
        status = f" | {p.last_status}" if p.last_status else ""
        lines.append(f"  • {p.name}: {p.description or ''}{status}{alive}")
        lines.append("    → Nhân vật này BIẾT điều sắp xảy ra. Có thể cảnh báo — nhưng không ai nghe.")
    if not prophets and not soc.prophet_description:
        lines.append("  (Chưa định nghĩa)")

    lines += ["", "══════════════════════════════════════════════════════════════════"]
    return "\n".join(lines)


# ──────────────────────────────────────────────
# MUTATIONS
# ──────────────────────────────────────────────

def upsert_society(
    db: Session,
    universe_id: int,
    *,
    supreme_name: Optional[str] = None,
    supreme_description: Optional[str] = None,
    angel_tier_notes: Optional[str] = None,
    protagonist_tier_notes: Optional[str] = None,
    social_hierarchy: Optional[list] = None,
    laws_normal: Optional[list] = None,
    laws_supreme_taboo: Optional[str] = None,
    enemy_external: Optional[str] = None,
    enemy_internal: Optional[str] = None,
    enemy_invisible: Optional[str] = None,
    prophet_description: Optional[str] = None,
    commit: bool = True,
) -> UniverseSociety:
    """
    Create or update the society for a universe. Only provided fields are updated.

    commit=False lets a caller (e.g. apply_template) batch this write together
    with other writes in a single outer transaction for real atomicity — the
    caller is then responsible for calling db.commit() (or db.rollback()).
    """
    universe = db.query(Universe).filter(Universe.id == universe_id).first()
    if not universe:
        raise ValueError(f"Universe {universe_id} not found")

    soc = ensure_society(db, universe)

    if supreme_name is not None:
        soc.supreme_name = supreme_name
    if supreme_description is not None:
        soc.supreme_description = supreme_description
    if angel_tier_notes is not None:
        soc.angel_tier_notes = angel_tier_notes
    if protagonist_tier_notes is not None:
        soc.protagonist_tier_notes = protagonist_tier_notes
    if social_hierarchy is not None:
        soc.social_hierarchy = social_hierarchy
    if laws_normal is not None:
        soc.laws_normal = laws_normal
    if laws_supreme_taboo is not None:
        soc.laws_supreme_taboo = laws_supreme_taboo
    if enemy_external is not None:
        soc.enemy_external = enemy_external
    if enemy_internal is not None:
        soc.enemy_internal = enemy_internal
    if enemy_invisible is not None:
        soc.enemy_invisible = enemy_invisible
    if prophet_description is not None:
        soc.prophet_description = prophet_description

    soc.updated_at = datetime.now(timezone.utc)
    if commit:
        db.commit()
        db.refresh(soc)
    return soc


# ──────────────────────────────────────────────
# CHARACTER CRUD
# ──────────────────────────────────────────────

def list_characters(db: Session, universe_id: int):
    """List all characters (all roles) for a universe, ordered by role then name."""
    from models.universe import UniverseCharacter
    return (
        db.query(UniverseCharacter)
        .filter(UniverseCharacter.universe_id == universe_id)
        .order_by(UniverseCharacter.role, UniverseCharacter.name)
        .all()
    )


def upsert_character(
    db: Session,
    universe_id: int,
    *,
    character_id: Optional[int] = None,
    name: str,
    role: str,
    description: Optional[str] = None,
    first_ep: Optional[int] = None,
    last_status: Optional[str] = None,
    is_alive: bool = True,
    metadata: Optional[dict] = None,
    commit: bool = True,
) -> "UniverseCharacter":
    """
    Create a new character or update an existing one (by id).

    commit=False lets a caller (e.g. apply_template) batch this write together
    with other writes in a single outer transaction for real atomicity — the
    caller is then responsible for calling db.commit() (or db.rollback()).
    """
    from models.universe import UniverseCharacter, CharacterRole
    # Validate role
    try:
        char_role = CharacterRole(role)
    except ValueError:
        valid = [r.value for r in CharacterRole]
        raise ValueError(f"Invalid role '{role}'. Valid: {valid}")

    if character_id:
        char = db.query(UniverseCharacter).filter(
            UniverseCharacter.id == character_id,
            UniverseCharacter.universe_id == universe_id,
        ).first()
        if not char:
            raise ValueError(f"Character {character_id} not found in universe {universe_id}")
    else:
        char = UniverseCharacter(universe_id=universe_id)
        db.add(char)

    char.name = name
    char.role = char_role
    if description is not None:
        char.description = description
    if first_ep is not None:
        char.first_ep = first_ep
    if last_status is not None:
        char.last_status = last_status
    char.is_alive = is_alive
    if metadata is not None:
        char.metadata_ = metadata

    if commit:
        db.commit()
        db.refresh(char)
    return char


def delete_character(db: Session, character_id: int, universe_id: int) -> bool:
    """Delete a character. Returns True if deleted, False if not found."""
    from models.universe import UniverseCharacter
    char = db.query(UniverseCharacter).filter(
        UniverseCharacter.id == character_id,
        UniverseCharacter.universe_id == universe_id,
    ).first()
    if not char:
        return False
    db.delete(char)
    db.commit()
    return True
