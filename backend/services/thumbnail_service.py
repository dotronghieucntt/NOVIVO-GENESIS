"""
Module Thumbnail & Tiêu Đề — Click Trigger Service
AI sinh 2 phương án A/B thumbnail concept + tiêu đề dựa trên công thức tâm lý.

5 trigger tâm lý chính:
  curiosity   → "Điều gì sẽ xảy ra khi...?" (khoảng trống tò mò)
  fear        → "Đừng bỏ qua nếu..." (FOMO / mất mát)
  transform   → "Từ X → Y trong Z ngày" (trước sau)
  social      → "X triệu người đã xem..." (social proof)
  identity    → "Những người như mày mới hiểu..." (tribal identity)
"""
from __future__ import annotations
import json
import logging
from datetime import datetime, timezone
from sqlalchemy.orm import Session
from models.universe import Episode, ThumbnailVariant

log = logging.getLogger(__name__)

_CP1252_REVERSE = {
    0x20AC: 0x80, 0x201A: 0x82, 0x0192: 0x83, 0x201E: 0x84,
    0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87, 0x02C6: 0x88,
    0x2030: 0x89, 0x0160: 0x8A, 0x2039: 0x8B, 0x0152: 0x8C,
    0x017D: 0x8E, 0x2018: 0x91, 0x2019: 0x92, 0x201C: 0x93,
    0x201D: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97,
    0x02DC: 0x98, 0x2122: 0x99, 0x0161: 0x9A, 0x203A: 0x9B,
    0x0153: 0x9C, 0x017E: 0x9E, 0x0178: 0x9F,
}


def _cp1252_bytes(text: str) -> bytes | None:
    out = bytearray()
    for ch in text:
        code = ord(ch)
        if code <= 0xFF:
            out.append(code)
        elif code in _CP1252_REVERSE:
            out.append(_CP1252_REVERSE[code])
        else:
            return None
    return bytes(out)


def _mojibake_score(text: str) -> int:
    markers = ("Ã", "Ä", "Â", "Å", "Æ", "Ð", "ð", "áº", "á»", "â€")
    return sum(text.count(m) for m in markers) + sum(0x80 <= ord(ch) <= 0x9F for ch in text)


def _repair_mojibake(value):
    if not isinstance(value, str) or not value:
        return value
    current = value
    for _ in range(3):
        raw = _cp1252_bytes(current)
        if raw is None:
            break
        try:
            decoded = raw.decode("utf-8")
        except UnicodeDecodeError:
            break
        if decoded == current or _mojibake_score(decoded) > _mojibake_score(current):
            break
        current = decoded
    return current


def _normalize_text_deep(value):
    if isinstance(value, str):
        return _repair_mojibake(value)
    if isinstance(value, list):
        return [_normalize_text_deep(v) for v in value]
    if isinstance(value, dict):
        return {k: _normalize_text_deep(v) for k, v in value.items()}
    return value


_PSYCHOLOGY_TRIGGERS = [
    {
        "key":    "curiosity",
        "label":  "Khoảng trống tò mò",
        "desc":   "Hé lộ một phần → não người bắt buộc phải biết phần còn lại",
        "hook":   "Cái gì đó KHÔNG ngờ sắp xảy ra...",
    },
    {
        "key":    "fear",
        "label":  "FOMO / Mất mát",
        "desc":   "Sợ bỏ lỡ điều quan trọng — trigger survival instinct",
        "hook":   "Nếu mày không biết điều này...",
    },
    {
        "key":    "transform",
        "label":  "Biến đổi Trước/Sau",
        "desc":   "Não người yêu thích câu chuyện thay đổi rõ ràng",
        "hook":   "Từ X → Y — hành trình không ai ngờ",
    },
    {
        "key":    "social",
        "label":  "Social Proof",
        "desc":   "Khi nhiều người làm → an toàn để tò mò",
        "hook":   "Triệu người đã phản ứng thế này...",
    },
    {
        "key":    "identity",
        "label":  "Tribal Identity",
        "desc":   "Khẳng định danh tính nhóm — 'người như tao mới hiểu'",
        "hook":   "Chỉ những ai thực sự hiểu mới nhận ra...",
    },
]


async def generate_variants(db: Session, episode_id: int) -> list[dict]:
    """
    AI sinh 2 phương án A/B thumbnail concept + tiêu đề cho Episode.
    Xoá variants cũ trước khi sinh mới.

    Returns: list of 2 ThumbnailVariant dicts (A và B).
    """
    from services.gemini_service import generate_text

    ep = db.query(Episode).filter(Episode.id == episode_id).first()
    if not ep:
        raise ValueError(f"Episode {episode_id} not found")

    # Chọn 2 trigger tâm lý khác nhau cho A và B
    import random
    selected = random.sample(_PSYCHOLOGY_TRIGGERS, 2)
    trigger_a, trigger_b = selected[0], selected[1]

    localization_block = ""
    market_label = "thị trường mục tiêu"
    if getattr(ep, "universe_id", None):
        from services import audience_service as _aud_svc
        localization_block = _aud_svc.get_localization_block(db, ep.universe_id)
        market = _aud_svc.get_market_profile(db, ep.universe_id)
        market_label = market.get("target_market") or market.get("target_country_name") or market_label

    prompt = f"""Bạn là chuyên gia tối ưu thumbnail và tiêu đề video ngắn cho {market_label}.
CTR (click-through rate) phụ thuộc 80% vào thumbnail + tiêu đề. Nhiệm vụ của bạn là sinh 2 phương án A/B đỉnh nhất.

{localization_block}

THÔNG TIN TẬP:
- Tiêu đề nháp: {ep.title or '(chưa có)'}
- Hook mở đầu: {ep.hook_text or '(chưa có)'}
- Nội dung: {(ep.narrative or '')[:300]}

TRIGGER TÂM LÝ:
- Phương án A: {trigger_a['label']} — {trigger_a['desc']}
- Phương án B: {trigger_b['label']} — {trigger_b['desc']}

Sinh 2 phương án theo đúng trigger được giao. Trả về JSON (CHỈ JSON):
{{
  "A": {{
    "title": "Tiêu đề dưới 60 ký tự — gây khoảng trống tò mò mạnh",
    "thumbnail_concept": "Mô tả ảnh thumbnail: góc máy, biểu cảm nhân vật, màu sắc, text overlay ngắn",
    "text_overlay": "Chữ to trên thumbnail (3-5 từ)",
    "color_palette": "Ví dụ: Đỏ + Đen — tương phản cao, trigger danger response",
    "psychology_trigger": "{trigger_a['key']}",
    "why_it_works": "Giải thích tâm lý ngắn gọn tại sao người ta bấm vào"
  }},
  "B": {{
    "title": "...",
    "thumbnail_concept": "...",
    "text_overlay": "...",
    "color_palette": "...",
    "psychology_trigger": "{trigger_b['key']}",
    "why_it_works": "..."
  }}
}}"""

    try:
        raw = await generate_text(prompt, temperature=0.9)
        raw = raw.strip()
        if raw.startswith("```"):
            raw = raw.split("```")[1]
            if raw.startswith("json"):
                raw = raw[4:]
        data = json.loads(raw.strip())
    except Exception as e:
        log.warning(f"Thumbnail AI failed: {e}")
        data = {
            "A": {
                "title": f"[A] {ep.title or 'Video mới'} — điều không ngờ",
                "thumbnail_concept": "Nhân vật nhìn thẳng camera, biểu cảm ngạc nhiên, text overlay màu đỏ",
                "text_overlay": "KHÔNG AI NGỜ",
                "color_palette": "Đỏ + Đen tương phản cao",
                "psychology_trigger": trigger_a["key"],
                "why_it_works": f"Trigger {trigger_a['label']}: kích thích tò mò",
            },
            "B": {
                "title": f"[B] {ep.title or 'Video mới'} — bạn đã biết chưa?",
                "thumbnail_concept": "Cảnh trước/sau, split screen, màu ấm áp",
                "text_overlay": "TRƯỚC VÀ SAU",
                "color_palette": "Vàng + Xanh lá — hy vọng, tươi sáng",
                "psychology_trigger": trigger_b["key"],
                "why_it_works": f"Trigger {trigger_b['label']}: gợi lên cảm xúc biến đổi",
            },
        }

    # Xoá variants cũ
    db.query(ThumbnailVariant).filter(ThumbnailVariant.episode_id == episode_id).delete()

    results = []
    for variant_key, vdata in data.items():
        if variant_key not in ("A", "B"):
            continue
        vdata = _normalize_text_deep(vdata)
        tv = ThumbnailVariant(
            episode_id=episode_id,
            variant=variant_key,
            title=vdata.get("title", ""),
            thumbnail_concept=vdata.get("thumbnail_concept", ""),
            psychology_trigger=vdata.get("psychology_trigger"),
            color_palette=vdata.get("color_palette"),
            text_overlay=vdata.get("text_overlay"),
            why_it_works=vdata.get("why_it_works"),
            selected=False,
        )
        db.add(tv)
        results.append(tv)

    db.commit()
    for r in results:
        db.refresh(r)
    return [_variant_out(r) for r in results]


def get_variants(db: Session, episode_id: int) -> list[dict]:
    """Trả về danh sách variants cho Episode."""
    variants = db.query(ThumbnailVariant)\
        .filter(ThumbnailVariant.episode_id == episode_id)\
        .order_by(ThumbnailVariant.variant)\
        .all()
    return [_variant_out(v) for v in variants]


def select_variant(db: Session, episode_id: int, variant: str) -> dict:
    """Chọn variant (A hoặc B) để dùng cho bài đăng."""
    variant = (variant or "").upper()
    variants = db.query(ThumbnailVariant)\
        .filter(ThumbnailVariant.episode_id == episode_id).all()
    if not variants:
        raise ValueError(f"No thumbnail variants for episode {episode_id}")
    if not any(v.variant == variant for v in variants):
        # Guard against a bad variant string (e.g. typo'd path param) silently
        # deselecting every variant below without actually selecting anything.
        raise ValueError(f"Variant '{variant}' not found for episode {episode_id}")
    for v in variants:
        v.selected = (v.variant == variant)
    db.commit()
    selected = next(v for v in variants if v.selected)
    db.refresh(selected)
    return _variant_out(selected)


def update_ctr(db: Session, episode_id: int, variant: str, ctr: float) -> dict:
    """Cập nhật CTR thực tế sau khi đăng bài — feedback loop."""
    tv = db.query(ThumbnailVariant).filter(
        ThumbnailVariant.episode_id == episode_id,
        ThumbnailVariant.variant == variant.upper(),
    ).first()
    if not tv:
        raise ValueError(f"Variant {variant} for episode {episode_id} not found")
    tv.ctr = ctr
    db.commit()
    db.refresh(tv)
    return _variant_out(tv)


def auto_select_winner(db: Session, episode_id: int) -> dict:
    """
    Tự động chọn thumbnail thắng cuộc cho Episode dựa trên CTR.

    Ưu tiên theo thứ tự:
      1. Variant có CTR đã đo
      2. CTR cao nhất
      3. Nếu hòa, giữ variant đang được chọn
      4. Nếu vẫn hòa, ưu tiên A
    """
    variants = db.query(ThumbnailVariant).filter(
        ThumbnailVariant.episode_id == episode_id,
    ).all()
    if not variants:
        raise ValueError(f"No thumbnail variants for episode {episode_id}")

    def _score(v: ThumbnailVariant) -> tuple:
        has_ctr = 1 if v.ctr is not None else 0
        ctr_value = float(v.ctr) if v.ctr is not None else -1.0
        selected_bonus = 1 if v.selected else 0
        variant_bonus = 1 if (v.variant or "").upper() == "A" else 0
        return (has_ctr, ctr_value, selected_bonus, variant_bonus)

    winner = sorted(variants, key=_score, reverse=True)[0]

    for variant in variants:
        variant.selected = variant.id == winner.id

    db.commit()
    db.refresh(winner)

    reason_parts = []
    if winner.ctr is not None:
        reason_parts.append(f"CTR cao nhất ({winner.ctr:.1f}%)")
    elif winner.selected:
        reason_parts.append("được giữ theo trạng thái hiện tại")
    reason_parts.append(f"variant {winner.variant.upper()}")

    return {
        "episode_id": episode_id,
        "winner": _variant_out(winner),
        "reason": " — ".join(reason_parts),
        "variants": [_variant_out(v) for v in variants],
    }


def list_all(db: Session, universe_id: int | None = None) -> list[dict]:
    """Danh sách tất cả variants, tuỳ chọn filter theo Universe."""
    from models.universe import Episode
    q = db.query(ThumbnailVariant)
    if universe_id:
        q = q.join(Episode, Episode.id == ThumbnailVariant.episode_id)\
             .filter(Episode.universe_id == universe_id)
    items = q.order_by(ThumbnailVariant.created_at.desc()).limit(100).all()
    return [_variant_out(v) for v in items]


def _variant_out(v: ThumbnailVariant) -> dict:
    return _normalize_text_deep({
        "id":                 v.id,
        "episode_id":         v.episode_id,
        "variant":            v.variant,
        "title":              v.title,
        "thumbnail_concept":  v.thumbnail_concept,
        "psychology_trigger": v.psychology_trigger,
        "color_palette":      v.color_palette,
        "text_overlay":       v.text_overlay,
        "why_it_works":       v.why_it_works,
        "selected":           v.selected,
        "ctr":                v.ctr,
        "created_at":         v.created_at.isoformat() if v.created_at else None,
    })
