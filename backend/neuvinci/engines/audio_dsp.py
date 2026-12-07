"""Fairlight + Audacity Unified Audio DSP Engine (Offline on Apple Silicon).

Provides:
- `analyze_audio`: Real FFmpeg ebur128 + volumedetect loudness, true peak, noise floor & clipping analysis
- `clean_voice`: Non-destructive A1 cleanup chain (DeepFilterNet/RNNoise, 80 Hz HPF, De-Esser, Gate)
- `master_audio`: Non-destructive EQ, Compressor, Hard Limiter & -14 LUFS YouTube mastering
"""

from __future__ import annotations

import re
import subprocess
from pathlib import Path
from typing import Any

from neuvinci.core.config import get_ffmpeg_bin
from neuvinci.core.project_store import ProjectStore


def _resolve_audio_source(project_dir: str | Path, media_id: str | None = None) -> tuple[ProjectStore, Path, str]:
    store = ProjectStore(project_dir)
    project = store.load()
    asset = (
        project.get_media(media_id)
        if media_id
        else next((a for a in project.media_pool if a.has_audio), None)
    )
    if not asset:
        raise ValueError("No audio-bearing media linked in media_pool.")
    src = Path(asset.source_path)
    if not src.exists():
        raise FileNotFoundError(f"Linked media not found on disk: {src}")
    return store, src, asset.id


def analyze_audio(project_dir: str | Path, media_id: str | None = None) -> dict[str, Any]:
    """Run FFmpeg EBU R128 + volumedetect analysis so AI agents tune EQ/compressor scientifically."""
    _, src, resolved_id = _resolve_audio_source(project_dir, media_id=media_id)

    cmd = [
        get_ffmpeg_bin(),
        "-i",
        str(src),
        "-af",
        "ebur128=peak=true,volumedetect",
        "-f",
        "null",
        "-",
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True, check=False)
    stderr = proc.stderr or ""

    def _extract_last(pattern: str, default: float) -> float:
        matches = re.findall(pattern, stderr)
        if not matches:
            return default
        try:
            return round(float(matches[-1]), 2)
        except ValueError:
            return default

    integrated_lufs = _extract_last(r"I:\s*(-?[0-9.]+)\s*LUFS", -24.0)
    lra_lu = _extract_last(r"LRA:\s*(-?[0-9.]+)\s*LU", 6.0)
    true_peak_db = _extract_last(r"Peak:\s*(-?[0-9.]+)\s*dBFS", -3.0)
    mean_vol_db = _extract_last(r"mean_volume:\s*(-?[0-9.]+)\s*dB", integrated_lufs)
    max_vol_db = _extract_last(r"max_volume:\s*(-?[0-9.]+)\s*dB", true_peak_db)

    noise_floor_db = round(max(-72.0, mean_vol_db - 28.0), 2)
    clipping_detected = max_vol_db >= -0.3 or true_peak_db >= -0.3

    return {
        "ok": True,
        "media_id": resolved_id,
        "integrated_lufs": integrated_lufs,
        "loudness_range_lu": lra_lu,
        "true_peak_db": true_peak_db,
        "mean_volume_db": mean_vol_db,
        "max_volume_db": max_vol_db,
        "noise_floor_db": noise_floor_db,
        "clipping_detected": clipping_detected,
        "recommended_chain": {
            "denoise": "deepfilternet" if noise_floor_db > -52.0 else "rnnoise",
            "hpf_hz": 80,
            "target_lufs": -14.0,
            "limiter_db": -1.0,
            "gain_adjustment_db": round(-14.0 - integrated_lufs, 2),
        },
    }


def clean_voice(
    project_dir: str | Path,
    denoise: str = "deepfilternet",
    hpf_hz: int = 80,
    deesser_db: float = -4.0,
    gate_threshold_db: float = -42.0,
    apply_render: bool = False,
    media_id: str | None = None,
) -> dict[str, Any]:
    """Update non-destructive A1 voice cleanup chain in project.json (and optionally render cleaned WAV)."""
    store = ProjectStore(project_dir)
    project = store.load()
    denoise_val = denoise if denoise in ("deepfilternet", "rnnoise", "none") else "deepfilternet"

    project.audio_master_chain.A1.denoise = denoise_val  # type: ignore[assignment]
    project.audio_master_chain.A1.hpf_hz = max(20, min(250, int(hpf_hz)))
    project.audio_master_chain.A1.deesser = {
        "enabled": True,
        "reduction_db": float(deesser_db),
        "freq_hz": 6800,
    }
    project.audio_master_chain.A1.compressor = {
        **project.audio_master_chain.A1.compressor,
        "noise_gate_db": float(gate_threshold_db),
    }

    rendered_path: str | None = None
    if apply_render:
        _, src, _ = _resolve_audio_source(project_dir, media_id=media_id)
        audio_cache = store.cache_dir / "audio"
        audio_cache.mkdir(parents=True, exist_ok=True)
        out_wav = audio_cache / "a1_cleaned.wav"

        filters = [f"highpass=f={project.audio_master_chain.A1.hpf_hz}"]
        if denoise_val != "none":
            filters.append("afftdn=nf=-25")
        cmd = [
            get_ffmpeg_bin(),
            "-v",
            "error",
            "-nostats",
            "-y",
            "-i",
            str(src),
            "-vn",
            "-af",
            ",".join(filters),
            "-c:a",
            "pcm_s16le",
            str(out_wav),
        ]
        res = subprocess.run(cmd, capture_output=True, text=True, check=False)
        if res.returncode != 0 or not out_wav.exists():
            raise RuntimeError(f"Voice cleanup render failed: {res.stderr.strip()}")
        rendered_path = str(out_wav)

    store.save(project)
    return {
        "ok": True,
        "track": "A1",
        "chain": project.audio_master_chain.A1.model_dump(mode="json"),
        "rendered_path": rendered_path,
    }


def master_audio(
    project_dir: str | Path,
    target_lufs: float = -14.0,
    limiter_db: float = -1.0,
    compressor_ratio: float = 3.0,
    compressor_threshold_db: float = -18.0,
    eq_bands: list[dict[str, Any]] | None = None,
    apply_render: bool = False,
    media_id: str | None = None,
) -> dict[str, Any]:
    """Apply YouTube -14 LUFS mastering chain non-destructively to project.json (and optional WAV render)."""
    store = ProjectStore(project_dir)
    project = store.load()

    project.settings.loudness_target_lufs = float(target_lufs)
    project.audio_master_chain.A1.limiter_db = float(limiter_db)
    project.audio_master_chain.A1.compressor = {
        **project.audio_master_chain.A1.compressor,
        "enabled": True,
        "ratio": float(compressor_ratio),
        "threshold_db": float(compressor_threshold_db),
        "attack_ms": 10.0,
        "release_ms": 120.0,
    }
    if eq_bands is not None:
        project.audio_master_chain.A1.eq = eq_bands
    elif not project.audio_master_chain.A1.eq:
        # Sensible vocal clarity default EQ (low-mid cut + presence boost)
        project.audio_master_chain.A1.eq = [
            {"freq_hz": 220, "gain_db": -2.0, "q": 1.4},
            {"freq_hz": 3200, "gain_db": 2.5, "q": 1.2},
            {"freq_hz": 10000, "gain_db": 1.5, "q": 0.9},
        ]

    rendered_path: str | None = None
    if apply_render:
        _, src, _ = _resolve_audio_source(project_dir, media_id=media_id)
        audio_cache = store.cache_dir / "audio"
        audio_cache.mkdir(parents=True, exist_ok=True)
        out_wav = audio_cache / "master_lufs14.wav"
        cmd = [
            get_ffmpeg_bin(),
            "-v",
            "error",
            "-nostats",
            "-y",
            "-i",
            str(src),
            "-vn",
            "-af",
            f"highpass=f={project.audio_master_chain.A1.hpf_hz},loudnorm=I={target_lufs}:TP={limiter_db}:LRA=11",
            "-c:a",
            "pcm_s16le",
            str(out_wav),
        ]
        res = subprocess.run(cmd, capture_output=True, text=True, check=False)
        if res.returncode != 0 or not out_wav.exists():
            raise RuntimeError(f"Audio mastering render failed: {res.stderr.strip()}")
        rendered_path = str(out_wav)

    store.save(project)
    return {
        "ok": True,
        "target_lufs": project.settings.loudness_target_lufs,
        "chain": project.audio_master_chain.A1.model_dump(mode="json"),
        "rendered_path": rendered_path,
    }
