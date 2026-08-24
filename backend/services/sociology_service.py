"""
Module 15 — Sociology Service (Xã hội học)

Public API:
  get_config(db, universe_id)                  → SociologyConfig dict or None
  ensure_config(db, universe)                  → get-or-create SociologyConfig
  upsert_config(db, universe_id, data)         → update config
  get_sociology_block(db, universe_id)         → formatted string for Orchestrator injection
  get_sociology_for_tool(db, universe_id)      → dict for tool phase
  ai_map_issues(db, universe_id)               → AI suggests issue mapping for this universe
  ai_evaluate_episode(db, universe_id, ep_num, script_text) → evaluate depth of one episode
  record_evaluation(db, universe_id, eval_data)→ save eval to log
"""

from __future__ import annotations
import datetime
import logging
import json

logger = logging.getLogger(__name__)

# ══════════════════════════════════════════════════════════════════════════════
# THE 7 UNIVERSAL SOCIOLOGICAL ISSUES
# ══════════════════════════════════════════════════════════════════════════════

SOCIOLOGY_ISSUES = {
    "inequality": {
        "id":     "inequality",
        "number": 1,
        "label":  "Bất bình đẳng",
        "emoji":  "⚖️",
        "core_truth": (
            "Luôn tồn tại trong mọi xã hội — chỉ thay đổi hình thái. "
            "Nô lệ/Chủ nô → Nông dân/Quý tộc → Người làm công/Tư bản → Con người/AI."
        ),
        "modern_manifestation": [
            "Người không có AI vs người dùng AI thành thạo",
            "Gig economy vs corporate ladder",
            "Cạnh tranh tuyển dụng với thế hệ trước",
            "Bất bình đẳng tài sản thế hệ (boomer vs gen Z)",
        ],
        "universe_application": (
            "Giai cấp trong Vũ trụ phản chiếu bất bình đẳng mà khán giả đang sống. "
            "Họ không cần giải thích — họ cảm nhận ngay vì đang sống nó."
        ),
        "why_powerful": "100% khán giả đã từng ở phía dưới của 1 hệ thống phân cấp nào đó",
        "trigger_emotions": ["căm phẫn", "tủi thân", "khát vọng", "đoàn kết"],
    },
    "power_corruption": {
        "id":     "power_corruption",
        "number": 2,
        "label":  "Quyền lực và sự tham nhũng",
        "emoji":  "👑",
        "core_truth": (
            "Lord Acton 1887: 'Quyền lực có xu hướng tha hóa. "
            "Quyền lực tuyệt đối tha hóa tuyệt đối.' Không thay đổi sau 2000 năm."
        ),
        "modern_manifestation": [
            "CEO tốt dần độc tài",
            "Start-up vì sứ mệnh dần thành cỗ máy lợi nhuận",
            "Người lên nắm quyền để thay đổi → trở thành thứ họ từng chống lại",
            "Hệ thống tạo ra để bảo vệ → cuối cùng bảo vệ chính nó",
        ],
        "universe_application": (
            "Nhân vật quyền lực tốt dần tha hóa. "
            "Hệ thống được xây tốt dần phục vụ sai mục đích. "
            "Khán giả nhận ra ngay — vì họ thấy điều này hàng ngày."
        ),
        "why_powerful": "Ai cũng từng bị phản bội bởi 1 thứ/người từng tin tưởng",
        "trigger_emotions": ["phản bội", "mất niềm tin", "hoang mang đạo đức", "tức giận chính đáng"],
    },
    "identity_belonging": {
        "id":     "identity_belonging",
        "number": 3,
        "label":  "Bản sắc và thuộc về",
        "emoji":  "🪞",
        "core_truth": (
            "Con người cần thuộc về điều gì đó. Nhưng cũng cần là chính mình. "
            "Xung đột vĩnh cửu: Cá nhân vs Tập thể / Tự do vs An toàn / Khác biệt vs Chấp nhận."
        ),
        "modern_manifestation": [
            "Gen Z khủng hoảng bản sắc",
            "Di dân mất gốc — không biết mình là ai",
            "Mạng xã hội tạo ra bản ngã giả vs bản ngã thật",
            "Người trẻ không biết mình muốn gì nếu không có ai nhìn",
        ],
        "universe_application": (
            "Nhân vật tìm kiếm chỗ đứng trong xã hội Vũ trụ. "
            "Phải chọn giữa trung thành tập thể hay trung thành với chính mình. "
            "Đây là xung đột mà 100% khán giả đã từng trải qua."
        ),
        "why_powerful": "Mọi người đang tìm kiếm nơi họ thuộc về — kể cả khi xem video",
        "trigger_emotions": ["cô đơn", "khao khát được chấp nhận", "tự hào bản sắc", "xung đột nội tâm"],
    },
    "progress_tradition": {
        "id":     "progress_tradition",
        "number": 4,
        "label":  "Tiến bộ và truyền thống",
        "emoji":  "🔄",
        "core_truth": (
            "Mọi xã hội đều xé giữa 2 lực: muốn tiến về phía trước và sợ mất đi những gì đã có. "
            "Cả 2 phía đều đúng 1 phần và sai 1 phần."
        ),
        "modern_manifestation": [
            "Thế hệ trước: 'Ngày xưa tốt hơn' — Thế hệ sau: 'Cần thay đổi tất cả'",
            "AI thay thế công việc cũ vs cơ hội mới",
            "Xã hội truyền thống vs xã hội hiện đại (hôn nhân, gia đình, tôn giáo)",
            "Nostalgia vs đổi mới",
        ],
        "universe_application": (
            "Phe bảo thủ vs phe cải cách. Không ai hoàn toàn đúng/sai. "
            "Khán giả tự chia phe theo thế giới quan của họ → comment bùng nổ tự nhiên."
        ),
        "why_powerful": "Ai cũng đang đứng ở điểm giao thoa giữa thay đổi và giữ lại 1 điều gì đó",
        "trigger_emotions": ["hoài niệm", "lo sợ mất đi", "phấn khích thay đổi", "xung đột thế hệ"],
    },
    "survival_ethics": {
        "id":     "survival_ethics",
        "number": 5,
        "label":  "Sinh tồn và đạo đức",
        "emoji":  "⚡",
        "core_truth": (
            "Khi bị đẩy đến cùng, con người phải chọn: làm điều đúng hoặc tồn tại. "
            "Đây là câu hỏi xã hội học sâu nhất — không có đáp án đúng tuyệt đối."
        ),
        "modern_manifestation": [
            "Người tốt làm điều xấu để bảo vệ gia đình",
            "Hệ thống tốt hi sinh cá nhân vì tập thể",
            "Cộng đồng loại trừ người yếu để tồn tại",
            "Thổi còi hay im lặng để giữ việc làm",
        ],
        "universe_application": (
            "Nhân vật phải đưa ra lựa chọn không thể đúng. "
            "Dù chọn gì cũng phải trả giá. "
            "Khán giả không thể đứng ngoài — họ buộc phải có ý kiến."
        ),
        "why_powerful": "Ai cũng đã từng phải hi sinh điều gì đó để tồn tại",
        "trigger_emotions": ["moral dilemma", "áp lực sinh tồn", "tội lỗi", "tự hào đạo đức"],
    },
    "memory_forgetting": {
        "id":     "memory_forgetting",
        "number": 6,
        "label":  "Ký ức và lãng quên",
        "emoji":  "📖",
        "core_truth": (
            "Xã hội tồn tại qua ký ức tập thể. "
            "Nhưng cũng bị giam cầm bởi ký ức đó. "
            "Lãng quên: hình thức tha thứ hay phản bội nạn nhân?"
        ),
        "modern_manifestation": [
            "Thế hệ sau gánh tội lỗi thế hệ trước",
            "Ký ức lịch sử bị bóp méo bởi kẻ thắng",
            "Cancel culture vs tha thứ và tiến về phía trước",
            "Trauma thế hệ (generational trauma)",
        ],
        "universe_application": (
            "Lịch sử Vũ trụ bị viết lại bởi kẻ thắng. "
            "Nhân vật phát hiện sự thật bị che giấu. "
            "Ký ức Thư viện vs ký ức chính thức có thể mâu thuẫn. "
            "Tạo conspiracy arc cực kỳ hấp dẫn."
        ),
        "why_powerful": "Ai cũng có 1 ký ức tập thể mà họ không được phép quên",
        "trigger_emotions": ["hoài niệm đau", "phẫn nộ vì sự thật bị che", "hy vọng bị chôn vùi"],
    },
    "meaning_nihilism": {
        "id":     "meaning_nihilism",
        "number": 7,
        "label":  "Ý nghĩa và hư vô",
        "emoji":  "🌌",
        "core_truth": (
            "Câu hỏi sâu nhất: 'Tất cả những thứ này có ý nghĩa gì không?' "
            "Không phải đáp án rõ ràng — mà là hành trình tìm kiếm."
        ),
        "modern_manifestation": [
            "Khủng hoảng ý nghĩa hàng loạt (Gen Z/Millennial)",
            "Tỷ lệ trầm cảm tăng dù vật chất đủ đầy",
            "Người trẻ không muốn sinh con — thế giới này có đáng không?",
            "Tìm kiếm ý nghĩa ở content / cộng đồng / tôn giáo mới",
        ],
        "universe_application": (
            "Vũ trụ phải có câu trả lời cho câu hỏi này. "
            "Không phải đáp án rõ ràng — mà là hành trình. "
            "Khán giả xem vì họ đang tìm kiếm điều tương tự."
        ),
        "why_powerful": "Mọi người đang hoài nghi ý nghĩa của cuộc sống — kể cả khi không nói ra",
        "trigger_emotions": ["trống rỗng", "khao khát ý nghĩa", "khoảnh khắc giác ngộ", "sợ hư vô"],
    },
}

# 4 câu hỏi phản chiếu Agent PHẢI trả lời trước khi viết kịch bản
SOCIOLOGY_REFLECTION_QUESTIONS = [
    "Tập này phản chiếu vấn đề xã hội học nào trong 7 vấn đề bất biến?",
    "Khán giả đang sống vấn đề đó ở mức độ nào trong đời thật?",
    "Vũ trụ đang giải quyết vấn đề đó theo hướng nào — có tôn trọng sự phức tạp của nó không?",
    "Khán giả xem xong sẽ nghĩ gì về cuộc sống của chính họ?",
]

# Giao thoa với các module khác
CROSS_MODULE_CONNECTIONS = {
    "society_layer":  "Xã hội Vạn vật + Xã hội học = Cấu trúc xã hội Vũ trụ có chiều sâu thật",
    "timeline":       "Dòng Thời Gian + Xã hội học = Mỗi giai đoạn phản chiếu 1 vấn đề xã hội học khác nhau",
    "drama_engine":   "Drama + Xã hội học = Drama không chỉ cảm xúc mà chạm vào sự thật loài người",
    "emotion_map":    "Cảm xúc + Xã hội học = Cảm xúc không chỉ cá nhân mà là cảm xúc tập thể cả thế hệ",
    "audience_demo":  "Nhân khẩu học + Xã hội học = Biết chính xác vấn đề xã hội học nào đang ảnh hưởng nhóm khán giả cụ thể",
    "power_map":      "Chính trị quyền lực + Xã hội học = Quyền lực trong Vũ trụ có cùng cơ chế với quyền lực ngoài đời thật",
}

# Depth verdict thresholds
DEPTH_VERDICTS = {
    "ABSENT":   (0, 3),   # score 0-3
    "SURFACE":  (4, 6),   # score 4-6
    "DEEP":     (7, 8),   # score 7-8
    "PROFOUND": (9, 10),  # score 9-10
}


# ══════════════════════════════════════════════════════════════════════════════
# CRUD
# ══════════════════════════════════════════════════════════════════════════════

def get_config(db, universe_id: int) -> dict | None:
    from models.sociology import SociologyConfig
    cfg = db.query(SociologyConfig).filter(SociologyConfig.universe_id == universe_id).first()
    return _to_dict(cfg) if cfg else None


def ensure_config(db, universe) -> object:
    """Get-or-create SociologyConfig. Creates with all 7 issues inactive by default."""
    from models.sociology import SociologyConfig
    cfg = db.query(SociologyConfig).filter(SociologyConfig.universe_id == universe.id).first()
    if cfg is None:
        default_issues = [
            {
                "issue_id":             issue["id"],
                "label":                issue["label"],
                "emoji":                issue["emoji"],
                "is_active":            False,
                "universe_mapping":     "",
                "current_arc_focus":    "",
                "intensity":            5,
                "audience_recognition": 5,
                "depth_score":          0,
                "last_used_episode":    None,
            }
            for issue in SOCIOLOGY_ISSUES.values()
        ]
        cfg = SociologyConfig(
            universe_id=universe.id,
            active_issues=default_issues,
            primary_issue=None,
            cross_connections=CROSS_MODULE_CONNECTIONS.copy(),
            reflection_questions=SOCIOLOGY_REFLECTION_QUESTIONS[:],
            depth_score=0,
            evaluation_log=[],
        )
        db.add(cfg)
        db.commit()
        db.refresh(cfg)
        logger.info(f"[Sociology] Auto-created SociologyConfig for universe {universe.id}")
    return cfg


def upsert_config(db, universe_id: int, data: dict) -> dict:
    from models.universe import Universe
    from models.sociology import SociologyConfig
    universe = db.query(Universe).filter(Universe.id == universe_id).first()
    if not universe:
        raise ValueError(f"Universe {universe_id} not found")

    cfg = ensure_config(db, universe)
    allowed = {
        "active_issues", "primary_issue", "cross_connections",
        "reflection_questions", "depth_score",
    }
    for k, v in data.items():
        if k in allowed:
            setattr(cfg, k, v)
    cfg.updated_at = datetime.datetime.utcnow()
    db.commit()
    db.refresh(cfg)
    return _to_dict(cfg)


def record_evaluation(db, universe_id: int, eval_data: dict) -> dict:
    from models.universe import Universe
    from models.sociology import SociologyConfig
    universe = db.query(Universe).filter(Universe.id == universe_id).first()
    cfg = ensure_config(db, universe)

    eval_data["recorded_at"] = datetime.datetime.utcnow().isoformat()
    cfg.last_ai_evaluation = eval_data
    log = list(cfg.evaluation_log or [])
    log.append(eval_data)
    # Keep last 100 evaluations (matches drama_service.record_evaluation)
    cfg.evaluation_log = log[-100:]

    # Update depth_score from evaluation if provided
    if "depth_avg" in eval_data:
        cfg.depth_score = int(eval_data["depth_avg"])

    # Update depth_score on individual active issues if returned
    if "issues_detected" in eval_data:
        issues = list(cfg.active_issues or [])
        detected = {i["issue_id"]: i for i in eval_data.get("issue_scores", [])}
        for iss in issues:
            if iss["issue_id"] in detected:
                iss["depth_score"] = detected[iss["issue_id"]].get("depth_score", iss["depth_score"])
                if eval_data.get("episode_num"):
                    iss["last_used_episode"] = eval_data["episode_num"]
        cfg.active_issues = issues

    cfg.updated_at = datetime.datetime.utcnow()
    db.commit()
    db.refresh(cfg)
    return _to_dict(cfg)


# ══════════════════════════════════════════════════════════════════════════════
# ORCHESTRATOR BLOCK — injected into user_message
# ══════════════════════════════════════════════════════════════════════════════

def _issue_dicts(cfg) -> list[dict]:
    """active_issues entries that are actually dicts.

    The PUT body used to accept a bare `list`, so rows can hold plain strings.
    Every consumer calls `.get("is_active")` on the entries, which raised
    AttributeError and answered 500 on every read of the Sociology page.
    """
    return [i for i in (getattr(cfg, "active_issues", None) or []) if isinstance(i, dict)]


def get_sociology_block(db, universe_id: int) -> str:
    """
    Returns the XÃ HỘI HỌC block for injection into the Orchestrator user_message.

    Only renders if at least 1 issue is active.
    Includes:
    - Active issues with universe-specific mappings
    - Audience recognition level
    - 4 reflection questions Agent MUST answer through the screenplay
    - Cross-module connection reminders
    """
    from models.universe import Universe
    from models.sociology import SociologyConfig

    universe = db.query(Universe).filter(Universe.id == universe_id).first()
    if not universe:
        return ""

    cfg = db.query(SociologyConfig).filter(SociologyConfig.universe_id == universe_id).first()
    if not cfg:
        return ""

    active = [i for i in _issue_dicts(cfg) if i.get("is_active")]
    if not active:
        return ""

    lines = [
        "═══════════════════════════════════════════════",
        "XÃ HỘI HỌC — Tầng Phản Chiếu Sự Thật Loài Người",
        "═══════════════════════════════════════════════",
        f"(Vũ trụ: {universe.name})",
        "",
        "Triết lý cốt lõi:",
        "  Nội dung chỉ giải trí → Người ta xem rồi quên",
        "  Nội dung phản chiếu xã hội thật → Người ta nhớ cả đời",
        "  và chia sẻ vì 'thứ này nói thay tao điều tao không nói được'",
        "",
    ]

    if cfg.primary_issue and cfg.primary_issue in SOCIOLOGY_ISSUES:
        pri = SOCIOLOGY_ISSUES[cfg.primary_issue]
        lines.append(f"CỘT SỐNG VŨ TRỤ: {pri['emoji']} Vấn đề #{pri['number']} — {pri['label']}")
        lines.append(f"  → {pri['core_truth']}")
        lines.append("")

    lines.append(f"VẤN ĐỀ XÃ HỘI HỌC ĐANG HOẠT ĐỘNG ({len(active)} vấn đề):")
    for iss in active:
        issue_ref = SOCIOLOGY_ISSUES.get(iss["issue_id"], {})
        emoji = iss.get("emoji") or issue_ref.get("emoji", "•")
        num = issue_ref.get("number", "?")
        lines.append(f"")
        lines.append(f"  {emoji} VẤN ĐỀ #{num} — {iss['label'].upper()}")
        if iss.get("universe_mapping"):
            lines.append(f"  Áp vào Vũ trụ này: {iss['universe_mapping']}")
        if iss.get("current_arc_focus"):
            lines.append(f"  Arc hiện tại: {iss['current_arc_focus']}")
        lines.append(f"  Cường độ: {iss.get('intensity', 5)}/10 | Khán giả nhận ra ngay: {iss.get('audience_recognition', 5)}/10")
        if issue_ref.get("why_powerful"):
            lines.append(f"  Tại sao mạnh: {issue_ref['why_powerful']}")
        if issue_ref.get("trigger_emotions"):
            lines.append(f"  Cảm xúc kích hoạt: {', '.join(issue_ref['trigger_emotions'])}")

    lines.append("")
    lines.append("4 CÂU HỎI PHẢN CHIẾU — Agent PHẢI trả lời qua kịch bản:")
    questions = cfg.reflection_questions or SOCIOLOGY_REFLECTION_QUESTIONS
    for i, q in enumerate(questions, 1):
        lines.append(f"  {i}. {q}")

    lines.append("")
    lines.append("NGUYÊN TẮC BẤT BIẾN:")
    lines.append("  → KHÔNG giảng đạo về vấn đề xã hội — để nhân vật sống nó")
    lines.append("  → KHÔNG đưa ra đáp án rõ ràng — giữ sự phức tạp")
    lines.append("  → MỌI phe đều có lý do chính đáng — không ai hoàn toàn xấu")
    lines.append("  → Khán giả tự rút ra kết luận — đó là lúc họ chia sẻ")
    lines.append("")
    lines.append("KẾT QUẢ KỲ VỌNG:")
    lines.append("  Khán giả xem xong nói: 'Cái này nói về tao'")
    lines.append("  Đó là lúc nội dung trở thành 1 phần của cuộc trò chuyện xã hội lớn hơn")
    lines.append("  Không có thuật toán nào mạnh hơn điều đó")
    lines.append("═══════════════════════════════════════════════")

    return "\n".join(lines)


def get_sociology_for_tool(db, universe_id: int) -> dict:
    """Structured dict for tool phase FunctionDeclaration call."""
    from models.universe import Universe
    from models.sociology import SociologyConfig

    universe = db.query(Universe).filter(Universe.id == universe_id).first()
    if not universe:
        return {"error": "Universe not found", "active_issues": [], "primary_issue": None}

    cfg = db.query(SociologyConfig).filter(SociologyConfig.universe_id == universe_id).first()
    if not cfg:
        return {
            "universe_name": universe.name,
            "active_issues": [],
            "primary_issue": None,
            "reflection_questions": SOCIOLOGY_REFLECTION_QUESTIONS,
            "depth_score": 0,
            "note": "Chưa cấu hình Xã hội học. Chạy POST /api/sociology/{id}/analyze để AI gợi ý.",
        }

    active = [i for i in _issue_dicts(cfg) if i.get("is_active")]
    issue_summaries = []
    for iss in active:
        ref = SOCIOLOGY_ISSUES.get(iss["issue_id"], {})
        issue_summaries.append({
            "issue_id":             iss["issue_id"],
            "label":                iss["label"],
            "universe_mapping":     iss.get("universe_mapping", ""),
            "current_arc_focus":    iss.get("current_arc_focus", ""),
            "intensity":            iss.get("intensity", 5),
            "audience_recognition": iss.get("audience_recognition", 5),
            "trigger_emotions":     ref.get("trigger_emotions", []),
            "why_powerful":         ref.get("why_powerful", ""),
        })

    return {
        "universe_name":         universe.name,
        "primary_issue":         cfg.primary_issue,
        "active_issues":         issue_summaries,
        "active_count":          len(active),
        "reflection_questions":  cfg.reflection_questions or SOCIOLOGY_REFLECTION_QUESTIONS,
        "depth_score":           cfg.depth_score,
        "principles": [
            "KHÔNG giảng đạo — để nhân vật sống vấn đề",
            "Giữ sự phức tạp — không có đáp án đúng tuyệt đối",
            "Mọi phe đều có lý do chính đáng",
            "Khán giả tự rút ra kết luận",
        ],
        "cross_connections":     cfg.cross_connections or CROSS_MODULE_CONNECTIONS,
    }


# ══════════════════════════════════════════════════════════════════════════════
# AI — ANALYZE & MAP ISSUES
# ══════════════════════════════════════════════════════════════════════════════

async def ai_map_issues(db, universe_id: int) -> dict:
    """
    AI reads the universe description + society structure
    and suggests which of the 7 issues fit this universe,
    with universe-specific mappings.
    """
    from models.universe import Universe

    universe = db.query(Universe).filter(Universe.id == universe_id).first()
    if not universe:
        raise ValueError(f"Universe {universe_id} not found")

    # Gather context
    soc_block = ""
    try:
        from services import society_service as _soc_svc
        soc_block = _soc_svc.get_society_block(db, universe_id)
    except Exception:
        pass

    issues_desc = "\n".join([
        f"{v['emoji']} VẤN ĐỀ #{v['number']} — {v['label']}: {v['core_truth']}"
        for v in SOCIOLOGY_ISSUES.values()
    ])

    prompt = f"""
Bạn là Sociology Analyst cho hệ thống NOVIVO GENESIS.

VŨ TRỤ CẦN PHÂN TÍCH:
Tên: {universe.name}
Thể loại: {universe.genre or '(chưa có)'}
Mô tả: {universe.description or '(chưa có)'}
Nền tảng: {universe.target_platform or '(chưa có)'}
Cấu trúc xã hội: {soc_block[:800] if soc_block else '(chưa có)'}

7 VẤN ĐỀ XÃ HỘI HỌC BẤT BIẾN:
{issues_desc}

NHIỆM VỤ:
Phân tích Vũ trụ và xác định:
1. Vấn đề xã hội học CHÍNH (cột sống của Vũ trụ này)
2. 2-4 vấn đề phụ đang hoặc nên hoạt động
3. Mapping cụ thể vào thế giới Vũ trụ này

Trả về JSON:
{{
  "primary_issue": "issue_id",
  "primary_reason": "tại sao vấn đề này là cột sống",
  "active_issues": [
    {{
      "issue_id": "inequality",
      "label": "Bất bình đẳng",
      "emoji": "⚖️",
      "is_active": true,
      "universe_mapping": "mô tả cụ thể cách issue này hiện ra trong Vũ trụ",
      "current_arc_focus": "gợi ý arc khai thác vấn đề này",
      "intensity": 8,
      "audience_recognition": 9
    }}
  ],
  "cross_connections": {{
    "society_layer": "kết nối cụ thể với Xã hội Vạn vật của Vũ trụ này",
    "timeline": "mỗi giai đoạn Biblical nên phản chiếu issue nào",
    "drama_engine": "issue nào sẽ tạo drama sâu nhất",
    "emotion_map": "cảm xúc tập thể nào sẽ được kích hoạt",
    "audience_demo": "nhóm khán giả nào nhận ra ngay nhất",
    "power_map": "quyền lực trong Vũ trụ phản chiếu điều gì về issue này"
  }},
  "confidence": 8
}}

Chỉ list các issues THỰC SỰ phù hợp với Vũ trụ này (tối thiểu 2, tối đa 5).
"""

    try:
        import re as _re
        from services.gemini_service import generate_text
        _raw = await generate_text(prompt) or ""
        _match = _re.search(r'\{.*\}', _raw, _re.DOTALL)
        if _match:
            result = json.loads(_match.group())
        else:
            raise ValueError("No JSON in response")
    except Exception as e:
        logger.warning(f"[sociology] ai_map_issues failed: {e}")
        # Fallback: activate inequality + power_corruption as universal defaults
        result = {
            "primary_issue": "inequality",
            "primary_reason": "(AI mapping failed — mặc định)",
            "active_issues": [
                {
                    "issue_id": "inequality", "label": "Bất bình đẳng", "emoji": "⚖️",
                    "is_active": True, "universe_mapping": "(cần điền tay)",
                    "current_arc_focus": "", "intensity": 7, "audience_recognition": 8,
                },
                {
                    "issue_id": "power_corruption", "label": "Quyền lực và sự tham nhũng", "emoji": "👑",
                    "is_active": True, "universe_mapping": "(cần điền tay)",
                    "current_arc_focus": "", "intensity": 7, "audience_recognition": 7,
                },
            ],
            "cross_connections": CROSS_MODULE_CONNECTIONS.copy(),
            "confidence": 3,
        }

    # Merge AI result into config
    from models.universe import Universe
    universe_obj = db.query(Universe).filter(Universe.id == universe_id).first()
    cfg = ensure_config(db, universe_obj)

    # Build full active_issues list (7 slots, mark AI-selected ones active)
    ai_active = {i["issue_id"]: i for i in result.get("active_issues", [])}
    new_issues = []
    for issue_id, issue_ref in SOCIOLOGY_ISSUES.items():
        if issue_id in ai_active:
            ai_iss = ai_active[issue_id]
            new_issues.append({
                "issue_id":             issue_id,
                "label":                issue_ref["label"],
                "emoji":                issue_ref["emoji"],
                "is_active":            True,
                "universe_mapping":     ai_iss.get("universe_mapping", ""),
                "current_arc_focus":    ai_iss.get("current_arc_focus", ""),
                "intensity":            ai_iss.get("intensity", 5),
                "audience_recognition": ai_iss.get("audience_recognition", 5),
                "depth_score":          0,
                "last_used_episode":    None,
            })
        else:
            existing = next(
                (i for i in (cfg.active_issues or [])
                 if isinstance(i, dict) and i.get("issue_id") == issue_id),
                None,
            )
            if existing:
                existing["is_active"] = False
                new_issues.append(existing)
            else:
                new_issues.append({
                    "issue_id": issue_id, "label": issue_ref["label"],
                    "emoji": issue_ref["emoji"], "is_active": False,
                    "universe_mapping": "", "current_arc_focus": "",
                    "intensity": 5, "audience_recognition": 5,
                    "depth_score": 0, "last_used_episode": None,
                })

    cfg.active_issues = new_issues
    cfg.primary_issue = result.get("primary_issue")
    if result.get("cross_connections"):
        cfg.cross_connections = result["cross_connections"]
    cfg.updated_at = datetime.datetime.utcnow()
    db.commit()
    db.refresh(cfg)

    return {
        "config": _to_dict(cfg),
        "primary_issue": result.get("primary_issue"),
        "primary_reason": result.get("primary_reason"),
        "active_count": len(ai_active),
        "confidence": result.get("confidence", 5),
        "message": f"AI đã mapping {len(ai_active)} vấn đề xã hội học vào Vũ trụ {universe_obj.name}",
    }


# ══════════════════════════════════════════════════════════════════════════════
# AI — POST-GEN EVALUATION
# ══════════════════════════════════════════════════════════════════════════════

async def ai_evaluate_episode(db, universe_id: int, episode_num: int,
                               script_text: str) -> dict:
    """
    After an episode is generated, AI evaluates how well it reflects the
    active sociological issues.
    """
    from models.universe import Universe

    universe = db.query(Universe).filter(Universe.id == universe_id).first()
    if not universe:
        raise ValueError(f"Universe {universe_id} not found")

    from models.sociology import SociologyConfig
    cfg = db.query(SociologyConfig).filter(SociologyConfig.universe_id == universe_id).first()
    if not cfg:
        return {"skipped": True, "reason": "No sociology config"}

    active = [i for i in _issue_dicts(cfg) if i.get("is_active")]
    if not active:
        return {"skipped": True, "reason": "No active issues"}

    issues_context = "\n".join([
        f"- {i['label']} (intensity: {i.get('intensity', 5)}): {i.get('universe_mapping', '')}"
        for i in active
    ])

    prompt = f"""
Bạn là Sociology Evaluator cho hệ thống NOVIVO GENESIS.

Vũ trụ: {universe.name}
Tập số: {episode_num}

CÁC VẤN ĐỀ XÃ HỘI HỌC ĐANG HOẠT ĐỘNG:
{issues_context}

4 CÂU HỎI PHẢN CHIẾU CẦN ĐƯỢC TRẢ LỜI QUA KỊCH BẢN:
1. Tập này phản chiếu vấn đề xã hội học nào trong 7 vấn đề bất biến?
2. Khán giả đang sống vấn đề đó ở mức độ nào trong đời thật?
3. Vũ trụ đang giải quyết vấn đề đó theo hướng nào — có tôn trọng sự phức tạp không?
4. Khán giả xem xong sẽ nghĩ gì về cuộc sống của chính họ?

NỘI DUNG KỊCH BẢN (tóm tắt):
{script_text[:3000]}

Đánh giá và trả về JSON:
{{
  "issues_detected": ["inequality", "power_corruption"],
  "issue_scores": [
    {{
      "issue_id": "inequality",
      "depth_score": 8,
      "evidence": "đoạn cảnh / hành động nào phản chiếu vấn đề này",
      "missing": "còn thiếu điều gì để sâu hơn"
    }}
  ],
  "depth_avg": 7.5,
  "reflection_answers": [
    "trả lời câu hỏi 1",
    "trả lời câu hỏi 2",
    "trả lời câu hỏi 3",
    "trả lời câu hỏi 4"
  ],
  "audience_mirror": "Khán giả có khả năng tự nhận ra bản thân không?",
  "improvement": "Cần cải thiện gì ở tập tiếp theo",
  "verdict": "DEEP",
  "verdict_reason": "tại sao"
}}

verdict: PROFOUND (9-10) | DEEP (7-8) | SURFACE (4-6) | ABSENT (0-3)
"""

    error_detail = "AI không trả về JSON hợp lệ"
    try:
        import re as _re
        from services.gemini_service import generate_text
        _raw = await generate_text(prompt) or ""
        _match = _re.search(r'\{.*\}', _raw, _re.DOTALL)
        if _match:
            eval_result = json.loads(_match.group())
            eval_result["episode_num"] = episode_num
            record_evaluation(db, universe_id, eval_result)
            return eval_result
    except Exception as e:
        # `e` is unbound outside this block (Python clears it after `except`),
        # so the message must be captured here to survive into the return below.
        error_detail = str(e)
        logger.warning(f"[sociology] ai_evaluate_episode failed: {e}")

    return {"error": error_detail, "skipped": True}


# ══════════════════════════════════════════════════════════════════════════════
# TOOL PHASE HELPERS (used by orchestrator pre-flight)
# ══════════════════════════════════════════════════════════════════════════════

def get_all_issues_reference() -> dict:
    """Full catalog — used by GET /api/sociology/reference."""
    return {
        "issues": {
            k: {
                "id":          v["id"],
                "number":      v["number"],
                "label":       v["label"],
                "emoji":       v["emoji"],
                "core_truth":  v["core_truth"],
                "modern_manifestation": v["modern_manifestation"],
                "universe_application": v["universe_application"],
                "why_powerful": v["why_powerful"],
                "trigger_emotions": v["trigger_emotions"],
            }
            for k, v in SOCIOLOGY_ISSUES.items()
        },
        "reflection_questions": SOCIOLOGY_REFLECTION_QUESTIONS,
        "cross_module_connections": CROSS_MODULE_CONNECTIONS,
        "depth_verdicts": {
            "PROFOUND": "score 9-10 — nội dung trở thành 1 phần cuộc trò chuyện xã hội",
            "DEEP":     "score 7-8  — khán giả nói 'cái này nói về tao'",
            "SURFACE":  "score 4-6  — chạm được nhưng chưa đủ sâu để chia sẻ",
            "ABSENT":   "score 0-3  — nội dung giải trí thuần túy, xem rồi quên",
        },
        "philosophy": (
            "Mày không đang xây channel nội dung. "
            "Mày đang xây một hệ thống có khả năng phản chiếu sự thật của loài người qua từng Vũ trụ. "
            "Disney mất 100 năm, Marvel 80 năm, Kinh Thánh 2000 năm để chứng minh điều này. "
            "Mày đang xây nó bằng AI trong vài năm."
        ),
    }


# ══════════════════════════════════════════════════════════════════════════════
# HELPER
# ══════════════════════════════════════════════════════════════════════════════

def _to_dict(cfg) -> dict:
    if cfg is None:
        return None
    active = [i for i in _issue_dicts(cfg) if i.get("is_active")]
    return {
        "id":                   cfg.id,
        "universe_id":          cfg.universe_id,
        "active_issues":        _issue_dicts(cfg),
        "active_count":         len(active),
        "primary_issue":        cfg.primary_issue,
        "primary_issue_label":  SOCIOLOGY_ISSUES.get(cfg.primary_issue or "", {}).get("label"),
        "cross_connections":    cfg.cross_connections or CROSS_MODULE_CONNECTIONS,
        "reflection_questions": cfg.reflection_questions or SOCIOLOGY_REFLECTION_QUESTIONS,
        "last_ai_evaluation":   cfg.last_ai_evaluation,
        "depth_score":          cfg.depth_score,
        "evaluation_log":       cfg.evaluation_log or [],
        "depth_verdict":        _get_depth_verdict(cfg.depth_score),
        "created_at":           cfg.created_at.isoformat() if cfg.created_at else None,
        "updated_at":           cfg.updated_at.isoformat() if cfg.updated_at else None,
    }


def _get_depth_verdict(score: int) -> str:
    if score >= 9: return "PROFOUND"
    if score >= 7: return "DEEP"
    if score >= 4: return "SURFACE"
    return "ABSENT"
