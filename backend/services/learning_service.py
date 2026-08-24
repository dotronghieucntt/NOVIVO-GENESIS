"""
NOVIVO GENESIS — Active Learning Loop Service (Module 12)

"Không hỏi = không học = chỉ là công cụ tự động, không phải sinh vật học tập."

Core functions:
  1. schedule_checkins()    — Tạo 3 lịch hỏi khi tập được đăng (T+0, T+24h, T+7d)
  2. generate_questions()   — AI sinh câu hỏi context-aware (không random!)
  3. process_answers()      — AI rút ra bài học có cấu trúc từ câu trả lời
  4. find_or_merge_lesson() — Dedup qua ChromaDB similarity
  5. check_and_promote()    — Tự động thăng cấp bài học → ViralRule khi đủ bằng chứng
  6. get_pending_checkins() — Danh sách check-in chờ nhân viên
  7. get_lesson_library()   — Toàn bộ bài học + confidence level
"""

import logging
import json
import uuid
from datetime import datetime, timezone, timedelta
from typing import Optional
from sqlalchemy.orm import Session
from sqlalchemy import func

from models.learning import (
    EpisodeCheckIn, StructuredLesson,
    CheckInTiming, CheckInStatus, LessonStatus, LessonCategory,
)
from models.universe import (
    Episode, Universe, ViralRule, RuleCategory,
    FailureEntry, FailureType,
)
from config import settings
from services.gemini_service import generate_text
from services.chroma_ef import get_embedding_function, get_chroma_client
from services.chroma_compat import get_collection_with_legacy_fallback

logger = logging.getLogger(__name__)

_LESSON_COLLECTION = "novivo_genesis_lesson_library"
_LESSON_LEGACY_COLLECTION = "novivo" + "_lesson_library"
_lesson_client = None
_lesson_collection = None
_lesson_available: Optional[bool] = None

# Confidence thresholds → lesson status
THRESHOLD_EMERGING  = 3
THRESHOLD_RULE      = 5
THRESHOLD_LAW       = 10

# Timing offsets
TIMING_OFFSETS = {
    CheckInTiming.post:  timedelta(hours=0),
    CheckInTiming.day_1: timedelta(hours=24),
    CheckInTiming.day_7: timedelta(days=7),
}


# ─── ChromaDB setup ───────────────────────────────────────────────────────────

def _get_collection():
    global _lesson_client, _lesson_collection, _lesson_available
    if _lesson_available is False:
        return None
    if _lesson_collection is not None:
        return _lesson_collection
    try:
        import chromadb
        _lesson_client = get_chroma_client()
        _lesson_collection = get_collection_with_legacy_fallback(_lesson_client,
            name=_LESSON_COLLECTION,
            legacy_name=_LESSON_LEGACY_COLLECTION,
            embedding_function=get_embedding_function(),
            metadata={"hnsw:space": "cosine"},
        )
        _lesson_available = True
        logger.info("[Learning] ChromaDB lesson collection ready")
        return _lesson_collection
    except Exception as e:
        logger.warning(f"[Learning] ChromaDB unavailable: {e}")
        _lesson_available = False
        return None


def _safe_meta(d: dict) -> dict:
    out = {}
    for k, v in d.items():
        if v is None:
            out[k] = ""
        elif isinstance(v, (list, dict)):
            out[k] = json.dumps(v, ensure_ascii=False)
        else:
            out[k] = str(v)
    return out


def _lesson_doc_text(lesson: StructuredLesson) -> str:
    return (
        f"BÀI HỌC: {lesson.bai_hoc}\n"
        f"BẰNG CHỨNG: {lesson.chung_minh}\n"
        f"HÀNH ĐỘNG: {lesson.hanh_dong}\n"
        f"DANH MỤC: {lesson.category.value if lesson.category else ''}"
    )


def _index_lesson(lesson: StructuredLesson) -> None:
    col = _get_collection()
    if not col:
        return
    cid = lesson.chroma_id or f"lesson_{lesson.id}"
    try:
        col.upsert(
            ids=[cid],
            documents=[_lesson_doc_text(lesson)],
            metadatas=[_safe_meta({
                "lesson_id":   lesson.id,
                "universe_id": lesson.universe_id,
                "category":    lesson.category.value if lesson.category else "other",
                "do_tin_cay":  lesson.do_tin_cay,
                "status":      lesson.status.value,
            })],
        )
    except Exception as e:
        logger.warning(f"[Learning] ChromaDB upsert failed: {e}")


def _find_similar_lesson(text: str, universe_id: Optional[int] = None, threshold: float = 0.85) -> Optional[str]:
    """Return chroma_id of semantically similar lesson, or None if no match."""
    col = _get_collection()
    if not col:
        return None
    try:
        where = {"universe_id": str(universe_id)} if universe_id else None
        results = col.query(query_texts=[text], n_results=1, where=where)
        if results["distances"] and results["distances"][0]:
            dist = results["distances"][0][0]
            # cosine distance: 0 = identical, <0.15 = very similar (1 - 0.85 = 0.15)
            if dist < (1.0 - threshold):
                ids = results["ids"][0]
                return ids[0] if ids else None
    except Exception as e:
        logger.warning(f"[Learning] ChromaDB similarity search failed: {e}")
    return None


# ─── 1. Schedule check-ins when episode is published ─────────────────────────

def schedule_checkins(db: Session, episode_id: int) -> list[EpisodeCheckIn]:
    """
    Called when an episode is published.
    Creates 3 check-in records: T+0, T+24h, T+7d.
    Questions will be generated lazily when the check-in is due.
    """
    ep = db.query(Episode).filter(Episode.id == episode_id).first()
    if not ep:
        raise ValueError(f"Episode {episode_id} not found")

    now = datetime.now(timezone.utc)
    checkins = []
    for timing in CheckInTiming:
        # Skip if already exists
        existing = db.query(EpisodeCheckIn).filter(
            EpisodeCheckIn.episode_id == episode_id,
            EpisodeCheckIn.timing == timing,
        ).first()
        if existing:
            continue

        ci = EpisodeCheckIn(
            episode_id  = episode_id,
            universe_id = ep.universe_id,
            timing      = timing,
            status      = CheckInStatus.pending,
            questions   = [],
            due_at      = now + TIMING_OFFSETS[timing],
        )
        db.add(ci)
        checkins.append(ci)

    db.commit()
    logger.info(f"[Learning] Scheduled {len(checkins)} check-ins for episode {episode_id}")
    return checkins


# ─── 2. Generate context-aware questions ─────────────────────────────────────

async def generate_questions(
    db: Session,
    checkin_id: int,
) -> EpisodeCheckIn:
    """
    Generates context-aware questions for a check-in.
    Questions are NOT random — they're targeted based on:
      - What formula was used in this episode (first test?)
      - Failure Library: what data is missing?
      - Arc stage: is the Universe transitioning?
      - Timing (T+0 vs T+24h vs T+7d asks very different things)
    """
    ci = db.query(EpisodeCheckIn).filter(EpisodeCheckIn.id == checkin_id).first()
    if not ci:
        raise ValueError(f"CheckIn {checkin_id} not found")

    ep       = db.query(Episode).filter(Episode.id == ci.episode_id).first()
    universe = db.query(Universe).filter(Universe.id == ci.universe_id).first()
    # The episode row can be gone (deleted universe / manually removed episode)
    # while its check-ins survive. Every line below dereferences `ep`, so without
    # this guard the endpoint crashed with AttributeError on NoneType.script_json.
    if not ep:
        raise ValueError(
            f"Không tìm thấy tập của check-in {checkin_id} (episode_id={ci.episode_id})"
        )

    # ── Build context for question generation ────────────────────────────────
    context_parts = []
    question_context = {}

    # What formula was used? Was it first-time?
    ep_script = ep.script_json or {}
    formula_id = ep_script.get("formula_id") or ep_script.get("formula_used")
    if formula_id:
        from models.universe import ViralFormula
        formula = db.query(ViralFormula).filter(ViralFormula.id == formula_id).first()
        if formula:
            usage_count = formula.use_count or 0
            is_first_test = usage_count <= 1
            context_parts.append(
                f"Công thức sử dụng: {formula.name} "
                f"({'lần đầu thử nghiệm — cần data đặc biệt' if is_first_test else f'đã dùng {usage_count} lần'})"
            )
            question_context["formula_id"]    = formula_id
            question_context["formula_name"]  = formula.name
            question_context["first_test"]    = is_first_test

    # Arc stage
    try:
        from models.universe import MacroArc
        arc = db.query(MacroArc).filter(MacroArc.universe_id == ci.universe_id).first()
        if arc:
            context_parts.append(f"Giai đoạn story arc: {arc.current_stage.value}")
            question_context["arc_stage"] = arc.current_stage.value
    except Exception:
        pass

    # Failure Library gaps — what failure types have least data?
    failure_counts = {}
    for ft in FailureType:
        count = db.query(func.count(FailureEntry.id)).filter(
            FailureEntry.failure_type == ft,
            FailureEntry.is_active == True,  # noqa: E712
        ).scalar() or 0
        failure_counts[ft.value] = count
    least_documented = sorted(failure_counts.items(), key=lambda x: x[1])[:2]
    if least_documented:
        least_types = ", ".join(f[0] for f in least_documented)
        context_parts.append(f"Failure Library đang thiếu data nhất về: {least_types}")
        question_context["failure_gaps"] = [f[0] for f in least_documented]

    # Existing lessons for this universe — what's still hypothesis?
    weak_lessons = db.query(StructuredLesson).filter(
        StructuredLesson.universe_id == ci.universe_id,
        StructuredLesson.status == LessonStatus.hypothesis,
        StructuredLesson.do_tin_cay < 3,
    ).limit(2).all()
    if weak_lessons:
        weak_text = " | ".join(l.bai_hoc for l in weak_lessons)
        context_parts.append(f"Bài học cần xác nhận thêm: {weak_text}")

    context_block = "\n".join(f"- {c}" for c in context_parts) if context_parts else "(không có context đặc biệt)"

    timing_guidance = {
        CheckInTiming.post: (
            "ngay sau khi đăng (T+0). Hỏi về: quy trình đăng, "
            "thumbnail được chọn, phản ứng đầu tiên, vấn đề kỹ thuật."
        ),
        CheckInTiming.day_1: (
            "sau 24 giờ (T+24h). Hỏi về: view 24h so với kỳ vọng, "
            "những comment nổi bật, đoạn video nào gây phản ứng, điều bất thường."
        ),
        CheckInTiming.day_7: (
            "sau 7 ngày (T+7d). Hỏi về: so sánh với tập trước, "
            "khán giả có quay lại xem tập tiếp không, bài học rút ra."
        ),
    }

    prompt = f"""Bạn là hệ thống học tập tự động NOVIVO GENESIS — chủ động hỏi nhân viên sau mỗi lần đăng video.

Video: Tập {ep.episode_number} — "{ep.title or 'Không tiêu đề'}"
Vũ trụ: {universe.name} | Thể loại: {universe.genre or '?'}
Thời điểm hỏi: {timing_guidance[ci.timing]}

Context về video này (để câu hỏi KHÔNG random):
{context_block}

Nhiệm vụ: Sinh ra ĐÚNG 3-4 câu hỏi ngắn gọn, dứt khoát cho nhân viên.
Quy tắc câu hỏi:
- Phù hợp với thời điểm ({ci.timing.value})
- Nhắm vào dữ liệu đang thiếu nhất trong hệ thống (dựa theo context)
- Có thể trả lời trong 1-3 câu ngắn
- Cụ thể, không hỏi chung chung ("Bạn có hài lòng không?" = câu hỏi tệ)
- Tiếng Việt, giọng thực tiễn như đồng nghiệp hỏi nhau

Trả về JSON ONLY:
{{"questions": ["câu hỏi 1", "câu hỏi 2", "câu hỏi 3"]}}"""

    try:
        raw = await generate_text(prompt, temperature=0.4)
        import re
        match = re.search(r'\{.*\}', raw, re.DOTALL)
        if match:
            data = json.loads(match.group(0))
            questions = data.get("questions", [])
        else:
            questions = []
    except Exception as e:
        logger.warning(f"[Learning] Question generation failed: {e}")
        questions = _fallback_questions(ci.timing)

    # Ensure we always have at least some questions
    if not questions:
        questions = _fallback_questions(ci.timing)

    ci.questions         = questions
    ci.question_context  = question_context
    db.commit()
    db.refresh(ci)
    return ci


def _fallback_questions(timing: CheckInTiming) -> list[str]:
    """Static fallback questions if AI generation fails."""
    if timing == CheckInTiming.post:
        return [
            "Quá trình đăng có vấn đề gì không?",
            "Thumbnail nào được chọn và tại sao?",
            "Phản ứng đầu tiên của khán giả là gì?",
        ]
    elif timing == CheckInTiming.day_1:
        return [
            "View 24h đầu so với kỳ vọng thế nào?",
            "Comment nổi bật nhất là gì?",
            "Có điều gì bất thường xảy ra không?",
        ]
    else:
        return [
            "Video này so với tập trước thế nào?",
            "Khán giả có quay lại xem tập tiếp không?",
            "Mày muốn hệ thống rút ra gì từ video này?",
        ]


# ─── 3. Process answers → structured lesson ───────────────────────────────────

async def process_answers(
    db: Session,
    checkin_id: int,
    answers: dict,          # {question_index_str: answer_text}
    answered_by: Optional[int] = None,
) -> Optional[StructuredLesson]:
    """
    Process staff answers → extract structured lesson via Gemini.
    Performs semantic deduplication before creating a new lesson.
    If similar lesson exists → increment its confidence instead.
    """
    ci = db.query(EpisodeCheckIn).filter(EpisodeCheckIn.id == checkin_id).first()
    if not ci:
        raise ValueError(f"CheckIn {checkin_id} not found")

    ci.answers     = answers
    ci.answered_by = answered_by
    ci.answered_at = datetime.now(timezone.utc)
    ci.status      = CheckInStatus.answered
    db.commit()

    ep       = db.query(Episode).filter(Episode.id == ci.episode_id).first()
    universe = db.query(Universe).filter(Universe.id == ci.universe_id).first()

    # Build Q&A text
    qa_pairs = []
    for i, q in enumerate(ci.questions or []):
        ans = answers.get(str(i), answers.get(i, "")).strip()
        if ans:
            qa_pairs.append(f"Câu hỏi: {q}\nTrả lời: {ans}")
    qa_text = "\n\n".join(qa_pairs)

    if not qa_text:
        logger.info(f"[Learning] CheckIn {checkin_id} has no answers — skipping lesson extraction")
        return None

    prompt = f"""Bạn là hệ thống học tập NOVIVO GENESIS — rút ra bài học có cấu trúc từ phản hồi của nhân viên.

Video: Tập {ep.episode_number} — "{ep.title or 'Không tiêu đề'}"
Vũ trụ: {universe.name} | Thể loại: {universe.genre or '?'}
Thời điểm: {ci.timing.value}

Phản hồi nhân viên:
{qa_text}

Nhiệm vụ: Từ những câu trả lời trên, rút ra BÀI HỌC CÓ CẤU TRÚC.
Bài học phải:
- Cụ thể, không chung chung
- Có bằng chứng rõ ràng từ câu trả lời
- Có hành động cụ thể cho lần sau
- Có thể áp dụng cho video tương tự

Danh mục (chọn 1): hook | retention | thumbnail | timing | emotion | cliffhanger | structure | platform | other

Trả về JSON ONLY:
{{
  "bai_hoc":    "Bài học 1 câu, cụ thể và actionable",
  "chung_minh": "Bằng chứng từ data hoặc câu trả lời",
  "hanh_dong":  "Hành động cụ thể cho video tiếp theo",
  "ap_dung_cho": ["universe:{universe.name}", "genre:{universe.genre or 'any'}"],
  "category":   "hook"
}}

Nếu câu trả lời không đủ để rút ra bài học rõ ràng, trả về: {{"bai_hoc": null}}"""

    try:
        raw = await generate_text(prompt, temperature=0.3)
        import re
        match = re.search(r'\{.*\}', raw, re.DOTALL)
        if not match:
            logger.warning(f"[Learning] No JSON in lesson extraction response")
            return None
        data = json.loads(match.group(0))
        if not data.get("bai_hoc"):
            logger.info(f"[Learning] Gemini decided no lesson to extract from checkin {checkin_id}")
            return None
    except Exception as e:
        logger.error(f"[Learning] Lesson extraction failed: {e}")
        return None

    # Validate category
    try:
        category = LessonCategory(data.get("category", "other"))
    except ValueError:
        category = LessonCategory.other

    lesson = await find_or_merge_lesson(
        db           = db,
        bai_hoc      = data["bai_hoc"],
        chung_minh   = data.get("chung_minh", ""),
        hanh_dong    = data.get("hanh_dong", ""),
        ap_dung_cho  = data.get("ap_dung_cho", []),
        category     = category,
        universe_id  = ci.universe_id,
        episode_id   = ci.episode_id,
        checkin_id   = ci.id,
    )
    return lesson


# ─── 4. Find or merge lesson (deduplication) ─────────────────────────────────

async def find_or_merge_lesson(
    db: Session,
    bai_hoc: str,
    chung_minh: str,
    hanh_dong: str,
    ap_dung_cho: list,
    category: LessonCategory,
    universe_id: Optional[int],
    episode_id: int,
    checkin_id: int,
) -> StructuredLesson:
    """
    Before creating a new lesson, check if semantically similar one exists.
    If yes → increment its confidence (dedup).
    If no  → create new lesson.
    """
    candidate_text = f"BÀI HỌC: {bai_hoc}\nHÀNH ĐỘNG: {hanh_dong}"

    similar_chroma_id = _find_similar_lesson(candidate_text, universe_id, threshold=0.82)

    if similar_chroma_id:
        # Find the existing lesson
        lesson = db.query(StructuredLesson).filter(
            StructuredLesson.chroma_id == similar_chroma_id
        ).first()
        if lesson:
            return _increment_confidence(db, lesson, episode_id, checkin_id)

    # Create new lesson
    lesson = StructuredLesson(
        universe_id  = universe_id,
        bai_hoc      = bai_hoc,
        chung_minh   = chung_minh,
        hanh_dong    = hanh_dong,
        ap_dung_cho  = ap_dung_cho,
        category     = category,
        do_tin_cay   = 1,
        status       = LessonStatus.hypothesis,
        episode_ids  = [episode_id],
        checkin_ids  = [checkin_id],
    )
    db.add(lesson)
    db.commit()
    db.refresh(lesson)

    # Assign chroma_id + index
    lesson.chroma_id = f"lesson_{lesson.id}"
    db.commit()
    _index_lesson(lesson)

    return lesson


def _increment_confidence(
    db: Session,
    lesson: StructuredLesson,
    episode_id: int,
    checkin_id: int,
) -> StructuredLesson:
    """Add one more confirmation to an existing lesson → update status."""
    lesson.do_tin_cay = (lesson.do_tin_cay or 0) + 1

    # Update status tier
    n = lesson.do_tin_cay
    if n >= THRESHOLD_LAW:
        lesson.status = LessonStatus.law
    elif n >= THRESHOLD_RULE:
        lesson.status = LessonStatus.rule
    elif n >= THRESHOLD_EMERGING:
        lesson.status = LessonStatus.emerging

    # Append episode/checkin to history
    eps = list(lesson.episode_ids or [])
    if episode_id not in eps:
        eps.append(episode_id)
    lesson.episode_ids = eps

    cids = list(lesson.checkin_ids or [])
    if checkin_id not in cids:
        cids.append(checkin_id)
    lesson.checkin_ids = cids

    db.commit()
    db.refresh(lesson)
    _index_lesson(lesson)  # Re-index with updated confidence

    logger.info(f"[Learning] Lesson {lesson.id} confidence now {lesson.do_tin_cay} ({lesson.status.value})")
    return lesson


# ─── 5. Auto-promote lessons to ViralRules ───────────────────────────────────

async def check_and_promote(db: Session) -> list[dict]:
    """
    Scan all lessons for promotion thresholds.
    - 5+ occurrences and not yet promoted → create ViralRule (draft, inactive)
    - 10+ occurrences → activate the rule

    Returns list of promotion events {lesson_id, rule_id, action}.
    """
    promotable = db.query(StructuredLesson).filter(
        StructuredLesson.do_tin_cay >= THRESHOLD_RULE,
        StructuredLesson.promoted_to_rule_id == None,  # noqa: E711
    ).all()

    events = []
    for lesson in promotable:
        rule = await _promote_lesson_to_rule(db, lesson)
        if rule:
            events.append({
                "lesson_id": lesson.id,
                "rule_id":   rule.id,
                "action":    "created_rule" if lesson.do_tin_cay < THRESHOLD_LAW else "activated_law",
                "bai_hoc":   lesson.bai_hoc,
            })

    # Also activate rules for laws (10+)
    to_activate = db.query(StructuredLesson).filter(
        StructuredLesson.do_tin_cay >= THRESHOLD_LAW,
        StructuredLesson.promoted_to_rule_id != None,  # noqa: E711
    ).all()

    for lesson in to_activate:
        rule = db.query(ViralRule).filter(ViralRule.id == lesson.promoted_to_rule_id).first()
        if rule and not rule.is_active:
            rule.is_active = True
            db.commit()
            events.append({
                "lesson_id": lesson.id,
                "rule_id":   rule.id,
                "action":    "activated_mandatory_rule",
                "bai_hoc":   lesson.bai_hoc,
            })
            logger.info(f"[Learning] Rule {rule.id} ACTIVATED as law from lesson {lesson.id}")

    return events


async def _promote_lesson_to_rule(db: Session, lesson: StructuredLesson) -> Optional[ViralRule]:
    """Create a ViralRule from a StructuredLesson."""
    ep = db.query(Episode).filter(
        Episode.id == (lesson.episode_ids or [None])[0]
    ).first() if lesson.episode_ids else None

    universe = db.query(Universe).filter(Universe.id == lesson.universe_id).first() if lesson.universe_id else None

    # Map lesson category to rule category
    cat_map = {
        LessonCategory.hook:        RuleCategory.hook,
        LessonCategory.retention:   RuleCategory.retention,
        LessonCategory.thumbnail:   RuleCategory.visual,
        LessonCategory.timing:      RuleCategory.pacing,
        LessonCategory.emotion:     RuleCategory.engagement,
        LessonCategory.cliffhanger: RuleCategory.structure,
        LessonCategory.structure:   RuleCategory.structure,
        LessonCategory.platform:    RuleCategory.engagement,
        LessonCategory.other:       RuleCategory.structure,
    }
    rule_cat = cat_map.get(lesson.category, RuleCategory.structure)

    is_law = lesson.do_tin_cay >= THRESHOLD_LAW
    rule = ViralRule(
        universe_id = lesson.universe_id,
        title       = f"[AUTO] {lesson.bai_hoc[:80]}",
        description = (
            f"{lesson.hanh_dong}\n\n"
            f"Bằng chứng: {lesson.chung_minh}\n"
            f"Được xác nhận {lesson.do_tin_cay} lần qua check-in thực tế."
            f" Áp dụng cho: {lesson.ap_dung_cho}."
        ),
        category    = rule_cat,
        priority    = min(lesson.do_tin_cay * 2, 20),
        is_active   = is_law,
        constraint  = {"ap_dung_cho": lesson.ap_dung_cho, "source_lesson": lesson.id},
    )
    db.add(rule)
    db.flush()

    lesson.promoted_to_rule_id = rule.id
    lesson.promoted_at         = datetime.now(timezone.utc)
    lesson.status              = LessonStatus.law if is_law else LessonStatus.rule
    db.commit()

    logger.info(
        f"[Learning] Lesson {lesson.id} promoted to ViralRule {rule.id} "
        f"({'ACTIVE LAW' if is_law else 'draft rule'})"
    )
    return rule


# ─── 6. Query helpers ─────────────────────────────────────────────────────────

def get_pending_checkins(
    db: Session,
    universe_id: Optional[int] = None,
    timing: Optional[CheckInTiming] = None,
    overdue_only: bool = False,
) -> list[EpisodeCheckIn]:
    """Return check-ins that are pending (and optionally overdue)."""
    q = db.query(EpisodeCheckIn).filter(EpisodeCheckIn.status == CheckInStatus.pending)
    if universe_id:
        q = q.filter(EpisodeCheckIn.universe_id == universe_id)
    if timing:
        q = q.filter(EpisodeCheckIn.timing == timing)
    if overdue_only:
        q = q.filter(EpisodeCheckIn.due_at <= datetime.now(timezone.utc))
    return q.order_by(EpisodeCheckIn.due_at).all()


def get_due_checkins(db: Session) -> list[EpisodeCheckIn]:
    """Check-ins whose due_at has passed but are still pending."""
    return db.query(EpisodeCheckIn).filter(
        EpisodeCheckIn.status == CheckInStatus.pending,
        EpisodeCheckIn.due_at <= datetime.now(timezone.utc),
    ).order_by(EpisodeCheckIn.due_at).all()


def get_lesson_library(
    db: Session,
    universe_id: Optional[int] = None,
    status: Optional[LessonStatus] = None,
    category: Optional[LessonCategory] = None,
    limit: int = 50,
) -> list[StructuredLesson]:
    q = db.query(StructuredLesson)
    if universe_id:
        q = q.filter(StructuredLesson.universe_id == universe_id)
    if status:
        q = q.filter(StructuredLesson.status == status)
    if category:
        q = q.filter(StructuredLesson.category == category)
    return q.order_by(StructuredLesson.do_tin_cay.desc()).limit(limit).all()


def get_learning_stats(db: Session, universe_id: Optional[int] = None) -> dict:
    cq = db.query(func.count(EpisodeCheckIn.id))
    if universe_id:
        cq = cq.filter(EpisodeCheckIn.universe_id == universe_id)

    total_checkins = cq.scalar() or 0
    pending        = cq.filter(EpisodeCheckIn.status == CheckInStatus.pending).scalar() or 0
    answered       = db.query(func.count(EpisodeCheckIn.id)).filter(
        EpisodeCheckIn.status == CheckInStatus.answered,
        *([] if not universe_id else [EpisodeCheckIn.universe_id == universe_id])
    ).scalar() or 0

    lq = db.query(func.count(StructuredLesson.id))
    if universe_id:
        lq = lq.filter(StructuredLesson.universe_id == universe_id)

    total_lessons = lq.scalar() or 0
    hypotheses = db.query(func.count(StructuredLesson.id)).filter(
        StructuredLesson.status == LessonStatus.hypothesis,
        *([] if not universe_id else [StructuredLesson.universe_id == universe_id])
    ).scalar() or 0
    emerging = db.query(func.count(StructuredLesson.id)).filter(
        StructuredLesson.status == LessonStatus.emerging,
        *([] if not universe_id else [StructuredLesson.universe_id == universe_id])
    ).scalar() or 0
    rules = db.query(func.count(StructuredLesson.id)).filter(
        StructuredLesson.status == LessonStatus.rule,
        *([] if not universe_id else [StructuredLesson.universe_id == universe_id])
    ).scalar() or 0
    laws = db.query(func.count(StructuredLesson.id)).filter(
        StructuredLesson.status == LessonStatus.law,
        *([] if not universe_id else [StructuredLesson.universe_id == universe_id])
    ).scalar() or 0
    promoted = db.query(func.count(StructuredLesson.id)).filter(
        StructuredLesson.promoted_to_rule_id != None,  # noqa: E711
        *([] if not universe_id else [StructuredLesson.universe_id == universe_id])
    ).scalar() or 0

    answer_rate = round(answered / total_checkins * 100, 1) if total_checkins else 0

    return {
        "checkins": {
            "total":       total_checkins,
            "pending":     pending,
            "answered":    answered,
            "answer_rate": answer_rate,
        },
        "lessons": {
            "total":      total_lessons,
            "hypothesis": hypotheses,
            "emerging":   emerging,
            "rule":       rules,
            "law":        laws,
            "promoted_to_viral_rule": promoted,
        },
        "loop_health": "healthy" if answer_rate >= 70 else ("warning" if answer_rate >= 40 else "critical"),
    }





