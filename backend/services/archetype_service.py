"""
NOVIVO GENESIS Primal Archetype Engine — Linh hồn nguyên thủy

Kinh Thánh sống sót 2000 năm vì nó mã hóa bản năng con người — những thứ
không thay đổi dù xã hội thay đổi thế nào.

Hệ thống này ánh xạ 7 archetype Kinh Thánh sang 7 cơ chế tâm lý hiện đại,
và cho Orchestrator Agent biết cần kích hoạt bản năng nào trong từng tập.

NOVIVO GENESIS SOUL:
  "Mỗi Vũ trụ là 1 thế giới mà khán giả có thể thuộc về.
   Không cần là người trong cuộc.
   Chỉ cần xem là đã cảm thấy mình là 1 phần."
"""

from __future__ import annotations
import logging
from sqlalchemy.orm import Session

logger = logging.getLogger(__name__)


# ─── 7 Primal Archetypes ──────────────────────────────────────────────────────

PRIMAL_ARCHETYPES: dict[str, dict] = {

    "sa_nga": {
        "emoji":   "🍎",
        "label":   "Sa Ngã",
        "biblical": "Adam Eva phạm tội → bị đuổi khỏi Vườn Địa Đàng",
        "modern":  "Cancel Culture — Idol làm sai → bị cộng đồng lên án tập thể",
        "soul": (
            "Nhân vật vi phạm luật của chính Vũ trụ → cộng đồng tự xử. "
            "Khán giả hiểu ngay vì họ sống trong cancel culture hàng ngày."
        ),
        "content_instructions": [
            "Nhân vật phạm 1 điều mà khán giả biết là sai theo luật ngầm của Vũ trụ",
            "Phản ứng cộng đồng trong Vũ trụ phải rõ ràng, không nhập nhằng",
            "Không đưa ra phán xét từ narrator — để khán giả tự cảm nhận",
            "Cliffhanger: hậu quả chưa hiện ra hết — 'chuyện gì tiếp theo?'",
        ],
        "engagement": "Khán giả chia phe bào chữa / lên án → comment bùng nổ tự nhiên",
        "primal_need": "Sợ bị bỏ rơi + Muốn được công nhận",
        "best_stages":    ["sa_nga", "dong_hoang", "bien_co", "troi_day"],
        "forbidden_stages": ["khai_sinh", "khai_huyen"],  # Chưa có luật → không có vi phạm | Khải Huyền đang đóng vòng
        "trigger_conflict": 4,   # Kích hoạt khi conflict_level >= 4
        "best_after_ep":  0,
        "color": "#f87171",      # red
    },

    "phuc_sinh": {
        "emoji":   "⚡",
        "label":   "Phục Sinh",
        "biblical": "Chúa sống lại sau 3 ngày — từ tử thần vươn lên",
        "modern":  "Comeback Story — người thất bại vươn lên là content được xem nhiều nhất",
        "soul": (
            "Transformation rõ ràng bằng hình ảnh cụ thể. "
            "Nghèo → Giàu / Bẩn → Sạch / Yếu → Mạnh. "
            "Payoff cảm xúc cho loyalty trong giai đoạn Biến Cố."
        ),
        "content_instructions": [
            "Transformation phải THẤY ĐƯỢC bằng hình ảnh — không chỉ nói",
            "Phải có đối chiếu rõ: Before (điểm thấp nhất) và After (đỉnh mới)",
            "Callback về giai đoạn Biến Cố để payoff cảm xúc đầy đủ",
            "Hook gợi lại đau khổ cũ rồi mới reveal transformation hiện tại",
        ],
        "engagement": "Khán giả được trả nợ cảm xúc → loyalty tăng vọt, share tự nguyện",
        "primal_need": "Muốn được công nhận + Cần thuộc về điều gì đó lớn hơn",
        "best_stages":    ["phuc_sinh"],
        "forbidden_stages": ["khai_sinh", "cuc_thinh", "sa_nga", "khai_huyen"],  # Chưa đủ đau để phục sinh | Sa Ngã chưa tới đáy | Khải Huyền không sinh thêm arc mới
        "trigger_conflict": 0,
        "best_after_ep":  0,
        "color": "#a78bfa",      # violet
    },

    "tien_tri": {
        "emoji":   "🔮",
        "label":   "Tiên Tri",
        "biblical": "Tiên tri thấy trước điều sắp xảy ra — nhưng không ai tin",
        "modern":  "Prediction Content — 'điều gì sẽ xảy ra tiếp theo?' là hook mạnh nhất mọi platform",
        "soul": (
            "Gieo 1 câu hỏi mà khán giả tự đoán. "
            "Comment section trở thành arena tranh luận. "
            "Engagement tăng tự nhiên không cần mua."
        ),
        "content_instructions": [
            "Mỗi tập gieo ĐÚNG 1 câu hỏi chưa có đáp án",
            "Câu hỏi phải có ≥2 hướng đoán đều plausible — không được rõ ràng về 1 phía",
            "Nếu có nhân vật tiên tri (role=prophet): cho họ nói điều gì mơ hồ nhưng sẽ đúng",
            "Cliffhanger dạng question: 'Liệu X có thực sự Y không?' — không phải action",
        ],
        "engagement": "Comment tranh luận → thuật toán đẩy tự nhiên vì discussion signal cao",
        "primal_need": "Muốn được công nhận (ai đoán đúng) + Cần thuộc về nhóm đoán đúng",
        "best_stages":    ["khai_sinh", "sa_nga", "dong_hoang", "khai_huyen", "troi_day", "bien_co"],
        "forbidden_stages": [],  # Tiên Tri hoạt động mọi giai đoạn, mạnh nhất ở ngưỡng cửa chuyển đổi
        "trigger_conflict": 0,
        "best_after_ep":  0,
        "color": "#60a5fa",      # blue
    },

    "muoi_dieu_ran": {
        "emoji":   "⚖️",
        "label":   "Mười Điều Răn",
        "biblical": "10 Điều Răn — luật bất thành văn tạo ra trật tự xã hội",
        "modern":  "Community Rules — mọi community lớn có luật riêng, tự vận hành",
        "soul": (
            "Vũ trụ có luật bất thành văn. "
            "Khán giả tự hình thành luật đó qua comment. "
            "Ai vi phạm → cộng đồng tự xử — không cần creator làm gì."
        ),
        "content_instructions": [
            "Thể hiện 1 luật ngầm của Vũ trụ chưa từng được nói thẳng ra",
            "Nhân vật hành động theo hoặc vi phạm luật đó một cách tự nhiên",
            "Để cộng đồng nhân vật phản ứng — không phải narrator giải thích",
            "Easter egg: chi tiết nhỏ chỉ người theo dõi lâu mới hiểu là luật",
        ],
        "engagement": "Khán giả cảm thấy mình 'người biết luật' → tự hào chia sẻ để prove it",
        "primal_need": "Muốn được công nhận + Cần thuộc về cộng đồng có luật riêng",
        "best_stages":    ["sa_nga", "cuc_thinh", "troi_day"],
        "forbidden_stages": ["khai_sinh"],  # Chưa có luật ngầm → không có cộng đồng tự vận hành
        "trigger_conflict": 0,
        "best_after_ep":  15,
        "color": "#fbbf24",      # amber
    },

    "cam_do": {
        "emoji":   "🐍",
        "label":   "Cám Dỗ",
        "biblical": "Chúa bị cám dỗ 40 ngày — phải chọn giữa quyền lực và nguyên tắc",
        "modern":  "Temptation Arc — con người luôn bị kéo giữa Đúng vs Dễ / Tốt vs Có lợi",
        "soul": (
            "Nhân vật đối mặt lựa chọn khó, không có đáp án rõ. "
            "Khán giả tự chia phe. "
            "Comment bùng nổ — đây là công thức tạo tranh luận hiệu quả nhất."
        ),
        "content_instructions": [
            "Tạo ra 1 tình huống có ÍT NHẤT 2 lựa chọn đều có lý riêng của nó",
            "Kịch bản KHÔNG được nghiêng về bên nào — giữ trung lập hoàn toàn",
            "Nhân vật phải DO DỰ thật sự — không quyết định ngay",
            "Kết tập: quyết định xong nhưng hậu quả chưa rõ → giữ người xem lại",
        ],
        "engagement": "Phe A vs Phe B trong comment → thuật toán yêu content gây tranh luận lành mạnh",
        "primal_need": "Muốn được công nhận (phe của tôi đúng) + Sợ bị bỏ rơi (nếu chọn sai)",
        "best_stages":    ["sa_nga", "dong_hoang", "cuc_thinh", "bien_co", "troi_day"],
        "forbidden_stages": [],
        "trigger_conflict": 3,
        "best_after_ep":  0,
        "color": "#f87171",      # red
    },

    "cong_dong_dau_tien": {
        "emoji":   "✝️",
        "label":   "Cộng Đồng Đầu Tiên",
        "biblical": "12 Tông Đồ — nhóm nhỏ tin đầu tiên, chứng kiến từ khởi đầu",
        "modern":  "Early Adopter — fan từ đầu là tài sản quý nhất của mọi brand",
        "soul": (
            "Khán giả xem từ tập 1 phải được nhận ra. "
            "Họ cảm thấy mình là tông đồ của Vũ trụ đó. "
            "Tự nguyện truyền giáo — share cho bạn bè không cần được nhắc."
        ),
        "content_instructions": [
            "Callback đến 'hồi đầu' — nhắc lại chi tiết chỉ người xem từ tập 1 mới nhớ",
            "Tạo cảm giác: 'chỉ người theo dõi lâu mới hiểu được điều này'",
            "KHÔNG giải thích lại nền tảng Vũ trụ cho người mới — để fan cũ làm việc đó trong comment",
            "Easter egg: chi tiết nhỏ chỉ long-term viewer mới nhận ra",
        ],
        "engagement": "Fan cũ tự hào giải thích cho fan mới → culture tự lan truyền không cần creator",
        "primal_need": "Cần thuộc về điều gì đó lớn hơn mình + Muốn được công nhận là 'tông đồ đầu tiên'",
        "best_stages":    ["cuc_thinh", "phuc_sinh", "khai_huyen", "troi_day"],
        "forbidden_stages": ["khai_sinh"],  # Cần đủ lịch sử mới có 'fan từ đầu'
        "trigger_conflict": 0,
        "best_after_ep":  20,   # Chỉ mạnh sau khi có đủ lịch sử
        "color": "#4ade80",     # green
    },

    "ngay_tan_the": {
        "emoji":   "🌑",
        "label":   "Ngày Tận Thế",
        "biblical": "Khải Huyền — ai không chuẩn bị sẽ bị bỏ lại",
        "modern":  "FOMO — Fear Of Missing Out là động lực mạnh nhất thúc đẩy hành vi người xem",
        "soul": (
            "'Nếu mày không xem tập này mày sẽ không hiểu tập sau.' "
            "Khán giả không dám bỏ lỡ. "
            "Tự động quay lại xem đủ — không cần nhắc."
        ),
        "content_instructions": [
            "Mỗi tập PHẢI có 1 thông tin/sự kiện không thể bỏ qua để hiểu tập sau",
            "KHÔNG recap lại đầy đủ — người không xem trước sẽ bị lạc hoàn toàn",
            "Cuối tập: nhắc nhẹ 'tập tới sẽ có X' — X phải là điều khán giả đã tò mò 2-3 tập",
            "Làm cho mỗi tập là 1 mảnh ghép không thể thiếu — không phải standalone content",
        ],
        "engagement": "Notification click-through tăng — khán giả không dám bỏ lỡ",
        "primal_need": "Sợ bị bỏ rơi + Sợ bị bỏ lại (FOMO)",
        "best_stages":    ["sa_nga", "dong_hoang", "cuc_thinh", "bien_co", "troi_day"],
        "forbidden_stages": [],  # FOMO hoạt động ở mọi giai đoạn có tension
        "trigger_conflict": 0,
        "best_after_ep":  5,    # Cần vài tập để thiết lập lore trước
        "color": "#64748b",     # slate — đen tối
    },
}


# ─── Core: select archetypes for current context ──────────────────────────────

def select_archetypes(
    stage: str,
    conflict_level: int,
    episode_count: int,
) -> list[str]:
    """
    Pick 2-3 most relevant archetypes for the current episode context.

    Selection logic:
    - Tiên Tri + Ngày Tận Thế are always included (universal, any stage/conflict)
    - Stage-specific archetypes added if current stage matches best_stages
    - Conflict-gated archetypes (sa_nga, cam_do) unlocked at threshold
    - Episode-count gated archetypes (cong_dong_dau_tien) unlock after best_after_ep
    - Forbidden stage archetypes excluded regardless of other conditions
    - Max 3 returned to avoid overwhelming the Agent
    """
    always    = ["tien_tri", "ngay_tan_the"]
    scored: list[tuple[int, str]] = []

    for key, arch in PRIMAL_ARCHETYPES.items():
        if key in always:
            continue
        if stage in arch.get("forbidden_stages", []):
            continue
        if arch.get("trigger_conflict", 0) > conflict_level:
            continue
        if arch.get("best_after_ep", 0) > episode_count:
            continue

        score = 0
        if stage in arch.get("best_stages", []):
            score += 3
        scored.append((score, key))

    scored.sort(key=lambda x: -x[0])
    extras = [k for _, k in scored[:1]]   # top 1 stage-specific on top of the 2 always-on

    return always + extras


def get_archetype_block(db: Session, universe_id: int) -> str:
    """
    Returns the LINH HỒN NGUYÊN THỦY block to inject into the Orchestrator user message.

    Always includes NOVIVO GENESIS SOUL + top 2-3 selected archetypes with full instructions.
    Placed in USER MESSAGE (contextual reference, not hard constraint) so the Agent
    can integrate it as a creative tool, not a rigid rule.
    """
    from models.universe import Universe, MacroArc
    universe = db.query(Universe).filter(Universe.id == universe_id).first()
    if not universe:
        return ""

    macro = db.query(MacroArc).filter(MacroArc.universe_id == universe_id).first()
    stage = macro.current_stage.value if macro else "khai_sinh"

    selected = select_archetypes(
        stage=stage,
        conflict_level=universe.conflict_level,
        episode_count=universe.episode_count,
    )

    lines = [
        "══════════════════════════════════════════════════════════════════",
        "LINH HỒN NGUYÊN THỦY — PRIMAL ARCHETYPES",
        "══════════════════════════════════════════════════════════════════",
        "",
        "NOVIVO GENESIS SOUL — CỐT LÕI CỦA MỌI KỊCH BẢN:",
        "  Mỗi Vũ trụ là 1 thế giới mà khán giả có thể THUỘC VỀ.",
        "  Không cần là người trong cuộc.",
        "  Chỉ cần xem là đã cảm thấy mình là 1 phần.",
        "  → Kịch bản phải chạm vào bản năng nguyên thủy:",
        "    Sợ bị bỏ rơi | Muốn được công nhận | Cần thuộc về điều gì đó lớn hơn mình",
        "",
        "ARCHETYPE ĐƯỢC ĐỀ XUẤT (dựa trên giai đoạn + conflict + episode count):",
    ]

    for key in selected:
        arch = PRIMAL_ARCHETYPES[key]
        lines += [
            "",
            f"[{arch['emoji']} {arch['label'].upper()} — {arch['modern']}]",
            f"  Bản năng khai thác: {arch['primal_need']}",
            f"  Linh hồn: {arch['soul']}",
            "  Cách thực thi trong kịch bản:",
        ]
        for instruction in arch["content_instructions"]:
            lines.append(f"    • {instruction}")
        lines.append(f"  Kết quả engagement: {arch['engagement']}")

    lines += [
        "",
        "QUAN TRỌNG:",
        "  Tích hợp ÍT NHẤT 1 archetype ở trên vào kịch bản tập này.",
        "  Không cần dùng tất cả — chọn archetype phù hợp nhất với diễn biến.",
        "  Archetype không phải công thức cứng — mà là bản năng cần được thể hiện.",
        "══════════════════════════════════════════════════════════════════",
    ]

    return "\n".join(lines)


def get_archetypes_for_universe(db: Session, universe_id: int) -> dict:
    """
    API response: full archetype catalog + which ones are active for current episode.
    Used by frontend to display archetype recommendations before running Orchestrator.
    """
    from models.universe import Universe, MacroArc
    universe = db.query(Universe).filter(Universe.id == universe_id).first()
    if not universe:
        return {"active": [], "all": []}

    macro = db.query(MacroArc).filter(MacroArc.universe_id == universe_id).first()
    stage = macro.current_stage.value if macro else "khai_sinh"

    active_keys = select_archetypes(
        stage=stage,
        conflict_level=universe.conflict_level,
        episode_count=universe.episode_count,
    )

    all_archetypes = []
    for key, arch in PRIMAL_ARCHETYPES.items():
        is_active   = key in active_keys
        is_forbidden = stage in arch.get("forbidden_stages", [])
        conflict_locked = arch.get("trigger_conflict", 0) > universe.conflict_level
        ep_locked   = arch.get("best_after_ep", 0) > universe.episode_count

        reason_inactive = None
        if is_forbidden:
            reason_inactive = f"Không phù hợp giai đoạn '{stage}'"
        elif conflict_locked:
            reason_inactive = f"Cần conflict_level ≥ {arch['trigger_conflict']} (hiện tại: {universe.conflict_level})"
        elif ep_locked:
            reason_inactive = f"Cần ≥ {arch['best_after_ep']} tập (hiện tại: {universe.episode_count})"

        all_archetypes.append({
            "key":              key,
            "emoji":            arch["emoji"],
            "label":            arch["label"],
            "biblical":         arch["biblical"],
            "modern":           arch["modern"],
            "soul":             arch["soul"],
            "primal_need":      arch["primal_need"],
            "engagement":       arch["engagement"],
            "color":            arch["color"],
            "is_active":        is_active,
            "reason_inactive":  reason_inactive,
            "content_instructions": arch["content_instructions"],
        })

    return {
        "active_keys": active_keys,
        "stage":       stage,
        "conflict_level": universe.conflict_level,
        "episode_count":  universe.episode_count,
        "all":         all_archetypes,
    }
