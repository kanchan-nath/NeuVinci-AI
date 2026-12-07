"""Local mlx-whisper transcription & V3 pop-up captions engine (Cool Mode default)."""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

from neuvinci.core.project_store import ProjectStore
from neuvinci.core.schema import CaptionData, CaptionWord, TimelineClip


MODEL_MAP: dict[str, str] = {
    "base": "mlx-community/whisper-base-mlx",
    "tiny": "mlx-community/whisper-tiny-mlx",
    "turbo-q4": "mlx-community/whisper-large-v3-turbo-q4",
}


def _parse_srt_time(ts: str) -> float:
    ts = ts.strip().replace(",", ".")
    h, m, s = ts.split(":")
    return int(h) * 3600.0 + int(m) * 60.0 + float(s)


def _parse_srt(srt_path: Path) -> list[dict[str, Any]]:
    content = srt_path.read_text(encoding="utf-8", errors="replace")
    blocks = re.split(r"\n\s*\n", content.strip())
    segments: list[dict[str, Any]] = []
    for block in blocks:
        lines = [ln.strip() for ln in block.splitlines() if ln.strip()]
        if len(lines) < 2:
            continue
        time_line = lines[1] if "-->" in lines[1] else lines[0]
        if "-->" not in time_line:
            continue
        start_s, end_s = time_line.split("-->", 1)
        start = round(_parse_srt_time(start_s), 4)
        end = round(_parse_srt_time(end_s), 4)
        text_lines = lines[2:] if "-->" in lines[1] else lines[1:]
        text = " ".join(text_lines).strip()
        words_raw = [w for w in text.split() if w]
        words: list[dict[str, Any]] = []
        if words_raw and end > start:
            step = (end - start) / len(words_raw)
            for idx, w in enumerate(words_raw):
                words.append(
                    {
                        "word": w,
                        "start_sec": round(start + idx * step, 4),
                        "end_sec": round(start + (idx + 1) * step, 4),
                        "confidence": 1.0,
                    }
                )
        segments.append({"start_sec": start, "end_sec": end, "text": text, "words": words})
    return segments


def run_transcribe(
    project_dir: str | Path,
    model: str = "base",
    cool: bool = True,
    media_id: str | None = None,
    srt_path: str | Path | None = None,
) -> dict[str, Any]:
    """Transcribe project audio with mlx-whisper (or ingest an existing .srt) into cache/transcript.json."""
    store = ProjectStore(project_dir)
    project = store.load()
    store.ensure_dirs()

    transcript_path = store.cache_dir / "transcript.json"
    selected_model = "base" if (cool and model == "base") else model
    hf_repo = MODEL_MAP.get(selected_model, selected_model)

    if srt_path:
        srt_file = Path(srt_path).expanduser().resolve()
        if not srt_file.exists():
            raise FileNotFoundError(f"SRT file not found: {srt_file}")
        segments = _parse_srt(srt_file)
        engine = "srt_import"
    else:
        asset = (
            project.get_media(media_id)
            if media_id
            else next((a for a in project.media_pool if a.type in ("video", "audio")), None)
        )
        if not asset:
            raise ValueError("No video or audio media linked in media_pool for transcription.")
        src = Path(asset.source_path)
        if not src.exists():
            raise FileNotFoundError(f"Linked media file not found: {src}")

        try:
            import mlx_whisper  # type: ignore

            raw = mlx_whisper.transcribe(
                str(src),
                path_or_hf_repo=hf_repo,
                word_timestamps=True,
                condition_on_previous_text=not cool,
            )
            segments = []
            for seg in raw.get("segments", []):
                words = [
                    {
                        "word": str(w.get("word", "")).strip(),
                        "start_sec": round(float(w.get("start", seg["start"])), 4),
                        "end_sec": round(float(w.get("end", seg["end"])), 4),
                        "confidence": round(float(w.get("probability", 1.0)), 3),
                    }
                    for w in seg.get("words", [])
                    if str(w.get("word", "")).strip()
                ]
                segments.append(
                    {
                        "start_sec": round(float(seg.get("start", 0.0)), 4),
                        "end_sec": round(float(seg.get("end", 0.0)), 4),
                        "text": str(seg.get("text", "")).strip(),
                        "words": words,
                    }
                )
            engine = "mlx_whisper"
        except ImportError:
            segments = []
            engine = "unavailable_install_mlx_whisper"

    word_count = sum(len(s.get("words", [])) for s in segments)
    payload = {
        "engine": engine,
        "model": hf_repo,
        "cool": cool,
        "segments": segments,
    }
    transcript_path.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")

    return {
        "ok": True,
        "engine": engine,
        "model": selected_model,
        "cool": cool,
        "transcript_path": str(transcript_path),
        "segment_count": len(segments),
        "word_count": word_count,
    }


def run_captions(
    project_dir: str | Path,
    style: str = "popup",
    words_per_chunk: int = 3,
    safe_zone: str = "shorts_center",
) -> dict[str, Any]:
    """Build 2-4 word pop-up captions from cache/transcript.json onto V3 in project.json."""
    store = ProjectStore(project_dir)
    project = store.load()

    transcript_path = store.cache_dir / "transcript.json"
    if not transcript_path.exists():
        raise FileNotFoundError(
            f"Transcript not found at {transcript_path}. Run `neuvinci transcribe` first."
        )

    data = json.loads(transcript_path.read_text(encoding="utf-8"))
    segments = data.get("segments", [])
    chunk_size = max(1, min(6, int(words_per_chunk)))
    style_val = style if style in ("popup", "highlight", "minimal") else "popup"
    zone_val = safe_zone if safe_zone in ("shorts_center", "lower_third", "top") else "shorts_center"

    # Keep non-caption animations on V3 intact (strict track sub-layer ownership)
    non_caption_v3 = [c for c in project.tracks.V3 if c.kind != "caption"]
    caption_clips: list[TimelineClip] = []
    idx = 0

    for seg in segments:
        words = seg.get("words") or []
        if not words and seg.get("text"):
            raw_words = seg["text"].split()
            start, end = float(seg["start_sec"]), float(seg["end_sec"])
            step = (end - start) / max(1, len(raw_words))
            words = [
                {
                    "word": w,
                    "start_sec": round(start + i * step, 4),
                    "end_sec": round(start + (i + 1) * step, 4),
                    "confidence": 1.0,
                }
                for i, w in enumerate(raw_words)
            ]

        for i in range(0, len(words), chunk_size):
            group = words[i : i + chunk_size]
            if not group:
                continue
            idx += 1
            c_start = float(group[0]["start_sec"])
            c_end = max(c_start + 0.1, float(group[-1]["end_sec"]))
            text = " ".join(w["word"] for w in group)
            caption_clips.append(
                TimelineClip(
                    id=f"cap_{idx:04d}",
                    kind="caption",
                    start_sec=round(c_start, 4),
                    end_sec=round(c_end, 4),
                    label=text[:32],
                    caption=CaptionData(
                        text=text,
                        words=[CaptionWord(**w) for w in group],
                        style=style_val,  # type: ignore[arg-type]
                        safe_zone=zone_val,  # type: ignore[arg-type]
                    ),
                )
            )

    project.tracks.V3 = sorted([*non_caption_v3, *caption_clips], key=lambda c: c.start_sec)
    store.save(project)

    return {
        "ok": True,
        "style": style_val,
        "safe_zone": zone_val,
        "caption_clips": len(caption_clips),
    }
