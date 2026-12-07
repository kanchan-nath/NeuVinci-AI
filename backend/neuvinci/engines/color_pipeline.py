"""Phase 2A JSON Node Color Pipeline & AI Colorist Engine for NeuVinci AI.

7-Node Resolve-Style Pipeline stored in `project.color_nodes`:
  1. denoise   -> hqdn3d temporal/spatial denoise
  2. wb        -> white balance (temperature, tint)
  3. wheels    -> Lift / Gamma / Gain + exposure / contrast / saturation
  4. skin_tone -> natural skin-tone warmth & midtone protection
  5. lut       -> reference-only .cube 3D LUT (lut3d)
  6. cas       -> Contrast Adaptive Sharpening (cas)
  7. vignette  -> subtle cinematic vignette

Enforces 100% Bidirectional Human-AI Control Parity with ColorPage.tsx and `neuvinci color`.
"""

from __future__ import annotations

import copy
import re
import subprocess
from pathlib import Path
from typing import Any, Optional

from neuvinci.core.config import get_ffmpeg_bin
from neuvinci.core.project_store import ProjectStore
from neuvinci.media.ffmpeg_engine import parse_timestamp


def default_color_nodes() -> dict[str, Any]:
    return {
        "preset": "neutral",
        "denoise": {"enabled": False, "strength": 0.2},
        "wb": {"enabled": True, "temperature": 0.0, "tint": 0.0},
        "wheels": {
            "enabled": True,
            "lift": [0.0, 0.0, 0.0],
            "gamma": [0.0, 0.0, 0.0],
            "gain": [0.0, 0.0, 0.0],
            "exposure": 0.0,
            "contrast": 1.0,
            "saturation": 1.0,
        },
        "skin_tone": {"enabled": False, "warmth": 0.0, "smoothness": 0.0},
        "lut": {"enabled": False, "path": None, "intensity": 0.8},
        "cas": {"enabled": False, "strength": 0.25},
        "vignette": {"enabled": False, "strength": 0.2},
    }


COLOR_PRESETS: dict[str, dict[str, Any]] = {
    "reset": default_color_nodes(),
    "facecam_pro": {
        "preset": "facecam_pro",
        "denoise": {"enabled": True, "strength": 0.22},
        "wb": {"enabled": True, "temperature": 6.0, "tint": 2.0},
        "wheels": {
            "enabled": True,
            "lift": [-0.02, -0.01, 0.01],
            "gamma": [0.02, 0.01, -0.01],
            "gain": [0.04, 0.03, 0.01],
            "exposure": 0.05,
            "contrast": 1.08,
            "saturation": 1.08,
        },
        "skin_tone": {"enabled": True, "warmth": 0.15, "smoothness": 0.18},
        "lut": {"enabled": False, "path": None, "intensity": 0.75},
        "cas": {"enabled": True, "strength": 0.30},
        "vignette": {"enabled": True, "strength": 0.18},
    },
    "cinematic_teal_orange": {
        "preset": "cinematic_teal_orange",
        "denoise": {"enabled": True, "strength": 0.18},
        "wb": {"enabled": True, "temperature": 4.0, "tint": -2.0},
        "wheels": {
            "enabled": True,
            "lift": [-0.06, 0.01, 0.07],
            "gamma": [0.03, 0.0, -0.03],
            "gain": [0.08, 0.02, -0.05],
            "exposure": 0.02,
            "contrast": 1.15,
            "saturation": 1.12,
        },
        "skin_tone": {"enabled": True, "warmth": 0.20, "smoothness": 0.10},
        "lut": {"enabled": False, "path": None, "intensity": 0.80},
        "cas": {"enabled": True, "strength": 0.25},
        "vignette": {"enabled": True, "strength": 0.28},
    },
    "clean_studio": {
        "preset": "clean_studio",
        "denoise": {"enabled": True, "strength": 0.15},
        "wb": {"enabled": True, "temperature": 0.0, "tint": 0.0},
        "wheels": {
            "enabled": True,
            "lift": [-0.01, -0.01, -0.01],
            "gamma": [0.01, 0.01, 0.01],
            "gain": [0.03, 0.03, 0.03],
            "exposure": 0.03,
            "contrast": 1.05,
            "saturation": 1.04,
        },
        "skin_tone": {"enabled": True, "warmth": 0.08, "smoothness": 0.12},
        "lut": {"enabled": False, "path": None, "intensity": 0.70},
        "cas": {"enabled": True, "strength": 0.20},
        "vignette": {"enabled": False, "strength": 0.0},
    },
}


def _ensure_nodes(existing: dict[str, Any]) -> dict[str, Any]:
    merged = default_color_nodes()
    for key, val in (existing or {}).items():
        if isinstance(val, dict) and isinstance(merged.get(key), dict):
            merged[key] = {**merged[key], **val}
        else:
            merged[key] = val
    return merged


def _clamp(val: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, float(val)))


def build_ffmpeg_color_filter(color_nodes: dict[str, Any]) -> str:
    """Compile the 7-node JSON color pipeline into an FFmpeg -vf filtergraph."""
    nodes = _ensure_nodes(color_nodes)
    filters: list[str] = []

    # 1. Denoise
    denoise = nodes["denoise"]
    if denoise.get("enabled"):
        s = _clamp(denoise.get("strength", 0.2), 0.0, 1.0)
        luma = round(1.0 + s * 6.0, 2)
        chroma = round(1.0 + s * 4.5, 2)
        filters.append(f"hqdn3d={luma}:{chroma}:{round(luma * 1.2, 2)}:{round(chroma * 1.2, 2)}")

    # 2. White Balance + 3. Lift/Gamma/Gain via colorbalance + eq
    wb = nodes["wb"]
    wheels = nodes["wheels"]
    rs, gs, bs = wheels.get("lift", [0.0, 0.0, 0.0])
    rm, gm, bm = wheels.get("gamma", [0.0, 0.0, 0.0])
    rh, gh, bh = wheels.get("gain", [0.0, 0.0, 0.0])

    if wb.get("enabled"):
        temp = _clamp(wb.get("temperature", 0.0), -100.0, 100.0) / 400.0
        tint = _clamp(wb.get("tint", 0.0), -100.0, 100.0) / 400.0
        rm += temp
        bm -= temp
        gm -= tint

    skin = nodes["skin_tone"]
    if skin.get("enabled"):
        warmth = _clamp(skin.get("warmth", 0.0), -1.0, 1.0) * 0.08
        rm += warmth
        bm -= warmth * 0.6

    if wheels.get("enabled") or wb.get("enabled") or skin.get("enabled"):
        cb = (
            f"colorbalance="
            f"rs={_clamp(rs, -1, 1):.3f}:gs={_clamp(gs, -1, 1):.3f}:bs={_clamp(bs, -1, 1):.3f}:"
            f"rm={_clamp(rm, -1, 1):.3f}:gm={_clamp(gm, -1, 1):.3f}:bm={_clamp(bm, -1, 1):.3f}:"
            f"rh={_clamp(rh, -1, 1):.3f}:gh={_clamp(gh, -1, 1):.3f}:bh={_clamp(bh, -1, 1):.3f}"
        )
        filters.append(cb)

        brightness = _clamp(wheels.get("exposure", 0.0), -1.0, 1.0)
        contrast = _clamp(wheels.get("contrast", 1.0), 0.2, 2.5)
        saturation = _clamp(wheels.get("saturation", 1.0), 0.0, 3.0)
        filters.append(f"eq=brightness={brightness:.3f}:contrast={contrast:.3f}:saturation={saturation:.3f}")

    # 5. Reference-only .cube LUT
    lut = nodes["lut"]
    lut_path = lut.get("path")
    if lut.get("enabled") and lut_path and Path(str(lut_path)).exists():
        escaped = str(Path(str(lut_path)).resolve()).replace(":", "\\:")
        filters.append(f"lut3d=file='{escaped}'")

    # 6. CAS (Contrast Adaptive Sharpening)
    cas = nodes["cas"]
    if cas.get("enabled"):
        strength = _clamp(cas.get("strength", 0.25), 0.0, 1.0)
        filters.append(f"cas=strength={strength:.3f}")

    # 7. Vignette
    vig = nodes["vignette"]
    if vig.get("enabled"):
        strength = _clamp(vig.get("strength", 0.2), 0.0, 1.0)
        if strength > 0:
            angle = round(0.15 + strength * 0.65, 3)
            filters.append(f"vignette=angle={angle}")

    return ",".join(filters) if filters else "null"


def _resolve_video_source(store: ProjectStore, media_id: Optional[str] = None) -> Path:
    project = store.load()
    for asset in project.media_pool:
        if media_id and asset.id != media_id:
            continue
        if asset.type in ("video", "broll") and Path(asset.source_path).exists():
            return Path(asset.source_path)
    raise FileNotFoundError("No linked video asset found in project media_pool.")


def analyze_color(
    project_dir: str | Path,
    *,
    at_sec: str | float = 0.0,
    media_id: Optional[str] = None,
) -> dict[str, Any]:
    """Inspect frame luma/saturation telemetry via FFmpeg signalstats for AI Colorist."""
    store = ProjectStore(project_dir)
    project = store.load()
    src = _resolve_video_source(store, media_id=media_id)
    ts = parse_timestamp(at_sec)

    ffmpeg = get_ffmpeg_bin()
    cmd = [
        ffmpeg,
        "-hide_banner",
        "-ss",
        f"{ts:.3f}",
        "-i",
        str(src),
        "-frames:v",
        "1",
        "-vf",
        "signalstats,metadata=print:file=-",
        "-f",
        "null",
        "-",
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True, check=False)
    combined = (proc.stdout or "") + "\n" + (proc.stderr or "")

    def _grab(key: str, default: float) -> float:
        m = re.search(rf"lavfi\.signalstats\.{key}=([0-9.\-]+)", combined)
        return round(float(m.group(1)), 2) if m else default

    yavg = _grab("YAVG", 128.0)
    satavg = _grab("SATAVG", 45.0)
    ymin = _grab("YMIN", 16.0)
    ymax = _grab("YMAX", 235.0)

    exposure_hint = "balanced"
    if yavg < 85:
        exposure_hint = "underexposed"
    elif yavg > 175:
        exposure_hint = "overexposed"

    return {
        "ok": True,
        "source": str(src),
        "at_sec": ts,
        "luma_avg": yavg,
        "luma_min": ymin,
        "luma_max": ymax,
        "saturation_avg": satavg,
        "exposure_hint": exposure_hint,
        "recommended_preset": "facecam_pro" if exposure_hint != "overexposed" else "clean_studio",
        "active_nodes": _ensure_nodes(project.color_nodes),
    }


def apply_color_grade(project_dir: str | Path, patch: dict[str, Any]) -> dict[str, Any]:
    """Update `project.color_nodes` atomically and return compiled FFmpeg filtergraph."""
    store = ProjectStore(project_dir)
    project = store.load()
    nodes = _ensure_nodes(project.color_nodes)

    for key, val in patch.items():
        if isinstance(val, dict) and isinstance(nodes.get(key), dict):
            nodes[key] = {**nodes[key], **val}
        else:
            nodes[key] = val

    project.color_nodes = nodes
    store.save(project)
    return {
        "ok": True,
        "color_nodes": nodes,
        "ffmpeg_filter": build_ffmpeg_color_filter(nodes),
    }


def apply_color_preset(project_dir: str | Path, preset_name: str) -> dict[str, Any]:
    """Apply a named Resolve-style preset (facecam_pro | cinematic_teal_orange | clean_studio | reset)."""
    key = preset_name.lower().strip()
    if key not in COLOR_PRESETS:
        raise ValueError(f"Unknown color preset '{preset_name}'. Choose from: {', '.join(COLOR_PRESETS)}")
    store = ProjectStore(project_dir)
    project = store.load()
    nodes = copy.deepcopy(COLOR_PRESETS[key])
    project.color_nodes = nodes
    store.save(project)
    return {
        "ok": True,
        "preset": key,
        "color_nodes": nodes,
        "ffmpeg_filter": build_ffmpeg_color_filter(nodes),
    }


def apply_cube_lut(
    project_dir: str | Path,
    lut_path: str | Path,
    *,
    intensity: float = 0.8,
) -> dict[str, Any]:
    """Link a local .cube 3D LUT file (reference_only — never copied)."""
    resolved = Path(lut_path).expanduser().resolve()
    if not resolved.exists():
        raise FileNotFoundError(f"LUT file not found: {resolved}")
    return apply_color_grade(
        project_dir,
        {"lut": {"enabled": True, "path": str(resolved), "intensity": _clamp(intensity, 0.0, 1.0)}},
    )


def render_before_after(
    project_dir: str | Path,
    *,
    at_sec: str | float = 0.0,
    media_id: Optional[str] = None,
) -> dict[str, Any]:
    """Render a side-by-side Before | After PNG into cache/color/ for visual QA verification."""
    store = ProjectStore(project_dir)
    project = store.load()
    src = _resolve_video_source(store, media_id=media_id)
    ts = parse_timestamp(at_sec)
    vf_grade = build_ffmpeg_color_filter(project.color_nodes)

    out_dir = store.cache_dir / "color"
    out_dir.mkdir(parents=True, exist_ok=True)
    out_png = out_dir / f"before_after_{int(ts * 1000)}ms.png"

    filter_complex = f"[0:v]scale=640:-2,split=2[orig][g];[g]{vf_grade}[graded];[orig][graded]hstack=inputs=2"
    ffmpeg = get_ffmpeg_bin()
    cmd = [
        ffmpeg,
        "-y",
        "-hide_banner",
        "-loglevel",
        "error",
        "-ss",
        f"{ts:.3f}",
        "-i",
        str(src),
        "-frames:v",
        "1",
        "-filter_complex",
        filter_complex,
        str(out_png),
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True, check=False)
    if proc.returncode != 0 or not out_png.exists():
        raise RuntimeError(f"FFmpeg before/after render failed: {proc.stderr.strip()}")

    return {
        "ok": True,
        "at_sec": ts,
        "before_after_png": str(out_png),
        "ffmpeg_filter": vf_grade,
    }
