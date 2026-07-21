"""
NOVIVO GENESIS — QC Checklist Service (Kiểm soát đầu ra — Layer 1)

Triết lý: "Đừng đào tạo nhân viên phán đoán — hãy thiết kế hệ thống để họ không thể phán đoán sai."

Runs automated quality checks on an episode BEFORE staff can press "Xuất xưởng".
If any CRITICAL check fails → approve is BLOCKED. Staff physically cannot approve.

Checks derived from Bộ Luật Máu (ViralRules seeded in main.py):
  1. hook_present        CRITICAL — hook_text >= 15 chars (Luật 3 Giây Đầu)
  2. narrative_present   CRITICAL — narrative exists
  3. script_present      CRITICAL — script_json has >= 3 scenes
  4. timeline_present    CRITICAL — timeline_json not empty
  5. no_long_still       CRITICAL — no scene duration_ms > 2500 (Luật Giữ Chân)
  6. total_duration_ok   WARNING  — total video 30s–180s
  7. rough_cut_ready     CRITICAL — rough_cut asset exists with status=ready
  8. has_cliffhanger     WARNING  — last scene or hook_text has tension/cliffhanger signal
  9. dead_air_risk       WARNING  — no gap scenes (duration_ms=0) in timeline

A "pass" = all CRITICAL checks pass (warnings allowed).
Staff can't override. Admin can force with force=True.
"""

import json
import logging
from typing import Optional

from sqlalchemy.orm import Session

from models.universe import (
    Episode, ProductionAsset, AssetType, AssetStatus,
)

logger = logging.getLogger(__name__)

# ── Check severity ─────────────────────────────────────────────────────────────
CRITICAL = "critical"
WARNING  = "warning"
INFO     = "info"

# Tension words that indicate a cliffhanger is present
_CLIFFHANGER_SIGNALS = [
    "?", "tiếp theo", "tập sau", "chờ xem", "bí ẩn", "nhưng...", "nhưng ",
    "chuyện gì", "điều gì", "mystery", "next", "wait", "reveal",
    "sẽ như thế nào", "kết quả", "liệu", "ai ngờ",
]


def run_qc_checks(db: Session, episode_id: int) -> dict:
    """
    Run all QC checks for an episode.

    Returns:
        {
          "episode_id": int,
          "passed": bool,      # True only if all CRITICAL checks pass
          "critical_failed": int,
          "warning_count": int,
          "checks": [
            {
              "id": str,
              "name": str,
              "severity": "critical" | "warning" | "info",
              "passed": bool,
              "message": str,    # human-readable result
            }
          ]
        }
    """
    ep = db.query(Episode).filter(Episode.id == episode_id).first()
    if not ep:
        return {
            "episode_id": episode_id,
            "passed": False,
            "critical_failed": 1,
            "warning_count": 0,
            "checks": [{"id": "episode_exists", "name": "Tập tồn tại", "severity": CRITICAL, "passed": False, "message": "Không tìm thấy tập"}],
        }

    checks = []

    # ── 1. hook_present ────────────────────────────────────────────────────────
    hook_ok = bool(ep.hook_text) and len((ep.hook_text or "").strip()) >= 15
    checks.append({
        "id": "hook_present",
        "name": "Hook 3 giây tồn tại",
        "severity": CRITICAL,
        "passed": hook_ok,
        "message": (
            f"✅ Hook có {len(ep.hook_text or '')} ký tự" if hook_ok
            else f"❌ Hook thiếu hoặc quá ngắn (cần >= 15 ký tự, hiện có: {len(ep.hook_text or '')})"
        ),
    })

    # ── 2. narrative_present ───────────────────────────────────────────────────
    narr_ok = bool(ep.narrative) and len((ep.narrative or "").strip()) >= 50
    checks.append({
        "id": "narrative_present",
        "name": "Narrative đã sinh",
        "severity": CRITICAL,
        "passed": narr_ok,
        "message": (
            "✅ Narrative đầy đủ" if narr_ok
            else "❌ Narrative chưa có hoặc quá ngắn (cần >= 50 ký tự)"
        ),
    })

    # ── 3. script_present ─────────────────────────────────────────────────────
    script = ep.script_json or []
    scene_count = len(script) if isinstance(script, list) else 0
    script_ok = scene_count >= 3
    checks.append({
        "id": "script_present",
        "name": "Kịch bản có đủ cảnh",
        "severity": CRITICAL,
        "passed": script_ok,
        "message": (
            f"✅ Kịch bản có {scene_count} cảnh" if script_ok
            else f"❌ Kịch bản thiếu cảnh (có {scene_count}, cần >= 3)"
        ),
    })

    # ── 4. timeline_present ───────────────────────────────────────────────────
    timeline = ep.timeline_json or []
    tl_count = len(timeline) if isinstance(timeline, list) else 0
    timeline_ok = tl_count >= 3
    checks.append({
        "id": "timeline_present",
        "name": "Timeline JSON đủ cảnh",
        "severity": CRITICAL,
        "passed": timeline_ok,
        "message": (
            f"✅ Timeline có {tl_count} scenes" if timeline_ok
            else f"❌ Timeline thiếu cảnh (có {tl_count}, cần >= 3)"
        ),
    })

    # ── 5. no_long_still_frame — Luật Giữ Chân (max 2.5s still) ──────────────
    long_still_scenes = []
    if isinstance(timeline, list):
        for i, scene in enumerate(timeline):
            d = scene.get("duration_ms", 0) if isinstance(scene, dict) else 0
            if d > 2500:
                long_still_scenes.append({"scene": i + 1, "duration_ms": d})
    no_long_still_ok = len(long_still_scenes) == 0
    checks.append({
        "id": "no_long_still",
        "name": "Không có khung hình đứng yên > 2.5s",
        "severity": CRITICAL,
        "passed": no_long_still_ok,
        "message": (
            "✅ Tất cả cảnh đều dưới 2.5 giây" if no_long_still_ok
            else f"❌ {len(long_still_scenes)} cảnh vi phạm Luật Giữ Chân: " +
                 ", ".join(f"cảnh {s['scene']} ({s['duration_ms']}ms)" for s in long_still_scenes)
        ),
    })

    # ── 6. total_duration_ok ──────────────────────────────────────────────────
    total_ms = 0
    if isinstance(timeline, list):
        for scene in timeline:
            if isinstance(scene, dict):
                total_ms += scene.get("duration_ms", 0)
    total_s = total_ms / 1000
    duration_ok = 25 <= total_s <= 185
    checks.append({
        "id": "total_duration_ok",
        "name": "Thời lượng video 25s–185s",
        "severity": WARNING,
        "passed": duration_ok,
        "message": (
            f"✅ Thời lượng: {total_s:.1f}s" if duration_ok
            else f"⚠️ Thời lượng bất thường: {total_s:.1f}s (kỳ vọng 25s-185s)"
        ),
    })

    # ── 7. rough_cut_ready ────────────────────────────────────────────────────
    rc_asset = db.query(ProductionAsset).filter(
        ProductionAsset.episode_id == episode_id,
        ProductionAsset.asset_type == AssetType.rough_cut,
        ProductionAsset.status == AssetStatus.ready,
    ).first()
    rc_ok = rc_asset is not None
    checks.append({
        "id": "rough_cut_ready",
        "name": "Bản dựng thô (rough cut) sẵn sàng",
        "severity": CRITICAL,
        "passed": rc_ok,
        "message": (
            f"✅ Rough cut sẵn sàng: {rc_asset.file_path}" if rc_ok
            else "❌ Chưa có rough cut hoàn chỉnh — pipeline chưa chạy xong"
        ),
    })

    # ── 8. has_cliffhanger ────────────────────────────────────────────────────
    cliffhanger_found = False
    hook_lower = (ep.hook_text or "").lower()
    if any(sig in hook_lower for sig in _CLIFFHANGER_SIGNALS):
        cliffhanger_found = True
    if not cliffhanger_found and isinstance(timeline, list) and timeline:
        last_scene = timeline[-1] if isinstance(timeline[-1], dict) else {}
        last_text = str(last_scene.get("audio_text", "") or last_scene.get("caption", "")).lower()
        if any(sig in last_text for sig in _CLIFFHANGER_SIGNALS):
            cliffhanger_found = True
    if not cliffhanger_found and isinstance(script, list) and script:
        last_script = script[-1] if isinstance(script[-1], dict) else {}
        last_desc = str(last_script.get("description", "") or "").lower()
        if any(sig in last_desc for sig in _CLIFFHANGER_SIGNALS):
            cliffhanger_found = True
    checks.append({
        "id": "has_cliffhanger",
        "name": "Có yếu tố Cliffhanger / tension cuối tập",
        "severity": WARNING,
        "passed": cliffhanger_found,
        "message": (
            "✅ Phát hiện tín hiệu cliffhanger" if cliffhanger_found
            else "⚠️ Không phát hiện cliffhanger — kiểm tra xem tập có kéo view tập sau không"
        ),
    })

    # ── 9. no_dead_air ────────────────────────────────────────────────────────
    gap_scenes = []
    if isinstance(timeline, list):
        for i, scene in enumerate(timeline):
            if isinstance(scene, dict):
                d = scene.get("duration_ms", 1)
                at = (scene.get("audio_text") or "").strip()
                if d == 0 or (d < 200 and not at):
                    gap_scenes.append(i + 1)
    no_dead_air_ok = len(gap_scenes) == 0
    checks.append({
        "id": "no_dead_air",
        "name": "Không có dead air (gap cảnh)",
        "severity": WARNING,
        "passed": no_dead_air_ok,
        "message": (
            "✅ Không có dead air" if no_dead_air_ok
            else f"⚠️ Phát hiện {len(gap_scenes)} gap cảnh có thể gây dead air: cảnh " +
                 ", ".join(str(s) for s in gap_scenes)
        ),
    })

    # ── Tally ─────────────────────────────────────────────────────────────────
    critical_failed = sum(1 for c in checks if c["severity"] == CRITICAL and not c["passed"])
    warning_count   = sum(1 for c in checks if c["severity"] == WARNING  and not c["passed"])
    passed = critical_failed == 0

    logger.info(
        "[QC] Episode %d: passed=%s critical_failed=%d warnings=%d",
        episode_id, passed, critical_failed, warning_count
    )

    return {
        "episode_id":      episode_id,
        "passed":          passed,
        "critical_failed": critical_failed,
        "warning_count":   warning_count,
        "checks":          checks,
    }


def qc_summary_line(result: dict) -> str:
    """Return a short human-readable summary for use in review_notes."""
    if result["passed"]:
        warns = result["warning_count"]
        return f"[QC PASS] {warns} warning(s)"
    else:
        fails = [c["id"] for c in result["checks"] if c["severity"] == CRITICAL and not c["passed"]]
        return f"[QC FAIL] Critical: {', '.join(fails)}"
