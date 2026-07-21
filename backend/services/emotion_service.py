"""
NOVIVO GENESIS Emotion Design System — Hệ thống Bản đồ Cảm xúc

Triết lý cốt lõi:
  Hệ thống không sinh nội dung
  Hệ thống thiết kế trải nghiệm cảm xúc

  Khán giả không xem video
  Khán giả sống qua 1 cảm xúc thật trong 60 giây của cuộc đời họ
  → Và họ quay lại không vì nội dung hay
     mà vì họ muốn cảm xúc đó một lần nữa

Kinh Thánh:
  Người đọc Kinh Thánh không nhớ sự kiện — họ nhớ CẢM GIÁC khi đọc.
  NOVIVO GENESIS làm điều tương tự.

3 tầng não:
  Tầng 1 — Bò sát (0-3s):    Bản năng sinh tồn, phản xạ 0.1 giây
  Tầng 2 — Động vật có vú (3-45s): Cảm xúc xã hội, thuộc về / sợ hãi
  Tầng 3 — Con người (45-60s): Lý trí, phán đoán, quyết định action
"""

from __future__ import annotations
import logging
from sqlalchemy.orm import Session

logger = logging.getLogger(__name__)


# ─── 12 Cảm xúc cốt lõi ──────────────────────────────────────────────────────

CORE_EMOTIONS: dict[str, dict] = {

    # ── Nhóm 1: KÉO LẠI (Retention — giữ người xem) ──────────────────────────

    "to_mo": {
        "label":        "Tò mò",
        "emoji":        "🔮",
        "group":        "pull_back",
        "group_label":  "Kéo lại — Retention",
        "viewer_thought": "Chuyện gì xảy ra tiếp?",
        "behavior":     "xem_tiep",
        "behavior_label": "Xem tiếp không thoát",
        "trigger":      "Câu hỏi chưa có đáp án / thông tin chưa đầy đủ / vòng lặp mở",
        "brain_layer":  "reptile",
        "color":        "#60a5fa",   # blue
    },

    "hoi_hop": {
        "label":        "Hồi hộp",
        "emoji":        "⚡",
        "group":        "pull_back",
        "group_label":  "Kéo lại — Retention",
        "viewer_thought": "Kết quả thế nào?",
        "behavior":     "xem_tiep",
        "behavior_label": "Không dám thoát giữa chừng",
        "trigger":      "Tình huống chưa có kết quả / căng thẳng leo thang / đếm ngược ngầm",
        "brain_layer":  "mammal",
        "color":        "#f59e0b",   # amber
    },

    "lo_lang": {
        "label":        "Lo lắng",
        "emoji":        "😰",
        "group":        "pull_back",
        "group_label":  "Kéo lại — Retention",
        "viewer_thought": "Nhân vật có ổn không?",
        "behavior":     "xem_tiep",
        "behavior_label": "Bám theo để biết kết cục",
        "trigger":      "Nhân vật trong nguy hiểm / im lặng dài / âm thanh căng thẳng",
        "brain_layer":  "mammal",
        "color":        "#a78bfa",   # violet
    },

    "tuc_gian": {
        "label":        "Tức giận",
        "emoji":        "🔥",
        "group":        "pull_back",
        "group_label":  "Kéo lại — Retention",
        "viewer_thought": "Sao lại bất công thế?",
        "behavior":     "xem_tiep",
        "behavior_label": "Xem hết để thấy kẻ xấu bị trừng phạt",
        "trigger":      "Bất công rõ ràng / nhân vật tốt bị hại / luật bị vi phạm",
        "brain_layer":  "mammal",
        "color":        "#f87171",   # red
    },

    # ── Nhóm 2: ĐẨY RA NGOÀI (Share / Comment) ───────────────────────────────

    "ngac_nhien": {
        "label":        "Ngạc nhiên",
        "emoji":        "😮",
        "group":        "push_out",
        "group_label":  "Đẩy ra ngoài — Share / Comment",
        "viewer_thought": "Tao phải kể cho người khác",
        "behavior":     "share",
        "behavior_label": "Share tự nguyện ngay lập tức",
        "trigger":      "Twist bất ngờ / reveal không ai đoán được / subvert expectation",
        "brain_layer":  "human",
        "color":        "#34d399",   # emerald
    },

    "xuc_dong": {
        "label":        "Xúc động",
        "emoji":        "🥺",
        "group":        "push_out",
        "group_label":  "Đẩy ra ngoài — Share / Comment",
        "viewer_thought": "Tao không kìm được",
        "behavior":     "comment",
        "behavior_label": "Comment cảm xúc thật / tag người thân",
        "trigger":      "Kết nối nhân văn / hy sinh / hành động yêu thương thật",
        "brain_layer":  "mammal",
        "color":        "#f472b6",   # pink
    },

    "tu_hao": {
        "label":        "Tự hào",
        "emoji":        "🏆",
        "group":        "push_out",
        "group_label":  "Đẩy ra ngoài — Share / Comment",
        "viewer_thought": "Tao đã đoán đúng",
        "behavior":     "comment",
        "behavior_label": "Comment khoe / tranh luận phe đúng",
        "trigger":      "Tiên tri đúng / nhân vật đội tao thắng / prediction confirm",
        "brain_layer":  "human",
        "color":        "#fbbf24",   # amber-yellow
    },

    "phan_no": {
        "label":        "Phẫn nộ",
        "emoji":        "😤",
        "group":        "push_out",
        "group_label":  "Đẩy ra ngoài — Share / Comment",
        "viewer_thought": "Không thể chấp nhận được",
        "behavior":     "comment",
        "behavior_label": "Comment lên án / share để mọi người biết",
        "trigger":      "Vi phạm giá trị cộng đồng / phản bội / bất công không được xử lý",
        "brain_layer":  "mammal",
        "color":        "#ef4444",   # red
    },

    # ── Nhóm 3: GẮN KẾT DÀI HẠN (Subscribe / Loyal) ─────────────────────────

    "thuoc_ve": {
        "label":        "Thuộc về",
        "emoji":        "🌐",
        "group":        "long_term",
        "group_label":  "Gắn kết dài hạn — Subscribe / Loyal",
        "viewer_thought": "Tao là một phần của thế giới này",
        "behavior":     "subscribe",
        "behavior_label": "Follow / Subscribe / trở thành fan",
        "trigger":      "Cảm giác insider / biết luật ngầm / được cộng đồng công nhận",
        "brain_layer":  "mammal",
        "color":        "#4ade80",   # green
    },

    "truyen_cam_hung": {
        "label":        "Truyền cảm hứng",
        "emoji":        "🚀",
        "group":        "long_term",
        "group_label":  "Gắn kết dài hạn — Subscribe / Loyal",
        "viewer_thought": "Tao cũng có thể làm được",
        "behavior":     "subscribe",
        "behavior_label": "Subscribe để tiếp tục lấy cảm hứng",
        "trigger":      "Transformation rõ ràng / từ 0 lên đỉnh / kết quả cụ thể thấy được",
        "brain_layer":  "human",
        "color":        "#818cf8",   # indigo
    },

    "hoai_niem": {
        "label":        "Hoài niệm",
        "emoji":        "🕰️",
        "group":        "long_term",
        "group_label":  "Gắn kết dài hạn — Subscribe / Loyal",
        "viewer_thought": "Nhắc tao nhớ về...",
        "behavior":     "rewatch",
        "behavior_label": "Xem lại / recommend cho người cùng tuổi",
        "trigger":      "Callback về quá khứ / hình ảnh quen thuộc / cảm xúc thơ ấu",
        "brain_layer":  "human",
        "color":        "#94a3b8",   # slate
    },

    "hy_vong": {
        "label":        "Hy vọng",
        "emoji":        "🌅",
        "group":        "long_term",
        "group_label":  "Gắn kết dài hạn — Subscribe / Loyal",
        "viewer_thought": "Tương lai sẽ tốt hơn",
        "behavior":     "subscribe",
        "behavior_label": "Subscribe để theo dõi hành trình",
        "trigger":      "Ánh sáng cuối đường hầm / tiến bộ nhỏ thấy được / hứa hẹn tương lai",
        "brain_layer":  "human",
        "color":        "#fde68a",   # yellow-100
    },
}


# ─── Bản đồ theo từng giây (60-second standard) ───────────────────────────────

VIDEO_TIMELINE: list[dict] = [
    {
        "window":        "0-3",
        "label":         "GIÂY 0-3",
        "goal":          "Dừng ngón tay lại",
        "target_emotions": ["to_mo"],
        "shock_label":   "SHOCK / TÒ MÒ",
        "viewer_thought": "Cái gì vậy?",
        "brain_layer":   "reptile",
        "brain_label":   "Tầng Bò sát — phản xạ trong 0.1 giây",
        "technique":     "Pattern interrupt / câu hỏi không thể bỏ qua / hình ảnh lạ",
        "color":         "#f87171",
    },
    {
        "window":        "3-10",
        "label":         "GIÂY 3-10",
        "goal":          "Không cho thoát",
        "target_emotions": ["to_mo", "hoi_hop"],
        "shock_label":   "CUỐN HÚT",
        "viewer_thought": "Tao cần biết tiếp theo",
        "brain_layer":   "reptile",
        "brain_label":   "Tầng Bò sát → chuyển sang Động vật có vú",
        "technique":     "Reveal một phần / tăng stakes / cut trước khi giải đáp",
        "color":         "#fbbf24",
    },
    {
        "window":        "10-30",
        "label":         "GIÂY 10-30",
        "goal":          "Tạo đầu tư cảm xúc",
        "target_emotions": ["lo_lang", "hoi_hop", "tuc_gian"],
        "shock_label":   "XÂY DỰNG TENSION",
        "viewer_thought": "Tao đang lo / hồi hộp / tức giận",
        "brain_layer":   "mammal",
        "brain_label":   "Tầng Động vật có vú — cảm xúc xã hội",
        "technique":     "Conflict leo thang / đặt cược cảm xúc / slow reveal",
        "color":         "#a78bfa",
    },
    {
        "window":        "30-45",
        "label":         "GIÂY 30-45",
        "goal":          "Giải phóng cảm xúc tích lũy",
        "target_emotions": ["ngac_nhien", "xuc_dong", "phan_no"],
        "shock_label":   "ĐỈNH ĐIỂM",
        "viewer_thought": "WOW / Không thể tin / Quá đã",
        "brain_layer":   "mammal",
        "brain_label":   "Tầng Động vật có vú → đỉnh cảm xúc",
        "technique":     "Twist / payoff / reveal lớn / moment im lặng trước bùng nổ",
        "color":         "#f87171",
    },
    {
        "window":        "45-60",
        "label":         "GIÂY 45-60",
        "goal":          "Để lại dư âm + kéo sang tập sau",
        "target_emotions": ["hy_vong", "to_mo", "thuoc_ve"],
        "shock_label":   "HẠ NHIỆT + HOOK TIẾP THEO",
        "viewer_thought": "Tao muốn xem thêm",
        "brain_layer":   "human",
        "brain_label":   "Tầng Con người — quyết định: subscribe / share / comment",
        "technique":     "Cliffhanger nhẹ / câu hỏi bỏ ngỏ / gợi ý tập sau",
        "color":         "#4ade80",
    },
]


# ─── Cảm xúc theo giai đoạn Dòng Thời Gian ──────────────────────────────────

STAGE_EMOTIONS: dict[str, dict] = {

    "khai_sinh": {
        "dominant":  ["to_mo", "ngac_nhien", "hy_vong"],
        "secondary": ["hoi_hop"],
        "avoid":     ["phan_no", "lo_lang", "tuc_gian"],
        "note": (
            "Khán giả chưa đủ loyalty để chịu đựng cảm xúc nặng. "
            "Cảm xúc phải nhẹ, dễ chịu, kỳ diệu — như Vườn Địa Đàng."
        ),
        "biblical_parallel": "Sự Sáng Tạo — ánh sáng đầu tiên, mọi thứ còn nguyên vẹn",
        "color": "#4ade80",
    },

    "sa_nga": {
        "dominant":  ["phan_no", "lo_lang", "hoi_hop"],
        "secondary": ["tuc_gian", "xuc_dong"],
        "avoid":     ["ngac_nhien", "hy_vong", "thuoc_ve"],
        "note": (
            "VIEW SPIKE CAO NHẤT — não người được lập trình để chú ý đến nguy hiểm. "
            "Cảm xúc phải SHOCK, không thể nhìn đi chỗ khác. "
            "Chia phe, tranh luận bùng nổ — comment section là chiến trường. "
            "KHÔNG cho giải quyết — xung đột phải ở đỉnh điểm khi tập kết thúc."
        ),
        "biblical_parallel": "Sa Ngã — Adam Eva ăn trái cấm, con rắn xuất hiện, Địa Đàng sụp đổ",
        "color": "#ef4444",
    },

    "dong_hoang": {
        "dominant":  ["lo_lang", "tuc_gian", "phan_no"],
        "secondary": ["hoi_hop", "xuc_dong"],
        "avoid":     ["ngac_nhien", "hy_vong", "truyen_cam_hung"],
        "note": (
            "GIÁ TRỊ NHẤT về loyalty — đau thật, không giả tạo. "
            "View có thể thấp hơn Sa Ngã — nhưng người ở lại là fan có backbone thật. "
            "Cảm xúc nặng = loyalty sâu nhất. "
            "KHÔNG cho hy vọng dễ dàng — 40 năm Đồng Hoang không được rút ngắn."
        ),
        "biblical_parallel": "40 năm Đồng Hoang — đau thật, không có lối tắt, chỉ có kiên trì",
        "color": "#f97316",
    },

    "troi_day": {
        "dominant":  ["hoi_hop", "tu_hao", "hy_vong"],
        "secondary": ["to_mo", "truyen_cam_hung"],
        "avoid":     ["hoai_niem", "phan_no"],
        "note": (
            "[LEGACY] Khán giả đang xây kỳ vọng. "
            "Mỗi chiến thắng nhỏ = dopamine loop. "
            "Đây là giai đoạn loyalty được trồng."
        ),
        "biblical_parallel": "Dân Israel ra khỏi Ai Cập — tự do + phía trước là đất hứa",
        "color": "#60a5fa",
    },

    "cuc_thinh": {
        "dominant":  ["thuoc_ve", "tu_hao", "hoai_niem"],
        "secondary": ["truyen_cam_hung", "hoi_hop"],
        "avoid":     ["lo_lang", "tuc_gian"],
        "note": (
            "Community mạnh nhất ở đây. "
            "Khán giả cảm thấy mình là 1 phần của điều gì đó lớn. "
            "Share rate cao — họ muốn người khác biết họ thuộc về Vũ trụ này. "
            "Nhưng phải cài mầm bất ổn ở 80% giai đoạn — không được để đứng yên."
        ),
        "biblical_parallel": "Thời vua Solomon — đỉnh cao thịnh vượng và trí tuệ",
        "color": "#fbbf24",
    },

    "phuc_sinh": {
        "dominant":  ["ngac_nhien", "tu_hao", "truyen_cam_hung"],
        "secondary": ["xuc_dong", "hy_vong"],
        "avoid":     ["phan_no", "tuc_gian"],
        "note": (
            "Share rate CAO NHẤT toàn bộ Dòng Thời Gian. "
            "Transformation phải THẤY ĐƯỢC bằng hình ảnh. "
            "Payoff cảm xúc cho loyalty trong giai đoạn Đồng Hoang."
        ),
        "biblical_parallel": "Phục Sinh — từ mộ phần vươn lên, không ai tin nhưng sự thật tự hiện ra",
        "color": "#a78bfa",
    },

    "khai_huyen": {
        "dominant":  ["xuc_dong", "thuoc_ve", "hoai_niem"],
        "secondary": ["tu_hao", "truyen_cam_hung"],
        "avoid":     ["phan_no", "tuc_gian", "lo_lang"],
        "note": (
            "Cảm xúc KẾT THÚC CÓ NGHỆ THUẬT — không phải buồn, mà là biết ơn và hoàn mãn. "
            "Khán giả phải cảm thấy hành trình này XỨng đáng với thời gian họ bỏ ra. "
            "Share rate cao vì muốn giới thiệu cho người khác trải nghiệm trọn vẹn. "
            "Kết thúc một chu kỳ, mở ra tiềm năng cho hành trình mới."
        ),
        "biblical_parallel": "Khải Huyền — Trời cũ Đất cũ qua đi, Trời mới Đất mới xuất hiện",
        "color": "#8b5cf6",
    },

    "bien_co": {
        "dominant":  ["lo_lang", "tuc_gian", "phan_no"],
        "secondary": ["hoi_hop", "xuc_dong"],
        "avoid":     ["ngac_nhien_nhe", "hy_vong_de_dai"],
        "note": (
            "[LEGACY] GIÁ TRỊ NHẤT về cảm xúc — đau thật, không giả tạo. "
            "Tương đương dong_hoang trong hệ thống mới."
        ),
        "biblical_parallel": "40 năm Đồng Hoang — đau thật, không có lối tắt",
        "color": "#f87171",
    },
}


# ─── 5 Câu hỏi thiết kế cảm xúc ──────────────────────────────────────────────

FIVE_QUESTIONS = [
    "Cảm xúc CHỦ ĐẠO của tập này là gì? (phải khớp với giai đoạn Dòng Thời Gian hiện tại)",
    "Cảm xúc đó xuất hiện ở GIÂY NÀO trong video? (0-3 / 3-10 / 10-30 / 30-45 / 45-60)",
    "Cảm xúc đó được KÍCH HOẠT bằng gì? (hình ảnh cụ thể / âm thanh / lời thoại / im lặng)",
    "Cảm xúc đó dẫn đến HÀNH VI gì của khán giả? (xem tiếp / comment / share / subscribe)",
    "Cảm xúc này có KHỚP với giai đoạn Dòng Thời Gian hiện tại không? (bắt buộc: Có)",
]


# ─── Core: build orchestrator block ──────────────────────────────────────────

def get_emotion_block(db: Session, universe_id: int) -> str:
    """
    Returns the BẢN ĐỒ CẢM XÚC block to inject into the Orchestrator user message.

    Stage-aware: dominant emotions shift based on current MacroArc stage.
    Always includes: 3-layer brain model + video timeline + 5 questions.
    Placed in USER MESSAGE — it's a design specification, not a hard system rule.
    """
    from models.universe import Universe, MacroArc
    universe = db.query(Universe).filter(Universe.id == universe_id).first()
    if not universe:
        return ""

    macro = db.query(MacroArc).filter(MacroArc.universe_id == universe_id).first()
    stage = macro.current_stage.value if macro else "khai_sinh"

    stage_data = STAGE_EMOTIONS.get(stage, STAGE_EMOTIONS["khai_sinh"])
    dominant_emotions = stage_data["dominant"]
    avoid_emotions    = stage_data["avoid"]

    # Format dominant emotion details
    dom_lines = []
    for key in dominant_emotions:
        em = CORE_EMOTIONS.get(key)
        if em:
            dom_lines.append(
                f"  {em['emoji']} {em['label']} — \"{em['viewer_thought']}\"\n"
                f"     Hành vi: {em['behavior_label']}\n"
                f"     Trigger: {em['trigger']}"
            )

    avoid_labels = [
        f"{CORE_EMOTIONS[k]['emoji']} {CORE_EMOTIONS[k]['label']}"
        for k in avoid_emotions if k in CORE_EMOTIONS
    ]

    # Format video timeline
    timeline_lines = []
    for t in VIDEO_TIMELINE:
        em_labels = " + ".join(
            CORE_EMOTIONS[k]["label"] for k in t["target_emotions"] if k in CORE_EMOTIONS
        )
        timeline_lines.append(
            f"  [{t['label']}] [{t['brain_label'].split('—')[0].strip()}]\n"
            f"     Mục tiêu: {t['goal']}\n"
            f"     Cảm xúc: {em_labels} → \"{t['viewer_thought']}\"\n"
            f"     Kỹ thuật: {t['technique']}"
        )

    lines = [
        "══════════════════════════════════════════════════════════════════",
        "BẢN ĐỒ CẢM XÚC — EMOTION DESIGN LAYER",
        "══════════════════════════════════════════════════════════════════",
        "",
        "TRIẾT LÝ:",
        "  Hệ thống không sinh nội dung — hệ thống thiết kế TRẢI NGHIỆM CẢM XÚC.",
        "  Khán giả không xem video — họ SỐNG QUA 1 cảm xúc thật trong 60 giây.",
        "  → Họ quay lại không vì nội dung hay, mà vì muốn cảm xúc đó một lần nữa.",
        "",
        f"GIAI ĐOẠN HIỆN TẠI: [{stage.upper()}]",
        f"  {stage_data['note']}",
        f"  ✦ Kinh Thánh: {stage_data['biblical_parallel']}",
        "",
        "CẢM XÚC CHỦ ĐẠO (phải có ít nhất 1 trong kịch bản):",
        *dom_lines,
        "",
        "CẢM XÚC CẦN TRÁNH (kích hoạt sai sẽ phá arc):",
        f"  ⛔ {' | '.join(avoid_labels) if avoid_labels else 'Không có'}",
        "",
        "BẢN ĐỒ THEO TỪNG GIÂY (video 60 giây chuẩn):",
        *timeline_lines,
        "",
        "5 CÂU HỎI THIẾT KẾ CẢM XÚC (Agent phải trả lời bằng cách tích hợp vào kịch bản):",
    ]
    for i, q in enumerate(FIVE_QUESTIONS, 1):
        lines.append(f"  {i}. {q}")

    lines += [
        "",
        "QUAN TRỌNG:",
        "  - Mỗi scene trong timeline JSON phải có `emotion_target` (cảm xúc mục tiêu)",
        "  - Mỗi scene phải có `emotion_trigger` (hình ảnh / âm thanh / lời thoại / im lặng)",
        "  - Cảm xúc ở GIÂY 0-3 phải đánh vào TẦM BÒ SÁT — phản xạ, không cần suy nghĩ",
        "  - Cảm xúc ở GIÂY 45-60 phải kích hoạt TẦM CON NGƯỜI — để họ quyết định hành động",
        "══════════════════════════════════════════════════════════════════",
    ]

    return "\n".join(lines)


def get_emotion_map(db: Session, universe_id: int) -> dict:
    """
    API response: full emotion map for current universe context.
    Used by frontend to display the emotion design panel in Orchestrator.
    """
    from models.universe import Universe, MacroArc
    universe = db.query(Universe).filter(Universe.id == universe_id).first()
    if not universe:
        return {}

    macro = db.query(MacroArc).filter(MacroArc.universe_id == universe_id).first()
    stage = macro.current_stage.value if macro else "khai_sinh"

    stage_data = STAGE_EMOTIONS.get(stage, STAGE_EMOTIONS["khai_sinh"])

    # Enrich all emotions with is_dominant / is_avoid flags
    emotions_out = []
    for key, em in CORE_EMOTIONS.items():
        emotions_out.append({
            **em,
            "key":          key,
            "is_dominant":  key in stage_data["dominant"],
            "is_secondary": key in stage_data.get("secondary", []),
            "is_avoid":     key in stage_data["avoid"],
        })

    return {
        "stage":             stage,
        "stage_note":        stage_data["note"],
        "biblical_parallel": stage_data["biblical_parallel"],
        "stage_color":       stage_data["color"],
        "dominant_keys":     stage_data["dominant"],
        "secondary_keys":    stage_data.get("secondary", []),
        "avoid_keys":        stage_data["avoid"],
        "emotions":          emotions_out,
        "video_timeline":    VIDEO_TIMELINE,
        "five_questions":    FIVE_QUESTIONS,
        "all_stages":        {
            k: {
                "dominant":  v["dominant"],
                "avoid":     v["avoid"],
                "note":      v["note"],
                "color":     v["color"],
            }
            for k, v in STAGE_EMOTIONS.items()
        },
    }
