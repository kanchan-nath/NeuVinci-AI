"""Runtime configuration and macOS Apple Silicon defaults for NeuVinci AI."""

from __future__ import annotations

import os
import shutil
from pathlib import Path

DEFAULT_HOST = "127.0.0.1"
DEFAULT_PORT = 8430
DEFAULT_PROJECTS_ROOT = Path.home() / "Movies" / "NeuVinci-Projects"
DEFAULT_CACHE_TTL_HOURS = 48
CACHE_TTL_HOURS = DEFAULT_CACHE_TTL_HOURS

ASPECT_PRESETS: dict[str, tuple[int, int]] = {
    "9:16": (1080, 1920),
    "16:9": (2560, 1440),  # 2K long-form default per blueprint
    "16:9-1080p": (1920, 1080),
    "1:1": (1080, 1080),
}

TRACK_NAMES: tuple[str, ...] = ("V1", "V2", "V3", "V4", "A1", "A2", "A3", "A4")


def _find_binary(name: str, env_var: str) -> str:
    explicit = os.environ.get(env_var)
    if explicit and Path(explicit).exists():
        return explicit
    for candidate in (
        f"/opt/homebrew/bin/{name}",
        f"/usr/local/bin/{name}",
    ):
        if Path(candidate).exists():
            return candidate
    found = shutil.which(name)
    if found:
        return found
    return name


def get_ffmpeg_bin() -> str:
    return _find_binary("ffmpeg", "NEUVINCI_FFMPEG_BIN")


def get_ffprobe_bin() -> str:
    return _find_binary("ffprobe", "NEUVINCI_FFPROBE_BIN")


def get_thread_cap(profile: str = "cool") -> int:
    """Return FFmpeg thread cap keeping MacBook M2 cool by default."""
    if profile == "max":
        return 0  # FFmpeg auto (all cores)
    return 4  # Cool mode: hardware VideoToolbox + capped CPU threads
