"""
NOVIVO GENESIS Universe Engine — Truth Service (Giá Trị & Chân Lý Layer)

Conscience layer for the Orchestrator:
  - Maintains a global Kho Chân Lý (Universal Truth Library) — 7 categories, seeded at startup
  - Per-universe value config (core_values, central_truth, lesson_per_episode, forbidden)
  - get_truth_block(universe_id) → injected as Layer 7B into Orchestrator prompt
  - AI validation: 3 mandatory questions BEFORE any script is approved
  - Post-video effectiveness analysis tracking

Value × Emotion × Phase matrix (7 values × 5 phases):
             khai_sinh  troi_day  cuc_thinh  bien_co  phuc_sinh
  Hy vọng      ●●●        ●●         ○          ○        ●●●
  Kiên nhẫn    ●●         ●●●        ●          ●        ●●
  Dũng cảm     ○          ●●         ●●         ●●●      ●●●
  Mất mát      ○          ●          ●●         ●●●      ●●
  Phục hồi     ○          ●          ○          ●●       ●●●
  Công bằng    ●          ●●         ●●●        ●●       ●
  Truyền cảm   ●●         ●●         ●          ○        ●●●
"""

import logging
import json
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy.orm import Session

from models.truth import UniversalTruth, UniverseValues, TruthCategory
from config import settings
from utils.json_helpers import extract_json_object

logger = logging.getLogger(__name__)

# ── Value × Phase compatibility matrix ────────────────────────────────────────
VALUE_PHASE_MATRIX = {
    "Hy vọng":        {"khai_sinh": 3, "troi_day": 2, "cuc_thinh": 0, "bien_co": 0, "phuc_sinh": 3},
    "Kiên nhẫn":      {"khai_sinh": 2, "troi_day": 3, "cuc_thinh": 1, "bien_co": 1, "phuc_sinh": 2},
    "Dũng cảm":       {"khai_sinh": 0, "troi_day": 2, "cuc_thinh": 2, "bien_co": 3, "phuc_sinh": 3},
    "Mất mát":        {"khai_sinh": 0, "troi_day": 1, "cuc_thinh": 2, "bien_co": 3, "phuc_sinh": 2},
    "Phục hồi":       {"khai_sinh": 0, "troi_day": 1, "cuc_thinh": 0, "bien_co": 2, "phuc_sinh": 3},
    "Công bằng":      {"khai_sinh": 1, "troi_day": 2, "cuc_thinh": 3, "bien_co": 2, "phuc_sinh": 1},
    "Truyền cảm hứng":{"khai_sinh": 2, "troi_day": 2, "cuc_thinh": 1, "bien_co": 0, "phuc_sinh": 3},
}

# ── MacroStage -> the phase vocabulary this module's content is written in ────
# The Truth content (VALUE_PHASE_MATRIX and every truth's `strongest_in_phases`)
# was authored against the old 5-phase arc, while MacroArc now runs the 6-stage
# biblical arc. models/universe.py records how they line up: `troi_day` and
# `bien_co` were both superseded by `sa_nga` + `dong_hoang`. Map through that so a
# universe in one of the three newer stages still matches phase-tagged content
# instead of matching nothing.
_STAGE_TO_PHASES: dict[str, set[str]] = {
    "khai_sinh":  {"khai_sinh"},
    "sa_nga":     {"troi_day", "bien_co"},
    "dong_hoang": {"troi_day", "bien_co"},
    "cuc_thinh":  {"cuc_thinh"},
    "phuc_sinh":  {"phuc_sinh"},
    "khai_huyen": {"phuc_sinh"},
    # stages still stored on older rows
    "troi_day":   {"troi_day"},
    "bien_co":    {"bien_co"},
}


def phases_for_stage(stage: str | None) -> set[str]:
    """Legacy phase labels that apply to a universe sitting in `stage`."""
    if not stage:
        return set()
    return _STAGE_TO_PHASES.get(stage, {stage})


def get_current_stage(db, universe_id: int) -> str | None:
    """The universe's MacroArc stage, or None when it has no arc yet."""
    from models.universe import MacroArc
    arc = db.query(MacroArc).filter(MacroArc.universe_id == universe_id).first()
    if not arc or not arc.current_stage:
        return None
    return getattr(arc.current_stage, "value", arc.current_stage)


SCORE_LABEL = {3: "●●●", 2: "●●", 1: "●", 0: "○"}
PHASES = ["khai_sinh", "troi_day", "cuc_thinh", "bien_co", "phuc_sinh"]

# ── Default universal truths to seed ─────────────────────────────────────────
_DEFAULT_TRUTHS = [
    # THỜI GIAN
    {
        "truth_id": "TRU_001",
        "category": TruthCategory.thoi_gian,
        "statement": "Thời gian không chờ đợi ai — mỗi khoảnh khắc không sống trọn vẹn là mất đi mãi mãi.",
        "origins": ["Stoic philosophy", "Buddhist impermanence", "Memento Mori tradition"],
        "life_manifestations": [
            "Người trẻ nghĩ mình còn nhiều thời gian nên trì hoãn",
            "Người già hối hận vì đã không dám làm điều mình muốn",
            "Viral trend #YOLO phản chiếu nỗi sợ này",
        ],
        "emotion_created": "Gấp gáp + Trân trọng + Nhẹ nhõm khi hành động",
        "demographic": "25-35 tuổi đang cảm thấy đời trôi qua",
        "strongest_in_phases": ["bien_co", "phuc_sinh"],
    },
    {
        "truth_id": "TRU_002",
        "category": TruthCategory.thoi_gian,
        "statement": "Quá khứ không thể thay đổi — nhưng ý nghĩa của nó thì có.",
        "origins": ["Viktor Frankl - Man's Search for Meaning", "Narrative therapy"],
        "life_manifestations": [
            "Người từng thất bại tự kể lại câu chuyện như 'bài học đắt giá'",
            "Comeback story được yêu thích hơn success story thẳng đứng",
        ],
        "emotion_created": "Hy vọng + Được phép tha thứ bản thân",
        "demographic": "Tất cả lứa tuổi đã từng trải qua thất bại",
        "strongest_in_phases": ["phuc_sinh", "bien_co"],
    },
    # QUYỀN LỰC
    {
        "truth_id": "TRU_003",
        "category": TruthCategory.quyen_luc,
        "statement": "Quyền lực không làm người ta xấu — nó chỉ phóng đại những gì đã có sẵn bên trong.",
        "origins": ["Aristotle Politics", "Lord Acton", "Stanford Prison Experiment"],
        "life_manifestations": [
            "Manager được thăng chức lộ ra bản chất thao túng",
            "CEO nổi tiếng khiêm tốn vẫn khiêm tốn dù công ty IPO",
        ],
        "emotion_created": "Rùng mình nhận ra + Tự hỏi bản thân sẽ thế nào",
        "demographic": "Người đi làm văn phòng 22-40 tuổi",
        "strongest_in_phases": ["cuc_thinh", "bien_co"],
    },
    {
        "truth_id": "TRU_004",
        "category": TruthCategory.quyen_luc,
        "statement": "Người thực sự mạnh không cần chứng minh sức mạnh — họ không cảm thấy bị đe dọa.",
        "origins": ["Tao Te Ching", "Stoicism", "Bruce Lee philosophy"],
        "life_manifestations": [
            "Người hay to tiếng trong phòng họp thường là người bất an nhất",
            "Leader thực sự lắng nghe trước khi nói",
        ],
        "emotion_created": "Khao khát trở nên như vậy + Nhận ra ai đang giả vờ mạnh quanh mình",
        "demographic": "20-35 tuổi đang học cách lãnh đạo hoặc bị lãnh đạo tệ",
        "strongest_in_phases": ["troi_day", "cuc_thinh"],
    },
    # SỰ THAY ĐỔI
    {
        "truth_id": "TRU_005",
        "category": TruthCategory.su_thay_doi,
        "statement": "Thay đổi thực sự đến từ bên trong — áp lực bên ngoài chỉ tạo ra sự tuân thủ tạm thời.",
        "origins": ["Carl Rogers", "Self-Determination Theory", "Buddhist psychology"],
        "life_manifestations": [
            "Diet vì người yêu ép → thất bại; diet vì muốn khỏe cho con → thành công",
            "Học vì sợ trượt → quên ngay; học vì tò mò → nhớ mãi",
        ],
        "emotion_created": "Được phép tự quyết + Trách nhiệm với bản thân",
        "demographic": "Tất cả — nhưng resonates nhất với 18-28 tuổi đang tìm định hướng",
        "strongest_in_phases": ["khai_sinh", "phuc_sinh"],
    },
    {
        "truth_id": "TRU_006",
        "category": TruthCategory.su_thay_doi,
        "statement": "Con người sợ thay đổi không phải vì thay đổi xấu — mà vì họ sợ mất đi cái họ đã quen.",
        "origins": ["Loss Aversion (Kahneman)", "Status Quo Bias", "Attachment Theory"],
        "life_manifestations": [
            "Người không thể rời công việc độc hại vì quen với sự ổn định",
            "Chọn mối quan hệ tệ vì sợ cô đơn hơn sợ đau khổ",
        ],
        "emotion_created": "Tự nhận ra mình + Thương bản thân hơn",
        "demographic": "25-45 tuổi đang mắc kẹt trong một vòng lặp",
        "strongest_in_phases": ["bien_co", "cuc_thinh"],
    },
    # MẤT MÁT
    {
        "truth_id": "TRU_007",
        "category": TruthCategory.mat_mat,
        "statement": "Mất mát không kết thúc cuộc sống — nó chỉ thay đổi hình dạng của nó.",
        "origins": ["Kübler-Ross grief stages", "The Year of Magical Thinking", "Buddhist grief"],
        "life_manifestations": [
            "Người mất người thân học sống một cuộc sống mới, không phải ít hơn",
            "Startup thất bại → doanh nhân xuất sắc hơn nhờ bài học đó",
        ],
        "emotion_created": "Được an ủi + Cho phép mình đau + Nhìn thấy con đường phía trước",
        "demographic": "Tất cả — nhưng đặc biệt resonates với người đang trong giai đoạn mất mát",
        "strongest_in_phases": ["bien_co", "phuc_sinh"],
    },
    # CON NGƯỜI
    {
        "truth_id": "TRU_008",
        "category": TruthCategory.con_nguoi,
        "statement": "Người ta không phản đối lý luận — họ phản đối vì cảm thấy không được tôn trọng.",
        "origins": ["Dale Carnegie", "Marshall Rosenberg NVC", "Jonathan Haidt"],
        "life_manifestations": [
            "Tranh luận Facebook không ai thắng vì không ai nghe",
            "Nhân viên làm theo ý sếp không phải vì logic mà vì sợ",
        ],
        "emotion_created": "Aha moment + Muốn thử cách tiếp cận khác",
        "demographic": "Tất cả — đặc biệt người hay tranh luận hoặc quản lý người khác",
        "strongest_in_phases": ["troi_day", "cuc_thinh"],
    },
    {
        "truth_id": "TRU_009",
        "category": TruthCategory.con_nguoi,
        "statement": "Cô đơn không phải là không có người bên cạnh — mà là không được thấu hiểu.",
        "origins": ["John Cacioppo loneliness research", "Brené Brown", "Fromm - The Art of Loving"],
        "life_manifestations": [
            "Người đông bạn bè nhất căn phòng vẫn có thể cô đơn nhất",
            "Online friends có thể fill in gap này — vì họ thực sự lắng nghe",
        ],
        "emotion_created": "Được thấu hiểu + Nhẹ nhõm khi biết không phải mình duy nhất",
        "demographic": "18-35 tuổi đặc biệt; phổ biến ở thế hệ Z",
        "strongest_in_phases": ["khai_sinh", "bien_co"],
    },
    # HỆ THỐNG
    {
        "truth_id": "TRU_010",
        "category": TruthCategory.he_thong,
        "statement": "Hệ thống không được thiết kế để thất bại — chúng được thiết kế để phục vụ ai đó, và câu hỏi là: ai?",
        "origins": ["Noam Chomsky", "Systems thinking", "Institutional theory"],
        "life_manifestations": [
            "Thuế phức tạp không phải vì phức tạp — mà vì ai đó muốn nó phức tạp",
            "Quy trình xin việc dài dòng lọc bỏ người cần sự linh hoạt",
        ],
        "emotion_created": "Tỉnh ngộ + Tức giận có lý + Muốn hành động",
        "demographic": "20-40 tuổi đã từng bị hệ thống làm khó",
        "strongest_in_phases": ["cuc_thinh", "bien_co"],
    },
    # Ý NGHĨA
    {
        "truth_id": "TRU_011",
        "category": TruthCategory.y_nghia,
        "statement": "Người ta không tìm kiếm hạnh phúc — họ tìm kiếm ý nghĩa. Hạnh phúc chỉ là phụ sản.",
        "origins": ["Viktor Frankl", "Aristotle Eudaimonia", "Martin Seligman PERMA"],
        "life_manifestations": [
            "Người có nghề nghiệp ý nghĩa chịu được lương thấp hơn người không có",
            "Volunteer trở thành addiction vì nó cho ý nghĩa, không phải vì vui",
        ],
        "emotion_created": "Được phép từ bỏ cuộc đua hạnh phúc + Tập trung vào điều quan trọng hơn",
        "demographic": "25-45 tuổi đang mid-life questioning",
        "strongest_in_phases": ["khai_sinh", "phuc_sinh"],
    },
    {
        "truth_id": "TRU_012",
        "category": TruthCategory.y_nghia,
        "statement": "Điều khiến người ta nhớ bạn sau khi chết không phải thành tựu — mà là cảm xúc bạn tạo ra cho họ.",
        "origins": ["Maya Angelou quote", "Positive psychology", "Eulogy virtue vs resume virtue"],
        "life_manifestations": [
            "Không ai nhớ GPA của người bạn yêu quý — họ nhớ bạn ấy luôn có mặt khi cần",
            "Video đi viral vì gây cảm xúc, không vì thông tin",
        ],
        "emotion_created": "Khao khát sống có ý nghĩa hơn + Xem lại ưu tiên cuộc đời",
        "demographic": "30+ tuổi; nhưng gen Z cũng bắt đầu hỏi câu này",
        "strongest_in_phases": ["phuc_sinh", "bien_co"],
    },
]


def seed_universal_truths(db: Session) -> int:
    """
    Seed default UniversalTruths if none exist yet.
    Called at startup. Idempotent — checks by truth_id before inserting.
    Returns count of newly inserted rows.
    """
    inserted = 0
    for t in _DEFAULT_TRUTHS:
        existing = db.query(UniversalTruth).filter(UniversalTruth.truth_id == t["truth_id"]).first()
        if not existing:
            db.add(UniversalTruth(**t))
            inserted += 1
    if inserted:
        db.commit()
        logger.info("[TruthService] Seeded %d universal truths", inserted)
    return inserted


def get_truths(db: Session, category: Optional[str] = None) -> list:
    """List all truths, optionally filtered by category."""
    q = db.query(UniversalTruth).filter(UniversalTruth.is_active == True)  # noqa: E712
    if category:
        q = q.filter(UniversalTruth.category == category)
    return q.order_by(UniversalTruth.truth_id).all()


def get_truth(db: Session, truth_id: int) -> Optional[UniversalTruth]:
    return db.query(UniversalTruth).filter(UniversalTruth.id == truth_id).first()


def _coerce_truth_category(value) -> TruthCategory:
    if isinstance(value, TruthCategory):
        return value
    try:
        return TruthCategory(value)
    except Exception as exc:
        raise ValueError(f"Invalid truth category: {value}") from exc


def _normalize_truth_data(data: dict) -> dict:
    normalized = dict(data or {})
    if "category" in normalized and normalized["category"] is not None:
        normalized["category"] = _coerce_truth_category(normalized["category"])
    return normalized


def create_truth(db: Session, data: dict) -> UniversalTruth:
    truth = UniversalTruth(**_normalize_truth_data(data))
    db.add(truth)
    db.commit()
    db.refresh(truth)
    return truth


def update_truth(db: Session, truth_id: int, data: dict) -> Optional[UniversalTruth]:
    truth = db.query(UniversalTruth).filter(UniversalTruth.id == truth_id).first()
    if not truth:
        return None
    for k, v in _normalize_truth_data(data).items():
        if hasattr(truth, k):
            setattr(truth, k, v)
    truth.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(truth)
    return truth


def delete_truth(db: Session, truth_id: int) -> bool:
    truth = db.query(UniversalTruth).filter(UniversalTruth.id == truth_id).first()
    if not truth:
        return False
    db.delete(truth)
    db.commit()
    return True


def get_universe_values(db: Session, universe_id: int) -> UniverseValues:
    """Get (or auto-create with defaults) the UniverseValues row for a universe."""
    uv = db.query(UniverseValues).filter(UniverseValues.universe_id == universe_id).first()
    if not uv:
        uv = UniverseValues(
            universe_id=universe_id,
            core_values=["Hy vọng", "Kiên nhẫn", "Dũng cảm"],
            central_truth="Mỗi con người đều xứng đáng được thấu hiểu.",
            lesson_per_episode="Người xem rời đi với cảm giác được nhìn thấy — không chỉ được giải trí.",
            forbidden="Không được thao túng cảm xúc người xem vì lợi nhuận mà không mang lại giá trị thực.",
            value_matrix=VALUE_PHASE_MATRIX,
        )
        db.add(uv)
        db.commit()
        db.refresh(uv)
    return uv


def upsert_universe_values(db: Session, universe_id: int, data: dict) -> UniverseValues:
    uv = db.query(UniverseValues).filter(UniverseValues.universe_id == universe_id).first()
    if not uv:
        uv = UniverseValues(universe_id=universe_id, **data)
        db.add(uv)
    else:
        for k, v in data.items():
            if hasattr(uv, k):
                setattr(uv, k, v)
        uv.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(uv)
    return uv


def get_truth_block(db: Session, universe_id: int) -> str:
    """
    Build the Layer 7B prompt injection block for the Orchestrator.
    Returns empty string if universe has no values configured.
    """
    uv = db.query(UniverseValues).filter(UniverseValues.universe_id == universe_id).first()
    if not uv:
        return ""

    lines = [
        "════════════════════════════════════════════════════════",
        "GIÁ TRỊ & CHÂN LÝ — Layer 7B: Lương Tâm Của Vũ Trụ",
        "════════════════════════════════════════════════════════",
        "Đây là tầng LƯƠNG TÂM — nội dung không có giá trị thực sẽ bị loại.",
        "Kịch bản phải vượt qua 3 câu hỏi bắt buộc TRƯỚC KHI hoàn thiện.",
        "",
    ]

    if uv.central_truth:
        lines.append(f"CHÂN LÝ TRUNG TÂM: {uv.central_truth}")

    if uv.core_values:
        lines.append(f"GIÁ TRỊ CỐT LÕI: {' | '.join(uv.core_values)}")

    if uv.lesson_per_episode:
        lines.append(f"BÀI HỌC MỖI TẬP: {uv.lesson_per_episode}")

    if uv.forbidden:
        lines.append(f"ĐIỀU CẤM KỴ: {uv.forbidden}")

    lines.append("")
    lines.append("3 CÂU HỎI BẮT BUỘC — PHẢI TRẢ LỜI BẰNG KỊCH BẢN, KHÔNG PHẢI LỜI:")
    lines.append("  Q1. Người xem sẽ mang gì về sau khi xem xong? (cảm xúc / bài học / hành động)")
    lines.append("  Q2. Chân lý này được THỂ HIỆN qua hành động/hình ảnh nào trong video? (không được giảng đạo)")
    lines.append("  Q3. Có khoảnh khắc im lặng để người xem tự rút ra bài học không? (≥1 scene emotion_target='tự ngộ')")
    lines.append("")
    lines.append("→ Nếu kịch bản không trả lời được cả 3 câu hỏi này = kịch bản chưa có linh hồn.")
    lines.append("→ PHẢI thêm ít nhất 1 scene silent insight trước khi xuất JSON final.")
    lines.append("════════════════════════════════════════════════════════")

    return "\n".join(lines)


async def validate_script_for_values(
    universe_id: int,
    script_text: str,
    db: Session,
) -> dict:
    """
    AI validation: runs the 3 mandatory value questions against a script text.
    Returns a dict with: passed (bool), scores (Q1/Q2/Q3 each 0-100),
    overall_score, feedback, suggestion.
    """
    from services.gemini_service import generate_text

    uv = get_universe_values(db, universe_id)

    prompt = f"""Bạn là trợ lý kiểm tra "lương tâm kịch bản" cho hệ thống NOVIVO GENESIS.

GIÁ TRỊ VŨ TRỤ:
- Chân lý trung tâm: {uv.central_truth or 'Chưa cấu hình'}
- Giá trị cốt lõi: {', '.join(uv.core_values or [])}
- Bài học mỗi tập: {uv.lesson_per_episode or 'Chưa cấu hình'}
- Điều cấm kỵ: {uv.forbidden or 'Chưa cấu hình'}

KỊCH BẢN CẦN KIỂM TRA:
{script_text[:3000]}

Hãy đánh giá kịch bản theo 3 tiêu chí bắt buộc:

Q1. SAU KHI XEM XONG — người xem sẽ mang gì về?
    (cảm xúc / bài học / hành động cụ thể)
    Điểm: 0-100 (0 = không rõ, 100 = rất rõ ràng và có giá trị)

Q2. CHÂN LÝ ĐƯỢC THỂ HIỆN — qua hành động/hình ảnh nào?
    (không được giảng đạo bằng lời — phải qua hành động)
    Điểm: 0-100

Q3. KHOẢNH KHẮC IM LẶNG — có scene nào để người xem TỰ RÚT RA bài học không?
    (ít nhất 1 scene với emotion_target = nhận thức/tự ngộ)
    Điểm: 0-100

VI PHẠM ĐIỀU CẤM KỴ — có vi phạm không? (true/false)

Trả lời ĐÚNG định dạng JSON sau:
{{
  "q1_score": 0,
  "q1_answer": "string — người xem sẽ mang về điều gì",
  "q2_score": 0,
  "q2_answer": "string — chân lý được thể hiện qua gì",
  "q3_score": 0,
  "q3_answer": "string — khoảnh khắc im lặng ở đâu hoặc thiếu",
  "violates_forbidden": false,
  "overall_score": 0,
  "passed": false,
  "feedback": "string — tổng đánh giá ngắn gọn",
  "suggestion": "string — 1-2 câu gợi ý cụ thể để cải thiện"
}}"""

    try:
        raw = await generate_text(prompt, temperature=0.3)
        result = extract_json_object(raw)
        if result:
            # Ensure overall_score and passed are computed if not provided
            if "overall_score" not in result:
                result["overall_score"] = int((result.get("q1_score", 0) + result.get("q2_score", 0) + result.get("q3_score", 0)) / 3)
            if "passed" not in result:
                result["passed"] = result["overall_score"] >= 60 and not result.get("violates_forbidden", False)
            return result
    except Exception as e:
        logger.warning("[TruthService] Validation AI error: %s", e)

    # Fallback
    return {
        "q1_score": 0, "q1_answer": "Không thể phân tích",
        "q2_score": 0, "q2_answer": "Không thể phân tích",
        "q3_score": 0, "q3_answer": "Không thể phân tích",
        "violates_forbidden": False,
        "overall_score": 0,
        "passed": False,
        "feedback": "Không thể phân tích kịch bản lúc này.",
        "suggestion": "Hãy thử lại sau.",
    }


async def analyze_video_effectiveness(
    universe_id: int,
    video_id: str,
    metrics: dict,
    db: Session,
) -> dict:
    """
    Post-video analysis: check if the video actually delivered value based on metrics.
    metrics: { views, watch_rate, share_rate, deep_comment_rate, save_rate, notes_from_team }
    Returns analysis dict with value_score, insights, recommendations.
    """
    from services.gemini_service import generate_text

    uv = get_universe_values(db, universe_id)

    prompt = f"""Phân tích hiệu quả THỰC TẾ của 1 video dựa trên số liệu và giá trị vũ trụ.

GIÁ TRỊ VŨ TRỤ:
- Chân lý: {uv.central_truth or 'Chưa cấu hình'}
- Giá trị: {', '.join(uv.core_values or [])}
- Bài học mỗi tập: {uv.lesson_per_episode or 'Chưa cấu hình'}

SỐ LIỆU VIDEO (id: {video_id}):
- Lượt xem: {metrics.get('views', 'N/A')}
- Tỉ lệ xem hết: {metrics.get('watch_rate', 'N/A')}%
- Tỉ lệ share: {metrics.get('share_rate', 'N/A')}%
- Tỉ lệ comment sâu (>5 từ): {metrics.get('deep_comment_rate', 'N/A')}%
- Tỉ lệ lưu video: {metrics.get('save_rate', 'N/A')}%
- Ghi chú từ team: {metrics.get('notes_from_team', 'Không có')}

Phân tích:
1. Video có thực sự truyền tải GIÁ TRỊ không? (dựa trên deep_comment_rate và save_rate — đây là 2 chỉ số giá trị thực)
2. Đề xuất 2-3 điều cần cải thiện cho tập tiếp theo

Trả lời JSON:
{{
  "value_score": 0,
  "value_delivered": true,
  "value_indicators": ["string"],
  "insights": "string",
  "recommendations": ["string", "string"]
}}"""

    try:
        raw = await generate_text(prompt, temperature=0.3)
        result = extract_json_object(raw)
        if result:
            # Update used_in_videos tracking on the truths used
            return result
    except Exception as e:
        logger.warning("[TruthService] Analyze video AI error: %s", e)

    return {
        "value_score": 50,
        "value_delivered": True,
        "value_indicators": [],
        "insights": "Không thể phân tích lúc này.",
        "recommendations": [],
    }


def get_value_matrix() -> dict:
    """Return the 7×5 value × phase compatibility matrix with labels."""
    return {
        "matrix": VALUE_PHASE_MATRIX,
        "score_labels": SCORE_LABEL,
        "phases": PHASES,
        "values": list(VALUE_PHASE_MATRIX.keys()),
    }


TRUTH_REFERENCE = {
    "module": "Giá Trị & Chân Lý",
    "description": (
        "Tầng lương tâm của mọi nội dung. Mọi kịch bản phải vượt qua 3 câu hỏi bắt buộc "
        "trước khi được Orchestrator xuất ra. Nội dung không có giá trị thực sẽ bị từ chối."
    ),
    "categories": {
        "thoi_gian": "Về Thời Gian — chân lý bất biến về sự trôi chảy của thời gian",
        "quyen_luc": "Về Quyền Lực — chân lý về bản chất của authority và leadership",
        "su_thay_doi": "Về Sự Thay Đổi — chân lý về transformation và growth",
        "mat_mat": "Về Mất Mát — chân lý về grief và resilience",
        "con_nguoi": "Về Con Người — chân lý về human nature và connection",
        "he_thong": "Về Hệ Thống — chân lý về institutions và power structures",
        "y_nghia": "Về Ý Nghĩa — chân lý về purpose và legacy",
    },
    "mandatory_questions": [
        "Người xem sẽ mang gì về sau khi xem xong?",
        "Chân lý này được THỂ HIỆN qua hành động/hình ảnh nào trong video?",
        "Có khoảnh khắc im lặng để người xem tự rút ra bài học không?",
    ],
    "value_matrix": get_value_matrix(),
}
