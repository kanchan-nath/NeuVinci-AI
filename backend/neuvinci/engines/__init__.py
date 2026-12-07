"""Migrated and upgraded SilenceCut automation + Fairlight audio engines."""

from .audio_dsp import analyze_audio, clean_voice, master_audio
from .broll_director import parse_broll_manifest, place_broll
from .layout_transitions import add_transition, apply_layout
from .pipeline_runner import run_pipeline
from .sfx_bgm import add_sfx, auto_sfx, configure_bgm
from .transcribe_captions import run_captions, run_transcribe
from .vad_roughcut import insert_pause, parse_time_ranges, run_rough_cut

__all__ = [
    "add_sfx",
    "add_transition",
    "analyze_audio",
    "apply_layout",
    "auto_sfx",
    "clean_voice",
    "configure_bgm",
    "insert_pause",
    "master_audio",
    "parse_broll_manifest",
    "parse_time_ranges",
    "place_broll",
    "run_captions",
    "run_pipeline",
    "run_rough_cut",
    "run_transcribe",
]
