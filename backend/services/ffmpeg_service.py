"""
NOVIVO GENESIS Universe Engine — Assembly Line Service (Tầng 3: Nhà Máy Lắp Ráp Tự Động)

Pipeline stages:
  Stage A — Asset Generation:  reads timeline.json → calls voice/image/sfx APIs → saves files
  Stage B — FFmpeg Assembly:   reads timeline.json + asset paths → builds rough-cut video
  Stage C — Staff Gate:        expose rough-cut path for dashboard review + "Xuất xưởng" button

Convention:
  All assets for episode N of universe U are stored at:
    <MEDIA_ROOT>/<universe_slug>/ep<N>/
      scene_<i>_visual.jpg         (image / video frame)
      scene_<i>_voice.mp3          (TTS audio)
      sfx_<name>.mp3               (sound effect — shared cache)
      rough_cut.mp4                (FFmpeg assembled output)
"""

import asyncio
import logging
import os
import subprocess
import json
import shutil
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from sqlalchemy.orm import Session

from models.universe import (
    Episode, EpisodeStatus,
    ProductionAsset, AssetType, AssetStatus,
    ProductionJob, JobType, JobStatus,
    Universe,
)

logger = logging.getLogger(__name__)

# ──────────────────────────────────────────────
# CONFIGURATION
# ──────────────────────────────────────────────

MEDIA_ROOT = Path(os.environ.get("NOVIVO_GENESIS_MEDIA_ROOT", "./media"))
FFMPEG_BIN = os.environ.get("FFMPEG_BIN", "ffmpeg")

# Hard-coded defaults used when no real generation API is configured
_PLACEHOLDER_IMAGE = Path(__file__).parent.parent / "public" / "placeholder.jpg"


# ──────────────────────────────────────────────
# HELPERS
# ──────────────────────────────────────────────

def _ep_dir(universe_slug: str, ep_num: int) -> Path:
    d = MEDIA_ROOT / universe_slug / f"ep{ep_num:04d}"
    d.mkdir(parents=True, exist_ok=True)
    return d


def _asset_path(ep_dir: Path, scene_index: int, asset_type: AssetType) -> Path:
    ext_map = {
        AssetType.image: "jpg",
        AssetType.audio: "mp3",
        AssetType.video: "mp4",
        AssetType.subtitle: "srt",
        AssetType.rough_cut: "mp4",
    }
    ext = ext_map.get(asset_type, "bin")
    if asset_type == AssetType.rough_cut:
        return ep_dir / "rough_cut.mp4"
    return ep_dir / f"scene_{scene_index:03d}_{asset_type.value}.{ext}"


def _ffmpeg_available() -> bool:
    return shutil.which(FFMPEG_BIN) is not None


# ──────────────────────────────────────────────
# STAGE A: ASSET GENERATION
# ──────────────────────────────────────────────

async def _generate_voice(text: str, speed: float, out_path: Path) -> bool:
    """
    Generate TTS audio for a dialogue line.
    Uses Google Cloud TTS if configured, otherwise creates a placeholder .mp3 file.
    Returns True on success.
    """
    try:
        # Try Google Cloud TTS via gTTS (lightweight, no API key needed for basic)
        from gtts import gTTS  # type: ignore
        tts = gTTS(text=text, lang="vi", slow=False)
        tts.save(str(out_path))
        logger.info(f"  [Voice] Generated {out_path.name}")
        return True
    except ImportError:
        pass
    except Exception as e:
        logger.warning(f"  [Voice] gTTS failed: {e}")

    # Fallback: write a 1-second silent MP3 stub so FFmpeg pipeline doesn't break
    try:
        if _ffmpeg_available():
            subprocess.run(
                [FFMPEG_BIN, "-y", "-f", "lavfi", "-i", "anullsrc=r=44100:cl=mono",
                 "-t", "1", "-q:a", "9", "-acodec", "libmp3lame", str(out_path)],
                capture_output=True, check=True, timeout=15
            )
            return True
    except Exception:
        pass

    # Last resort: empty file
    out_path.write_bytes(b"")
    return True


async def _generate_image(prompt: str, out_path: Path) -> bool:
    """
    Generate an image for a scene.
    Tries Stable Diffusion local API, falls back to placeholder.
    """
    sd_url = os.environ.get("SD_API_URL", "")
    if sd_url:
        try:
            import aiohttp
            async with aiohttp.ClientSession() as session:
                payload = {
                    "prompt": prompt,
                    "negative_prompt": "blurry, ugly, deformed",
                    "width": 1080,
                    "height": 1920,  # Vertical for Shorts
                    "steps": 20,
                    "cfg_scale": 7,
                }
                async with session.post(f"{sd_url}/sdapi/v1/txt2img", json=payload, timeout=aiohttp.ClientTimeout(total=120)) as resp:
                    if resp.status == 200:
                        data = await resp.json()
                        import base64
                        img_b64 = data["images"][0]
                        out_path.write_bytes(base64.b64decode(img_b64))
                        logger.info(f"  [Image] Generated via SD: {out_path.name}")
                        return True
        except Exception as e:
            logger.warning(f"  [Image] SD generation failed: {e}")

    # Fallback: copy placeholder
    if _PLACEHOLDER_IMAGE.exists():
        shutil.copy2(_PLACEHOLDER_IMAGE, out_path)
    else:
        # Create minimal 1x1 white JPEG
        out_path.write_bytes(
            b'\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00'
            b'\xff\xdb\x00C\x00\x08\x06\x06\x07\x06\x05\x08\x07\x07\x07\t\t'
            b'\x08\n\x0c\x14\r\x0c\x0b\x0b\x0c\x19\x12\x13\x0f\x14\x1d\x1a'
            b'\x1f\x1e\x1d\x1a\x1c\x1c $.\' ",#\x1c\x1c(7),01444\x1f\'9=82<.342\x1e'
            b'\xff\xc0\x00\x0b\x08\x00\x01\x00\x01\x01\x01\x11\x00\xff\xc4\x00'
            b'\x1f\x00\x00\x01\x05\x01\x01\x01\x01\x01\x01\x00\x00\x00\x00\x00'
            b'\x00\x00\x00\x01\x02\x03\x04\x05\x06\x07\x08\t\n\x0b\xff\xc4\x00'
            b'\xb5\x10\x00\x02\x01\x03\x03\x02\x04\x03\x05\x05\x04\x04\x00\x00'
            b'\x01}\x01\x02\x03\x00\x04\x11\x05\x12!1A\x06\x13Qa\x07"q\x142\x81'
            b'\x91\xa1\x08#B\xb1\xc1\x15R\xd1\xf0$3br\x82\t\n\x16\x17\x18\x19'
            b'\x1a%&\'()*456789:CDEFGHIJSTUVWXYZcdefghijstuvwxyz\x83\x84\x85\x86'
            b'\x87\x88\x89\x8a\x92\x93\x94\x95\x96\x97\x98\x99\x9a\xa2\xa3\xa4'
            b'\xa5\xa6\xa7\xa8\xa9\xaa\xb2\xb3\xb4\xb5\xb6\xb7\xb8\xb9\xba\xc2'
            b'\xc3\xc4\xc5\xc6\xc7\xc8\xc9\xca\xd2\xd3\xd4\xd5\xd6\xd7\xd8\xd9'
            b'\xda\xe1\xe2\xe3\xe4\xe5\xe6\xe7\xe8\xe9\xea\xf1\xf2\xf3\xf4\xf5'
            b'\xf6\xf7\xf8\xf9\xfa\xff\xda\x00\x08\x01\x01\x00\x00?\x00\xfb\xd4'
            b'P\x00\x00\x00\x00\x1f\xff\xd9'
        )
    logger.info(f"  [Image] Using placeholder for {out_path.name}")
    return True


async def generate_assets_for_episode(
    db: Session,
    episode_id: int,
    job: ProductionJob,
) -> bool:
    """
    Stage A: Generate all images and voice assets for every scene in an Episode.
    Updates ProductionAsset records in DB. Returns True on full success.
    """
    ep = db.query(Episode).filter(Episode.id == episode_id).first()
    if not ep or not ep.timeline_json:
        job.error_msg = "Episode or timeline_json not found"
        job.status = JobStatus.failed
        db.commit()
        return False

    universe = db.query(Universe).filter(Universe.id == ep.universe_id).first()
    ep_dir = _ep_dir(universe.slug if universe else "unknown", ep.episode_number)

    scenes = (ep.script_json or {}).get("scenes", [])
    total = len(scenes) * 2  # image + voice per scene
    done = 0

    success = True
    for scene in scenes:
        idx = scene.get("scene_index", 0)

        # --- Visual asset ---
        img_path = _asset_path(ep_dir, idx, AssetType.image)
        img_asset = ProductionAsset(
            episode_id  = episode_id,
            asset_type  = AssetType.image,
            scene_index = idx,
            file_path   = str(img_path),
            prompt      = scene.get("visual_prompt", ""),
            status      = AssetStatus.generating,
        )
        db.add(img_asset)
        db.flush()

        try:
            ok = await _generate_image(scene.get("visual_prompt", "abstract cinematic scene"), img_path)
            img_asset.status = AssetStatus.ready if ok else AssetStatus.failed
        except Exception as e:
            img_asset.status = AssetStatus.failed
            img_asset.error_msg = str(e)
            success = False

        done += 1
        job.progress = int(done / total * 100)
        db.commit()

        # --- Voice / audio asset ---
        dialogue = scene.get("dialogue")
        if dialogue:
            voice_path = _asset_path(ep_dir, idx, AssetType.audio)
            voice_asset = ProductionAsset(
                episode_id  = episode_id,
                asset_type  = AssetType.audio,
                scene_index = idx,
                file_path   = str(voice_path),
                prompt      = dialogue,
                duration_ms = scene.get("duration_ms"),
                status      = AssetStatus.generating,
            )
            db.add(voice_asset)
            db.flush()
            try:
                ok = await _generate_voice(dialogue, ep.voice_speed or 1.0, voice_path)
                voice_asset.status = AssetStatus.ready if ok else AssetStatus.failed
            except Exception as e:
                voice_asset.status = AssetStatus.failed
                voice_asset.error_msg = str(e)
                success = False

        done += 1
        job.progress = int(done / total * 100)
        db.commit()

    return success


# ──────────────────────────────────────────────
# STAGE B: FFMPEG ASSEMBLY
# ──────────────────────────────────────────────

def _build_ffmpeg_command(
    timeline: list[dict],
    ep_dir: Path,
    out_path: Path,
    width: int = 1080,
    height: int = 1920,
) -> list[str]:
    """
    Build an FFmpeg command that assembles scenes from the timeline into a vertical video.
    Each scene: loops its image for duration_ms, overlays voice audio.
    Uses filter_complex for concat.
    """
    cmd = [FFMPEG_BIN, "-y"]
    inputs: list[str] = []
    filter_parts: list[str] = []
    concat_v: list[str] = []
    concat_a: list[str] = []

    input_idx = 0
    for item in timeline:
        si = item["scene_index"]
        dur_s = (item["end_ms"] - item["start_ms"]) / 1000.0
        img_path = ep_dir / f"scene_{si:03d}_image.jpg"
        voice_path = ep_dir / f"scene_{si:03d}_audio.mp3"

        # Image input (looped for duration)
        if img_path.exists():
            cmd += ["-loop", "1", "-t", str(dur_s), "-i", str(img_path)]
        else:
            # Fallback: black video
            cmd += ["-f", "lavfi", "-t", str(dur_s), "-i", f"color=c=black:s={width}x{height}:r=25"]
        video_in = input_idx
        input_idx += 1

        # Audio input
        if voice_path.exists() and voice_path.stat().st_size > 0:
            cmd += ["-i", str(voice_path)]
            audio_in = input_idx
            input_idx += 1
            has_audio = True
        else:
            has_audio = False

        # Scale video to target resolution
        filter_parts.append(
            f"[{video_in}:v]scale={width}:{height}:force_original_aspect_ratio=decrease,"
            f"pad={width}:{height}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=25[v{si}]"
        )
        concat_v.append(f"[v{si}]")

        if has_audio:
            filter_parts.append(f"[{audio_in}:a]apad=whole_dur={dur_s}[a{si}]")
            concat_a.append(f"[a{si}]")
        else:
            filter_parts.append(f"aevalsrc=0:d={dur_s}[a{si}]")
            concat_a.append(f"[a{si}]")

    n = len(timeline)
    v_concat = "".join(concat_v) + f"concat=n={n}:v=1:a=0[outv]"
    a_concat = "".join(concat_a) + f"concat=n={n}:v=0:a=1[outa]"
    filter_parts += [v_concat, a_concat]

    filter_complex = ";".join(filter_parts)
    cmd += [
        "-filter_complex", filter_complex,
        "-map", "[outv]", "-map", "[outa]",
        "-c:v", "libx264", "-preset", "fast", "-crf", "23",
        "-c:a", "aac", "-b:a", "128k",
        "-movflags", "+faststart",
        str(out_path),
    ]
    return cmd


async def assemble_rough_cut(
    db: Session,
    episode_id: int,
    job: ProductionJob,
) -> bool:
    """
    Stage B: Use FFmpeg to assemble all scene assets into a rough-cut video.
    Returns True on success.
    """
    ep = db.query(Episode).filter(Episode.id == episode_id).first()
    if not ep or not ep.timeline_json:
        job.error_msg = "No timeline_json"
        job.status = JobStatus.failed
        db.commit()
        return False

    universe = db.query(Universe).filter(Universe.id == ep.universe_id).first()
    ep_dir = _ep_dir(universe.slug if universe else "unknown", ep.episode_number)
    out_path = ep_dir / "rough_cut.mp4"

    if not _ffmpeg_available():
        # FFmpeg missing used to be recorded as a *successful* assembly: the asset was
        # marked ready, the episode advanced to rough_cut and the job reported 100%,
        # while no video file was ever produced. The founder saw "xong" on the
        # Production page and then got a 404 from the video endpoint with no
        # explanation. Fail loudly instead and name the one thing that has to be
        # installed.
        msg = (
            "Chưa cài FFmpeg nên không dựng được video. "
            "Cài FFmpeg rồi thêm vào PATH (hoặc đặt biến môi trường FFMPEG_BIN "
            "trỏ tới file ffmpeg.exe), sau đó chạy lại pipeline."
        )
        logger.error("[Assembly] %s", msg)
        out_asset = ProductionAsset(
            episode_id = episode_id,
            asset_type = AssetType.rough_cut,
            scene_index = -1,
            file_path  = str(out_path),
            status     = AssetStatus.failed,
            metadata_  = {"note": "ffmpeg_not_installed", "error": msg},
        )
        db.add(out_asset)
        job.error_msg = msg
        job.log = (job.log or "") + "\n" + msg
        db.commit()
        return False

    cmd = _build_ffmpeg_command(ep.timeline_json, ep_dir, out_path)

    log_lines: list[str] = []
    log_lines.append(f"$ {' '.join(cmd[:8])} ...")

    try:
        proc = await asyncio.create_subprocess_exec(
            *cmd,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        stdout, stderr = await asyncio.wait_for(proc.communicate(), timeout=300)
        log_lines.append(stderr.decode(errors="replace")[-3000:])  # keep last 3000 chars
        if proc.returncode != 0:
            job.error_msg = f"FFmpeg exited with code {proc.returncode}"
            job.status = JobStatus.failed
            job.log = "\n".join(log_lines)
            db.commit()
            return False
    except asyncio.TimeoutError:
        job.error_msg = "FFmpeg timed out after 300s"
        job.status = JobStatus.failed
        db.commit()
        return False
    except Exception as e:
        job.error_msg = str(e)
        job.status = JobStatus.failed
        db.commit()
        return False

    # Save asset record
    out_asset = ProductionAsset(
        episode_id = episode_id,
        asset_type = AssetType.rough_cut,
        scene_index = -1,
        file_path  = str(out_path),
        status     = AssetStatus.ready,
    )
    db.add(out_asset)
    ep.status = EpisodeStatus.rough_cut
    job.status = JobStatus.done
    job.progress = 100
    job.log = "\n".join(log_lines)
    job.finished_at = datetime.now(timezone.utc)
    db.commit()
    logger.info(f"[Assembly] Rough cut saved: {out_path}")
    return True


# ──────────────────────────────────────────────
# FULL PIPELINE RUNNER
# ──────────────────────────────────────────────

async def run_production_pipeline(
    db: Session,
    episode_id: int,
    skip_assets: bool = False,
) -> ProductionJob:
    """
    Trigger the complete Tầng 3 pipeline for an episode:
      1. Generate all assets (unless skip_assets=True)
      2. FFmpeg assembly → rough_cut.mp4

    Returns the ProductionJob with final status.
    """
    ep = db.query(Episode).filter(Episode.id == episode_id).first()
    if not ep:
        raise ValueError(f"Episode {episode_id} not found")

    job = ProductionJob(
        episode_id = episode_id,
        job_type   = JobType.full,
        status     = JobStatus.running,
        started_at = datetime.now(timezone.utc),
    )
    db.add(job)
    db.commit()
    db.refresh(job)

    try:
        ep.status = EpisodeStatus.assembling
        db.commit()

        if not skip_assets:
            logger.info(f"[Pipeline] Stage A: generating assets for episode {episode_id}")
            await generate_assets_for_episode(db, episode_id, job)

        logger.info(f"[Pipeline] Stage B: FFmpeg assembly for episode {episode_id}")
        success = await assemble_rough_cut(db, episode_id, job)

        if success:
            job.status = JobStatus.done
            job.progress = 100
            job.finished_at = datetime.now(timezone.utc)
        else:
            job.status = JobStatus.failed

    except Exception as e:
        logger.exception(f"[Pipeline] Unexpected error: {e}")
        job.status = JobStatus.failed
        job.error_msg = str(e)
        job.finished_at = datetime.now(timezone.utc)

    db.commit()
    db.refresh(job)
    return job
