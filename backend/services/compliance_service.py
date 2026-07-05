import json
import logging
import re
from datetime import datetime, timezone
from typing import Optional
from sqlalchemy.orm import Session
from models.compliance import ComplianceRule, ComplianceCategory, ComplianceSeverity

logger = logging.getLogger(__name__)

_DEFAULT_COMPLIANCE_RULES = [
    {
        "platform": None,
        "category": ComplianceCategory.copyright,
        "title": "AI assets phải có thương mại",
        "description": "Tất cả ảnh, âm thanh, video AI phải đảm bảo có quyền thương mại. Không dùng asset sinh ra từ nguồn không rõ license.",
        "severity": ComplianceSeverity.critical,
        "source": "default",
    },
    {
        "platform": None,
        "category": ComplianceCategory.ai_asset,
        "title": "Không dùng nội dung có watermark",
        "description": "Không sử dụng hình ảnh/video có watermark TikTok/Instagram/YouTube. Nếu có watermark, platform có thể down-rank hoặc cấm kênh.",
        "severity": ComplianceSeverity.high,
        "source": "default",
    },
    {
        "platform": None,
        "category": ComplianceCategory.style_risk,
        "title": "Tránh nhái style cá nhân",
        "description": "Không copy nguyên bản style hay thương hiệu của creators khác. Phải dùng inspiration chứ không phải imitation để tránh claim bản quyền hoặc vi phạm chính sách platform.",
        "severity": ComplianceSeverity.high,
        "source": "default",
    },
    {
        "platform": None,
        "category": ComplianceCategory.platform_policy,
        "title": "Đọc kỹ điều khoản platform",
        "description": "Chuẩn bị nội dung theo chính sách nền tảng: không sử dụng âm thanh vi phạm, không tái sử dụng nội dung cấm, không spam comment/hashtag.",
        "severity": ComplianceSeverity.medium,
        "source": "default",
    },
    {
        "platform": None,
        "category": ComplianceCategory.channel_safety,
        "title": "Đa kênh cần khác biệt nội dung",
        "description": "Nếu chạy nhiều channel cùng lúc, mỗi channel phải có định vị riêng để tránh rủi ro bị coi là spam network hoặc duplicate content.",
        "severity": ComplianceSeverity.medium,
        "source": "default",
    },
    # TikTok specific
    {
        "platform": "tiktok",
        "category": ComplianceCategory.platform_policy,
        "title": "TikTok: Không dùng nhạc bị giới hạn vùng",
        "description": "TikTok giới hạn nhiều bài nhạc theo khu vực địa lý. Luôn dùng TikTok Sound Library hoặc nhạc có thương quyền rõ ràng để tránh mute video hoặc bị gỡ.",
        "severity": ComplianceSeverity.high,
        "source": "default",
    },
    {
        "platform": "tiktok",
        "category": ComplianceCategory.platform_policy,
        "title": "TikTok: Tránh nội dung gây hiểu nhầm hoặc thông tin sai lệch",
        "description": "TikTok tích cực xóa nội dung chứa thông tin y tế, chính trị, hoặc khẩn cấp sai lệch. Cần fact-check kỹ trước khi đăng, đặc biệt nội dung drama hoặc thông tin bí ẩn.",
        "severity": ComplianceSeverity.high,
        "source": "default",
    },
    {
        "platform": "tiktok",
        "category": ComplianceCategory.channel_safety,
        "title": "TikTok: Không dùng lại video từ platform khác có watermark",
        "description": "TikTok thuật toán phát hiện watermark YouTube/Instagram và giảm reach hoặc không phân phối. Phải sử dụng file gốc không có watermark.",
        "severity": ComplianceSeverity.high,
        "source": "default",
    },
    # YouTube Shorts specific
    {
        "platform": "youtube_shorts",
        "category": ComplianceCategory.copyright,
        "title": "YouTube Shorts: Content ID phát hiện nhạc tự động",
        "description": "YouTube có hệ thống Content ID tự động nhận diện nhạc có bản quyền. Nếu dùng nhạc không phép, video sẽ bị mute, claim doanh thu, hoặc gỡ xuống. Chỉ dùng YouTube Audio Library hoặc nhạc Creative Commons.",
        "severity": ComplianceSeverity.critical,
        "source": "default",
    },
    {
        "platform": "youtube_shorts",
        "category": ComplianceCategory.platform_policy,
        "title": "YouTube Shorts: Không tái sử dụng nội dung lặp lại",
        "description": "YouTube phạt các kênh đăng nội dung lặp lại (reused content) hoặc chỉ thêm minimal transformation từ nội dung người khác. Mỗi Shorts phải có giá trị sáng tạo riêng biệt.",
        "severity": ComplianceSeverity.high,
        "source": "default",
    },
    # Facebook Reels specific
    {
        "platform": "facebook_reels",
        "category": ComplianceCategory.platform_policy,
        "title": "Facebook Reels: Tránh nội dung chính trị và mạng xã hội nhạy cảm",
        "description": "Facebook hạn chế phân phối nội dung liên quan đến chính trị, tôn giáo, phân biệt đối xử. Nội dung drama cần cẩn thận không đề cập đến chủ đề nhạy cảm xã hội.",
        "severity": ComplianceSeverity.high,
        "source": "default",
    },
    {
        "platform": "facebook_reels",
        "category": ComplianceCategory.copyright,
        "title": "Facebook Reels: Rights Manager kiểm tra nhạc và video tự động",
        "description": "Facebook có Rights Manager tương tự YouTube Content ID. Nhạc và video clip của các hãng lớn đều được quét tự động. Phải dùng Facebook Sound Collection hoặc nhạc có license rõ ràng.",
        "severity": ComplianceSeverity.critical,
        "source": "default",
    },
    # Instagram specific
    {
        "platform": "instagram",
        "category": ComplianceCategory.platform_policy,
        "title": "Instagram: Không dùng sản phẩm của đối thủ hoặc logo không được phép",
        "description": "Instagram nghiêm cấm nội dung có logo, thương hiệu hoặc sản phẩm của đối thủ cạnh tranh của Meta. Cần che logo hoặc xin phép trước khi đăng.",
        "severity": ComplianceSeverity.medium,
        "source": "default",
    },
    # AI Asset rules
    {
        "platform": None,
        "category": ComplianceCategory.ai_asset,
        "title": "AI Face Generation: Không tạo khuôn mặt người thật",
        "description": "Không sử dụng AI để tạo khuôn mặt của người thật (deepfake) hoặc ảnh nhân vật nổi tiếng. Vi phạm quyền hình ảnh cá nhân và có thể dẫn đến kiện tụng. Chỉ dùng AI character hoàn toàn hư cấu.",
        "severity": ComplianceSeverity.critical,
        "source": "default",
    },
    {
        "platform": None,
        "category": ComplianceCategory.ai_asset,
        "title": "Ghi nhãn nội dung AI theo quy định",
        "description": "Nhiều platform (đặc biệt YouTube và TikTok) đang yêu cầu ghi nhãn nội dung được tạo bằng AI, đặc biệt với nội dung thực tế hoặc liên quan đến người thật. Tuân thủ bằng cách thêm label 'AI-generated' khi cần.",
        "severity": ComplianceSeverity.medium,
        "source": "default",
    },
]


def seed_default_rules(db: Session) -> int:
    inserted = 0
    for raw in _DEFAULT_COMPLIANCE_RULES:
        exists = (
            db.query(ComplianceRule)
            .filter(
                ComplianceRule.title == raw["title"],
                ComplianceRule.source == raw["source"],
                ComplianceRule.platform == raw["platform"],
            )
            .first()
        )
        if not exists:
            db.add(ComplianceRule(
                platform=raw["platform"],
                category=raw["category"],
                title=raw["title"],
                description=raw["description"],
                severity=raw["severity"],
                source=raw["source"],
                is_active=True,
            ))
            inserted += 1
    if inserted:
        db.commit()
    return inserted


def list_rules(db: Session, platform: str | None = None) -> list[ComplianceRule]:
    q = db.query(ComplianceRule).filter(ComplianceRule.is_active == True)
    if platform:
        q = q.filter((ComplianceRule.platform == platform) | (ComplianceRule.platform == None))
    return q.order_by(ComplianceRule.severity.asc(), ComplianceRule.category.asc()).all()


def get_compliance_guidance(
    db: Session,
    platform: str | None = None,
    episode_title: str | None = None,
    episode_summary: str | None = None,
) -> list[str]:
    """Static fallback checklist — formats rules into actionable items."""
    rules = list_rules(db, platform)
    guidance = []
    for rule in rules:
        prefix = f"[{rule.category.value.replace('_', ' ').title()}]"
        guidance.append(f"{prefix} {rule.title}: {rule.description}")

    if episode_title:
        guidance.append(
            f"Kiểm tra tiêu đề '{episode_title}': không chứa trademark, tên nhân vật nổi tiếng, hoặc tên đối thủ cạnh tranh rõ ràng nếu không có quyền sử dụng."
        )
    if episode_summary:
        guidance.append(
            "Kiểm tra nội dung mô tả: không vi phạm chính sách ngôn từ, không sao chép trực tiếp từ nguồn khác, không chứa thông tin sai lệch."
        )
        guidance.append(
            "Xem xét cảnh báo nội dung (content warning) nếu tập có yếu tố bạo lực, kinh dị, hoặc chủ đề nhạy cảm."
        )
    return guidance


async def get_compliance_guidance_ai(
    db: Session,
    platform: str | None = None,
    episode_title: str | None = None,
    episode_summary: str | None = None,
) -> list[str]:
    """AI-powered checklist generation using Gemini."""
    try:
        from services.gemini_service import generate_text
        rules = list_rules(db, platform)
        rules_text = "\n".join(
            f"- [mức: {r.severity.value}] [{r.category.value}] {r.title}: {r.description[:120]}"
            for r in rules
        )
        platform_name = {
            "tiktok": "TikTok",
            "youtube_shorts": "YouTube Shorts",
            "facebook_reels": "Facebook Reels",
            "instagram": "Instagram",
        }.get(platform or "", platform or "Tất cả platform")

        prompt = f"""Bạn là chuyên gia pháp lý nội dung số, chuyên tư vấn cho content creators tránh vi phạm bản quyền và chính sách platform.

THÔNG TIN TẬP PHIM:
- Tiêu đề: {episode_title or 'Chưa có'}
- Platform: {platform_name}
- Tóm tắt: {episode_summary or 'Không có'}

LUẬT COMPLIANCE CỦA HỆ THỐNG:
{rules_text}

NHIỆM VỤ: Tạo checklist pháp lý cụ thể cho tập phim này. Mỗi mục là 1 hành động kiểm tra cụ thể cần làm TRƯỚC KHI ĐĂNG.

YÊU CẦU:
- 12-18 mục
- Cụ thể, có thể thực hiện được (actionable)
- Ưu tiên rủi ro cao trước
- Đề cập đến platform {platform_name} cụ thể
- Ngôn ngữ tiếng Việt, ngắn gọn, rõ ràng

Output ONLY a JSON array of strings, no explanation:
["mục 1", "mục 2", ...]"""

        raw = await generate_text(prompt, temperature=0.25)
        m = re.search(r'\[.*?\]', raw, re.DOTALL)
        if m:
            items = json.loads(m.group())
            if isinstance(items, list) and len(items) >= 3:
                return [str(i).strip() for i in items if i]
    except Exception as e:
        logger.warning("[Compliance] AI checklist failed: %s", e)

    return get_compliance_guidance(db, platform, episode_title, episode_summary)


async def scan_content(
    db: Session,
    content: str,
    platform: Optional[str] = None,
    content_type: str = "script",
) -> dict:
    """AI scans raw content/script/description for specific compliance violations."""
    try:
        from services.gemini_service import generate_text
        rules = list_rules(db, platform)
        rules_text = "\n".join(
            f"- [mức {r.severity.value}] [{r.category.value}] {r.title}: {r.description[:120]}"
            for r in rules
        )
        platform_name = {
            "tiktok": "TikTok",
            "youtube_shorts": "YouTube Shorts",
            "facebook_reels": "Facebook Reels",
            "instagram": "Instagram",
        }.get(platform or "", platform or "Tất cả platform")
        type_labels = {"script": "kịch bản", "title": "tiêu đề", "description": "mô tả", "caption": "caption"}
        type_label = type_labels.get(content_type, content_type)

        prompt = f"""Bạn là chuyên gia kiểm tra pháp lý nội dung số. Phân tích {type_label} sau để tìm vi phạm compliance.

PLATFORM: {platform_name}
LOẠI NỘI DUNG: {type_label}

NỘI DUNG CẦN KIỂM TRA:
{content[:3000]}

LUẬT COMPLIANCE:
{rules_text}

Phân tích kỹ từng đoạn nội dung, tìm:
1. Vi phạm trực tiếp (tên nhạc có bản quyền, logo, tên người nổi tiếng không được phép, v.v.)
2. Rủi ro tiềm ẩn (ngôn ngữ nhạy cảm, chủ đề có thể vi phạm, v.v.)
3. Nội dung có thể bị platform hạn chế phân phối

Output ONLY valid JSON (no markdown, no explanation):
{{
  "risk_score": <số 0-100, 0=hoàn toàn an toàn, 100=rủi ro cực cao>,
  "risk_level": "low" | "medium" | "high" | "critical",
  "safe_to_publish": <true nếu risk_score < 40>,
  "summary": "<tóm tắt 1-2 câu về kết quả phân tích>",
  "issues": [
    {{
      "severity": "low" | "medium" | "high" | "critical",
      "category": "<category từ luật>",
      "issue": "<mô tả vi phạm hoặc rủi ro>",
      "suggestion": "<cách khắc phục cụ thể>",
      "text_reference": "<đoạn text cụ thể nếu có, hoặc null>"
    }}
  ]
}}"""

        raw = await generate_text(prompt, temperature=0.1)
        m = re.search(r'\{.*\}', raw, re.DOTALL)
        if m:
            result = json.loads(m.group())
            # Validate required fields
            if 'risk_score' in result and 'issues' in result:
                return result
    except Exception as e:
        logger.warning("[Compliance] AI scan failed: %s", e)

    return {
        "risk_score": 0,
        "risk_level": "low",
        "safe_to_publish": True,
        "summary": "Không thể phân tích — AI không khả dụng. Vui lòng kiểm tra thủ công theo danh sách luật.",
        "issues": [],
    }


def get_stats(db: Session) -> dict:
    """Return compliance statistics."""
    all_rules = db.query(ComplianceRule).filter(ComplianceRule.is_active == True).all()
    by_severity: dict = {}
    by_category: dict = {}
    by_platform: dict = {}
    for r in all_rules:
        sev = r.severity.value if hasattr(r.severity, 'value') else str(r.severity)
        cat = r.category.value if hasattr(r.category, 'value') else str(r.category)
        plat = r.platform or "all"
        by_severity[sev] = by_severity.get(sev, 0) + 1
        by_category[cat] = by_category.get(cat, 0) + 1
        by_platform[plat] = by_platform.get(plat, 0) + 1
    return {
        "total": len(all_rules),
        "by_severity": by_severity,
        "by_category": by_category,
        "by_platform": by_platform,
    }


def create_rule(db: Session, data: dict) -> ComplianceRule:
    rule = ComplianceRule(**data)
    db.add(rule)
    db.commit()
    db.refresh(rule)
    try:
        from services.observability_service import log_change
        from models.universe import ChangeType
        log_change(db, module="compliance", change_type=ChangeType.added,
                   entity_type="ComplianceRule", entity_id=rule.id,
                   entity_title=rule.title, reason="Thêm mới", author="system")
    except Exception:
        pass
    return rule


def update_rule(db: Session, rule_id: int, data: dict) -> ComplianceRule | None:
    rule = db.query(ComplianceRule).filter(ComplianceRule.id == rule_id).first()
    if not rule:
        return None
    old_vals = {k: getattr(rule, k, None) for k in data}
    for k, v in data.items():
        if hasattr(rule, k):
            setattr(rule, k, v)
    rule.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(rule)
    try:
        from services.observability_service import log_change
        from models.universe import ChangeType
        log_change(db, module="compliance", change_type=ChangeType.updated,
                   entity_type="ComplianceRule", entity_id=rule.id,
                   entity_title=rule.title,
                   old_value={k: str(v)[:100] for k, v in old_vals.items()},
                   new_value={k: str(v)[:100] for k, v in data.items()},
                   reason="Cập nhật", author="system")
    except Exception:
        pass
    return rule


def delete_rule(db: Session, rule_id: int) -> bool:
    rule = db.query(ComplianceRule).filter(ComplianceRule.id == rule_id).first()
    if not rule:
        return False
    title = rule.title
    db.delete(rule)
    db.commit()
    try:
        from services.observability_service import log_change
        from models.universe import ChangeType
        log_change(db, module="compliance", change_type=ChangeType.removed,
                   entity_type="ComplianceRule", entity_id=rule_id,
                   entity_title=title, reason="Xóa", author="system")
    except Exception:
        pass
    return True
