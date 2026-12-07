"""3-mode filming layout (Facecam / Screen+PiP / Vertical Mouse-Follow) and V1 transitions."""

from __future__ import annotations

from pathlib import Path
from typing import Any

from neuvinci.core.project_store import ProjectStore
from neuvinci.core.schema import Marker, TransitionSpec
from neuvinci.media.ffmpeg_engine import parse_timestamp


VALID_LAYOUTS = ("facecam", "screen-pip", "vertical-follow")
VALID_TRANSITIONS = ("whip-pan", "crossfade", "zoom", "cut")


def apply_layout(
    project_dir: str | Path,
    mode: str = "facecam",
    cursor_path: str | Path | None = None,
) -> dict[str, Any]:
    """Apply 3-mode filming layout transform presets to V1 clips and link optional cursor.json."""
    if mode not in VALID_LAYOUTS:
        raise ValueError(f"Unsupported layout mode '{mode}'. Choose from {VALID_LAYOUTS}.")

    store = ProjectStore(project_dir)
    project = store.load()

    resolved_cursor: str | None = None
    if cursor_path:
        cpath = Path(cursor_path).expanduser().resolve()
        if not cpath.exists():
            raise FileNotFoundError(f"Cursor log not found: {cpath}")
        resolved_cursor = str(cpath)
        for asset in project.media_pool:
            if asset.type == "video":
                asset.cursor_log = resolved_cursor
                break

    updated = 0
    for clip in project.tracks.V1:
        if clip.kind != "video":
            continue
        clip.transform.layout_mode = mode  # type: ignore[assignment]
        if mode == "screen-pip":
            clip.meta["pip_facecam"] = {"shape": "circle", "anchor": "bottom_right", "diameter_pct": 22}
        elif mode == "vertical-follow":
            clip.meta["cursor_follow"] = {"smoothing": 0.18, "zoom": 1.45, "cursor_log": resolved_cursor}
        updated += 1

    store.save(project)
    return {
        "ok": True,
        "mode": mode,
        "clips_updated": updated,
        "cursor_log": resolved_cursor,
    }


def add_transition(
    project_dir: str | Path,
    at_sec: str | float,
    transition_type: str = "crossfade",
    duration_sec: float = 0.25,
) -> dict[str, Any]:
    """Attach a Resolve-style transition at the V1 clip boundary nearest `at_sec`."""
    if transition_type not in VALID_TRANSITIONS:
        raise ValueError(f"Unsupported transition '{transition_type}'. Choose from {VALID_TRANSITIONS}.")

    store = ProjectStore(project_dir)
    project = store.load()
    t_at = parse_timestamp(at_sec)
    dur = max(0.05, min(2.0, float(duration_sec)))

    spec = TransitionSpec(type=transition_type, duration_sec=dur)  # type: ignore[arg-type]
    nearest_clip = None
    best_dist = float("inf")

    for clip in project.tracks.V1:
        dist = abs(clip.start_sec - t_at)
        if dist < best_dist:
            best_dist = dist
            nearest_clip = clip

    clip_id: str | None = None
    if nearest_clip is not None and best_dist <= 1.5:
        nearest_clip.transition_in = spec
        clip_id = nearest_clip.id
    else:
        project.markers.append(
            Marker(at_sec=round(t_at, 4), label=f"Transition: {transition_type}", color="cyan")
        )

    store.save(project)
    return {
        "ok": True,
        "at_sec": round(t_at, 3),
        "type": transition_type,
        "duration_sec": dur,
        "clip_id": clip_id,
    }
