"""
Module 14 — Tech Research Service
Nghiên Cứu Công Nghệ — quét từ bên ngoài vào

Public API:
  CRUD:
    get_entry(db, entry_id)
    list_entries(db, domain, status, skip, limit)
    create_entry(db, data, user_id)
    update_entry(db, entry_id, data)
    delete_entry(db, entry_id)
    get_stats(db)
    list_scans(db, skip, limit)                → list TechScan records

  Chatbot workflow:
    chatbot_parse(db, user_text, user_id)       → AI parse raw input → TechScan draft
    chatbot_confirm(db, scan_id, overrides)     → save entries from scan

  URL Scan (crawler-backed):
    scan_url(db, url, user_id)                  → crawl URL → AI extract discoveries → TechScan
    confirm_scan_entry(db, scan_id, entry_idx)  → save one entry from a scan result

  AI evaluation:
    evaluate_entry(db, entry_id)                → AI fills evaluation JSON
    generate_test_plan(db, entry_id)            → AI generates test plan
    assess_module_impact(db, entry_id)          → AI maps to affected modules

  Integration:
    mark_integrated(db, entry_id, affected_modules)
    add_test_result(db, entry_id, result)

  Scheduled scan (called from main.py at startup, once per day):
    daily_auto_scan(db)                         → scan default source URLs silently
"""

from __future__ import annotations
import datetime
import logging
import json

logger = logging.getLogger(__name__)

# ══════════════════════════════════════════════════════════════════════════════
# DOMAIN CATALOG
# ══════════════════════════════════════════════════════════════════════════════

DOMAIN_CATALOG = {
    "production": {
        "label": "Công nghệ sản xuất",
        "description": "AI image/video/voice/music — công cụ tạo nội dung",
        "sub_areas": [
            "AI image generation (Midjourney, Stable Diffusion, DALL-E...)",
            "AI video generation (Sora, Runway, Kling, Pika...)",
            "AI voice (ElevenLabs, voice clone, emotion TTS...)",
            "AI music/audio (Suno, Udio, sound effects...)",
            "Video AI tools (lip sync, transition, upscale...)",
        ],
    },
    "platform": {
        "label": "Công nghệ platform",
        "description": "Algorithm updates, tính năng mới, cơ hội đang bỏ ngỏ",
        "sub_areas": [
            "YouTube algorithm & format changes",
            "TikTok / Facebook / Instagram feature updates",
            "Emerging platforms (lối đi chưa ai đi)",
            "API changes & developer opportunities",
            "Creator monetization shifts",
        ],
    },
    "storytelling": {
        "label": "Công nghệ storytelling",
        "description": "Kỹ thuật narrative mới, tâm lý học hành vi, định dạng mới",
        "sub_areas": [
            "Transmedia storytelling",
            "Interactive content / ARG / second screen",
            "Attention span research (neuroscience)",
            "Dopamine & content psychology research",
            "Series vs Standalone / Short vs Long form trends",
            "Live content evolution",
        ],
    },
    "analytics": {
        "label": "Công nghệ phân tích",
        "description": "Tool analytics mới, competitor intel, trend prediction",
        "sub_areas": [
            "Advanced video analytics (beyond YouTube Analytics)",
            "Heatmap / retention analysis tools",
            "Comment sentiment analysis",
            "Competitor reverse-engineering tools",
            "Trend prediction AI",
        ],
    },
}

# ══════════════════════════════════════════════════════════════════════════════
# STATUS TRANSITIONS
# ══════════════════════════════════════════════════════════════════════════════

STATUS_FLOW = {
    "discovered":      ["evaluating", "watching", "rejected"],
    "evaluating":      ["sandbox_testing", "watching", "rejected"],
    "watching":        ["evaluating", "sandbox_testing", "rejected"],
    "sandbox_testing": ["integrated", "watching", "rejected"],
    "integrated":      [],    # terminal — can only be archived
    "rejected":        ["watching"],  # can revive if circumstances change
}

STATUS_LABELS = {
    "discovered":      "Vừa phát hiện",
    "evaluating":      "Đang đánh giá",
    "watching":        "Theo dõi",
    "sandbox_testing": "Đang test sandbox",
    "integrated":      "Đã tích hợp",
    "rejected":        "Đã loại",
}

# ══════════════════════════════════════════════════════════════════════════════
# AFFECTED MODULES MAP — tích hợp cross-module
# ══════════════════════════════════════════════════════════════════════════════

MODULE_MAP = {
    1:  "Quy tắc",
    2:  "Thư viện",
    3:  "Dòng Thời Gian",
    4:  "Xã hội Vạn vật",
    5:  "Công nghệ Lõi",
    6:  "Kỹ Xảo",
    7:  "Hệ Tư Tưởng",
    8:  "Hệ thống Cảm xúc",
    9:  "Sự kiện Thực tế",
    10: "Nhân khẩu học",
    11: "Chính trị Quyền lực Giai cấp",
    12: "Cơ cấu Tiến hóa",
    13: "Drama & Ý kiến Trái chiều",
    14: "Nghiên cứu Công nghệ",
    15: "Knowledge Graph",
    16: "Thuật toán Nền tảng",
    17: "Failure Library",
    18: "Canvas Intelligence",
    19: "Khảo sát & Bài học",
    20: "Người Thầy AI",
    21: "Activity Trail",
}

DOMAIN_TO_MODULES = {
    "production":    [6, 1, 5],       # Kỹ Xảo, Quy tắc, Công nghệ Lõi
    "platform":      [16, 1, 18],     # Thuật toán, Quy tắc, Canvas Intelligence
    "storytelling":  [5, 12, 13],     # Công thức viral, Cơ cấu Tiến hóa, Drama
    "analytics":     [17, 18, 21],    # Failure Library, Canvas Intelligence, Activity Trail
}

# ══════════════════════════════════════════════════════════════════════════════
# CRUD
# ══════════════════════════════════════════════════════════════════════════════

def get_entry(db, entry_id: int):
    from models.tech_research import TechEntry
    entry = db.query(TechEntry).filter(TechEntry.id == entry_id, TechEntry.is_active == True).first()
    if not entry:
        return None
    return _to_dict(entry)


def list_entries(db, domain: str | None = None, status: str | None = None,
                 skip: int = 0, limit: int = 50) -> dict:
    from models.tech_research import TechEntry
    q = db.query(TechEntry).filter(TechEntry.is_active == True)
    if domain:
        q = q.filter(TechEntry.domain == domain)
    if status:
        q = q.filter(TechEntry.status == status)
    total = q.count()
    entries = q.order_by(TechEntry.priority.asc(), TechEntry.created_at.desc()).offset(skip).limit(limit).all()
    return {
        "total": total,
        "items": [_to_dict(e) for e in entries],
    }


def create_entry(db, data: dict, user_id: int | None = None) -> dict:
    from models.tech_research import TechEntry
    entry = TechEntry(
        name=data.get("name", ""),
        domain=data.get("domain", "production"),
        status=data.get("status", "discovered"),
        source=data.get("source", "manual"),
        description=data.get("description"),
        url=data.get("url"),
        why_interesting=data.get("why_interesting"),
        potential_use=data.get("potential_use"),
        evaluation=data.get("evaluation"),
        test_plan=data.get("test_plan"),
        test_results=data.get("test_results"),
        affected_modules=data.get("affected_modules"),
        needs_training=data.get("needs_training", False),
        training_notes=data.get("training_notes"),
        priority=data.get("priority", 5),
        tags=data.get("tags", []),
        discovered_by=user_id,
    )
    db.add(entry)
    db.commit()
    db.refresh(entry)
    return _to_dict(entry)


def update_entry(db, entry_id: int, data: dict) -> dict:
    from models.tech_research import TechEntry
    entry = db.query(TechEntry).filter(TechEntry.id == entry_id).first()
    if not entry:
        raise ValueError(f"TechEntry {entry_id} not found")

    new_status = data.get("status")
    if new_status is not None and new_status != entry.status:
        allowed_next = STATUS_FLOW.get(entry.status, [])
        if new_status not in allowed_next:
            allowed_str = ", ".join(allowed_next) if allowed_next else "(không có — đây là trạng thái cuối)"
            raise ValueError(
                f"Không thể chuyển trạng thái từ '{entry.status}' sang '{new_status}'. "
                f"Chỉ cho phép chuyển sang: {allowed_str}"
            )

    allowed = {
        "name", "domain", "status", "description", "url",
        "why_interesting", "potential_use", "evaluation", "test_plan",
        "test_results", "affected_modules", "needs_training", "training_notes",
        "priority", "tags",
    }
    for k, v in data.items():
        if k in allowed:
            setattr(entry, k, v)
    if data.get("status") == "integrated" and not entry.integrated_at:
        entry.integrated_at = datetime.datetime.utcnow()
    entry.updated_at = datetime.datetime.utcnow()
    db.commit()
    db.refresh(entry)
    return _to_dict(entry)


def delete_entry(db, entry_id: int) -> None:
    from models.tech_research import TechEntry
    entry = db.query(TechEntry).filter(TechEntry.id == entry_id).first()
    if not entry:
        raise ValueError(f"TechEntry {entry_id} not found")
    entry.is_active = False
    entry.updated_at = datetime.datetime.utcnow()
    db.commit()


def add_test_result(db, entry_id: int, result: dict) -> dict:
    from models.tech_research import TechEntry
    entry = db.query(TechEntry).filter(TechEntry.id == entry_id).first()
    if not entry:
        raise ValueError(f"TechEntry {entry_id} not found")
    results = list(entry.test_results or [])
    result["round"] = len(results) + 1
    result["tested_at"] = datetime.datetime.utcnow().isoformat()
    # auto-pass check
    if result.get("baseline") and result.get("result"):
        try:
            pct = ((result["result"] - result["baseline"]) / result["baseline"]) * 100
            result["improvement_pct"] = round(pct, 2)
            threshold = (entry.test_plan or {}).get("success_threshold_pct", 20)
            result["pass"] = pct >= threshold
        except (TypeError, ZeroDivisionError):
            result["improvement_pct"] = None
            result["pass"] = None
    results.append(result)
    entry.test_results = results
    entry.updated_at = datetime.datetime.utcnow()
    db.commit()
    db.refresh(entry)
    return _to_dict(entry)


def mark_integrated(db, entry_id: int, affected_modules: list | None = None) -> dict:
    from models.tech_research import TechEntry
    entry = db.query(TechEntry).filter(TechEntry.id == entry_id).first()
    if not entry:
        raise ValueError(f"TechEntry {entry_id} not found")
    if entry.status != "sandbox_testing":
        raise ValueError(
            f"Chỉ có thể tích hợp chính thức khi công nghệ đang ở trạng thái 'sandbox_testing' "
            f"(hiện tại: '{entry.status}'). Hãy tạo test plan trước."
        )
    entry.status = "integrated"
    entry.integrated_at = datetime.datetime.utcnow()
    if affected_modules is not None:
        entry.affected_modules = affected_modules
    entry.updated_at = datetime.datetime.utcnow()
    db.commit()
    db.refresh(entry)
    return _to_dict(entry)


def get_stats(db) -> dict:
    from models.tech_research import TechEntry
    from sqlalchemy import func
    all_entries = db.query(TechEntry).filter(TechEntry.is_active == True).all()
    by_status: dict[str, int] = {}
    by_domain: dict[str, int] = {}
    for e in all_entries:
        by_status[e.status] = by_status.get(e.status, 0) + 1
        by_domain[e.domain] = by_domain.get(e.domain, 0) + 1
    return {
        "total": len(all_entries),
        "by_status": by_status,
        "by_domain": by_domain,
        "integrated_count": by_status.get("integrated", 0),
        "testing_count": by_status.get("sandbox_testing", 0),
        "watching_count": by_status.get("watching", 0),
        "discovered_count": by_status.get("discovered", 0),
    }


# ══════════════════════════════════════════════════════════════════════════════
# CHATBOT WORKFLOW
# ══════════════════════════════════════════════════════════════════════════════

async def chatbot_parse(db, user_text: str, user_id: int | None = None) -> dict:
    """
    AI parses user's free-form research note into structured TechEntry draft.
    Creates a TechScan record and returns structured result for user to confirm.
    
    The chatbot:
    1. Extracts: name, domain, url, why_interesting, potential_use
    2. Evaluates: 4 evaluation questions
    3. Suggests: recommendation (test_now | watch | skip | integrate)
    4. Maps: which NOVIVO GENESIS modules are affected
    5. Proposes: test plan if recommendation is test_now
    """
    from models.tech_research import TechScan

    ai_result = await _ai_parse_tech(user_text)

    scan = TechScan(
        scan_type="chatbot",
        raw_input=user_text,
        ai_analysis=ai_result,
        initiated_by=user_id,
        entries_created=[],
    )
    db.add(scan)
    db.commit()
    db.refresh(scan)

    return {
        "scan_id": scan.id,
        "raw_input": user_text,
        "parsed": ai_result,
        "status": "pending_confirm",
        "message": "AI đã phân tích. Xem lại và xác nhận để lưu vào thư viện công nghệ.",
    }


async def chatbot_confirm(db, scan_id: int, overrides: dict | None = None,
                          user_id: int | None = None) -> dict:
    """
    Confirm a TechScan draft → create TechEntry(s).
    overrides: user-edited fields that override AI parse result.
    """
    from models.tech_research import TechScan
    scan = db.query(TechScan).filter(TechScan.id == scan_id).first()
    if not scan:
        raise ValueError(f"TechScan {scan_id} not found")

    entry_data = dict(scan.ai_analysis or {})
    if overrides:
        entry_data.update(overrides)
    entry_data["source"] = "chatbot"

    entry = create_entry(db, entry_data, user_id=user_id)

    # Update scan with created entry id
    scan.entries_created = [entry["id"]]
    db.commit()

    return {
        "scan_id": scan_id,
        "entry": entry,
        "message": "Đã lưu vào thư viện công nghệ.",
    }


# ══════════════════════════════════════════════════════════════════════════════
# AI EVALUATION
# ══════════════════════════════════════════════════════════════════════════════

async def evaluate_entry(db, entry_id: int) -> dict:
    """AI fills/updates the evaluation JSON for an entry."""
    from models.tech_research import TechEntry
    entry = db.query(TechEntry).filter(TechEntry.id == entry_id).first()
    if not entry:
        raise ValueError(f"TechEntry {entry_id} not found")

    evaluation = await _ai_evaluate(entry)
    entry.evaluation = evaluation
    entry.updated_at = datetime.datetime.utcnow()
    # Auto-advance status
    if entry.status == "discovered":
        rec = evaluation.get("recommendation", "watch")
        if rec in ("test_now", "integrate"):
            entry.status = "evaluating"
        elif rec == "skip":
            entry.status = "rejected"
        else:
            entry.status = "watching"
    db.commit()
    db.refresh(entry)
    return _to_dict(entry)


async def generate_test_plan(db, entry_id: int) -> dict:
    """AI generates a concrete test plan for an entry."""
    from models.tech_research import TechEntry
    entry = db.query(TechEntry).filter(TechEntry.id == entry_id).first()
    if not entry:
        raise ValueError(f"TechEntry {entry_id} not found")

    test_plan = await _ai_generate_test_plan(entry)
    entry.test_plan = test_plan
    # Only auto-advance if "sandbox_testing" is actually a legal next state per
    # STATUS_FLOW — "discovered" must go through "evaluating"/"watching" first,
    # same rule update_entry() enforces for manual status changes.
    if entry.status in ("evaluating", "watching"):
        entry.status = "sandbox_testing"
    entry.updated_at = datetime.datetime.utcnow()
    db.commit()
    db.refresh(entry)
    return _to_dict(entry)


async def assess_module_impact(db, entry_id: int) -> dict:
    """AI identifies which NOVIVO GENESIS modules are affected by this technology."""
    from models.tech_research import TechEntry
    entry = db.query(TechEntry).filter(TechEntry.id == entry_id).first()
    if not entry:
        raise ValueError(f"TechEntry {entry_id} not found")

    # First try domain-based default mapping
    default_modules = DOMAIN_TO_MODULES.get(entry.domain or "production", [])
    affected = [
        {
            "module_num": m,
            "module_name": MODULE_MAP.get(m, f"Module {m}"),
            "impact": "",
            "action_taken": False,
            "action_note": "",
        }
        for m in default_modules
    ]

    # Then enhance with AI
    try:
        ai_affected = await _ai_assess_modules(entry)
        if ai_affected:
            affected = ai_affected
    except Exception as e:
        logger.warning(f"[tech_research] AI module assessment failed: {e} — using domain defaults")

    entry.affected_modules = affected
    entry.updated_at = datetime.datetime.utcnow()
    db.commit()
    db.refresh(entry)
    return _to_dict(entry)


# ══════════════════════════════════════════════════════════════════════════════
# AI HELPERS
# ══════════════════════════════════════════════════════════════════════════════

async def _ai_parse_tech(user_text: str) -> dict:
    """Parse user's free-form text into structured TechEntry fields."""
    try:
        from services.gemini_service import generate_text

        domains_str = "\n".join([f"- {k}: {v['description']}" for k, v in DOMAIN_CATALOG.items()])
        modules_str = "\n".join([f"- Module {k}: {v}" for k, v in MODULE_MAP.items()])

        parse_prompt = f"""
Bạn là Research Analyst cho NOVIVO GENESIS — hệ thống sản xuất nội dung AI.

User vừa chia sẻ phát hiện về một công nghệ / tool / technique mới:
---
{user_text}
---

Phân tích và trả về JSON:
{{
  "name": "tên ngắn gọn của tool/tech",
  "domain": "production|platform|storytelling|analytics",
  "description": "mô tả ngắn gọn 1-2 câu",
  "url": "URL nếu có, null nếu không",
  "why_interesting": "tại sao đáng chú ý — điểm mạnh cụ thể",
  "potential_use": "áp dụng vào phần nào của NOVIVO GENESIS cụ thể",
  "tags": ["tag1", "tag2"],
  "priority": 5,
  "evaluation": {{
    "applicable": true/false,
    "applicable_reason": "lý do",
    "output_better": true/false/null,
    "output_reason": "lý do",
    "cost_worthy": true/false/null,
    "cost_reason": "lý do",
    "competitor_used": null,
    "competitor_note": "",
    "recommendation": "test_now|watch|skip|integrate",
    "confidence": 7
  }},
  "affected_modules": [
    {{
      "module_num": số,
      "module_name": "tên module",
      "impact": "ảnh hưởng cụ thể thế nào",
      "action_taken": false,
      "action_note": ""
    }}
  ],
  "needs_training": false,
  "training_notes": null
}}

Domains:
{domains_str}

NOVIVO GENESIS Modules:
{modules_str}

Quy tắc:
- Nếu recommendation là "test_now" → confidence >= 7, applicable = true, output_better không null
- Nếu không đủ thông tin → recommendation = "watch", confidence <= 5
- affected_modules: chỉ list module thực sự bị ảnh hưởng (1-4 modules)
"""
        import re as _re
        _raw = await generate_text(parse_prompt) or ""
        _match = _re.search(r'\{.*\}', _raw, _re.DOTALL)
        if _match:
            return json.loads(_match.group())
    except Exception as e:
        logger.warning(f"[tech_research] _ai_parse_tech failed: {e}")

    # Fallback: minimal structure
    return {
        "name": user_text[:80],
        "domain": "production",
        "description": user_text,
        "url": None,
        "why_interesting": "(AI parsing failed — vui lòng điền tay)",
        "potential_use": "",
        "tags": [],
        "priority": 5,
        "evaluation": {
            "applicable": None,
            "recommendation": "watch",
            "confidence": 3,
        },
        "affected_modules": [],
        "needs_training": False,
    }


async def _ai_evaluate(entry) -> dict:
    """Fill/refresh evaluation for an existing entry."""
    try:
        from services.gemini_service import generate_text

        prompt = f"""
Bạn là Research Analyst cho NOVIVO GENESIS.
Đánh giá công nghệ/tool sau để xem có nên test và tích hợp vào hệ thống không.

Tool: {entry.name}
Domain: {entry.domain}
Mô tả: {entry.description or '(chưa có)'}
URL: {entry.url or '(chưa có)'}
Tại sao đáng chú ý: {entry.why_interesting or '(chưa có)'}
Có thể dùng cho: {entry.potential_use or '(chưa có)'}

Trả lời theo JSON:
{{
  "applicable": true/false,
  "applicable_reason": "lý do ngắn",
  "output_better": true/false/null,
  "output_reason": "lý do",
  "cost_worthy": true/false/null,
  "cost_reason": "lý do",
  "competitor_used": null,
  "competitor_note": "",
  "recommendation": "test_now|watch|skip|integrate",
  "confidence": 1-10
}}

4 câu hỏi cốt lõi:
1. Công nghệ này có thể áp vào sản xuất của NOVIVO GENESIS không?
2. Nếu áp vào — output có tốt hơn không?
3. Chi phí học và triển khai có xứng không?
4. Đối thủ đã dùng chưa?
"""
        import re as _re
        _raw = await generate_text(prompt) or ""
        _match = _re.search(r'\{.*\}', _raw, _re.DOTALL)
        if _match:
            return json.loads(_match.group())
    except Exception as e:
        logger.warning(f"[tech_research] _ai_evaluate failed: {e}")
    return entry.evaluation or {}


async def _ai_generate_test_plan(entry) -> dict:
    """Generate a concrete test plan for sandboxing."""
    try:
        from services.gemini_service import generate_text

        prompt = f"""
Tạo kế hoạch test cụ thể cho công nghệ sau trong hệ thống NOVIVO GENESIS.

Tool: {entry.name}
Domain: {entry.domain}
Mô tả: {entry.description or '(chưa có)'}
Có thể dùng cho: {entry.potential_use or '(chưa có)'}

Quy trình test 6 bước của NOVIVO GENESIS:
Bước 1: Sandbox test — thử trên 1 video không quan trọng
Bước 2: Đánh giá kết quả so với baseline
Bước 3: Nếu tốt hơn 20%+ → test thêm 3 video
Bước 4: Nếu vẫn tốt hơn → tích hợp vào hệ thống
Bước 5: Ghi lại vào Thư viện công nghệ
Bước 6: Đào tạo nhân viên nếu cần

Trả về JSON:
{{
  "step1_sandbox": "thử trên video nào / case test cụ thể",
  "baseline_metric": "metric so sánh (ví dụ: retention rate, production time)",
  "success_threshold_pct": 20,
  "step3_videos": 3,
  "estimated_test_time": "ước tính thời gian test (ví dụ: 2 ngày)",
  "assigned_to": null,
  "notes": "lưu ý khi test"
}}
"""
        import re as _re
        _raw = await generate_text(prompt) or ""
        _match = _re.search(r'\{.*\}', _raw, _re.DOTALL)
        if _match:
            return json.loads(_match.group())
    except Exception as e:
        logger.warning(f"[tech_research] _ai_generate_test_plan failed: {e}")
    return {
        "step1_sandbox": f"Thử {entry.name} trên 1 video test",
        "baseline_metric": "production_time_minutes",
        "success_threshold_pct": 20,
        "step3_videos": 3,
        "estimated_test_time": "(chưa ước tính)",
        "assigned_to": None,
        "notes": "",
    }


async def _ai_assess_modules(entry) -> list:
    """AI identifies which NOVIVO GENESIS modules are impacted."""
    try:
        from services.gemini_service import generate_text

        modules_str = "\n".join([f"- Module {k}: {v}" for k, v in MODULE_MAP.items()])

        prompt = f"""
Tool mới vừa được phát hiện cho NOVIVO GENESIS:
  Tên: {entry.name}
  Domain: {entry.domain}
  Mô tả: {entry.description or '(chưa có)'}
  Dùng cho: {entry.potential_use or '(chưa có)'}

Ví dụ tích hợp cross-module:
  AI ảnh mới → Kỹ Xảo (thêm kỹ thuật mới), Quy tắc (cập nhật tiêu chuẩn), Pipeline
  Kỹ thuật storytelling mới → Công thức Viral, Cơ cấu Tiến hóa, Drama
  Platform update → Thuật toán, Quy tắc, Canvas Intelligence

Danh sách modules:
{modules_str}

Trả về JSON array (chỉ modules thực sự bị ảnh hưởng, tối đa 4):
[
  {{
    "module_num": số,
    "module_name": "tên",
    "impact": "ảnh hưởng cụ thể — cần làm gì",
    "action_taken": false,
    "action_note": ""
  }}
]
"""
        import re as _re
        _raw = await generate_text(prompt) or ""
        _match = _re.search(r'\[.*\]', _raw, _re.DOTALL)
        if _match:
            return json.loads(_match.group())
    except Exception as e:
        logger.warning(f"[tech_research] _ai_assess_modules failed: {e}")
    return []


# ══════════════════════════════════════════════════════════════════════════════
# HELPER
# ══════════════════════════════════════════════════════════════════════════════

def _to_dict(entry) -> dict:
    return {
        "id":                entry.id,
        "name":              entry.name,
        "domain":            entry.domain,
        "domain_label":      DOMAIN_CATALOG.get(entry.domain, {}).get("label", entry.domain),
        "status":            entry.status,
        "status_label":      STATUS_LABELS.get(entry.status, entry.status),
        "source":            entry.source,
        "description":       entry.description,
        "url":               entry.url,
        "why_interesting":   entry.why_interesting,
        "potential_use":     entry.potential_use,
        "evaluation":        entry.evaluation,
        "test_plan":         entry.test_plan,
        "test_results":      entry.test_results,
        "affected_modules":  entry.affected_modules,
        "needs_training":    entry.needs_training,
        "training_notes":    entry.training_notes,
        "priority":          entry.priority,
        "tags":              entry.tags,
        "is_active":         entry.is_active,
        "discovered_by":     entry.discovered_by,
        "created_at":        entry.created_at.isoformat() if entry.created_at else None,
        "updated_at":        entry.updated_at.isoformat() if entry.updated_at else None,
        "integrated_at":     entry.integrated_at.isoformat() if entry.integrated_at else None,
    }


# ══════════════════════════════════════════════════════════════════════════════
# SCAN HISTORY
# ══════════════════════════════════════════════════════════════════════════════

def list_scans(db, skip: int = 0, limit: int = 30) -> dict:
    """List all TechScan records (newest first)."""
    from models.tech_research import TechScan
    total = db.query(TechScan).count()
    scans = (
        db.query(TechScan)
        .order_by(TechScan.created_at.desc())
        .offset(skip).limit(limit).all()
    )
    return {
        "total": total,
        "items": [_scan_to_dict(s) for s in scans],
    }


def _scan_to_dict(scan) -> dict:
    return {
        "id":             scan.id,
        "scan_type":      scan.scan_type,
        "raw_input":      scan.raw_input,
        "ai_analysis":    scan.ai_analysis,
        "entries_created": scan.entries_created,
        "initiated_by":   scan.initiated_by,
        "created_at":     scan.created_at.isoformat() if scan.created_at else None,
    }


# ══════════════════════════════════════════════════════════════════════════════
# URL SCAN — crawl + AI extract
# ══════════════════════════════════════════════════════════════════════════════

# Pre-defined auto-scan sources (scanned once per day at startup)
AUTO_SCAN_SOURCES = [
    {
        "url": "https://www.producthunt.com/topics/artificial-intelligence",
        "label": "Product Hunt — AI",
        "domain_hint": "production",
    },
    {
        "url": "https://runwayml.com/blog",
        "label": "Runway ML Blog",
        "domain_hint": "production",
    },
    {
        "url": "https://www.theverge.com/ai-artificial-intelligence",
        "label": "The Verge — AI",
        "domain_hint": "production",
    },
    {
        "url": "https://newsroom.tiktok.com",
        "label": "TikTok Newsroom",
        "domain_hint": "platform",
    },
    {
        "url": "https://blog.youtube",
        "label": "YouTube Blog",
        "domain_hint": "platform",
    },
]


async def scan_url(db, url: str, user_id: int | None = None,
                   domain_hint: str | None = None) -> dict:
    """
    Crawl `url` → AI extracts tech discoveries → TechScan record.
    Returns scan_id + list of parsed entries (not saved until confirmed).
    """
    from models.tech_research import TechScan
    from services.crawler_service import crawl_site

    # --- 1. Crawl ---
    try:
        pages = await crawl_site(url, max_pages=5, max_depth=1, delay=0.5)
    except Exception as e:
        logger.warning(f"[tech_research] crawl_site({url}) failed: {e}")
        pages = []

    if not pages:
        raise ValueError(f"Không crawl được nội dung từ: {url}")

    # Combine page texts (cap at 12,000 chars to stay within token budget)
    combined_text = "\n\n---\n\n".join(
        f"[{p.get('url', '')}]\n{p.get('text', '')}" for p in pages
    )[:12_000]

    # --- 2. AI extract ---
    entries_draft = await _ai_extract_from_crawl(combined_text, url, domain_hint)

    # --- 3. Save scan record ---
    scan = TechScan(
        scan_type="crawl",
        raw_input=url,
        ai_analysis={"url": url, "pages_crawled": len(pages), "entries": entries_draft},
        initiated_by=user_id,
        entries_created=[],
    )
    db.add(scan)
    db.commit()
    db.refresh(scan)

    return {
        "scan_id":        scan.id,
        "url":            url,
        "pages_crawled":  len(pages),
        "entries_found":  len(entries_draft),
        "entries":        entries_draft,
        "status":         "pending_confirm",
        "message":        f"Đã quét {len(pages)} trang, tìm thấy {len(entries_draft)} công nghệ. Xác nhận để lưu.",
    }


async def confirm_scan_entry(db, scan_id: int, entry_idx: int,
                              overrides: dict | None = None,
                              user_id: int | None = None) -> dict:
    """Save one entry (by index) from a URL scan result."""
    from models.tech_research import TechScan
    scan = db.query(TechScan).filter(TechScan.id == scan_id).first()
    if not scan:
        raise ValueError(f"TechScan {scan_id} not found")

    entries = (scan.ai_analysis or {}).get("entries", [])
    if entry_idx < 0 or entry_idx >= len(entries):
        raise ValueError(f"entry_idx {entry_idx} out of range ({len(entries)} entries)")

    entry_data = dict(entries[entry_idx])
    if overrides:
        entry_data.update(overrides)
    entry_data["source"] = "crawl"

    entry = create_entry(db, entry_data, user_id=user_id)

    # Append to scan.entries_created
    created = list(scan.entries_created or [])
    if entry["id"] not in created:
        created.append(entry["id"])
        scan.entries_created = created
        db.commit()

    return {"scan_id": scan_id, "entry_idx": entry_idx, "entry": entry}


async def daily_auto_scan(db) -> int:
    """
    Scan all AUTO_SCAN_SOURCES. Auto-create entries with status='discovered'.
    Skips entries whose name already exists in DB (dedup by exact name).
    Returns count of new entries created.
    """
    from models.tech_research import TechEntry
    total_created = 0
    for source in AUTO_SCAN_SOURCES:
        try:
            result = await scan_url(
                db,
                url=source["url"],
                user_id=None,
                domain_hint=source.get("domain_hint"),
            )
            entries = result.get("entries", [])
            for e in entries:
                name = (e.get("name") or "").strip()
                if not name:
                    continue
                # Dedup check
                existing = db.query(TechEntry).filter(
                    TechEntry.name == name,
                    TechEntry.is_active == True,
                ).first()
                if existing:
                    continue
                e["source"] = "auto_scan"
                create_entry(db, e, user_id=None)
                total_created += 1
        except Exception as exc:
            logger.warning(f"[tech_research] daily_auto_scan source={source['url']} failed: {exc}")
    return total_created


# ══════════════════════════════════════════════════════════════════════════════
# AI HELPER — extract discoveries from crawled text
# ══════════════════════════════════════════════════════════════════════════════

async def _ai_extract_from_crawl(page_text: str, source_url: str,
                                  domain_hint: str | None = None) -> list:
    """
    Given crawled page text, AI extracts 0–5 technology discoveries.
    Returns list of entry-like dicts ready for create_entry().
    """
    try:
        from services.gemini_service import generate_text

        domains_str = ", ".join(DOMAIN_CATALOG.keys())
        hint_str = f"\nDomain gợi ý: {domain_hint}" if domain_hint else ""

        prompt = f"""
Bạn là Research Analyst cho NOVIVO GENESIS — hệ thống sản xuất nội dung AI.
Đọc nội dung sau từ trang {source_url} và tìm các công nghệ / tool / technique mới đáng chú ý.{hint_str}

=== NỘI DUNG TRANG WEB ===
{page_text}
=== HẾT ===

Yêu cầu:
- Tìm 0–5 công nghệ/tool/technique nổi bật NHẤT
- Chỉ lấy thứ THỰC SỰ mới hoặc đáng chú ý với creator AI
- Nếu không có gì đáng chú ý → trả về array rỗng []

Trả về JSON array:
[
  {{
    "name": "tên ngắn gọn",
    "domain": "{domains_str}",
    "description": "mô tả 1-2 câu",
    "url": "link trực tiếp nếu có, null nếu không",
    "why_interesting": "tại sao đáng chú ý với NOVIVO GENESIS",
    "potential_use": "áp dụng vào đâu trong quy trình sản xuất",
    "tags": ["tag1", "tag2"],
    "priority": 5,
    "evaluation": {{
      "recommendation": "watch",
      "confidence": 5
    }}
  }}
]

QUAN TRỌNG: Trả về JSON array thuần túy, không có markdown block.
"""
        import re as _re
        _raw = (await generate_text(prompt) or "").strip()
        _match = _re.search(r'\[.*\]', _raw, _re.DOTALL)
        if _match:
            result = json.loads(_match.group())
            if isinstance(result, list):
                return result[:5]
    except Exception as e:
        logger.warning(f"[tech_research] _ai_extract_from_crawl failed: {e}")
    return []
