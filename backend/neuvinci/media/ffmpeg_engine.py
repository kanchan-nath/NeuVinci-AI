"""FFmpeg + Apple VideoToolbox engine for proxies, inspect frames, contact sheets, preview cache, and export."""

from __future__ import annotations

import math
import subprocess
from pathlib import Path
from typing import Any

from neuvinci.core.config import get_ffmpeg_bin, get_thread_cap
from neuvinci.core.project_store import ProjectStore
from neuvinci.core.schema import MediaAsset, NeuVinciProject, utc_now_iso


def parse_timestamp(ts: str | float | int) -> float:
    """Parse 'HH:MM:SS.d', 'MM:SS.d', or numeric seconds into float seconds."""
    if isinstance(ts, (int, float)):
        return max(0.0, float(ts))
    text = str(ts).strip()
    if not text:
        return 0.0
    if ":" not in text:
        return max(0.0, float(text))
    parts = [float(p) for p in text.split(":")]
    if len(parts) == 2:
        return max(0.0, parts[0] * 60.0 + parts[1])
    if len(parts) == 3:
        return max(0.0, parts[0] * 3600.0 + parts[1] * 60.0 + parts[2])
    raise ValueError(f"Unsupported timestamp format: {ts}")


def _run_ffmpeg(args: list[str]) -> subprocess.CompletedProcess[str]:
    cmd = [get_ffmpeg_bin(), "-v", "error", "-nostats", "-y", *args]
    return subprocess.run(cmd, capture_output=True, text=True, check=False)


def _encode_with_videotoolbox_fallback(
    input_args: list[str],
    output_path: Path,
    vf: str | None = None,
    codec: str = "videotoolbox",
    profile: str = "cool",
    bitrate: str = "4M",
    audio_copy: bool = False,
) -> str:
    """Run FFmpeg with Apple Silicon VideoToolbox primary and libx264 automatic fallback."""
    threads = get_thread_cap(profile)
    thread_args = ["-threads", str(threads)] if threads > 0 else []

    if codec == "hevc_videotoolbox":
        vt_codecs = ["hevc_videotoolbox", "h264_videotoolbox"]
    elif codec in ("videotoolbox", "h264_videotoolbox"):
        vt_codecs = ["h264_videotoolbox"]
    else:
        vt_codecs = []

    candidates = [*vt_codecs, "libx264"]
    last_err = ""

    for vcodec in candidates:
        args: list[str] = [*input_args, *thread_args]
        if vf:
            args.extend(["-vf", vf])
        args.extend(["-c:v", vcodec])
        if "videotoolbox" in vcodec:
            args.extend(["-b:v", bitrate, "-allow_sw", "1"])
        else:
            args.extend(["-preset", "veryfast", "-crf", "21"])
        args.extend(["-pix_fmt", "yuv420p"])
        if audio_copy:
            args.extend(["-c:a", "copy"])
        else:
            args.extend(["-c:a", "aac", "-b:a", "192k"])
        args.extend(["-movflags", "+faststart", str(output_path)])

        res = _run_ffmpeg(args)
        if res.returncode == 0 and output_path.exists():
            return vcodec
        last_err = res.stderr.strip()

    raise RuntimeError(f"FFmpeg encoding failed for {output_path}: {last_err}")


def _resolve_target_media(
    project: NeuVinciProject,
    media_id: str | None = None,
    at_sec: float | None = None,
) -> tuple[MediaAsset, float]:
    """Locate the target MediaAsset and source timestamp for inspect/contact-sheet."""
    if media_id:
        asset = project.get_media(media_id)
        if not asset:
            raise ValueError(f"Media ID '{media_id}' not found in project media_pool.")
        return asset, at_sec or 0.0

    if at_sec is not None and project.tracks.V1:
        for clip in project.tracks.V1:
            if clip.start_sec <= at_sec <= clip.end_sec and clip.media_id:
                asset = project.get_media(clip.media_id)
                if asset:
                    source_t = clip.source_in_sec + (at_sec - clip.start_sec)
                    return asset, source_t

    for asset in project.media_pool:
        if asset.type in ("video", "broll"):
            return asset, at_sec or 0.0

    raise ValueError("No video media linked in project media_pool.")


def generate_proxy(
    project_dir: str | Path,
    media_id: str | None = None,
    profile: str = "cool",
) -> dict[str, Any]:
    """Generate 720p Apple VideoToolbox proxy MP4(s) inside cache/proxies/."""
    store = ProjectStore(project_dir)
    project = store.load()
    store.ensure_dirs()

    targets = (
        [a for a in project.media_pool if a.id == media_id]
        if media_id
        else [a for a in project.media_pool if a.type in ("video", "broll")]
    )
    if not targets:
        raise ValueError("No matching video media found to generate proxies.")

    results: list[dict[str, Any]] = []
    for asset in targets:
        src = Path(asset.source_path)
        if not src.exists():
            raise FileNotFoundError(f"Linked media missing on disk: {src}")
        out_rel = Path("cache") / "proxies" / f"{asset.id}_720p.mp4"
        out_abs = store.root / out_rel

        # Keep orientation intact while capping short edge at 720p (even dimensions)
        vf = "scale='if(gte(iw,ih),-2,720)':'if(gte(iw,ih),720,-2)'"
        used_codec = _encode_with_videotoolbox_fallback(
            input_args=["-i", str(src)],
            output_path=out_abs,
            vf=vf,
            codec="videotoolbox",
            profile=profile,
            bitrate="2500k",
        )
        asset.proxy_path = str(out_rel)
        results.append(
            {
                "media_id": asset.id,
                "proxy_path": str(out_abs),
                "relative_proxy_path": str(out_rel),
                "codec": used_codec,
                "size_bytes": out_abs.stat().st_size,
            }
        )

    store.save(project)
    return {"ok": True, "profile": profile, "proxies": results}


def inspect_frame(
    project_dir: str | Path,
    at_sec: str | float,
    grid: bool = False,
    media_id: str | None = None,
) -> dict[str, Any]:
    """Extract a PNG frame at `at_sec`, optionally overlaid with a 10%x10% coordinate grid."""
    store = ProjectStore(project_dir)
    project = store.load()
    store.ensure_dirs()

    t_sec = parse_timestamp(at_sec)
    asset, source_t = _resolve_target_media(project, media_id=media_id, at_sec=t_sec)
    src = Path(asset.source_path)
    if not src.exists():
        raise FileNotFoundError(f"Linked media missing on disk: {src}")

    ms = int(round(t_sec * 1000))
    suffix = "_grid" if grid else ""
    out_path = store.inspect_dir / f"frame_{ms}ms{suffix}.png"

    args = ["-ss", f"{source_t:.3f}", "-i", str(src), "-frames:v", "1"]
    if grid:
        # 10x10 percentage grid (iw/10 by ih/10) in crisp Resolve red/white hairlines
        args.extend(
            [
                "-vf",
                "drawgrid=w=iw/10:h=ih/10:t=1:c=white@0.45,drawgrid=w=iw/2:h=ih/2:t=2:c=red@0.65",
            ]
        )
    args.append(str(out_path))

    res = _run_ffmpeg(args)
    if res.returncode != 0 or not out_path.exists():
        raise RuntimeError(f"inspect_frame failed: {res.stderr.strip()}")

    return {
        "ok": True,
        "at_sec": round(t_sec, 3),
        "source_sec": round(source_t, 3),
        "grid": grid,
        "media_id": asset.id,
        "image_path": str(out_path),
    }


def generate_contact_sheet(
    project_dir: str | Path,
    start_sec: str | float = 0.0,
    end_sec: str | float = 60.0,
    interval_sec: float = 2.0,
    cols: int = 5,
    media_id: str | None = None,
) -> dict[str, Any]:
    """Generate a tiled PNG contact sheet for visual review of pacing and B-roll."""
    store = ProjectStore(project_dir)
    project = store.load()
    store.ensure_dirs()

    start = parse_timestamp(start_sec)
    end = parse_timestamp(end_sec)
    if end <= start:
        end = start + max(interval_sec, 2.0)

    asset, _ = _resolve_target_media(project, media_id=media_id)
    src = Path(asset.source_path)
    if not src.exists():
        raise FileNotFoundError(f"Linked media missing on disk: {src}")

    if asset.duration_sec and end > asset.duration_sec:
        end = max(start + 0.5, asset.duration_sec)

    span = max(0.5, end - start)
    interval = max(0.25, float(interval_sec))
    frames_est = max(1, int(math.ceil(span / interval)))
    cols_clamped = max(1, min(cols, frames_est))
    rows = max(1, int(math.ceil(frames_est / cols_clamped)))

    out_path = store.inspect_dir / f"contact_{int(start)}s_{int(end)}s.png"
    vf = f"fps=1/{interval:.4f},scale=320:-2,tile={cols_clamped}x{rows}:padding=4:margin=4:color=0x16171a"
    args = [
        "-ss",
        f"{start:.3f}",
        "-t",
        f"{span:.3f}",
        "-i",
        str(src),
        "-frames:v",
        "1",
        "-vf",
        vf,
        str(out_path),
    ]
    res = _run_ffmpeg(args)
    if res.returncode != 0 or not out_path.exists():
        raise RuntimeError(f"generate_contact_sheet failed: {res.stderr.strip()}")

    return {
        "ok": True,
        "media_id": asset.id,
        "image_path": str(out_path),
        "start_sec": round(start, 3),
        "end_sec": round(end, 3),
        "interval_sec": interval,
        "grid": f"{cols_clamped}x{rows}",
        "frames_estimated": frames_est,
    }


def render_preview_cache(
    project_dir: str | Path,
    profile: str = "cool",
) -> dict[str, Any]:
    """Pre-render lightweight 720p preview segments for V1 clips into cache/preview/."""
    store = ProjectStore(project_dir)
    project = store.load()
    store.ensure_dirs()

    segments: list[dict[str, Any]] = []
    if not project.tracks.V1:
        return {"ok": True, "profile": profile, "segments": []}

    for idx, clip in enumerate(project.tracks.V1):
        if not clip.media_id:
            continue
        asset = project.get_media(clip.media_id)
        if not asset:
            continue
        src = store.root / asset.proxy_path if asset.proxy_path and (store.root / asset.proxy_path).exists() else Path(asset.source_path)
        if not src.exists():
            continue

        dur = max(0.05, clip.end_sec - clip.start_sec)
        out_path = store.preview_dir / f"seg_{idx:03d}_{clip.id}.mp4"
        vf = "scale='if(gte(iw,ih),-2,720)':'if(gte(iw,ih),720,-2)'"
        used_codec = _encode_with_videotoolbox_fallback(
            input_args=["-ss", f"{clip.source_in_sec:.3f}", "-t", f"{dur:.3f}", "-i", str(src)],
            output_path=out_path,
            vf=vf,
            codec="videotoolbox",
            profile=profile,
            bitrate="2000k",
        )
        segments.append(
            {
                "clip_id": clip.id,
                "path": str(out_path),
                "duration_sec": round(dur, 3),
                "codec": used_codec,
            }
        )

    store.save(project)
    return {"ok": True, "profile": profile, "segments": segments}


def export_timeline(
    project_dir: str | Path,
    resolution: str = "1080p",
    codec: str = "videotoolbox",
    profile: str = "cool",
    output_path: str | Path | None = None,
) -> dict[str, Any]:
    """Export V1 timeline clips via Apple VideoToolbox (1080p Shorts or 2K Long-Form)."""
    store = ProjectStore(project_dir)
    project = store.load()
    store.ensure_dirs()

    is_vertical = project.settings.aspect_ratio == "9:16"
    if resolution.lower() == "2k":
        target_w, target_h = (1440, 2560) if is_vertical else (2560, 1440)
        bitrate = "14M"
    else:
        target_w, target_h = (1080, 1920) if is_vertical else (1920, 1080)
        bitrate = "8M"

    out_file = (
        Path(output_path).expanduser().resolve()
        if output_path
        else store.exports_dir / f"{project.name}_{resolution.lower()}.mp4"
    )
    out_file.parent.mkdir(parents=True, exist_ok=True)

    # Build cut segments from V1 (or fallback to first media_pool video if V1 is empty)
    v1_clips = [c for c in project.tracks.V1 if c.media_id and project.get_media(c.media_id)]
    if not v1_clips:
        asset, _ = _resolve_target_media(project)
        src = Path(asset.source_path)
        vf = f"scale={target_w}:{target_h}:force_original_aspect_ratio=decrease,pad={target_w}:{target_h}:(ow-iw)/2:(oh-ih)/2:color=black"
        used_codec = _encode_with_videotoolbox_fallback(
            input_args=["-i", str(src)],
            output_path=out_file,
            vf=vf,
            codec=codec,
            profile=profile,
            bitrate=bitrate,
        )
    else:
        # Render each V1 segment then concat cleanly via concat demuxer
        temp_segs: list[Path] = []
        used_codec = "h264_videotoolbox"
        vf = f"scale={target_w}:{target_h}:force_original_aspect_ratio=decrease,pad={target_w}:{target_h}:(ow-iw)/2:(oh-ih)/2:color=black"
        for idx, clip in enumerate(v1_clips):
            asset = project.get_media(clip.media_id)  # type: ignore[arg-type]
            assert asset is not None
            dur = max(0.05, clip.end_sec - clip.start_sec)
            seg_path = store.preview_dir / f"_export_seg_{idx:03d}.mp4"
            used_codec = _encode_with_videotoolbox_fallback(
                input_args=["-ss", f"{clip.source_in_sec:.3f}", "-t", f"{dur:.3f}", "-i", asset.source_path],
                output_path=seg_path,
                vf=vf,
                codec=codec,
                profile=profile,
                bitrate=bitrate,
            )
            temp_segs.append(seg_path)

        if len(temp_segs) == 1:
            temp_segs[0].replace(out_file)
        else:
            concat_txt = store.preview_dir / "_export_concat.txt"
            concat_txt.write_text(
                "\n".join(f"file '{p.as_posix()}'" for p in temp_segs) + "\n",
                encoding="utf-8",
            )
            res = _run_ffmpeg(
                ["-f", "concat", "-safe", "0", "-i", str(concat_txt), "-c", "copy", str(out_file)]
            )
            concat_txt.unlink(missing_ok=True)
            for p in temp_segs:
                p.unlink(missing_ok=True)
            if res.returncode != 0 or not out_file.exists():
                raise RuntimeError(f"Export concat failed: {res.stderr.strip()}")

    project.cache_meta.last_exported = utc_now_iso()
    store.save(project)

    return {
        "ok": True,
        "output_path": str(out_file),
        "resolution": [target_w, target_h],
        "codec": used_codec,
        "profile": profile,
        "size_bytes": out_file.stat().st_size,
    }
