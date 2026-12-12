"""Phase 2B Fusion Motion Engine integration for NeuVinci AI.

Bridges `packages/motion-engine` (`render_scene(spec) -> transparent_clip`) into
`project.json` track `V4` (Animations & Markings) with 100% Human-AI Control Parity.
"""

from __future__ import annotations

import importlib.util
from pathlib import Path
from typing import Any, Optional

from neuvinci.core.config import get_ffmpeg_bin
from neuvinci.core.project_store import ProjectStore
from neuvinci.core.schema import TimelineClip
from neuvinci.media.ffmpeg_engine import parse_timestamp

REPO_ROOT = Path(__file__).resolve().parents[3]
MOTION_RENDERER_PATH = REPO_ROOT / "packages" / "motion-engine" / "renderer.py"


def _load_motion_module():
    spec = importlib.util.spec_from_file_location("neuvinci_motion_renderer", str(MOTION_RENDERER_PATH))
    if spec is None or spec.loader is None:
        raise RuntimeError(f"Cannot load motion renderer at {MOTION_RENDERER_PATH}")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def list_motion_templates() -> dict[str, Any]:
    mod = _load_motion_module()
    templates = mod.load_templates()
    return {"ok": True, "count": len(templates), "templates": templates}


def add_fusion_overlay(
    project_dir: str | Path,
    *,
    template_id: str,
    at_sec: str | float = 0.0,
    duration_sec: Optional[float] = None,
    engine: str = "playwright",
    params: Optional[dict[str, Any]] = None,
    render_clip: bool = False,
) -> dict[str, Any]:
    """Place a reusable motion template clip onto track V4, optionally rendering transparent alpha clip."""
    mod = _load_motion_module()
    tpl = mod.get_template(template_id)

    store = ProjectStore(project_dir)
    project = store.load()
    start = parse_timestamp(at_sec)
    dur = float(duration_sec if duration_sec is not None else tpl["default_duration_sec"])
    merged_params = {**tpl.get("default_params", {}), **(params or {})}

    rendered_info: Optional[dict[str, Any]] = None
    media_id: Optional[str] = None
    if render_clip:
        out_dir = store.cache_dir / "fusion"
        out_dir.mkdir(parents=True, exist_ok=True)
        out_mov = out_dir / f"{template_id}_{int(start * 1000)}ms.mov"
        w, h = project.settings.resolution
        # Keep Cool Mode render fast for preview clips (cap to 720p max dimension if large)
        scale_w = min(w, 720)
        scale_h = int(h * (scale_w / w))
        scale_h -= scale_h % 2
        rendered_info = mod.render_scene(
            {
                "template_id": template_id,
                "engine": engine,
                "duration_sec": dur,
                "width": scale_w,
                "height": scale_h,
                "fps": min(project.settings.fps, 30),
                "params": merged_params,
            },
            out_mov,
            ffmpeg_bin=get_ffmpeg_bin(),
        )
        asset = store.link_media(
            project,
            out_mov,
            media_type="animation",
            metadata={"duration_sec": dur, "width": scale_w, "height": scale_h, "fps": 30, "has_audio": False},
        )
        media_id = asset.id

    clip_id = f"v4_fx_{len(project.tracks.V4) + 1:03d}"
    clip = TimelineClip(
        id=clip_id,
        media_id=media_id,
        kind="animation",
        start_sec=round(start, 3),
        end_sec=round(start + dur, 3),
        source_in_sec=0.0,
        source_out_sec=round(dur, 3),
        label=f"{tpl['name']}: {merged_params.get('text', '')}".strip(": "),
        meta={
            "template_id": template_id,
            "engine": engine,
            "params": merged_params,
            "rendered_clip": rendered_info["transparent_clip"] if rendered_info else None,
        },
    )
    project.tracks.V4.append(clip)
    project.tracks.V4.sort(key=lambda c: c.start_sec)
    store.save(project)

    return {
        "ok": True,
        "clip": clip.model_dump(mode="json"),
        "v4_count": len(project.tracks.V4),
        "rendered": rendered_info,
    }
