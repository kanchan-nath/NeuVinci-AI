"""SilenceCut VAD Rough-Cut Engine — Silero VAD with instant FFmpeg silencedetect fallback."""

from __future__ import annotations

import re
import subprocess
from pathlib import Path
from typing import Any

from neuvinci.core.config import get_ffmpeg_bin
from neuvinci.core.project_store import ProjectStore
from neuvinci.core.schema import Marker, TimelineClip
from neuvinci.media.ffmpeg_engine import parse_timestamp
from neuvinci.media.probe import probe_media


def parse_time_ranges(spec: str | None) -> list[tuple[float, float]]:
    """Parse comma-separated time ranges like '00:32-00:37,01:02-01:05' into (start, end) seconds."""
    if not spec or not spec.strip():
        return []
    ranges: list[tuple[float, float]] = []
    for chunk in spec.split(","):
        item = chunk.strip()
        if not item or "-" not in item:
            continue
        start_s, end_s = item.split("-", 1)
        s, e = parse_timestamp(start_s), parse_timestamp(end_s)
        if e > s:
            ranges.append((s, e))
    return ranges


def _detect_speech_silero(source_path: Path, min_silence_sec: float) -> list[tuple[float, float]] | None:
    """Attempt Silero VAD speech detection if torch + silero_vad are installed."""
    try:
        from silero_vad import get_speech_timestamps, load_silero_vad, read_audio  # type: ignore
    except ImportError:
        return None

    try:
        model = load_silero_vad()
        wav = read_audio(str(source_path), sampling_rate=16000)
        stamps = get_speech_timestamps(
            wav,
            model,
            sampling_rate=16000,
            min_silence_duration_ms=int(min_silence_sec * 1000),
            return_seconds=True,
        )
        return [(float(s["start"]), float(s["end"])) for s in stamps if float(s["end"]) > float(s["start"])]
    except Exception:
        return None


def _detect_speech_ffmpeg(
    source_path: Path,
    duration_sec: float,
    min_silence_sec: float = 0.45,
    silence_db: float = -35.0,
) -> list[tuple[float, float]]:
    """Zero-dependency FFmpeg silencedetect fallback that inverts silence into speech segments."""
    cmd = [
        get_ffmpeg_bin(),
        "-i",
        str(source_path),
        "-af",
        f"silencedetect=noise={silence_db}dB:d={min_silence_sec}",
        "-f",
        "null",
        "-",
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True, check=False)
    stderr = proc.stderr or ""

    silences: list[tuple[float, float]] = []
    current_start: float | None = None
    for line in stderr.splitlines():
        m_start = re.search(r"silence_start:\s*([0-9.]+)", line)
        if m_start:
            current_start = float(m_start.group(1))
        m_end = re.search(r"silence_end:\s*([0-9.]+)", line)
        if m_end and current_start is not None:
            silences.append((current_start, float(m_end.group(1))))
            current_start = None
    if current_start is not None and duration_sec > current_start:
        silences.append((current_start, duration_sec))

    if not silences:
        return [(0.0, duration_sec)] if duration_sec > 0 else []

    speech: list[tuple[float, float]] = []
    cursor = 0.0
    for s_start, s_end in silences:
        if s_start - cursor > 0.08:
            speech.append((round(cursor, 4), round(s_start, 4)))
        cursor = max(cursor, s_end)
    if duration_sec - cursor > 0.08:
        speech.append((round(cursor, 4), round(duration_sec, 4)))
    return speech


def _merge_intervals(intervals: list[tuple[float, float]], pad_sec: float = 0.08) -> list[tuple[float, float]]:
    if not intervals:
        return []
    ordered = sorted(intervals, key=lambda x: x[0])
    merged: list[tuple[float, float]] = [ordered[0]]
    for s, e in ordered[1:]:
        prev_s, prev_e = merged[-1]
        if s <= prev_e + pad_sec:
            merged[-1] = (prev_s, max(prev_e, e))
        else:
            merged.append((s, e))
    return merged


def run_rough_cut(
    project_dir: str | Path,
    vad: str = "silero",
    preserve_pauses: str | None = None,
    min_silence_sec: float = 0.45,
    silence_db: float = -35.0,
    media_id: str | None = None,
) -> dict[str, Any]:
    """Run VAD silence removal and populate V1 + A1 tracks non-destructively in project.json."""
    store = ProjectStore(project_dir)
    project = store.load()

    asset = (
        project.get_media(media_id)
        if media_id
        else next((a for a in project.media_pool if a.type == "video"), None)
    )
    if not asset:
        raise ValueError("No raw video asset linked in media_pool for rough-cut.")

    src = Path(asset.source_path)
    if not src.exists():
        raise FileNotFoundError(f"Linked media file not found: {src}")

    if not asset.duration_sec:
        meta = probe_media(src)
        asset.duration_sec = meta["duration_sec"]
        asset.width = meta["width"]
        asset.height = meta["height"]
        asset.fps = meta["fps"]
        asset.has_audio = meta["has_audio"]

    duration = float(asset.duration_sec or 0.0)
    engine_used = "ffmpeg_silencedetect"
    segments: list[tuple[float, float]] | None = None

    if vad == "silero":
        segments = _detect_speech_silero(src, min_silence_sec=min_silence_sec)
        if segments is not None:
            engine_used = "silero_vad"

    if segments is None:
        segments = _detect_speech_ffmpeg(
            src,
            duration_sec=duration,
            min_silence_sec=min_silence_sec,
            silence_db=silence_db,
        )

    preserved = parse_time_ranges(preserve_pauses)
    if preserved:
        segments = _merge_intervals([*segments, *preserved], pad_sec=0.05)
    else:
        segments = _merge_intervals(segments, pad_sec=0.05)

    # Fallback if entire clip was silent
    if not segments and duration > 0:
        segments = [(0.0, duration)]

    v1_clips: list[TimelineClip] = []
    a1_clips: list[TimelineClip] = []
    timeline_cursor = 0.0

    for idx, (src_in, src_out) in enumerate(segments, start=1):
        seg_dur = round(max(0.05, src_out - src_in), 4)
        t_start = round(timeline_cursor, 4)
        t_end = round(timeline_cursor + seg_dur, 4)
        v1_clips.append(
            TimelineClip(
                id=f"v1_seg_{idx:03d}",
                media_id=asset.id,
                kind="video",
                start_sec=t_start,
                end_sec=t_end,
                source_in_sec=round(src_in, 4),
                source_out_sec=round(src_out, 4),
                label=f"Seg {idx}",
            )
        )
        if asset.has_audio:
            a1_clips.append(
                TimelineClip(
                    id=f"a1_seg_{idx:03d}",
                    media_id=asset.id,
                    kind="audio",
                    start_sec=t_start,
                    end_sec=t_end,
                    source_in_sec=round(src_in, 4),
                    source_out_sec=round(src_out, 4),
                    label=f"Voice {idx}",
                )
            )
        timeline_cursor = t_end

    project.tracks.V1 = v1_clips
    project.tracks.A1 = a1_clips
    store.save(project)

    return {
        "ok": True,
        "engine": engine_used,
        "media_id": asset.id,
        "segments_kept": len(v1_clips),
        "original_duration_sec": round(duration, 3),
        "cut_duration_sec": round(timeline_cursor, 3),
        "removed_sec": round(max(0.0, duration - timeline_cursor), 3),
    }


def insert_pause(
    project_dir: str | Path,
    at_sec: str | float,
    duration_sec: float = 3.0,
    sfx_tag: str | None = None,
) -> dict[str, Any]:
    """Insert an intentional dramatic pause at `at_sec`, rippling V1/A1 clips and optionally placing an A2 SFX cue."""
    store = ProjectStore(project_dir)
    project = store.load()

    t_at = parse_timestamp(at_sec)
    dur = max(0.2, float(duration_sec))

    # Ripple clips starting at or after t_at forward by dur
    for track_name in ("V1", "A1"):
        for clip in project.tracks.get_track(track_name):
            if clip.start_sec >= t_at - 1e-3:
                clip.start_sec = round(clip.start_sec + dur, 4)
                clip.end_sec = round(clip.end_sec + dur, 4)

    pause_clip = TimelineClip(
        kind="pause",
        start_sec=round(t_at, 4),
        end_sec=round(t_at + dur, 4),
        label=f"Dramatic Pause ({dur:.1f}s)",
        meta={"sfx_tag": sfx_tag} if sfx_tag else {},
    )
    project.tracks.V1.append(pause_clip)
    project.tracks.V1.sort(key=lambda c: c.start_sec)

    project.markers.append(
        Marker(
            at_sec=round(t_at, 4),
            label=f"Pause {dur:.1f}s",
            color="amber",
            note=f"sfx={sfx_tag}" if sfx_tag else None,
        )
    )

    if sfx_tag:
        project.tracks.A2.append(
            TimelineClip(
                kind="sfx",
                start_sec=round(t_at, 4),
                end_sec=round(t_at + min(dur, 2.0), 4),
                label=f"SFX: {sfx_tag}",
                meta={"tag": sfx_tag},
            )
        )
        project.tracks.A2.sort(key=lambda c: c.start_sec)

    store.save(project)
    return {
        "ok": True,
        "at_sec": round(t_at, 3),
        "duration_sec": dur,
        "sfx_tag": sfx_tag,
        "pause_clip_id": pause_clip.id,
    }
