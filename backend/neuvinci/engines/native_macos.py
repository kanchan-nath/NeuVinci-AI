"""Phase 2C Native macOS Swift Helpers & Cursor Telemetry Bridge for NeuVinci AI."""

from __future__ import annotations

import json
import shutil
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[3]
SWIFT_RECORDER_DIR = REPO_ROOT / "native" / "swift-recorder"
SWIFT_CUTOUT_DIR = REPO_ROOT / "native" / "swift-vision-cutout"
ELECTRON_ADAPTER_DIR = REPO_ROOT / "apps" / "desktop-electron"


def native_helpers_status() -> dict[str, Any]:
    """Report availability of Swift ScreenCaptureKit recorder, Apple Vision cutout, and desktop shells."""
    recorder_bin = SWIFT_RECORDER_DIR / ".build" / "release" / "neuvinci-recorder"
    cutout_bin = SWIFT_CUTOUT_DIR / ".build" / "release" / "neuvinci-vision-cutout"
    return {
        "ok": True,
        "swift_toolchain": shutil.which("swift") is not None,
        "swift_recorder": {
            "source_ready": (SWIFT_RECORDER_DIR / "Sources" / "main.swift").exists(),
            "compiled": recorder_bin.exists(),
            "package_dir": str(SWIFT_RECORDER_DIR),
        },
        "swift_vision_cutout": {
            "source_ready": (SWIFT_CUTOUT_DIR / "Sources" / "main.swift").exists(),
            "compiled": cutout_bin.exists(),
            "package_dir": str(SWIFT_CUTOUT_DIR),
        },
        "desktop_shells": {
            "tauri_v2": (REPO_ROOT / "apps" / "desktop-tauri" / "tauri.conf.json").exists(),
            "electron_adapter": (ELECTRON_ADAPTER_DIR / "main.js").exists(),
        },
    }


def validate_cursor_log(cursor_path: str | Path) -> dict[str, Any]:
    """Validate a 60fps cursor.json log produced by neuvinci-recorder for vertical-follow Shorts."""
    p = Path(cursor_path).expanduser().resolve()
    if not p.exists():
        raise FileNotFoundError(f"cursor.json not found: {p}")
    data = json.loads(p.read_text(encoding="utf-8"))
    samples = data.get("samples")
    if not isinstance(samples, list) or len(samples) == 0:
        raise ValueError("cursor.json must contain a non-empty 'samples' array.")
    clicks = sum(1 for s in samples if s.get("click"))
    duration = round(float(samples[-1].get("t", 0.0)) - float(samples[0].get("t", 0.0)), 3)
    return {
        "ok": True,
        "cursor_path": str(p),
        "fps": int(data.get("fps", 60)),
        "sample_count": len(samples),
        "click_events": clicks,
        "duration_sec": max(0.0, duration),
    }
