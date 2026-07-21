"""
NOVIVO GENESIS Power Map Service — Chính Trị / Quyền Lực / Giai Cấp (Module 19)

"Kỹ thuật có thể copy. Công thức có thể học.
 Triết lý chính trị và quyền lực được thể hiện nhất quán
 trong cả hệ thống lẫn nội dung — không thể copy.
 Vì nó là DNA của chính mày."

3 tầng:
  Tầng 1 — Vũ trụ:   Cấu trúc quyền lực, giai cấp, loại xung đột
  Tầng 2 — Công ty:   4 tầng + 4 luật chính trị nội bộ
  Tầng 3 — Giao thoa: Beliefs → Universe expression → Content angle
"""

from __future__ import annotations
import logging
from sqlalchemy.orm import Session

logger = logging.getLogger(__name__)


# ─── Static reference tables ──────────────────────────────────────────────────

CONFLICT_DYNAMICS = {
    "vertical": {
        "label": "Xung đột dọc",
        "description": "Giai cấp thấp muốn vươn lên / Giai cấp cao sợ bị soán ngôi",
        "audience_behavior": "Khán giả luôn về phe kẻ yếu — bản năng công bằng được kích hoạt",
        "content_strategy": "Underdog arc mạnh nhất. Mỗi chiến thắng nhỏ = dopamine spike.",
        "hook_formula": "Cho thấy kẻ yếu bị ép → khán giả instantly invested",
        "engagement_type": "Loyalty cao, binge-watch mạnh",
    },
    "horizontal": {
        "label": "Xung đột ngang",
        "description": "2 thế lực ngang sức, không ai rõ ràng là thiện hay ác",
        "audience_behavior": "Khán giả chia phe → comment bùng nổ → view tăng tự nhiên",
        "content_strategy": "Moral ambiguity. Không có villain hoàn toàn, không có hero hoàn toàn.",
        "hook_formula": "Giới thiệu cả 2 phe đủ hấp dẫn → khán giả phải chọn",
        "engagement_type": "Comment bùng nổ, share để tranh luận",
    },
    "internal": {
        "label": "Xung đột nội tâm",
        "description": "Nhân vật có quyền lực phải chọn: giữ quyền hay làm điều đúng",
        "audience_behavior": "Cảm xúc sâu nhất. Loyalty khán giả cao nhất.",
        "content_strategy": "Show the cost of power. Every choice has real consequences.",
        "hook_formula": "Nhân vật đứng trước quyết định không thể rút lại",
        "engagement_type": "Emotional investment sâu, comment chia sẻ cảm xúc cá nhân",
    },
    "multi": {
        "label": "Đa tuyến",
        "description": "Nhiều loại xung đột đồng thời — phức tạp nhất",
        "audience_behavior": "Khán giả nâng cao — yêu thích độ phức tạp và foreshadowing",
        "content_strategy": "Layer conflicts. Mỗi tập giải quyết 1 tuyến, mở ra tuyến mới.",
        "hook_formula": "Teaser cùng lúc 2-3 câu hỏi chưa có lời giải",
        "engagement_type": "Theory-crafting, rewatch, fan community",
    },
}

DEFAULT_COMPANY_TIERS = [
    {
        "tier": 1,
        "name": "Tầng Tuyệt Đối — Founder",
        "rights": "Thay đổi mọi thứ — định hướng toàn bộ",
        "responsibilities": "Định hướng triết lý và chiến lược dài hạn",
        "limits": "Không nên nhúng tay vào việc vặt — mất thời gian high-leverage",
        "symbol": "🔱",
    },
    {
        "tier": 2,
        "name": "Tầng Điều Phối — NOVIVO GENESIS Engine (AI)",
        "rights": "Ra quyết định vận hành hàng ngày — sinh kịch bản, đào tạo, báo cáo",
        "responsibilities": "Đảm bảo output đúng triết lý Founder",
        "limits": "Không được vượt qua Founder",
        "symbol": "⚙️",
    },
    {
        "tier": 3,
        "name": "Tầng Thực Thi Cao — Nhân sự chủ chốt",
        "rights": "Giám sát luồng, phê duyệt output",
        "responsibilities": "Đảm bảo hệ thống chạy đúng flow",
        "limits": "Không được thay đổi cấu trúc hệ thống",
        "symbol": "🎖",
    },
    {
        "tier": 4,
        "name": "Tầng Thực Thi Thấp — Nhân viên cấp thấp",
        "rights": "Thực thi nhiệm vụ được giao",
        "responsibilities": "Copy paste và đăng đúng hướng dẫn",
        "limits": "Không được sáng tạo ngoài khuôn",
        "symbol": "🔧",
    },
]

DEFAULT_COMPANY_LAWS = [
    {
        "law_id": 1,
        "name": "MINH BẠCH HOÀN TOÀN",
        "description": "Mọi quyết định đều có dấu vết. Không ai có thể chơi chính trị ngầm.",
        "mechanism": "Activity Trail ghi lại tất cả → chính trị bẩn không có chỗ tồn tại",
        "icon": "👁",
    },
    {
        "law_id": 2,
        "name": "QUYỀN LỰC THEO KẾT QUẢ",
        "description": "Không phải thâm niên. Không phải quan hệ. Chỉ theo data.",
        "mechanism": "Hệ thống tự động công nhận ai tạo kết quả tốt hơn",
        "icon": "📊",
    },
    {
        "law_id": 3,
        "name": "PHÂN QUYỀN CỨNG",
        "description": "Mỗi tầng chỉ có quyền trong phạm vi của mình. Vật lý không thể vượt.",
        "mechanism": "Không cần tin tưởng — hệ thống đảm bảo. Không cần ngồi canh từng đứa.",
        "icon": "🔒",
    },
    {
        "law_id": 4,
        "name": "LEO THANG THEO LỘ TRÌNH",
        "description": "Muốn lên tầng cao hơn phải đạt tiêu chuẩn hệ thống đặt ra.",
        "mechanism": "Không phải do Founder thích hay không thích → loại bỏ thiên vị cá nhân",
        "icon": "🪜",
    },
]

# ─── Arc stage × Conflict intensity mapping ──────────────────────────────────
# How the current Biblical arc stage shapes the power/conflict dynamics.
ARC_CONFLICT_GUIDE = {
    "khai_sinh": {
        "hint":  "Giai đoạn Khai Sinh: quyền lực đang được thiết lập — ai nắm quyền đầu tiên sẽ đặt luật chơi. Xung đột còn ẩn, chưa bùng nổ. Tầng 'Đại chúng' đang quan sát và thử nghiệm.",
        "focus": "Giới thiệu cấu trúc quyền lực — cho khán giả thấy ai đang thật sự cầm cương.",
    },
    "sa_nga": {
        "hint":  "Giai đoạn Sa Ngã: quyền lực bị lạm dụng hoặc sụp đổ — đây là thời điểm luật quyền lực bị thử thách. Xung đột dọc bùng phát khi kẻ yếu nhìn thấy kẻ mạnh sụp đổ.",
        "focus": "Cho thấy hậu quả của quyền lực không có trách nhiệm — triết lý Founder xuất hiện tự nhiên nhất ở đây.",
    },
    "dong_hoang": {
        "hint":  "Giai đoạn Đồng Hoang: quyền lực bị tước đoạt hoặc mất phương hướng — nhân vật bị lột bỏ mọi địa vị. Xung đột nội tâm ở đỉnh điểm: giữ nguyên tắc hay đổi lấy quyền lực?",
        "focus": "Đây là đỉnh của xung đột nội tâm — nhân vật phải chọn giữa sức mạnh và lương tâm.",
    },
    "phuc_sinh": {
        "hint":  "Giai đoạn Phục Sinh: quyền lực được tái lập theo cách mới — không còn là quyền lực cũ. Xung đột ngang kết thúc khi một bên thay đổi hoặc liên minh mới hình thành.",
        "focus": "Cho thấy quyền lực có thể được tái định nghĩa — kẻ từng thua có thể vươn lên không phải bằng cách cũ.",
    },
    "vuong_quoc": {
        "hint":  "Giai đoạn Vương Quốc: quyền lực được củng cố — nhưng sức nặng của quyền lực ngày càng rõ. Nguy cơ xung đột mới khi kẻ muốn leo lên xuất hiện từ bên trong.",
        "focus": "Thể hiện gánh nặng của quyền lực — kẻ trên ngai luôn nhìn về phía sau.",
    },
    "khai_huyen": {
        "hint":  "Giai đoạn Khải Huyền: quyền lực cũ sụp đổ hoàn toàn — trật tự thế giới bị lật đổ. Tất cả 3 loại xung đột đồng thời bùng phát: dọc + ngang + nội tâm.",
        "focus": "Mọi bí mật quyền lực được phơi bày. Triết lý Founder được xác nhận hoặc bác bỏ hoàn toàn.",
    },
    # Legacy compatibility
    "troi_day":  {
        "hint":  "Giai đoạn Trỗi Dậy: kẻ yếu đang tích lũy sức mạnh — quyền lực cũ chưa sụp nhưng đang bị đe dọa.",
        "focus": "Underdog arc: cho thấy kẻ yếu thông minh có thể đánh bại hệ thống.",
    },
    "bien_co":   {
        "hint":  "Giai đoạn Biến Cố: sự kiện bên ngoài phá vỡ cân bằng quyền lực — tất cả các phe phải tái định vị.",
        "focus": "Catalyst moment: xung đột leo thang đột ngột do lực từ bên ngoài.",
    },
}


# ─── CRUD ─────────────────────────────────────────────────────────────────────

def get_map(db: Session, universe_id: int):
    """Get power map for a universe. Returns None if not configured yet."""
    from models.power_map import PowerMap
    return db.query(PowerMap).filter(PowerMap.universe_id == universe_id).first()


def upsert_map(db: Session, universe_id: int, data: dict) -> dict:
    """Create or update a power map. Recalculates confidence score."""
    from models.power_map import PowerMap

    pm = get_map(db, universe_id)
    if not pm:
        pm = PowerMap(universe_id=universe_id)
        db.add(pm)

    allowed = {
        "power_absolute", "power_indirect", "power_executive", "power_commons",
        "class_count", "class_mobility", "class_symbols", "class_definitions",
        "conflict_type", "conflict_faction_a", "conflict_faction_b",
        "conflict_balance", "conflict_stakes", "conflict_trigger",
        "power_laws",
        "company_tiers", "company_laws",
        "founder_beliefs", "philosophy_summary", "philosophy_brand",
    }

    for key, value in data.items():
        if key in allowed and value is not None:
            setattr(pm, key, value)

    pm.confidence_score = _compute_confidence(pm)
    db.commit()
    db.refresh(pm)
    return _map_to_dict(pm)


def _compute_confidence(pm) -> int:
    """0-100 — how complete the power map is."""
    score = 0

    # Tầng 1A: Power hierarchy (20 pts)
    for field in [pm.power_absolute, pm.power_indirect, pm.power_executive, pm.power_commons]:
        if field:
            score += 5

    # Tầng 1B: Class system (15 pts)
    if pm.class_definitions and len(pm.class_definitions) > 0:
        score += 10
    if pm.class_symbols:
        score += 5

    # Tầng 1C: Conflict (20 pts)
    if pm.conflict_type:
        score += 5
    if pm.conflict_faction_a and pm.conflict_faction_b:
        score += 10
    if pm.conflict_stakes:
        score += 5

    # Power laws (10 pts)
    if pm.power_laws and len(pm.power_laws) > 0:
        score += 10

    # Tầng 3: Philosophy (35 pts)
    if pm.founder_beliefs and len(pm.founder_beliefs) > 0:
        score += 20
    if pm.philosophy_summary:
        score += 10
    if pm.philosophy_brand:
        score += 5

    return min(score, 100)


# ─── Orchestrator block ───────────────────────────────────────────────────────

def get_power_block(db: Session, universe_id: int, arc_stage: str | None = None) -> str:
    """
    Returns CHÍNH TRỊ / QUYỀN LỰC block for injection into Orchestrator user_message.

    Includes:
    - Arc stage × conflict intensity guide (how current stage shapes power dynamics)
    - Current conflict type + dynamics
    - Power hierarchy summary
    - Active founder beliefs + universe_expression + content_angle
    - Specific writing rules
    """
    pm = get_map(db, universe_id)
    if not pm or pm.confidence_score < 10:
        return ""

    lines = [
        "══════════════════════════════════════════════════════════════════",
        "CHÍNH TRỊ / QUYỀN LỰC / GIAI CẤP — CẤU TRÚC XÃ HỘI VŨ TRỤ",
        "══════════════════════════════════════════════════════════════════",
        "",
        "TRIẾT LÝ CỐT LÕI:",
        "  Quyền lực không bao giờ đứng yên.",
        "  Luôn có kẻ muốn lên. Luôn có kẻ sợ xuống. Luôn có kẻ muốn lật đổ.",
        "  → Đây là nguồn xung đột vô tận của mọi câu chuyện.",
        "",
    ]

    # Arc stage × conflict intensity
    if arc_stage:
        arc_guide = ARC_CONFLICT_GUIDE.get(arc_stage)
        if arc_guide:
            lines += [
                f"GIAI ĐOẠN [{arc_stage.upper()}] × QUYỀN LỰC:",
                f"  {arc_guide['hint']}",
                f"  Trọng tâm tập này: {arc_guide['focus']}",
                "",
            ]

    # Current conflict
    ct = pm.conflict_type or "horizontal"
    dynamics = CONFLICT_DYNAMICS.get(ct, CONFLICT_DYNAMICS["horizontal"])
    lines += [
        f"XUNG ĐỘT HIỆN TẠI: {dynamics['label'].upper()}",
        f"  {dynamics['description']}",
    ]
    if pm.conflict_faction_a:
        lines.append(f"  Phe A: {pm.conflict_faction_a}")
    if pm.conflict_faction_b:
        lines.append(f"  Phe B: {pm.conflict_faction_b}")
    if pm.conflict_balance:
        lines.append(f"  Cân bằng: {pm.conflict_balance}")
    if pm.conflict_stakes:
        lines.append(f"  Điều đang bị đe dọa: {pm.conflict_stakes}")
    lines += [
        f"  Chiến lược nội dung: {dynamics['content_strategy']}",
        f"  Hành vi khán giả: {dynamics['audience_behavior']}",
        "",
    ]

    # Power hierarchy
    power_parts = []
    if pm.power_absolute:
        label = pm.power_absolute.get("label") or pm.power_absolute.get("entity_name") or str(pm.power_absolute)[:60]
        power_parts.append(f"  Tuyệt đối: {label}")
    if pm.power_indirect:
        label = pm.power_indirect.get("label") or pm.power_indirect.get("entity_name") or str(pm.power_indirect)[:60]
        power_parts.append(f"  Gián tiếp: {label}")
    if pm.power_executive:
        label = pm.power_executive.get("label") or pm.power_executive.get("entity_name") or str(pm.power_executive)[:60]
        power_parts.append(f"  Thực thi: {label}")
    if pm.power_commons:
        label = pm.power_commons.get("label") or pm.power_commons.get("entity_name") or str(pm.power_commons)[:60]
        power_parts.append(f"  Đại chúng: {label}")
    if power_parts:
        lines += ["CẤU TRÚC QUYỀN LỰC:"] + power_parts + [""]

    # Class system
    if pm.class_definitions:
        top3 = pm.class_definitions[:3]
        lines.append("GIAI CẤP:")
        for cls in top3:
            if isinstance(cls, dict):
                name = cls.get("name", "?")
                desc = cls.get("description", "")
                lines.append(f"  • {name}: {desc}"[:100])
        mobility = pm.class_mobility or "hard"
        lines.append(f"  Di chuyển giai cấp: {'Cực kỳ khó' if mobility == 'hard' else 'Bất khả thi' if mobility == 'impossible' else 'Có thể'}")
        lines.append("")

    # Power laws
    if pm.power_laws:
        lines.append("LUẬT QUYỀN LỰC TRONG VŨ TRỤ:")
        for law in pm.power_laws[:3]:
            lines.append(f"  → {law}")
        lines.append("")

    # Philosophy beliefs → content angles
    if pm.founder_beliefs:
        lines.append("TRIẾT LÝ FOUNDER PHẢN CHIẾU VÀO VŨ TRỤ:")
        for belief in pm.founder_beliefs[:3]:
            if isinstance(belief, dict):
                b_text = belief.get("belief", "")
                expr   = belief.get("universe_expression", "")
                angle  = belief.get("content_angle", "")
                if b_text and expr:
                    lines.append(f"  Founder tin: \"{b_text}\"")
                    lines.append(f"  → Vũ trụ thể hiện: {expr}")
                    if angle:
                        lines.append(f"  → Góc độ tập này: {angle}")
        lines.append("")

    if pm.philosophy_summary:
        lines += [
            f"CÂU CHUYỆN NÀY TRUYỀN BÁ: {pm.philosophy_summary}",
            "",
        ]

    lines += [
        "ÁP DỤNG VÀO KỊCH BẢN:",
        "  → Mỗi cảnh phải phản ánh cấu trúc quyền lực — ai đang lên, ai đang xuống",
        f"  → Hook formula cho {dynamics.get('label', 'xung đột này')}: {dynamics.get('hook_formula', '')}",
        "  → Triết lý Founder phải xuất hiện TỰ NHIÊN — không giảng đạo, chỉ để lộ qua hành động",
        "  → Xung đột quyền lực = engine của mọi dramatic tension trong tập này",
        "══════════════════════════════════════════════════════════════════",
    ]

    return "\n".join(lines)


# ─── API response ──────────────────────────────────────────────────────────────

def get_full_map(db: Session, universe_id: int) -> dict:
    """Full power map for frontend API response."""
    pm = get_map(db, universe_id)
    implications = _derive_conflict_implications(pm)

    return {
        "universe_id":       universe_id,
        "has_map":           pm is not None,
        "confidence":        pm.confidence_score if pm else 0,
        "map":               _map_to_dict(pm) if pm else None,
        "implications":      implications,
        "reference_tables": {
            "conflict_dynamics":    CONFLICT_DYNAMICS,
            "default_company_tiers": DEFAULT_COMPANY_TIERS,
            "default_company_laws":  DEFAULT_COMPANY_LAWS,
        },
    }


def _derive_conflict_implications(pm) -> dict:
    """Derive content strategy implications from the current conflict configuration."""
    if not pm:
        return {}

    ct = pm.conflict_type or "horizontal"
    dynamics = CONFLICT_DYNAMICS.get(ct, CONFLICT_DYNAMICS["horizontal"])

    return {
        "conflict_dynamics": dynamics,
        "hook_formula":      dynamics.get("hook_formula", ""),
        "engagement_type":   dynamics.get("engagement_type", ""),
        "class_tension": (
            "Giai cấp di chuyển cực kỳ khó → underdog arc mạnh nhất"
            if (pm.class_mobility or "hard") in ("hard", "impossible")
            else "Giai cấp linh hoạt → transformation arc hiệu quả"
        ),
        "philosophy_power": (
            f"Triết lý: {pm.philosophy_summary}" if pm.philosophy_summary else ""
        ),
    }


# ─── Tool data (for FunctionDeclaration executor) ─────────────────────────────

def get_full_map_for_tool(db: Session, universe_id: int) -> dict:
    """Compact power map for Agent tool phase."""
    pm = get_map(db, universe_id)
    if not pm:
        return {
            "status": "no_map",
            "note": "Chưa có Power Map cho Universe này. Dùng xung đột quyền lực phổ quát.",
        }

    ct = pm.conflict_type or "horizontal"
    dynamics = CONFLICT_DYNAMICS.get(ct, CONFLICT_DYNAMICS["horizontal"])

    return {
        "confidence":       pm.confidence_score,
        "conflict": {
            "type":         ct,
            "label":        dynamics["label"],
            "faction_a":    pm.conflict_faction_a,
            "faction_b":    pm.conflict_faction_b,
            "balance":      pm.conflict_balance,
            "stakes":       pm.conflict_stakes,
            "trigger":      pm.conflict_trigger,
        },
        "power_hierarchy": {
            "absolute":  pm.power_absolute,
            "indirect":  pm.power_indirect,
            "executive": pm.power_executive,
            "commons":   pm.power_commons,
        },
        "class_system": {
            "count":      pm.class_count,
            "mobility":   pm.class_mobility,
            "classes":    (pm.class_definitions or [])[:5],
        },
        "power_laws":    pm.power_laws or [],
        "philosophy":    pm.philosophy_summary,
        "beliefs":       (pm.founder_beliefs or [])[:3],
    }


def get_philosophy_guide(db: Session, universe_id: int) -> dict:
    """
    Return explicit instructions on how the Founder's beliefs should shape the script.
    Used by Agent in tool phase.
    """
    pm = get_map(db, universe_id)
    if not pm or not pm.founder_beliefs:
        return {
            "status": "no_philosophy",
            "note": "Chưa có triết lý Founder. Dùng universal truth: quyền lực đòi hỏi trách nhiệm.",
        }

    content_angles = []
    for belief in pm.founder_beliefs:
        if isinstance(belief, dict):
            angle = belief.get("content_angle") or belief.get("universe_expression", "")
            if angle:
                content_angles.append(angle)

    return {
        "philosophy_summary": pm.philosophy_summary,
        "philosophy_brand":   pm.philosophy_brand,
        "belief_count":       len(pm.founder_beliefs),
        "active_beliefs":     (pm.founder_beliefs or [])[:3],
        "content_angles":     content_angles[:3],
        "writing_rules": [
            "Triết lý KHÔNG được giảng đạo trực tiếp — phải tự xuất hiện qua hành động nhân vật",
            "Mỗi nhân vật có quyền lực phải đối mặt hậu quả khi lạm dụng quyền đó",
            "Nhân vật giai cấp thấp nhất cũng có agency — không ai là 'NPC vô nghĩa'",
            "Kết thúc tập phải để lại câu hỏi về quyền lực: 'Ai thực sự đang kiểm soát?'",
            "Liên minh tạm thời — không có đồng minh vĩnh viễn trong Universe này",
        ],
        "red_flags": [
            "Tránh: Nhân vật tốt hoàn toàn vs nhân vật xấu hoàn toàn (moral flatness)",
            "Tránh: Quyền lực không có hậu quả (fantasy without weight)",
            "Tránh: Giai cấp chỉ là background (missed conflict potential)",
        ],
        "commit_format": (
            "Cam kết: 'Triết lý '[X]' sẽ xuất hiện ở cảnh [Y] thông qua hành động [Z] của nhân vật [W]. "
            "Xung đột [conflict_type] sẽ leo thang ở [khoảnh khắc cụ thể].' "
        ),
    }


# ─── Serializer ───────────────────────────────────────────────────────────────

def _map_to_dict(pm) -> dict:
    if pm is None:
        return {}
    return {
        "id":                pm.id,
        "universe_id":       pm.universe_id,
        "confidence_score":  pm.confidence_score,
        # Tầng 1A
        "power_absolute":    pm.power_absolute,
        "power_indirect":    pm.power_indirect,
        "power_executive":   pm.power_executive,
        "power_commons":     pm.power_commons,
        # Tầng 1B
        "class_count":       pm.class_count,
        "class_mobility":    pm.class_mobility,
        "class_symbols":     pm.class_symbols,
        "class_definitions": pm.class_definitions,
        # Tầng 1C
        "conflict_type":     pm.conflict_type,
        "conflict_faction_a": pm.conflict_faction_a,
        "conflict_faction_b": pm.conflict_faction_b,
        "conflict_balance":  pm.conflict_balance,
        "conflict_stakes":   pm.conflict_stakes,
        "conflict_trigger":  pm.conflict_trigger,
        "power_laws":        pm.power_laws,
        # Tầng 2
        "company_tiers":     pm.company_tiers,
        "company_laws":      pm.company_laws,
        # Tầng 3
        "founder_beliefs":   pm.founder_beliefs,
        "philosophy_summary": pm.philosophy_summary,
        "philosophy_brand":  pm.philosophy_brand,
        # Meta
        "created_at":  pm.created_at.isoformat() if pm.created_at else None,
        "updated_at":  pm.updated_at.isoformat() if pm.updated_at else None,
    }
