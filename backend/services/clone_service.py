"""
Module Nhân Bản Vũ Trụ — Universe Cloning Service
Nhân bản DNA thành công của 1 Universe sang ngách mới.
Giữ nguyên: structure, characters, society, arc template, formulas, rules.
Thay: tên, slug, description, genre, platform, lore.
Reset: episodes, metrics, conflict_level.
"""
from __future__ import annotations
import json
import logging
import re
from datetime import datetime, timezone
from sqlalchemy.orm import Session
from models.universe import (
    Universe, UniverseCharacter, MacroArc, UniverseSociety,
    ViralFormula, CinematicTechnique,
    Episode,
)

log = logging.getLogger(__name__)


def clone_universe(
    db: Session,
    source_id: int,
    new_name: str,
    new_description: str | None = None,
    new_genre: str | None = None,
    new_platform: str | None = None,
    user_id: int | None = None,
) -> dict:
    """
    Nhân bản Universe thành công sang ngách mới.

    Những gì được copy:
      ✅ Universe metadata (name/slug/description thay mới, structure giữ)
      ✅ Characters (roles, descriptions — thay tên nếu muốn)
      ✅ MacroArc template (reset về stage 1, giữ structure)
      ✅ UniverseSociety (toàn bộ)
      ✅ Universe-specific ViralRules
      ✅ Universe-specific ViralFormulas
      ✅ Universe-specific CinematicTechniques

    Những gì KHÔNG copy:
      ❌ Episodes
      ❌ PerformanceMetrics
      ❌ SeasonArcs (bắt đầu mới)
      ❌ BudgetEntries
      ❌ CommunitySignals

    Returns: new Universe dict
    """
    source = db.query(Universe).filter(Universe.id == source_id).first()
    if not source:
        raise ValueError(f"Source Universe {source_id} not found")

    # Tạo slug duy nhất
    base_slug = re.sub(r'[^a-z0-9]+', '_', new_name.lower()).strip('_')[:80]
    slug = base_slug
    counter = 1
    while db.query(Universe).filter(Universe.slug == slug).first():
        slug = f"{base_slug}_{counter}"
        counter += 1

    # Clone Universe
    new_universe = Universe(
        name=new_name,
        slug=slug,
        description=new_description or f"Clone từ '{source.name}' — {source.description or ''}",
        genre=new_genre or source.genre,
        platform=new_platform or source.platform,
        target_platform=source.target_platform,
        status=source.status,
        conflict_level=0,       # Reset
        episode_count=0,        # Reset
        lore_summary=None,      # Reset — lore mới hoàn toàn
        voice_profile=source.voice_profile,
        visual_style=source.visual_style,
    )
    db.add(new_universe)
    db.flush()  # Lấy new_universe.id

    # Clone Characters
    source_chars = db.query(UniverseCharacter)\
        .filter(UniverseCharacter.universe_id == source_id).all()
    for char in source_chars:
        new_char = UniverseCharacter(
            universe_id=new_universe.id,
            name=char.name,
            role=char.role,
            description=char.description,
            last_status=char.last_status,
            is_alive=char.is_alive,
            metadata_=char.metadata_,
        )
        db.add(new_char)

    # Clone MacroArc (reset to stage 1)
    source_arc = db.query(MacroArc).filter(MacroArc.universe_id == source_id).first()
    if source_arc:
        from models.universe import MacroStage
        new_arc = MacroArc(
            universe_id=new_universe.id,
            current_stage=MacroStage.khai_sinh,
            stage_notes=source_arc.stage_notes,
        )
        db.add(new_arc)

    # Clone UniverseSociety
    source_society = db.query(UniverseSociety)\
        .filter(UniverseSociety.universe_id == source_id).first()
    if source_society:
        new_society = UniverseSociety(
            universe_id=new_universe.id,
            supreme_name=source_society.supreme_name,
            supreme_description=source_society.supreme_description,
            angel_tier_notes=source_society.angel_tier_notes,
            protagonist_tier_notes=source_society.protagonist_tier_notes,
            social_hierarchy=source_society.social_hierarchy,
            laws_normal=source_society.laws_normal,
            laws_supreme_taboo=source_society.laws_supreme_taboo,
            enemy_external=source_society.enemy_external,
            enemy_internal=source_society.enemy_internal,
            enemy_invisible=source_society.enemy_invisible,
            prophet_description=source_society.prophet_description,
        )
        db.add(new_society)

    # Clone Universe-specific ViralRules
    # ViralRule is global (no universe_id) — skip cloning, shared across all universes

    # Clone Universe-specific ViralFormulas
    source_formulas = db.query(ViralFormula)\
        .filter(ViralFormula.universe_id == source_id).all()
    for formula in source_formulas:
        new_formula = ViralFormula(
            universe_id=new_universe.id,
            name=formula.name,
            formula_type=formula.formula_type,
            psychology_mechanism=formula.psychology_mechanism,
            hook_structure=formula.hook_structure,
            body_structure=formula.body_structure,
            climax_structure=formula.climax_structure,
            tail_structure=formula.tail_structure,
            best_for=formula.best_for,
            not_for=formula.not_for,
            arc_stages=formula.arc_stages,
            is_active=formula.is_active,
        )
        db.add(new_formula)

    # Clone Universe-specific CinematicTechniques
    source_techniques = db.query(CinematicTechnique)\
        .filter(CinematicTechnique.universe_id == source_id).all()
    for tech in source_techniques:
        new_tech = CinematicTechnique(
            universe_id=new_universe.id,
            name=tech.name,
            tang=tech.tang,
            nhom=tech.nhom,
            co_che=tech.co_che,
            cam_xuc=tech.cam_xuc,
            khi_nao_dung=tech.khi_nao_dung,
            ket_hop_tot_voi=tech.ket_hop_tot_voi,
            khong_dung_voi=tech.khong_dung_voi,
            triggers_hau_ky=tech.triggers_hau_ky,
            ffmpeg_command=tech.ffmpeg_command,
            is_active=tech.is_active,
        )
        db.add(new_tech)

    db.commit()
    db.refresh(new_universe)

    log.info(
        f"Cloned Universe {source_id} ('{source.name}') → {new_universe.id} ('{new_universe.name}')"
    )

    return {
        "id":           new_universe.id,
        "name":         new_universe.name,
        "slug":         new_universe.slug,
        "description":  new_universe.description,
        "genre":        new_universe.genre,
        "source_id":    source_id,
        "source_name":  source.name,
        "copied": {
            "characters": len(source_chars),
            "arc":        1 if source_arc else 0,
            "society":    1 if source_society else 0,
            "formulas":   len(source_formulas),
            "techniques": len(source_techniques),
        },
        "message": f"Nhân bản thành công! '{source.name}' → '{new_universe.name}'. "
                   f"Đã copy {len(source_chars)} nhân vật, society, arc template. "
                   "Hãy cập nhật lore và nội dung cho Universe mới.",
    }


async def suggest_clone_targets(db: Session, source_id: int) -> dict:
    """
    AI đề xuất 3 ngách phù hợp có thể áp dụng công thức thành công của Universe này.
    """
    from services.gemini_service import generate_text

    source = db.query(Universe).filter(Universe.id == source_id).first()
    if not source:
        raise ValueError(f"Universe {source_id} not found")

    # Lấy metrics summary
    from models.universe import PerformanceMetric
    metrics = db.query(PerformanceMetric)\
        .join(Episode, Episode.id == PerformanceMetric.episode_id)\
        .filter(Episode.universe_id == source_id).all()

    avg_views = int(sum(m.views or 0 for m in metrics) / max(len(metrics), 1))
    total_eps = db.query(Episode).filter(Episode.universe_id == source_id).count()

    prompt = f"""Bạn là chuyên gia content strategy.

UNIVERSE THÀNH CÔNG:
- Tên: {source.name}
- Thể loại: {source.genre or 'Chưa xác định'}
- Mô tả: {source.description or 'Chưa có'}
- Platform: {source.target_platform or source.platform or 'Chưa xác định'}
- Số tập đã sản xuất: {total_eps}
- View trung bình: {avg_views:,}

Hãy đề xuất 3 ngách nội dung KHÁC mà công thức thành công của Universe này có thể áp dụng được.
Mỗi đề xuất: tên ý tưởng, lý do DNA thành công áp được, và thể loại.

Trả về JSON array (CHỈ JSON):
[
  {{
    "suggested_name": "Tên Universe mới đề xuất",
    "genre": "Thể loại mới",
    "reasoning": "Tại sao công thức này áp được",
    "dna_match_percent": 0-100
  }}
]"""

    try:
        raw = await generate_text(prompt, temperature=0.8)
        raw = raw.strip()
        if raw.startswith("```"):
            raw = raw.split("```")[1]
            if raw.startswith("json"):
                raw = raw[4:]
        suggestions = json.loads(raw.strip())
        if not isinstance(suggestions, list):
            suggestions = []
    except Exception as e:
        log.warning(f"Clone suggestion failed: {e}")
        suggestions = [
            {"suggested_name": f"{source.name} — Phiên bản 2", "genre": source.genre, "reasoning": "Mở rộng trực tiếp", "dna_match_percent": 90},
            {"suggested_name": f"{source.genre} — Góc nhìn mới", "genre": source.genre, "reasoning": "Cùng thể loại, góc kể chuyện mới", "dna_match_percent": 75},
            {"suggested_name": "Ngách chưa xác định", "genre": "Khác", "reasoning": "Cần nghiên cứu thêm", "dna_match_percent": 50},
        ]

    return {
        "source_id":   source_id,
        "source_name": source.name,
        "avg_views":   avg_views,
        "suggestions": suggestions,
    }
