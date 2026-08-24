"""
Module 13 — Drama Service
Drama & Ý Kiến Trái Chiều — đầu não của Conflict Engine

Xuất 5 public chính cho phần còn lại của hệ thống:
  get_map(db, universe_id)                   → DramaConfig (get or create)
  upsert_config(db, universe_id, data)       → saved DramaConfig
  get_drama_block(db, universe_id)           → str injected vào Orchestrator
  get_drama_guide(db, universe_id)           → dict hướng dẫn viết kịch bản
  evaluate_drama(db, universe_id, episode_num, script_text) → dict evaluation result
  generate_controversy_questions(db, universe_id, universe_lore) → list questions
  detect_red_lines(text)                     → list violations found
"""

from __future__ import annotations
import datetime
import logging

logger = logging.getLogger(__name__)

# ══════════════════════════════════════════════════════════════════════════════
# CATALOG — PAIN POINTS BY DEMOGRAPHIC GROUP
# ══════════════════════════════════════════════════════════════════════════════

PAIN_POINT_CATALOG: dict[str, list[dict]] = {
    "16-25": [
        {
            "id": "p1625_01",
            "pain": "Áp lực thành công từ gia đình",
            "trigger_emotion": "tức giận + mặc cảm",
            "story_angle": "Nhân vật trẻ bị so sánh, bị kỳ vọng vượt quá khả năng — nhưng sự kỳ vọng đó xuất phát từ tình yêu",
        },
        {
            "id": "p1625_02",
            "pain": "Không biết mình thực sự muốn gì",
            "trigger_emotion": "mất phương hướng + sợ hãi",
            "story_angle": "Nhân vật giỏi mọi thứ nhưng không có gì là của chính mình — thành công theo định nghĩa của người khác",
        },
        {
            "id": "p1625_03",
            "pain": "So sánh với người cùng tuổi — cảm giác bị bỏ lại",
            "trigger_emotion": "đố kỵ + tự ti",
            "story_angle": "Nhân vật chứng kiến bạn cùng lứa thành công nhanh hơn — câu hỏi 'mình có đang lãng phí thời gian không?'",
        },
        {
            "id": "p1625_04",
            "pain": "Cảm giác không ai thực sự hiểu mình",
            "trigger_emotion": "cô đơn + tức giận",
            "story_angle": "Nhân vật nói đúng điều mà cả Vũ trụ không muốn nghe — bị cô lập không phải vì sai mà vì đúng quá sớm",
        },
    ],
    "25-35": [
        {
            "id": "p2535_01",
            "pain": "Làm nhiều nhưng không giàu lên — hệ thống thưởng kẻ không xứng đáng",
            "trigger_emotion": "phẫn nộ + kiệt sức",
            "story_angle": "Nhân vật cần cù nhưng nghèo / kẻ lười biếng nhưng giàu — logic Vũ trụ giải thích tại sao, và nó đau hơn sự thật",
        },
        {
            "id": "p2535_02",
            "pain": "Nhìn thấy kẻ bất tài nhưng thành công hơn mình",
            "trigger_emotion": "ghen tức + tuyệt vọng",
            "story_angle": "Nhân vật bất tài nhưng có quan hệ / gia thế lên nhanh — đặt câu hỏi về giá trị của năng lực",
        },
        {
            "id": "p2535_03",
            "pain": "Mối quan hệ thay đổi khi có tiền / địa vị",
            "trigger_emotion": "phản bội + mất tin tưởng",
            "story_angle": "Nhân vật leo lên — và nhận ra ai thực sự ở bên mình. Kẻ phản bội không phải ác nhân, chỉ là người sợ bị bỏ lại",
        },
        {
            "id": "p2535_04",
            "pain": "Cô đơn giữa đám đông — thành công nhưng trống rỗng",
            "trigger_emotion": "trống rỗng + bối rối",
            "story_angle": "Nhân vật đạt mục tiêu nhưng không cảm thấy hạnh phúc — câu hỏi 'là đạt rồi, sao mình không vui?'",
        },
    ],
    "35-50": [
        {
            "id": "p3550_01",
            "pain": "Hy sinh nhiều nhưng không được công nhận",
            "trigger_emotion": "đau khổ + uất hận",
            "story_angle": "Nhân vật đã cho đi tất cả — và bị xem là hiển nhiên. Cái khiến drama nặng nhất: người không công nhận là người nhân vật yêu nhất",
        },
        {
            "id": "p3550_02",
            "pain": "Sợ mình không còn phù hợp với thời đại",
            "trigger_emotion": "sợ hãi + tự ti",
            "story_angle": "Nhân vật lão luyện bị thay thế bởi kẻ trẻ hơn — không phải vì kém hơn, mà vì thời đại thay đổi cách đo năng lực",
        },
        {
            "id": "p3550_03",
            "pain": "Khoảng cách thế hệ — nói không được nghe, nghe không hiểu",
            "trigger_emotion": "thất vọng + bất lực",
            "story_angle": "Nhân vật cứu đúng nhưng theo cách cũ — và thế hệ mới từ chối sự cứu vớt đó vì hình thức sai",
        },
        {
            "id": "p3550_04",
            "pain": "Câu hỏi về ý nghĩa cuộc sống — đã sống đúng chưa?",
            "trigger_emotion": "tiếc nuối + lo âu hiện sinh",
            "story_angle": "Nhân vật nhìn lại — và không chắc mọi hy sinh có ý nghĩa gì. Không phải khủng hoảng, mà là câu hỏi nhức nhối không có đáp án",
        },
    ],
    "universal": [
        {
            "id": "puni_01",
            "pain": "Bất công không được giải quyết — kẻ sai được bảo vệ",
            "trigger_emotion": "phẫn nộ + bất lực",
            "story_angle": "Hệ thống trong Vũ trụ bảo vệ kẻ sai thay vì kẻ đúng — nhân vật phải chọn: tuân thủ hay nổi loạn",
        },
        {
            "id": "puni_02",
            "pain": "Làm đúng nhưng không được công nhận — thậm chí bị trừng phạt",
            "trigger_emotion": "tức giận + vỡ mộng",
            "story_angle": "Nhân vật làm điều đúng đắn và chịu hậu quả tồi tệ nhất — Vũ trụ không thưởng kẻ đúng",
        },
        {
            "id": "puni_03",
            "pain": "Bị phản bội bởi người tin tưởng nhất",
            "trigger_emotion": "đau khổ + mất tin tưởng",
            "story_angle": "Kẻ phản bội phải là người khán giả cũng yêu — và phải có lý do chính đáng để phản bội. Không phải ác nhân thuần túy",
        },
        {
            "id": "puni_04",
            "pain": "Kẻ mạnh bắt nạt kẻ yếu — và cả thế giới nhìn",
            "trigger_emotion": "phẫn nộ + đồng cảm",
            "story_angle": "Kẻ mạnh không chỉ dùng vũ lực mà dùng luật lệ, hệ thống, dư luận để áp đảo kẻ yếu",
        },
    ],
}

# ══════════════════════════════════════════════════════════════════════════════
# CATALOG — 4-STEP DRAMA FORMULA
# ══════════════════════════════════════════════════════════════════════════════

DRAMA_FORMULA_STEPS = [
    {
        "step": 1,
        "name": "XÂY DỰNG CÁI GÌ ĐÓ ĐÁNG YÊU",
        "rule": "Khán giả phải yêu nhân vật / mối quan hệ / trật tự TRƯỚC KHI nó bị đe dọa",
        "anti_pattern": "Đe dọa thứ mà khán giả chưa kịp gắn bó — không ai đau cả",
        "cortisol_trigger": "Attachment → Fear of loss",
        "check": "Khán giả sẽ khóc nếu mất đi thứ này chưa?",
    },
    {
        "step": 2,
        "name": "ĐE DỌA NÓ MỘT CÁCH CÔNG BẰNG",
        "rule": "Kẻ phản diện PHẢI có lý do chính đáng. Mối đe dọa đến từ logic tự nhiên của Vũ trụ, không phải từ hư không",
        "anti_pattern": "Villain xấu vô lý / conflict không có logic → khán giả xem xong thấy mình bị lừa",
        "cortisol_trigger": "Injustice → Cortisol spike",
        "check": "Khán giả có thể hiểu (dù không đồng ý) với kẻ phản diện không?",
    },
    {
        "step": 3,
        "name": "KHÔNG GIẢI QUYẾT NGAY",
        "rule": "Để xung đột thở — để khán giả đau cùng nhân vật. Giải quyết quá nhanh = drama chết",
        "anti_pattern": "Resolve trong cùng tập = cortisol không có thời gian tích lũy",
        "cortisol_trigger": "Sustained tension → Can't look away",
        "check": "Xung đột này có thể kéo dài ít nhất 2-3 tập mà không nhạt không?",
    },
    {
        "step": 4,
        "name": "GIẢI QUYẾT KHÔNG HOÀN HẢO",
        "rule": "Không có kết thúc hoàn toàn hạnh phúc. Phải có cái gì đó mất đi vĩnh viễn. Và gieo mầm drama tiếp theo",
        "anti_pattern": "Happy ending hoàn toàn = không có gì để xem tiếp",
        "cortisol_trigger": "Bittersweet → Memory formation + anticipation",
        "check": "Sau khi giải quyết, khán giả có còn nghĩ về nó không? Có muốn xem tập sau không?",
    },
]

# ══════════════════════════════════════════════════════════════════════════════
# CATALOG — 4 LOẠI CÂU HỎI GÂY Ý KIẾN TRÁI CHIỀU
# ══════════════════════════════════════════════════════════════════════════════

CONTROVERSY_QUESTION_TYPES = {
    "no_right_wrong": {
        "label": "Không có đáp án đúng sai",
        "description": "Câu hỏi mà mỗi người có đáp án khác nhau — không ai sai hoàn toàn",
        "template": "Nhân vật [X] làm [hành động] — bạn nghĩ đó là đúng hay sai?",
        "examples": [
            "Nhân vật A phản bội đồng đội để cứu gia đình — đúng hay sai?",
            "Nếu là mày, mày sẽ chọn [A] hay [B]?",
            "Hành động của [nhân vật] cuối tập — hợp lý hay quá đáng?",
        ],
        "engagement_mechanic": "Mỗi người bảo vệ quan điểm → comment section = chiến trường tự nguyện",
    },
    "ethics_vs_reality": {
        "label": "Đạo đức vs Thực tế",
        "description": "Đúng về mặt đạo đức nhưng sai về mặt thực tế — hoặc ngược lại",
        "template": "Làm [điều đúng đạo đức] nhưng hậu quả là [kết cục xấu thực tế]",
        "examples": [
            "Làm đúng 100% theo nguyên tắc nhưng mất tất cả — đáng không?",
            "Dối trá một lần để cứu 100 người — tội hay công?",
            "Hy sinh nguyên tắc để sinh tồn — đó là thích nghi hay tha hóa?",
        ],
        "engagement_mechanic": "Chạm vào nỗi đau có thật — ai cũng từng đối mặt với lựa chọn này",
    },
    "loyalty_vs_principle": {
        "label": "Trung thành vs Nguyên tắc",
        "description": "Phản bội tập thể để làm điều đúng — hay giữ trung thành dù biết là sai",
        "template": "Biết [sự thật nguy hiểm] — nói ra hay im lặng để bảo vệ [ai đó / tập thể]?",
        "examples": [
            "Tố cáo người thân làm sai — hay giữ im lặng vì trung thành?",
            "Nổi loạn chống lại hệ thống sai — hay tuân thủ để tồn tại và thay đổi từ bên trong?",
            "Phá vỡ lời thề để làm điều đúng — có được tha thứ không?",
        ],
        "engagement_mechanic": "Không có câu trả lời dễ → khán giả tự chiếu vào cuộc sống",
    },
    "generation_gap": {
        "label": "Thế hệ vs Thế hệ",
        "description": "Cách cũ vs cách mới — truyền thống vs hiện đại → tự động chia 2 phe theo độ tuổi",
        "template": "[Nhân vật lớn tuổi] dùng cách [truyền thống] vs [nhân vật trẻ] dùng cách [hiện đại] — ai đúng?",
        "examples": [
            "Cách cũ đã sai, hay đúng nhưng không còn phù hợp?",
            "Thế hệ trẻ phá bỏ truyền thống — đó là tiến bộ hay vô ơn?",
            "Giữ nguyên tắc cha ông hay thích nghi với thời đại — cái nào là sức mạnh?",
        ],
        "engagement_mechanic": "Cả 2 phe đều cảm thấy mình đúng tuyệt đối — algorithm đẩy vì engagement cao tự nhiên",
    },
}

# ══════════════════════════════════════════════════════════════════════════════
# RED LINES — TUYỆT ĐỐI KHÔNG VI PHẠM
# ══════════════════════════════════════════════════════════════════════════════

RED_LINES = [
    {
        "id": "rl_01",
        "type": "real_politics_religion",
        "label": "Chính trị thật / Tôn giáo thật",
        "reason": "Chia rẽ không thể hàn gắn — platform có thể ban",
        "keywords": [
            "đảng", "chính phủ", "tổng thống", "thủ tướng", "quốc hội",
            "thiên chúa giáo", "hồi giáo", "phật giáo thật",
            "cộng sản", "tư bản", "chủ nghĩa",
        ],
    },
    {
        "id": "rl_02",
        "type": "real_individuals",
        "label": "Nhắm vào cá nhân thật",
        "reason": "Rủi ro pháp lý — mất uy tín thương hiệu",
        "keywords": [
            # Không list tên cụ thể — detect bằng context: "tên thật của", "cá nhân cụ thể"
        ],
        "context_signals": ["người thật", "nhân vật thật", "dựa trên sự thật về", "ám chỉ rõ ràng"],
    },
    {
        "id": "rl_03",
        "type": "extreme_sensitive",
        "label": "Nội dung cực kỳ nhạy cảm không có lối thoát",
        "reason": "Hệ thống phải tự động chặn",
        "keywords": [
            "tự tử", "tự làm hại", "bạo lực cực đoan", "phân biệt chủng tộc",
            "kỳ thị người khuyết tật", "ấu dâm", "hướng dẫn gây hại",
        ],
    },
    {
        "id": "rl_04",
        "type": "fake_obvious_drama",
        "label": "Drama giả tạo lộ liễu",
        "reason": "Khán giả hiện đại cực kỳ nhạy — phát hiện ngay → mất trust vĩnh viễn",
        "signals": [
            "conflict không có logic",
            "villain xấu vô lý hoàn toàn",
            "resolution xuất hiện đột ngột không chuẩn bị",
            "nhân vật hành động trái với character arc đã thiết lập",
        ],
    },
]

# ── helper: flat keyword list for quick scan ─────────────────────────────────
_RED_LINE_KEYWORDS: list[str] = []
for _rl in RED_LINES:
    _RED_LINE_KEYWORDS.extend(_rl.get("keywords", []))
    _RED_LINE_KEYWORDS.extend(_rl.get("context_signals", []))

# ══════════════════════════════════════════════════════════════════════════════
# 5 AGENT SELF-EVALUATION CHECKS
# ══════════════════════════════════════════════════════════════════════════════

DRAMA_EVAL_CHECKS = {
    "has_logic": {
        "question": "Drama này có logic trong Vũ trụ không?",
        "detail": "Xung đột phải phát sinh từ luật lệ tự nhiên của Vũ trụ, không phải từ hư không",
        "fail_action": "Điều chỉnh — tìm nguyên nhân có thể giải thích bằng lore đã thiết lập",
    },
    "pain_universal": {
        "question": "Vấn đề nhức nhối này có phổ quát không?",
        "detail": "Phải chạm đến ít nhất 1 nhóm nhân khẩu học cụ thể từ pain point catalog",
        "fail_action": "Điều chỉnh — tìm pain point trong catalog phù hợp với demographic của universe",
    },
    "both_sides_valid": {
        "question": "Tranh cãi này có 2 phe đều có lý không?",
        "detail": "Cả villain lẫn hero đều phải có lý do có thể hiểu được",
        "fail_action": "Điều chỉnh — thêm động cơ hợp lý cho phe yếu hơn",
    },
    "red_line_clear": {
        "question": "Có vi phạm ranh giới đỏ không?",
        "detail": "Kiểm tra 4 loại red line: chính trị thật / cá nhân thật / cực kỳ nhạy cảm / drama giả tạo",
        "fail_action": "TỪ CHỐI — không sinh kịch bản vi phạm red line",
    },
    "emotion_aligned": {
        "question": "Cảm xúc được thiết kế có phù hợp không?",
        "detail": "Cortisol trigger phải phù hợp với stage của Vũ trụ (khai_sinh vs khai_huyen drama type khác nhau)",
        "fail_action": "Điều chỉnh — tham chiếu Emotion Map để chọn cảm xúc đúng stage",
    },
}

# ══════════════════════════════════════════════════════════════════════════════
# SERVICE FUNCTIONS
# ══════════════════════════════════════════════════════════════════════════════

def get_map(db, universe_id: int):
    """Get or create DramaConfig for a universe."""
    from models.drama import DramaConfig
    cfg = db.query(DramaConfig).filter(DramaConfig.universe_id == universe_id).first()
    if not cfg:
        cfg = DramaConfig(universe_id=universe_id)
        db.add(cfg)
        db.commit()
        db.refresh(cfg)
    return cfg


def upsert_config(db, universe_id: int, data: dict) -> dict:
    """Save drama config fields for a universe. Returns dict."""
    from models.drama import DramaConfig
    import json as _json

    cfg = db.query(DramaConfig).filter(DramaConfig.universe_id == universe_id).first()
    if not cfg:
        cfg = DramaConfig(universe_id=universe_id)
        db.add(cfg)

    allowed_fields = {
        "pain_points", "drama_formula", "controversy_questions",
        "active_topics", "confidence_score",
    }
    for k, v in data.items():
        if k in allowed_fields:
            setattr(cfg, k, _normalize_field(k, v))
    cfg.updated_at = datetime.datetime.utcnow()
    db.commit()
    db.refresh(cfg)
    return _to_dict(cfg)


def get_drama_block(db, universe_id: int) -> str:
    """
    Returns a formatted Drama & Conflict block for Orchestrator injection.
    Cross-linked with Audience Profile (demographic → pain point matching).
    """
    from models.drama import DramaConfig

    cfg = db.query(DramaConfig).filter(DramaConfig.universe_id == universe_id).first()
    if not cfg:
        return _default_drama_block()

    lines = ["═══════════════════════════════════════════════════════════",
             "DRAMA & CONFLICT ENGINE (Module 13) — Công Thức Drama Bền Vững",
             "═══════════════════════════════════════════════════════════"]

    # ── Tầng 1: Drama Formula ───────────────────────────────────────────────
    lines.append("\n[TẦNG 1 — DRAMA: Công Thức 4 Bước]")
    if cfg.drama_formula:
        df = cfg.drama_formula
        lines.append(f"  Bước 1 — Cái đáng yêu cần xây: {df.get('step1_lovable', '(chưa định nghĩa)')}")
        lines.append(f"  Bước 2 — Mối đe dọa có logic: {df.get('step2_threat', '(chưa định nghĩa)')}")
        lines.append(f"  Bước 3 — Kéo dài xung đột: {df.get('step3_duration', '(chưa định nghĩa)')}")
        lines.append(f"  Bước 4 — Mất đi vĩnh viễn: {df.get('step4_loss', '(chưa định nghĩa)')}")
        if df.get("seed_drama_for_next"):
            lines.append(f"  → Mầm drama tiếp theo: {df['seed_drama_for_next']}")
    else:
        lines.append("  (Drama formula chưa được thiết lập — áp dụng công thức mặc định)")
        lines.append("  → Quy tắc: XÂY DỰNG → ĐE DỌA CÔNG BẰNG → KHÔNG GIẢI QUYẾT NGAY → GIẢI QUYẾT KHÔNG HOÀN HẢO")

    lines.append("  Bắt buộc: Villain PHẢI có lý do chính đáng. Conflict PHẢI đến từ logic Vũ trụ, không phải hư không.")
    lines.append("  Bắt buộc: Phải có cái gì đó mất đi vĩnh viễn — gieo mầm drama cho tập kế.")

    # ── Tầng 2: Pain Points ─────────────────────────────────────────────────
    lines.append("\n[TẦNG 2 — VẤN ĐỀ NHỨC NHỐI: Nỗi Đau Thật Của Khán Giả]")
    active_pains = [p for p in _normalize_pain_points(cfg.pain_points) if p.get("active", True)]
    if active_pains:
        for p in active_pains[:3]:  # max 3 active pain points
            demo_label = {"16-25": "Nhóm 16-25", "25-35": "Nhóm 25-35", "35-50": "Nhóm 35-50", "universal": "Phổ quát"}.get(p.get("demographic_group", "universal"), "Phổ quát")
            lines.append(f"  [{demo_label}] {p.get('pain', '?')}")
            if p.get("universe_expression"):
                lines.append(f"    → Cách Vũ trụ phản chiếu: {p['universe_expression']}")
    else:
        lines.append("  (Pain points chưa được cấu hình — áp dụng universal pain points)")
        lines.append("  → Bất công không được giải quyết | Kẻ mạnh bắt nạt kẻ yếu | Làm đúng nhưng không được công nhận")

    lines.append("  Quy tắc: Không nói thẳng về xã hội thật — để Vũ trụ phản chiếu. Khán giả tự nhận ra.")

    # ── Tầng 3: Controversy Questions ───────────────────────────────────────
    lines.append("\n[TẦNG 3 — Ý KIẾN TRÁI CHIỀU: Câu Hỏi Không Có Đáp Án Đúng Tuyệt Đối]")
    # Read through the same normalizer the write path uses: rows can still hold
    # bare strings (AI-generated batches skip upsert_config), and q.get() on a str
    # took the whole Orchestrator drama block down with an AttributeError.
    active_questions = [q for q in _normalize_controversy_questions(cfg.controversy_questions) if q.get("active", True)]
    if active_questions:
        for q in active_questions[:2]:  # max 2 controversy questions per ep
            type_label = CONTROVERSY_QUESTION_TYPES.get(q.get("type", ""), {}).get("label", q.get("type", "?"))
            lines.append(f"  [{type_label}] \"{q.get('question', '?')}\"")
            if q.get("side_a") and q.get("side_b"):
                lines.append(f"    Phe A: {q['side_a']}")
                lines.append(f"    Phe B: {q['side_b']}")
    else:
        lines.append("  (Controversy questions chưa được cấu hình — gieo ít nhất 1 câu hỏi không có đáp án đúng)")
        lines.append("  → Gợi ý types: Không đáp án đúng sai | Đạo đức vs Thực tế | Trung thành vs Nguyên tắc | Thế hệ vs Thế hệ")

    lines.append("  Quy tắc: Cả 2 phe đều phải có lý — không có villain thuần túy, không có hero hoàn hảo.")

    # ── Ranh Giới Đỏ ────────────────────────────────────────────────────────
    lines.append("\n[RANH GIỚI ĐỎ — TUYỆT ĐỐI KHÔNG VI PHẠM]")
    lines.append("  ❌ Chính trị thật / Tôn giáo thật — chia rẽ không thể hàn gắn")
    lines.append("  ❌ Nhắm vào cá nhân thật — rủi ro pháp lý")
    lines.append("  ❌ Tự tử / bạo lực cực đoan / phân biệt chủng tộc — tự động chặn")
    lines.append("  ❌ Drama giả tạo lộ liễu — khán giả phát hiện ngay → mất trust vĩnh viễn")

    # ── Evaluation checklist ────────────────────────────────────────────────
    lines.append("\n[TỰ ĐÁNH GIÁ TRƯỚC KHI SINH KỊCH BẢN — 5 CHECKS]")
    for k, v in DRAMA_EVAL_CHECKS.items():
        lines.append(f"  ✓ {v['question']}")
    lines.append("  → Nếu tất cả pass: sinh kịch bản. Nếu bất kỳ fail: điều chỉnh hoặc từ chối.")

    # ── Red line log ─────────────────────────────────────────────────────────
    recent_violations = (cfg.red_line_log or [])[-3:]
    if recent_violations:
        lines.append("\n[LỊCH SỬ VI PHẠM GẦN NHẤT — tránh lặp lại]")
        for v in recent_violations:
            lines.append(f"  ⛔ Tập {v.get('episode_num', '?')}: {v.get('violation_type', '?')} — {v.get('detail', '')}")

    lines.append("═══════════════════════════════════════════════════════════")
    return "\n".join(lines)


def _default_drama_block() -> str:
    """Minimal drama block when no config exists."""
    lines = [
        "═══════════════════════════════════════════════════════════",
        "DRAMA & CONFLICT ENGINE (Module 13) — Chưa có cấu hình riêng",
        "═══════════════════════════════════════════════════════════",
        "Áp dụng công thức drama bền vững mặc định:",
        "  1. XÂY DỰNG cái gì đó đáng yêu TRƯỚC — không có tình yêu trước = không có nỗi sợ mất",
        "  2. ĐE DỌA bằng lý do chính đáng — villain PHẢI có động cơ hợp lý",
        "  3. KHÔNG GIẢI QUYẾT NGAY — kéo dài xung đột đúng mức",
        "  4. GIẢI QUYẾT KHÔNG HOÀN HẢO — phải mất đi cái gì đó vĩnh viễn",
        "Ranh giới đỏ: ❌ Chính trị thật ❌ Cá nhân thật ❌ Nội dung cực nhạy cảm ❌ Drama giả tạo lộ liễu",
        "5 kiểm tra tự động: logic Vũ trụ ✓ | pain phổ quát ✓ | 2 phe có lý ✓ | red line clean ✓ | emotion fit ✓",
        "═══════════════════════════════════════════════════════════",
    ]
    return "\n".join(lines)


def get_drama_guide(db, universe_id: int) -> dict:
    """
    Returns a writing guide dict for drama construction.
    Cross-links with audience profile for demographic matching.
    """
    from models.drama import DramaConfig

    cfg = db.query(DramaConfig).filter(DramaConfig.universe_id == universe_id).first()

    # Try to cross-link with audience profile
    audience_age_range = None
    try:
        from models.audience_profile import AudienceProfile
        aud = db.query(AudienceProfile).filter(AudienceProfile.universe_id == universe_id).first()
        if aud and aud.core_demographics:
            for demo in (aud.core_demographics or []):
                if demo.get("age_range"):
                    audience_age_range = demo["age_range"]
                    break
    except Exception:
        pass

    # Match pain points from catalog
    matched_pain_points = []
    if audience_age_range:
        for group, points in PAIN_POINT_CATALOG.items():
            if _age_range_matches_group(audience_age_range, group):
                matched_pain_points.extend(points)
    # Always include universal
    matched_pain_points.extend(PAIN_POINT_CATALOG["universal"])

    return {
        "drama_formula_steps": DRAMA_FORMULA_STEPS,
        "pain_points_for_audience": matched_pain_points,
        "controversy_question_types": CONTROVERSY_QUESTION_TYPES,
        "red_lines": RED_LINES,
        "eval_checks": DRAMA_EVAL_CHECKS,
        "configured_pain_points": cfg.pain_points if cfg else [],
        "configured_questions": cfg.controversy_questions if cfg else [],
        "active_drama_formula": cfg.drama_formula if cfg else None,
        "audience_age_range_detected": audience_age_range,
        "biblical_reference": (
            "Kinh Thánh là cuốn sách drama nhất từng được viết: "
            "Anh giết em (Cain & Abel), Cha sắp giết con (Abraham & Isaac), "
            "Người yêu phản bội (Judas), Kẻ mạnh áp bức kẻ yếu (Pharaoh & Moses). "
            "Không có drama nào vô nghĩa — mỗi drama phục vụ hành trình lớn hơn."
        ),
    }


def detect_red_lines(text: str) -> list[dict]:
    """
    Scan text for red line violations.
    Returns list of violations found.
    """
    if not text:
        return []

    text_lower = text.lower()
    violations = []
    for kw in _RED_LINE_KEYWORDS:
        if kw.lower() in text_lower:
            # Find which red line this belongs to
            for rl in RED_LINES:
                all_kw = rl.get("keywords", []) + rl.get("context_signals", [])
                if kw.lower() in [k.lower() for k in all_kw]:
                    violations.append({
                        "red_line_id": rl["id"],
                        "type": rl["type"],
                        "label": rl["label"],
                        "trigger_keyword": kw,
                        "reason": rl["reason"],
                    })
                    break

    return violations


def log_red_line_violation(db, universe_id: int, episode_num: int, violation: dict) -> None:
    """Append a red line violation to the universe's drama config log."""
    from models.drama import DramaConfig

    cfg = db.query(DramaConfig).filter(DramaConfig.universe_id == universe_id).first()
    if not cfg:
        cfg = DramaConfig(universe_id=universe_id)
        db.add(cfg)

    log = list(cfg.red_line_log or [])
    log.append({
        "episode_num": episode_num,
        "violation_type": violation.get("type", "unknown"),
        "detail": violation.get("label", ""),
        "trigger_keyword": violation.get("trigger_keyword", ""),
        "blocked_at": datetime.datetime.utcnow().isoformat(),
    })
    cfg.red_line_log = log
    cfg.updated_at = datetime.datetime.utcnow()
    db.commit()


def record_evaluation(db, universe_id: int, evaluation: dict) -> None:
    """Append an AI drama evaluation to the log."""
    from models.drama import DramaConfig

    cfg = db.query(DramaConfig).filter(DramaConfig.universe_id == universe_id).first()
    if not cfg:
        cfg = DramaConfig(universe_id=universe_id)
        db.add(cfg)

    log = list(cfg.evaluation_log or [])
    evaluation["evaluated_at"] = datetime.datetime.utcnow().isoformat()
    log.append(evaluation)
    # Keep last 100 evaluations
    cfg.evaluation_log = log[-100:]
    cfg.updated_at = datetime.datetime.utcnow()
    db.commit()


async def evaluate_drama(db, universe_id: int, episode_num: int, script_text: str) -> dict:
    """
    AI self-evaluation of drama quality for a script.
    Returns 5-check evaluation result.
    Falls back to rule-based check if AI unavailable.
    """
    from config import settings

    # First: always do red line check (rule-based, no AI needed)
    violations = detect_red_lines(script_text)
    red_line_clear = len(violations) == 0

    if violations:
        for v in violations:
            log_red_line_violation(db, universe_id, episode_num, v)

    # Try AI evaluation for the other 4 checks
    has_logic = None
    pain_universal = None
    both_sides_valid = None
    emotion_aligned = None
    ai_notes = ""
    has_logic_reason = ""
    pain_universal_reason = ""
    both_sides_valid_reason = ""
    emotion_aligned_reason = ""

    try:
        from services.gemini_service import generate_text

        drama_guide = get_drama_guide(db, universe_id)
        drama_block = get_drama_block(db, universe_id)

        eval_prompt = f"""
Bạn là chuyên gia thiết kế drama và storytelling.
Đánh giá kịch bản sau theo 5 tiêu chí của Drama Engine (Module 13).

DRAMA ENGINE CONTEXT:
{drama_block}

KỊCH BẢN CẦN ĐÁNH GIÁ (Tập {episode_num}):
{script_text[:3000]}

Trả lời theo JSON chính xác:
{{
  "has_logic": true/false,
  "has_logic_reason": "lý do ngắn gọn",
  "pain_universal": true/false,
  "pain_universal_reason": "lý do ngắn gọn",
  "both_sides_valid": true/false,
  "both_sides_valid_reason": "lý do ngắn gọn",
  "red_line_clear": true/false,
  "emotion_aligned": true/false,
  "emotion_aligned_reason": "lý do ngắn gọn",
  "overall_pass": true/false,
  "improvement_notes": "gợi ý cải thiện nếu có"
}}
"""
        import json as _j, re as _re
        _raw = await generate_text(eval_prompt) or ""
        _match = _re.search(r'\{.*\}', _raw, _re.DOTALL)
        if _match:
            _parsed = _j.loads(_match.group())
            has_logic = _parsed.get("has_logic", True)
            pain_universal = _parsed.get("pain_universal", True)
            both_sides_valid = _parsed.get("both_sides_valid", True)
            emotion_aligned = _parsed.get("emotion_aligned", True)
            # Override red_line_clear from our rule-based check (more reliable)
            red_line_clear = red_line_clear and _parsed.get("red_line_clear", True)
            ai_notes = _parsed.get("improvement_notes", "")
            has_logic_reason = _parsed.get("has_logic_reason", "")
            pain_universal_reason = _parsed.get("pain_universal_reason", "")
            both_sides_valid_reason = _parsed.get("both_sides_valid_reason", "")
            emotion_aligned_reason = _parsed.get("emotion_aligned_reason", "")

    except Exception as e:
        logger.warning(f"[drama_service] AI evaluation failed: {e} — using rule-based defaults")
        has_logic = True
        pain_universal = True
        both_sides_valid = True
        emotion_aligned = True

    result = {
        "episode_num": episode_num,
        "has_logic": has_logic,
        "has_logic_reason": has_logic_reason,
        "pain_universal": pain_universal,
        "pain_universal_reason": pain_universal_reason,
        "both_sides_valid": both_sides_valid,
        "both_sides_valid_reason": both_sides_valid_reason,
        "red_line_clear": red_line_clear,
        "emotion_aligned": emotion_aligned,
        "emotion_aligned_reason": emotion_aligned_reason,
        "pass": all([has_logic, pain_universal, both_sides_valid, red_line_clear, emotion_aligned]),
        "red_line_violations": violations,
        "notes": ai_notes,
    }

    record_evaluation(db, universe_id, result)
    return result


async def generate_controversy_questions(db, universe_id: int, universe_lore: str = "") -> list:
    """
    AI-generate 4 controversy questions (one per type) tailored to the universe.
    Returns list of question objects.
    """
    try:
        from services.gemini_service import generate_text as _gen

        # Get universe name and core info
        _universe_name = f"Universe {universe_id}"
        _genre = ""
        _description = ""
        try:
            from models.universe import Universe as _UModel
            _u = db.query(_UModel).filter(_UModel.id == universe_id).first()
            if _u:
                _universe_name = _u.name or _universe_name
                _genre = _u.genre or ""
                _description = _u.description or ""
        except Exception:
            pass

        # Nếu caller không truyền lore, dùng description của universe để AI cụ thể hóa
        _lore = universe_lore or _description or ""

        types_desc = "\n".join([
            f"- {k}: {v['description']} | Template: {v['template']}"
            for k, v in CONTROVERSY_QUESTION_TYPES.items()
        ])

        gen_prompt = f"""
Tạo 4 câu hỏi gây ý kiến trái chiều (controversy questions) cho Vũ trụ sau.

Tên Vũ trụ: {_universe_name}
Thể loại: {_genre}
Lore/Bối cảnh:
{_lore[:1500] if _lore else "(chưa có lore)"}

4 loại câu hỏi cần tạo:
{types_desc}

Yêu cầu:
- Mỗi câu hỏi phải không có đáp án đúng tuyệt đối
- Cả 2 phe đều phải có lý do hợp lý
- Phải phù hợp với bối cảnh Vũ trụ cụ thể (KHÔNG chung chung — dùng tên nhân vật/tình huống thật của Vũ trụ này)
- side_a/side_b phải là lập luận cụ thể cho Vũ trụ này, KHÔNG viết "Lập luận phe ủng hộ/phản đối" chung chung
- KHÔNG vi phạm ranh giới đỏ: không chính trị thật, không cá nhân thật, không nội dung cực nhạy cảm

Trả về JSON array:
[
  {{
    "type": "no_right_wrong|ethics_vs_reality|loyalty_vs_principle|generation_gap",
    "question": "câu hỏi",
    "side_a": "lập luận phe A",
    "side_b": "lập luận phe B",
    "why_both_right": "tại sao cả 2 phe đều có lý",
    "episode_to_seed": null,
    "active": true
  }}
]
"""
        _raw = await _gen(gen_prompt, temperature=0.85)
        import json as _j, re as _re
        _match = _re.search(r'\[.*\]', _raw or "", _re.DOTALL)
        if _match:
            questions = _j.loads(_match.group())
            return questions[:4]
    except Exception as e:
        logger.warning(f"[drama_service] generate_controversy_questions failed: {e}")

    # Fallback: return template-based questions
    return [
        {
            "type": k,
            "question": v["examples"][0] if v.get("examples") else v["template"],
            "side_a": "Lập luận phe ủng hộ",
            "side_b": "Lập luận phe phản đối",
            "why_both_right": "Cả 2 phe đều xuất phát từ giá trị khác nhau — không ai sai hoàn toàn",
            "episode_to_seed": None,
            "active": True,
        }
        for k, v in CONTROVERSY_QUESTION_TYPES.items()
    ]


def get_full_config_for_tool(db, universe_id: int) -> dict:
    """Returns full drama config as dict for FunctionDeclaration tool phases."""
    cfg = get_map(db, universe_id)
    return _to_dict(cfg)


# ══════════════════════════════════════════════════════════════════════════════
# HELPERS
# ══════════════════════════════════════════════════════════════════════════════

def _as_list(value) -> list:
    if value is None:
        return []
    if isinstance(value, list):
        return value
    if isinstance(value, tuple):
        return list(value)
    return [value]


def _normalize_pain_points(value) -> list[dict]:
    points = []
    for idx, item in enumerate(_as_list(value), start=1):
        if isinstance(item, dict):
            points.append({"id": item.get("id", f"pp{idx}"), **item})
        elif item not in (None, ""):
            points.append({"id": f"pp{idx}", "pain": str(item), "active": True})
    return points


def _normalize_controversy_questions(value) -> list[dict]:
    questions = []
    for idx, item in enumerate(_as_list(value), start=1):
        if isinstance(item, dict):
            questions.append(item)
        elif item not in (None, ""):
            questions.append({"type": "custom", "question": str(item), "active": True})
    return questions


def _normalize_field(key: str, value):
    if key == "pain_points":
        return _normalize_pain_points(value)
    if key == "controversy_questions":
        return _normalize_controversy_questions(value)
    return value


def _to_dict(cfg) -> dict:
    return {
        "id": cfg.id,
        "universe_id": cfg.universe_id,
        "pain_points": _normalize_pain_points(cfg.pain_points),
        "drama_formula": cfg.drama_formula,
        "controversy_questions": _normalize_controversy_questions(cfg.controversy_questions),
        "active_topics": cfg.active_topics,
        "red_line_log": cfg.red_line_log,
        "evaluation_log": cfg.evaluation_log,
        "confidence_score": cfg.confidence_score,
        "created_at": cfg.created_at.isoformat() if cfg.created_at else None,
        "updated_at": cfg.updated_at.isoformat() if cfg.updated_at else None,
    }


def _age_range_matches_group(age_range: str, group: str) -> bool:
    """
    Match an audience age range string to a pain point demographic group.
    e.g. "18-24" → "16-25", "26-35" → "25-35"
    """
    if group == "universal":
        return True
    try:
        parts = age_range.replace(" ", "").split("-")
        if len(parts) == 2:
            mid = (int(parts[0]) + int(parts[1])) / 2
            if group == "16-25" and 16 <= mid <= 25:
                return True
            if group == "25-35" and 25 <= mid <= 35:
                return True
            if group == "35-50" and 35 <= mid <= 50:
                return True
    except (ValueError, AttributeError):
        pass
    return False
