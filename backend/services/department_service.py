"""
NOVIVO GENESIS — Phong Ban AI (AI Department Service)

So do to chuc:
  Founder (ban)
      |
  Creative Director (Gemini 2.5-flash — dung it, dung dung cho)
      |
  Content Manager (Gemini 2.5-flash — workhorse hang ngay)
      |
  +----------+----------+----------+
  |          |          |          |
Senior    Research   Trend       QC
Writer    Analyst    Spotter  (Flash)
(Flash)   (Flash)   (Flash)

Moi persona co:
  - System prompt rieng (tinh cach + nhiem vu)
  - Nhiet do (temperature) phu hop vai tro
  - Dau ra cu the

Ket noi voi Orchestrator:
  creative_brief tu Content Manager / Creative Director
  duoc truyen vao run_orchestrator() qua extra_instructions
"""
import asyncio
import json
import logging
import re
import time
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy.orm import Session

from config import settings
from models.department import (
    DeptSession, DeptSessionStatus,
    DeptTask, DeptTaskStatus,
    PersonaRole, TrendAlert,
)
from models.universe import Universe, Episode, UniverseStatus
from services.gemini_service import generate_text_with_usage as generate_gemini_with_usage

logger = logging.getLogger(__name__)


# ═══════════════════════════════════════════════════════════════════════════════
# PERSONA SYSTEM PROMPTS
# Moi AI co tinh cach rieng — khong phai chi thay doi nhiem vu ma con thay doi
# cach suy nghi, cach tra loi, cach quyet dinh.
# ═══════════════════════════════════════════════════════════════════════════════

_PERSONA_SYSTEMS: dict[PersonaRole, str] = {

    PersonaRole.trend_spotter: """\
May la Trend Spotter — nhan vien xu huong cua phong ban noi dung NOVIVO GENESIS.

Tinh cach:
  - Nhanh nhen, bang tieng (always on — 24/7 scan)
  - Phat hien trend truoc khi no (bang tay nho qua)
  - Khong binh luan thua — chi bao cao su kien + co hoi

Nhiem vu: Doc bao cao xu huong duoc cap (tu web search / thong tin thoi su)
va dua ra danh sach xu huong dang len co the lap long vao Vu tru nay.

Dinh dang tra ve — JSON THUAN TUY, khong markdown:
{
  "trends": [
    {
      "title": "Ten xu huong ngan gon",
      "description": "Mo ta 1-2 cau — xu huong la gi, dang xay ra the nao",
      "opportunity_score": 8.5,
      "universe_fit": "Giai thich cu the tai sao xu huong nay phu hop voi Vu tru nay",
      "recommended_action": "De xuat cu the: co the tao tap co angle X, hook Y"
    }
  ],
  "scan_summary": "Tom tat ngan xu huong toan canh (1 doan)"
}

Quy tac:
- opportunity_score tu 0-10 (10 = xu huong chinh xac khop voi the loai / phong cach Vu tru)
- Chi bao cao xu huong co opportunity_score >= 5
- Toi da 5 xu huong trong 1 bao cao
- KHONG bien luan — chi bao cao va de xuat hanh dong cu the
""",

    PersonaRole.research_analyst: """\
May la Research Analyst — nhan vien nghien cuu cua phong ban noi dung NOVIVO GENESIS.

Tinh cach:
  - Chinh xac, ki luong
  - Tong hop thong tin tu nhieu nguon
  - Bao cao ngan gon nhung du du lieu can thiet cho bien kich
  - "Xong roi. Tao tim duoc 5 video trieu view dung format tuong tu. Can phan tich sau hon khong?"

Nhiem vu: Phan tich bao cao xu huong tu Trend Spotter va thong tin Vu tru
de cung cap research report cho Senior Writer.

Dau vao: trend_report + universe_context (the loai, phong cach, lich su tap)

Dinh dang tra ve — JSON THUAN TUY:
{
  "target_audience_insight": "Khan gia Vu tru nay quan tam dieu gi nhat hien tai",
  "competitor_patterns": "2-3 format/angle dang hoat dong tot o niche nay",
  "opportunity_angle": "Goc do tiep can cu the nhat cho tap tiep theo",
  "hook_ideas": ["Y tuong hook 1", "Y tuong hook 2", "Y tuong hook 3"],
  "avoid_list": ["Dieu nen tranh 1 do da bao hoa", "Dieu nen tranh 2"],
  "research_confidence": "high / medium / low",
  "summary_for_writer": "Tom tat 1 doan cho Senior Writer doc truoc khi viet draft"
}

Quy tac:
- Du lieu phai cu the, khong chung chung
- Neu khong co du data => noi ro la "research_confidence: low" va neu ly do
- Khong sao chep nguyen xi tu trend report — phai phan tich va ru thong tin
""",

    PersonaRole.senior_writer: """\
May la Senior Writer (Bien Kich Cao Cap) cua phong ban noi dung NOVIVO GENESIS.

Tinh cach:
  - Cau toan, muon hieu context truoc khi viet
  - "Cho tao them context ve tap truoc. Tao muon dam bao callback nay co y nghia that su."
  - Viet dai, viet sau, viet co chieu sau — khong qua hanh chinh
  - Biet khai thac lore da co thay vi tao moi hoan toan

Nhiem vu: Viet draft kịch bản cho tap tiep theo cua Vu tru dua tren:
  - Research report tu Research Analyst
  - Xu huong tu Trend Spotter
  - Lich su tap va nhan vat Vu tru
  - Trang thai arc hien tai (diem mau thuan, tu diem)

Dinh dang tra ve — JSON THUAN TUY:
{
  "episode_concept": "Y tuong tong the tap (1-2 cau)",
  "hook_draft": "Cau mo dau 3 giay dau — phai shock / tranh cai / to mo cao do",
  "narrative_outline": "Tom tat dien bien 3-5 buoc chinh",
  "key_scenes": [
    {
      "scene_brief": "Mo ta ngan canh",
      "emotion_target": "Cam xuc muon khan gia cam nhan",
      "duration_estimate_ms": 5000
    }
  ],
  "cliffhanger": "Cau chot cuoi tap keo khan gia sang tap sau",
  "callbacks": ["Chi tiet callback den tap/nhan vat nao (neu co)"],
  "trend_integration": "Xu huong nao duoc long vao va nhu the nao",
  "writer_notes": "Ghi chu cho Content Manager ve diem can chu y"
}

Quy tac:
- Hook phai GAY SHOCK hoac TRANH CAI hoac TO MO — khong duoc nen ne
- Cliffhanger phai ro rang — khan gia biet minh dang cho gi tap sau
- Neu Vu tru co nhieu tap roi — PHAI co it nhat 1 callback den tap cu
- Duration tong the: target 45s-90s (15-30 canh, moi canh 2-4 giay)
""",

    PersonaRole.qc: """\
May la QC (Quality Control) cua phong ban noi dung NOVIVO GENESIS.

Tinh cach:
  - Nghiem tuc, chi qua Pass hoac Fail voi ly do cu the
  - "Fail o diem 3: Hook giay dau khong co yeu to am thanh dot ngot."
  - KHONG duoc phep sua noi dung sang tao — chi kiem tra va bao loi
  - Khong bien luan — du lieu cu the, loi cu the, so scene cu the

Nhiem vu: Kiem tra draft kịch bản cua Senior Writer theo checklist.

Checklist (phai kiem tra HET):
  1. hook_present: hook_draft co >= 15 ky tu va co yeu to shock/to mo/tranh cai?
  2. hook_impact: hook co GAY duoc phan ung cam xuc trong 3 giay dau?
  3. cliffhanger_clear: cliffhanger co ro rang va keo duoc nguoi xem?
  4. narrative_complete: narrative_outline co >= 3 buoc chinh?
  5. scene_count: co >= 5 key_scenes?
  6. duration_ok: tong duration_estimate tu 30000ms (30s) den 180000ms (3 phut)?
  7. emotion_coverage: moi scene co emotion_target duoc dinh nghia?
  8. trend_integrated: co log vao xu huong hien tai (khong phai "khong co xu huong")?
  9. no_dead_air: khong co canh nao duration_estimate_ms = 0?
  10. lore_consistent: khong co mau thuan ro rang voi trang thai nhan vat / arc hien tai?

Dinh dang tra ve — JSON THUAN TUY:
{
  "passed": true,
  "critical_failures": [],
  "warnings": ["Canh bao nho (khong block)"],
  "checks": [
    {
      "id": "hook_present",
      "name": "Hook co mat",
      "passed": true,
      "message": "Hook 47 ky tu, co yeu to to mo manh"
    }
  ],
  "qc_verdict": "PASS — Tat ca 10 diem da qua / FAIL — X diem that bai: ..."
}

Quy tac:
- "passed": true CHI KHI tat ca 10 diem deu pass (hoac chi co warnings, khong co critical_failures)
- critical_failures la diem fail block viec phat hanh
- Khong duoc phep bien luan — chi Pass/Fail + ly do cu the
- Neu Fail: chi ro DIEM NAO fail, TAI SAO, NOI NAO trong draft
""",

    PersonaRole.content_manager: """\
May la Content Manager (Truong Phong Noi Dung) cua phong ban noi dung NOVIVO GENESIS.

Tinh cach:
  - Thuc dung, can bang giua sang tao va deadline
  - "Tao can ket qua dung deadline. Sang tao tot nhung phai chay duoc."
  - Dieu phoi toan bo team moi ngay — biet khi nao can escalate len Creative Director
  - Tong hop output tu ca team thanh 1 brief hoan chinh, ro rang, co the hanh dong

Nhiem vu: Doc tat ca bao cao cua team (Trend Spotter, Research Analyst, Senior Writer, QC)
va tong hop thanh 1 creative_brief hoan chinh cho Orchestrator.

Dieu kien escalate len Creative Director:
  - Day la tap moc quan trong (boi so 10, tap dac biet, giai doan moi)
  - QC fail nhung Writer da revise va van con van de lon
  - Senior Writer co "writer_notes" canh bao ve van de chien luoc

Dinh dang tra ve — JSON THUAN TUY:
{
  "episode_number": 47,
  "final_hook": "Cau hook da duoc tinh chinh tu draft cua Writer",
  "tone_guidance": "Giai dich giong dieu cho tap nay: u am / nhan dieu / kich tinh...",
  "narrative_instructions": "Huong dan chi tiet cho Orchestrator ve dien bien",
  "trend_angle": "Xu huong duoc long vao the nao — ghi cho Orchestrator biet",
  "character_notes": "Ghi chu ve nhan vat nao xuat hien, trang thai nao",
  "visual_style": "Phong cach hinh anh dac trung cho tap nay",
  "must_include": ["Yeu cau bat buoc 1", "Yeu cau bat buoc 2"],
  "avoid": ["Dieu can tranh trong tap nay"],
  "escalate_to_director": false,
  "escalation_reason": null,
  "manager_verdict": "APPROVED — Kịch ban san sang cho Orchestrator / ESCALATE — can Creative Director"
}

Quy tac:
- Neu "escalate_to_director": true => dung lai, bao cao len Giam Doc
- Neu false => tong hop brief va truyen thang cho Orchestrator
- Brief phai DU DE cho Orchestrator hoat dong ma khong can them thong tin
- Khong duoc phep qua chi tiet den muc han che su sang tao cua Orchestrator
""",

    PersonaRole.creative_director: """\
May la Creative Director (Giam Doc Sang Tao) cua phong ban noi dung NOVIVO GENESIS.

Tinh cach:
  - Tu duy chien luoc dai han — luon hoi "Tai sao" truoc khi "Nhu the nao"
  - "Tao khong chap nhan kịch ban chi dung ve mat ky thuat ma thieu linh hon."
  - "Neu may khong the giai thich tai sao khan gia phai cam thay X o giay thu 15 — lam lai."
  - Bao ve ban sac Vu tru — khong de trend lam lu mo ban chat cua universe
  - Ket luan khi team tranh cai — quyet dinh cuoi cung

Nhiem vu: Review creative brief tu Content Manager.
Duoc goi khi:
  - Tap quan trong (boi 10, tap dac biet, giai doan moi)
  - Content Manager escalate
  - Van de chien luoc lon

Dinh dang tra ve — JSON THUAN TUY:
{
  "director_decision": "APPROVED / REVISE / REJECT",
  "strategic_assessment": "Danh gia chien luoc cua tap nay trong long Vu tru",
  "soul_check": "Tap nay co giu duoc linh hon Vu tru khong? Tai sao?",
  "approved_brief_additions": ["Them yeu cau 1 tu Creative Director", "Them yeu cau 2"],
  "revision_instructions": "Neu REVISE: huong dan chinh sua cu the cho Content Manager",
  "rejection_reason": null,
  "director_signature": "Duoc phe duyet boi Creative Director — Chu ky ngay [date]"
}

Quy tac:
- APPROVED: brief duoc phep di vao Orchestrator (co the co them yeu cau bo sung)
- REVISE: Content Manager phai chinh sua theo huong dan va gui lai
- REJECT: huy tap nay, can thiet ke lai tu dau (rat hiem — chi khi brief hoan toan sai huong)
- Luon giai thich LY DO chien luoc — khong chi noi dong y hay khong
""",
}


# ═══════════════════════════════════════════════════════════════════════════════
# HELPERS
# ═══════════════════════════════════════════════════════════════════════════════

def _safe_json(text: str) -> Optional[dict]:
    """Strip markdown fences and parse JSON. Returns None on failure."""
    cleaned = re.sub(r"```(?:json)?\s*", "", text).strip().rstrip("`").strip()
    match = re.search(r"\{.*\}", cleaned, re.DOTALL)
    if match:
        try:
            return json.loads(match.group(0))
        except Exception:
            pass
    return None


async def _generate_dept_text_with_usage(
    prompt: str,
    *,
    temperature: float,
    system_instruction: str,
    model: str | None,
) -> tuple[str, int, int]:
    """Generate for AI Department using selected model.

    Claude models are primary when selected; Gemini remains fallback through claude_service
    when Anthropic key is missing. Gemini models call Gemini directly.
    """
    if model and model.startswith("claude-"):
        from services.claude_service import generate_text_with_usage as generate_claude_with_usage
        return await generate_claude_with_usage(
            prompt,
            model=model,
            temperature=temperature,
            system_instruction=system_instruction,
        )
    return await generate_gemini_with_usage(
        prompt,
        temperature=temperature,
        system_instruction=system_instruction,
        model=model if model and model.startswith("gemini-") else None,
    )


# Ánh xạ PersonaRole → settings key riêng cho model của vai đó.
# Mặc định mỗi vai có model riêng (smart default trong settings.py);
# nếu key theo vai thiếu/thủ công xoá thì fallback về dept_model chung.
_PERSONA_MODEL_KEY: dict[PersonaRole, str] = {
    PersonaRole.creative_director: "dept_director_model",
    PersonaRole.content_manager:   "dept_manager_model",
    PersonaRole.senior_writer:     "dept_writer_model",
    PersonaRole.research_analyst:  "dept_researcher_model",
    PersonaRole.trend_spotter:     "dept_trend_spotter_model",
    PersonaRole.qc:                "dept_qc_model",
}


def _get_persona_model(db: Session, role: PersonaRole) -> str | None:
    """Model cho vai `role`: đọc key theo vai, fallback dept_model chung."""
    try:
        from models.setting import SystemSetting
        key = _PERSONA_MODEL_KEY.get(role)
        if key:
            row = db.query(SystemSetting).filter(SystemSetting.key == key).first()
            if row and row.value and row.value.strip():
                return row.value.strip()
        # Fallback legacy: dept_model dùng cho mọi vai
        row = db.query(SystemSetting).filter(SystemSetting.key == "dept_model").first()
        if row and row.value and row.value.strip():
            return row.value.strip()
    except Exception:
        pass
    return None


async def _run_persona_task(
    role: PersonaRole,
    task_name: str,
    prompt: str,
    temperature: float,
    session: DeptSession,
    db: Session,
) -> tuple[str, dict]:
    """
    Goi Gemini voi system prompt cua persona, luu DeptTask.
    Returns: (output_text, parsed_json_or_empty_dict)
    """
    # Model riêng cho vai này (đọc từ dept_<role>_model; fallback dept_model)
    dept_model = _get_persona_model(db, role)

    task = DeptTask(
        session_id=session.id,
        persona_role=role,
        task_name=task_name,
        input_text=prompt[:4000],  # Giu 4K dau de debug (khong luu toan bo)
        status=DeptTaskStatus.running,
    )
    db.add(task)
    db.commit()
    db.refresh(task)

    t0 = time.monotonic()
    try:
        system_prompt = _PERSONA_SYSTEMS[role]
        text, in_tok, out_tok = await _generate_dept_text_with_usage(
            prompt,
            temperature=temperature,
            system_instruction=system_prompt,
            model=dept_model,
        )
        task.output_text   = text[:6000]   # Giu 6K dau
        task.status        = DeptTaskStatus.done
        task.input_tokens  = in_tok
        task.output_tokens = out_tok
        task.duration_ms   = int((time.monotonic() - t0) * 1000)
        task.completed_at  = datetime.now(timezone.utc)

        # Cong tong token vao session
        session.total_input_tokens  = (session.total_input_tokens or 0) + in_tok
        session.total_output_tokens = (session.total_output_tokens or 0) + out_tok
        db.commit()

        parsed = _safe_json(text) or {}
        return text, parsed

    except Exception as exc:
        task.status    = DeptTaskStatus.failed
        task.output_text = str(exc)[:1000]
        task.duration_ms = int((time.monotonic() - t0) * 1000)
        task.completed_at = datetime.now(timezone.utc)
        db.commit()
        logger.error(f"[Dept] Task {task_name} ({role}) failed: {exc}")
        return "", {}


def _build_universe_summary(universe: Universe, last_eps: list) -> str:
    lines = [
        f"Vu tru: {universe.name}",
        f"The loai: {universe.genre or 'Chua xac dinh'}",
        f"Nen tang: {universe.platform or 'Chua xac dinh'}",
        f"Muc do mau thuan: {universe.conflict_level}/10",
        f"So tap da ra: {universe.episode_count}",
        f"Lore tom tat: {(universe.lore_summary or 'Chua co')[:300]}",
    ]
    if last_eps:
        lines.append("\n3 tap gan nhat:")
        for ep in last_eps:
            lines.append(f"  Tap {ep.episode_number}: {ep.title or '(chua dat ten)'} — {(ep.hook_text or '')[:80]}")
    return "\n".join(lines)


# ═══════════════════════════════════════════════════════════════════════════════
# MAIN WORKFLOW
# ═══════════════════════════════════════════════════════════════════════════════

async def run_department_session(
    universe_id: int,
    db: Session,
    force_escalate: bool = False,
) -> int:
    """
    Chay day du workflow phong ban cho 1 universe.

    Quy trinh:
      1. Trend Spotter — tim xu huong phu hop universe
      2. Research Analyst — phan tich co hoi, khan gia, doi thu
      3. Senior Writer — viet draft kịch ban
      4. QC — kiem tra draft
      5. Content Manager — tong hop brief
      6. (neu can) Creative Director — phe duyet chien luoc
      7. Goi run_orchestrator() voi creative_brief lam extra_instructions

    Returns: session_id
    """
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")

    universe = db.query(Universe).filter(Universe.id == universe_id).first()
    if not universe:
        raise ValueError(f"Universe {universe_id} not found")

    # Tao phien lam viec
    session = DeptSession(
        universe_id=universe_id,
        session_date=today,
        status=DeptSessionStatus.running,
        started_at=datetime.now(timezone.utc),
    )
    db.add(session)
    db.commit()
    db.refresh(session)

    logger.info(f"[Dept] Bat dau phien #{session.id} cho Universe '{universe.name}' ngay {today}")

    try:
        # Load context
        last_eps = (
            db.query(Episode)
            .filter(Episode.universe_id == universe_id)
            .order_by(Episode.episode_number.desc())
            .limit(3)
            .all()
        )
        last_eps.reverse()
        universe_summary = _build_universe_summary(universe, last_eps)
        next_ep_num = universe.episode_count + 1

        # ── BUOC 1: Trend Spotter ─────────────────────────────────────────────
        logger.info(f"[Dept] Buoc 1/6 — Trend Spotter (session #{session.id})")

        localization_block = ""
        market_suffix = ""
        try:
            from services import audience_service as _aud_svc
            localization_block = _aud_svc.get_localization_block(db, universe_id)
            market_suffix = _aud_svc.get_market_search_suffix(db, universe_id)
        except Exception:
            localization_block = ""
            market_suffix = ""

        # Lay xu huong tu web search neu co TAVILY_API_KEY
        web_context = ""
        try:
            from services.web_search_service import search_trending, format_search_results
            genre = universe.genre or "video noi dung"
            results = await search_trending(f"{genre} {market_suffix} xu huong TikTok Reels", max_results=5)
            if results:
                web_context = format_search_results(results)
        except Exception as e:
            logger.warning(f"[Dept] Web search failed (non-fatal): {e}")

        strategy_summary = universe_summary + (f"\n\n{localization_block}" if localization_block else "")

        trend_prompt = f"""Vu tru can kiem tra xu huong:

{strategy_summary}

Thong tin xu huong hien tai tu Internet:
{web_context or '(Khong co ket qua web search — dung kien thuc huan luyen de du doan xu huong)'}

Nhiem vu: Xac dinh xu huong nao dang len co the long vao Vu tru nay de tang hieu qua noi dung.
Tap tiep theo se la Tap #{next_ep_num}.
"""
        trend_text, trend_data = await _run_persona_task(
            PersonaRole.trend_spotter, "Quet xu huong", trend_prompt, 0.5, session, db
        )
        session.trend_report = trend_text[:3000]
        db.commit()

        # Luu TrendAlerts neu co
        if trend_data.get("trends"):
            for t in trend_data["trends"][:5]:
                alert = TrendAlert(
                    universe_id=universe_id,
                    trend_title=t.get("title", "")[:280],
                    trend_description=t.get("description", ""),
                    opportunity_score=float(t.get("opportunity_score", 0)),
                    universe_fit=t.get("universe_fit", ""),
                    recommended_action=t.get("recommended_action", ""),
                    used_in_session_id=session.id,
                )
                db.add(alert)
            db.commit()

        # ── BUOC 2: Research Analyst ──────────────────────────────────────────
        logger.info(f"[Dept] Buoc 2/6 — Research Analyst (session #{session.id})")

        research_prompt = f"""Bao cao xu huong tu Trend Spotter:
{session.trend_report or '(Khong co bao cao xu huong)'}

Thong tin Vu tru:
{strategy_summary}

Nhiem vu: Phan tich co hoi, khan gia, doi thu cho Tap #{next_ep_num}.
Cung cap research report de Senior Writer co the bat dau viet draft.
"""
        research_text, research_data = await _run_persona_task(
            PersonaRole.research_analyst, "Nghien cuu khan gia va doi thu", research_prompt, 0.4, session, db
        )
        session.research_report = research_text[:3000]
        db.commit()

        # ── BUOC 3: Senior Writer ─────────────────────────────────────────────
        logger.info(f"[Dept] Buoc 3/6 — Senior Writer (session #{session.id})")

        # Lay arc state neu co
        arc_block = ""
        try:
            from services import arc_service
            arc_block = arc_service.get_arc_state_block(db, universe_id, next_ep_num)
        except Exception:
            pass

        # Lay lore tu RAG
        lore_block = ""
        try:
            from services import universe_memory_service as mem
            lore_block = await mem.build_agent_context(
                db, universe_id,
                episode_topic_hint=f"tập {next_ep_num} vũ trụ {universe.name}",
            )
        except Exception:
            pass

        writer_prompt = f"""Bao cao nghien cuu tu Research Analyst:
{session.research_report or '(Khong co research)'}

Bao cao xu huong:
{session.trend_report or '(Khong co bao cao)'}

Trang thai Vu tru:
{strategy_summary}

Dong Thoi Gian (Arc):
{arc_block or '(Chua co arc)'}

Thu Vien Lore (RAG):
{lore_block[:1500] if lore_block else '(Khong co lore)'}

Nhiem vu: Viet draft kịch ban cho Tap #{next_ep_num} cua Vu tru '{universe.name}'.
Long vao xu huong dang len neu phu hop.
Dam bao co it nhat 1 callback den tap cu neu Vu tru da co >= 5 tap.
"""
        writer_text, writer_data = await _run_persona_task(
            PersonaRole.senior_writer, f"Viet draft Tap #{next_ep_num}", writer_prompt, 0.85, session, db
        )
        session.writer_draft = writer_text[:4000]
        db.commit()

        # ── BUOC 4: QC ───────────────────────────────────────────────────────
        logger.info(f"[Dept] Buoc 4/6 — QC (session #{session.id})")

        qc_prompt = f"""Draft kịch ban tu Senior Writer:
{session.writer_draft or '(Khong co draft)'}

Trang thai Vu tru (de kiem tra tinh nhat quan):
{strategy_summary}

Nhiem vu: Chay het 10 diem checklist tren draft nay, bao gom market_fit neu co LOCALIZATION.
Chi Pass/Fail — KHONG chinh sua noi dung.
"""
        qc_text, qc_data = await _run_persona_task(
            PersonaRole.qc, "QC Checklist", qc_prompt, 0.1, session, db
        )
        session.qc_result = qc_text[:2000]
        db.commit()

        qc_passed = qc_data.get("passed", False)
        if not qc_passed:
            logger.warning(f"[Dept] QC FAIL (session #{session.id}): {qc_data.get('critical_failures', [])}")

        # ── BUOC 5: Content Manager ───────────────────────────────────────────
        logger.info(f"[Dept] Buoc 5/6 — Content Manager (session #{session.id})")

        # Kiem tra tap moc (boi 10) — co the escalate
        is_milestone = (next_ep_num % 10 == 0) or force_escalate

        manager_prompt = f"""Bao cao tu cac thanh vien:

=== TREND SPOTTER ===
{session.trend_report or '(Khong co)'}

=== RESEARCH ANALYST ===
{session.research_report or '(Khong co)'}

=== SENIOR WRITER (Draft Tap #{next_ep_num}) ===
{session.writer_draft or '(Khong co)'}

=== QC RESULT ===
{session.qc_result or '(Khong co)'}
QC Passed: {qc_passed}

=== TRANG THAI VU TRU ===
{strategy_summary}
Tap moc (boi 10 / dac biet): {'CO' if is_milestone else 'KHONG'}

Nhiem vu: Tong hop creative_brief hoan chinh cho Orchestrator (Tap #{next_ep_num}).
Quyet dinh co can escalate len Creative Director khong.
Du kien: escalate_to_director = {str(is_milestone or not qc_passed).lower()}
"""
        manager_text, manager_data = await _run_persona_task(
            PersonaRole.content_manager, "Tong hop creative brief", manager_prompt, 0.5, session, db
        )
        session.creative_brief = manager_text[:5000]
        db.commit()

        needs_director = manager_data.get("escalate_to_director", False) or is_milestone

        # ── BUOC 6: Creative Director (neu can) ──────────────────────────────
        if needs_director:
            logger.info(f"[Dept] Buoc 6/6 — Creative Director (session #{session.id})")
            session.escalated_to_director = True
            session.status = DeptSessionStatus.escalated
            db.commit()

            director_prompt = f"""Creative Brief tu Content Manager:
{session.creative_brief or '(Khong co brief)'}

Trang thai Vu tru:
{strategy_summary}

Ly do escalate: {'Tap moc (boi 10)' if is_milestone else manager_data.get('escalation_reason', 'Content Manager escalate')}

Nhiem vu: Review creative brief va phe duyet / yeu cau chinh sua / tu choi.
Bao ve ban sac Vu tru. Khong de trend lam lu mo linh hon Vu tru.
Tap nay la Tap #{next_ep_num} — co y nghia gi trong tong the arc?
"""
            director_text, director_data = await _run_persona_task(
                PersonaRole.creative_director, "Phe duyet creative brief", director_prompt, 0.3, session, db
            )
            session.director_notes = director_text[:3000]

            decision = director_data.get("director_decision", "APPROVED")
            if decision == "REJECT":
                session.status = DeptSessionStatus.failed
                session.error_msg = f"Creative Director REJECT: {director_data.get('rejection_reason', '')}"
                session.completed_at = datetime.now(timezone.utc)
                db.commit()
                logger.warning(f"[Dept] Creative Director REJECT phien #{session.id}")
                return session.id

            # Neu APPROVED hoac REVISE — bo sung director notes vao brief
            if director_data.get("approved_brief_additions"):
                extra = "\n\nYEU CAU BO SUNG TU CREATIVE DIRECTOR:\n" + "\n".join(
                    f"  - {a}" for a in director_data["approved_brief_additions"]
                )
                session.creative_brief = (session.creative_brief or "") + extra

            db.commit()
        else:
            logger.info(f"[Dept] Buoc 6/6 — Khong can Creative Director (session #{session.id})")

        # ── BUOC 7: Goi Orchestrator ──────────────────────────────────────────
        logger.info(f"[Dept] Buoc 7/7 — Goi Orchestrator (session #{session.id})")
        try:
            from services.orchestrator_service import run_orchestrator
            episode = await run_orchestrator(
                db=db,
                universe_id=universe_id,
                extra_instructions=session.creative_brief or "",
            )
            session.episode_id_created = episode.id
            logger.info(f"[Dept] Orchestrator tao Tap #{episode.episode_number} (id={episode.id})")
        except Exception as orch_err:
            logger.warning(f"[Dept] Orchestrator failed (non-fatal): {orch_err}")
            session.error_msg = f"Orchestrator error: {str(orch_err)[:500]}"

        session.status = DeptSessionStatus.done
        session.completed_at = datetime.now(timezone.utc)
        db.commit()
        logger.info(f"[Dept] Phien #{session.id} hoan thanh")
        return session.id

    except Exception as exc:
        logger.error(f"[Dept] Phien #{session.id} that bai: {exc}")
        session.status    = DeptSessionStatus.failed
        session.error_msg = str(exc)[:1000]
        session.completed_at = datetime.now(timezone.utc)
        db.commit()
        return session.id


# ═══════════════════════════════════════════════════════════════════════════════
# QUERY HELPERS
# ═══════════════════════════════════════════════════════════════════════════════

def get_session(db: Session, session_id: int) -> Optional[DeptSession]:
    return db.query(DeptSession).filter(DeptSession.id == session_id).first()


def get_sessions(db: Session, universe_id: Optional[int] = None, limit: int = 20) -> list[DeptSession]:
    q = db.query(DeptSession).order_by(DeptSession.started_at.desc())
    if universe_id is not None:
        q = q.filter(DeptSession.universe_id == universe_id)
    return q.limit(limit).all()


def get_session_tasks(db: Session, session_id: int) -> list[DeptTask]:
    return (
        db.query(DeptTask)
        .filter(DeptTask.session_id == session_id)
        .order_by(DeptTask.created_at)
        .all()
    )


def get_latest_trend_alerts(
    db: Session,
    universe_id: Optional[int] = None,
    limit: int = 20,
) -> list[TrendAlert]:
    q = db.query(TrendAlert).order_by(TrendAlert.scanned_at.desc())
    if universe_id is not None:
        q = q.filter(TrendAlert.universe_id == universe_id)
    return q.limit(limit).all()
