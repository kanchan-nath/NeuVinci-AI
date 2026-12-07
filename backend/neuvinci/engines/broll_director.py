"""Google Flow B-Roll Visual Director — parses .json/.md manifests and places reference-only clips on V2."""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

from neuvinci.core.project_store import ProjectStore
from neuvinci.core.schema import TimelineClip
from neuvinci.media.ffmpeg_engine import parse_timestamp
from neuvinci.media.probe import probe_media

VIDEO_EXTS = {".mp4", ".mov", ".mkv", ".webm", ".m4v"}


def parse_broll_manifest(manifest_path: str | Path) -> list[dict[str, Any]]:
    """Parse a SilenceCut JSON manifest or Markdown timestamp note into structured B-roll entries."""
    path = Path(manifest_path).expanduser().resolve()
    if not path.exists():
        raise FileNotFoundError(f"B-roll manifest not found: {path}")

    raw_text = path.read_text(encoding="utf-8")
    if path.suffix.lower() == ".json":
        data = json.loads(raw_text)
        items = data.get("clips", data) if isinstance(data, dict) else data
        entries: list[dict[str, Any]] = []
        for item in items:
            if not isinstance(item, dict):
                continue
            start_raw = item.get("start") if "start" in item else item.get("start_sec", 0.0)
            end_raw = item.get("end") if "end" in item else item.get("end_sec")
            file_name = item.get("file") or item.get("filename") or item.get("path") or ""
            start = parse_timestamp(start_raw)
            end = parse_timestamp(end_raw) if end_raw is not None else None
            entries.append(
                {
                    "start_sec": start,
                    "end_sec": end,
                    "file": str(file_name).strip(),
                    "label": item.get("label") or item.get("prompt") or Path(str(file_name)).stem,
                }
            )
        return entries

    # Markdown manifest parser: supports `- 00:05 - 00:09: clip1.mp4` or `00:05 | 00:09 | clip1.mp4`
    entries = []
    pattern_range = re.compile(
        r"(?:[-*]\s*)?(\d{1,2}:\d{2}(?:\.\d+)?)\s*(?:-|to|–|\|)\s*(\d{1,2}:\d{2}(?:\.\d+)?)\s*[:|\-]\s*([^\s|]+)"
    )
    pattern_single = re.compile(
        r"(?:[-*]\s*)?(\d{1,2}:\d{2}(?:\.\d+)?)\s*[:|\-]\s*([^\s|]+)"
    )
    for line in raw_text.splitlines():
        ln = line.strip()
        if not ln:
            continue
        m = pattern_range.search(ln)
        if m:
            entries.append(
                {
                    "start_sec": parse_timestamp(m.group(1)),
                    "end_sec": parse_timestamp(m.group(2)),
                    "file": m.group(3).strip("`'\""),
                    "label": Path(m.group(3).strip("`'\"")).stem,
                }
            )
            continue
        m2 = pattern_single.search(ln)
        if m2 and any(m2.group(2).lower().endswith(ext) for ext in VIDEO_EXTS):
            entries.append(
                {
                    "start_sec": parse_timestamp(m2.group(1)),
                    "end_sec": None,
                    "file": m2.group(2).strip("`'\""),
                    "label": Path(m2.group(2).strip("`'\"")).stem,
                }
            )
    return entries


def place_broll(
    project_dir: str | Path,
    folder: str | Path,
    manifest: str | Path | None = None,
) -> dict[str, Any]:
    """Link B-roll files (reference_only) and place TimelineClips onto V2."""
    store = ProjectStore(project_dir)
    project = store.load()

    broll_dir = Path(folder).expanduser().resolve()
    if not broll_dir.exists() or not broll_dir.is_dir():
        raise FileNotFoundError(f"B-roll folder not found: {broll_dir}")

    available_files = {
        p.name.lower(): p
        for p in sorted(broll_dir.iterdir())
        if p.is_file() and p.suffix.lower() in VIDEO_EXTS
    }
    if not available_files:
        return {"ok": True, "placed_count": 0, "clips": []}

    placed: list[dict[str, Any]] = []
    v2_clips: list[TimelineClip] = []

    if manifest:
        entries = parse_broll_manifest(manifest)
    else:
        # Auto-space B-roll every 6s to eliminate static talking-head dead zones
        entries = [
            {
                "start_sec": float(idx * 6.0),
                "end_sec": None,
                "file": p.name,
                "label": p.stem,
            }
            for idx, p in enumerate(available_files.values(), start=1)
        ]

    for idx, entry in enumerate(entries, start=1):
        fname = Path(entry["file"]).name.lower()
        file_path = available_files.get(fname)
        if not file_path:
            # Try stem match
            stem = Path(entry["file"]).stem.lower()
            file_path = next((p for p in available_files.values() if p.stem.lower() == stem), None)
        if not file_path:
            continue

        try:
            meta = probe_media(file_path)
        except Exception:
            meta = {"duration_sec": 4.0, "has_audio": False}

        asset = store.link_media(project, file_path, media_type="broll", metadata=meta)
        start_sec = float(entry["start_sec"])
        clip_dur = float(meta.get("duration_sec") or 4.0)
        end_sec = float(entry["end_sec"]) if entry.get("end_sec") is not None else round(start_sec + clip_dur, 4)
        if end_sec <= start_sec:
            end_sec = round(start_sec + max(1.0, clip_dur), 4)

        clip = TimelineClip(
            id=f"v2_broll_{idx:03d}",
            media_id=asset.id,
            kind="broll",
            start_sec=round(start_sec, 4),
            end_sec=round(end_sec, 4),
            source_in_sec=0.0,
            source_out_sec=round(min(clip_dur, end_sec - start_sec), 4),
            label=entry.get("label") or file_path.stem,
        )
        v2_clips.append(clip)
        placed.append(
            {
                "clip_id": clip.id,
                "media_id": asset.id,
                "file": file_path.name,
                "start_sec": clip.start_sec,
                "end_sec": clip.end_sec,
            }
        )

    project.tracks.V2 = sorted(v2_clips, key=lambda c: c.start_sec)
    store.save(project)

    return {"ok": True, "placed_count": len(placed), "clips": placed}
