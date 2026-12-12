"""Typer `neuvinci` CLI — compact --json output with 100% parity to FastAPI sidecar."""

from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path
from typing import Any, Optional

import typer
import uvicorn

from neuvinci.core.cache_janitor import (
    clean_project_cache,
    inspect_cache,
    set_cache_pinned,
    sweep_projects_root,
)
from neuvinci.core.config import CACHE_TTL_HOURS, DEFAULT_HOST, DEFAULT_PORT
from neuvinci.core.project_store import ProjectStore
from neuvinci.engines.audio_dsp import analyze_audio, clean_voice, master_audio
from neuvinci.engines.broll_director import place_broll
from neuvinci.engines.color_pipeline import (
    analyze_color,
    apply_color_grade,
    apply_color_preset,
    apply_cube_lut,
    render_before_after,
)
from neuvinci.engines.layout_transitions import add_transition, apply_layout
from neuvinci.engines.motion_engine import add_fusion_overlay, list_motion_templates
from neuvinci.engines.native_macos import native_helpers_status, validate_cursor_log
from neuvinci.engines.pipeline_runner import run_pipeline
from neuvinci.engines.sfx_bgm import add_sfx, auto_sfx, configure_bgm
from neuvinci.engines.transcribe_captions import run_captions, run_transcribe
from neuvinci.engines.vad_roughcut import insert_pause, run_rough_cut
from neuvinci.media.ffmpeg_engine import (
    export_timeline,
    generate_contact_sheet,
    generate_proxy,
    inspect_frame,
    render_preview_cache,
)
from neuvinci.media.probe import probe_media

app = typer.Typer(
    name="neuvinci",
    help="NeuVinci AI — offline-first macOS video editor CLI (compact --json for AI agents).",
    no_args_is_help=True,
)
audio_app = typer.Typer(help="Fairlight + Audacity audio analysis, cleanup, and -14 LUFS mastering.")
app.add_typer(audio_app, name="audio")
color_app = typer.Typer(help="Phase 2A Resolve-style 7-node JSON color pipeline & AI Colorist.")
app.add_typer(color_app, name="color")
fusion_app = typer.Typer(help="Phase 2B Fusion Page & Playwright/Remotion Motion Engine (V4).")
app.add_typer(fusion_app, name="fusion")
native_app = typer.Typer(help="Phase 2C Native macOS Swift Helpers (ScreenCaptureKit & Apple Vision).")
app.add_typer(native_app, name="native")


def _emit(payload: dict[str, Any], as_json: bool) -> None:
    if as_json:
        typer.echo(json.dumps(payload, separators=(",", ":")))
    else:
        typer.echo(json.dumps(payload, indent=2))


def _fail(exc: Exception, as_json: bool) -> None:
    payload = {"ok": False, "error": str(exc)}
    if as_json:
        typer.echo(json.dumps(payload, separators=(",", ":")))
    else:
        typer.echo(f"Error: {exc}", err=True)
    raise typer.Exit(code=1)


@app.command("init")
def cmd_init(
    project_dir: Path = typer.Argument(..., help="Project directory path"),
    ratio: str = typer.Option("9:16", "--ratio", help="Aspect ratio: 9:16 | 16:9 | 1:1"),
    fps: int = typer.Option(60, "--fps", help="Timeline FPS"),
    profile: str = typer.Option("cool", "--profile", help="Performance profile: cool | max"),
    name: Optional[str] = typer.Option(None, "--name", help="Optional project name"),
    as_json: bool = typer.Option(False, "--json", help="Emit compact single-line JSON"),
) -> None:
    try:
        store = ProjectStore(project_dir)
        project = store.init_project(name=name, aspect_ratio=ratio, fps=fps, performance_profile=profile)
        _emit({"ok": True, "project_file": str(store.project_file), "status": store.status_summary(project)}, as_json)
    except Exception as exc:
        _fail(exc, as_json)


@app.command("status")
def cmd_status(
    project_dir: Path = typer.Argument(..., help="Project directory path"),
    as_json: bool = typer.Option(False, "--json", help="Emit compact single-line JSON"),
) -> None:
    try:
        store = ProjectStore(project_dir)
        _emit({"ok": True, **store.status_summary()}, as_json)
    except Exception as exc:
        _fail(exc, as_json)


@app.command("link")
def cmd_link(
    project_dir: Path = typer.Argument(..., help="Project directory path"),
    source_path: Path = typer.Argument(..., help="Source media file on disk (reference_only)"),
    media_type: str = typer.Option("video", "--type", help="video | audio | image | broll | animation"),
    as_json: bool = typer.Option(False, "--json", help="Emit compact single-line JSON"),
) -> None:
    try:
        store = ProjectStore(project_dir)
        project = store.load()
        meta = probe_media(source_path) if media_type in ("video", "audio", "broll") else {}
        asset = store.link_media(project, source_path, media_type=media_type, metadata=meta)
        store.save(project)
        _emit({"ok": True, "asset": asset.model_dump(mode="json")}, as_json)
    except Exception as exc:
        _fail(exc, as_json)


@app.command("proxy")
def cmd_proxy(
    project_dir: Path = typer.Argument(..., help="Project directory path"),
    media_id: Optional[str] = typer.Option(None, "--media-id", help="Specific media ID"),
    profile: str = typer.Option("cool", "--profile", help="cool | max"),
    as_json: bool = typer.Option(False, "--json", help="Emit compact single-line JSON"),
) -> None:
    try:
        _emit(generate_proxy(project_dir, media_id=media_id, profile=profile), as_json)
    except Exception as exc:
        _fail(exc, as_json)


@app.command("inspect")
def cmd_inspect(
    project_dir: Path = typer.Argument(..., help="Project directory path"),
    at: str = typer.Option("00:00.0", "--at", help="Timestamp (MM:SS.d or seconds)"),
    grid: bool = typer.Option(False, "--grid", help="Overlay 10x10 percentage coordinate grid"),
    media_id: Optional[str] = typer.Option(None, "--media-id", help="Optional media ID"),
    as_json: bool = typer.Option(False, "--json", help="Emit compact single-line JSON"),
) -> None:
    try:
        _emit(inspect_frame(project_dir, at_sec=at, grid=grid, media_id=media_id), as_json)
    except Exception as exc:
        _fail(exc, as_json)


@app.command("contact-sheet")
def cmd_contact_sheet(
    project_dir: Path = typer.Argument(..., help="Project directory path"),
    start: str = typer.Option("00:00", "--start", help="Start timestamp"),
    end: str = typer.Option("01:00", "--end", help="End timestamp"),
    interval: float = typer.Option(2.0, "--interval", help="Seconds between frames"),
    cols: int = typer.Option(5, "--cols", help="Columns per row"),
    media_id: Optional[str] = typer.Option(None, "--media-id", help="Optional media ID"),
    as_json: bool = typer.Option(False, "--json", help="Emit compact single-line JSON"),
) -> None:
    try:
        _emit(
            generate_contact_sheet(
                project_dir,
                start_sec=start,
                end_sec=end,
                interval_sec=interval,
                cols=cols,
                media_id=media_id,
            ),
            as_json,
        )
    except Exception as exc:
        _fail(exc, as_json)


@app.command("pipeline")
def cmd_pipeline(
    project_dir: Path = typer.Argument(..., help="Project directory path"),
    raw: Optional[Path] = typer.Option(None, "--raw", help="Raw footage folder or file"),
    broll: Optional[Path] = typer.Option(None, "--broll", help="Google Flow B-roll folder"),
    notes: Optional[Path] = typer.Option(None, "--notes", help="B-roll .md or .json manifest"),
    mode: str = typer.Option("shorts", "--mode", help="shorts | long"),
    profile: str = typer.Option("cool", "--profile", help="cool | max"),
    as_json: bool = typer.Option(False, "--json", help="Emit compact single-line JSON"),
) -> None:
    try:
        _emit(
            run_pipeline(
                project_dir,
                raw_dir=raw,
                broll_dir=broll,
                notes_path=notes,
                mode=mode,
                profile=profile,
            ),
            as_json,
        )
    except Exception as exc:
        _fail(exc, as_json)


@app.command("rough-cut")
def cmd_rough_cut(
    project_dir: Path = typer.Argument(..., help="Project directory path"),
    vad: str = typer.Option("silero", "--vad", help="silero | ffmpeg"),
    preserve_pauses: Optional[str] = typer.Option(None, "--preserve-pauses", help="Comma-separated MM:SS-MM:SS ranges"),
    min_silence: float = typer.Option(0.45, "--min-silence", help="Minimum silence duration in seconds"),
    media_id: Optional[str] = typer.Option(None, "--media-id", help="Optional media ID"),
    as_json: bool = typer.Option(False, "--json", help="Emit compact single-line JSON"),
) -> None:
    try:
        _emit(
            run_rough_cut(
                project_dir,
                vad=vad,
                preserve_pauses=preserve_pauses,
                min_silence_sec=min_silence,
                media_id=media_id,
            ),
            as_json,
        )
    except Exception as exc:
        _fail(exc, as_json)


@app.command("transcribe")
def cmd_transcribe(
    project_dir: Path = typer.Argument(..., help="Project directory path"),
    model: str = typer.Option("base", "--model", help="base | tiny | turbo-q4"),
    cool: bool = typer.Option(True, "--cool/--no-cool", help="Cool Mode default on M2"),
    media_id: Optional[str] = typer.Option(None, "--media-id", help="Optional media ID"),
    srt: Optional[Path] = typer.Option(None, "--srt", help="Optional existing .srt file to import"),
    as_json: bool = typer.Option(False, "--json", help="Emit compact single-line JSON"),
) -> None:
    try:
        _emit(run_transcribe(project_dir, model=model, cool=cool, media_id=media_id, srt_path=srt), as_json)
    except Exception as exc:
        _fail(exc, as_json)


@app.command("captions")
def cmd_captions(
    project_dir: Path = typer.Argument(..., help="Project directory path"),
    style: str = typer.Option("popup", "--style", help="popup | highlight | minimal"),
    words: int = typer.Option(3, "--words", help="Words per caption chunk (2-4 recommended for Shorts)"),
    safe_zone: str = typer.Option("shorts_center", "--safe-zone", help="shorts_center | lower_third | top"),
    as_json: bool = typer.Option(False, "--json", help="Emit compact single-line JSON"),
) -> None:
    try:
        _emit(run_captions(project_dir, style=style, words_per_chunk=words, safe_zone=safe_zone), as_json)
    except Exception as exc:
        _fail(exc, as_json)


@app.command("layout")
def cmd_layout(
    project_dir: Path = typer.Argument(..., help="Project directory path"),
    mode: str = typer.Option("facecam", "--mode", help="facecam | screen-pip | vertical-follow"),
    cursor: Optional[Path] = typer.Option(None, "--cursor", help="Optional cursor.json path"),
    as_json: bool = typer.Option(False, "--json", help="Emit compact single-line JSON"),
) -> None:
    try:
        _emit(apply_layout(project_dir, mode=mode, cursor_path=cursor), as_json)
    except Exception as exc:
        _fail(exc, as_json)


@app.command("broll")
def cmd_broll(
    project_dir: Path = typer.Argument(..., help="Project directory path"),
    folder: Path = typer.Option(..., "--folder", help="Folder of Google Flow B-roll videos"),
    manifest: Optional[Path] = typer.Option(None, "--manifest", help="Optional .json or .md manifest"),
    as_json: bool = typer.Option(False, "--json", help="Emit compact single-line JSON"),
) -> None:
    try:
        _emit(place_broll(project_dir, folder=folder, manifest=manifest), as_json)
    except Exception as exc:
        _fail(exc, as_json)


@app.command("pause")
def cmd_pause(
    project_dir: Path = typer.Argument(..., help="Project directory path"),
    at: str = typer.Option(..., "--at", help="Timeline timestamp (MM:SS.d or seconds)"),
    duration: float = typer.Option(3.0, "--duration", help="Pause duration in seconds"),
    sfx: Optional[str] = typer.Option(None, "--sfx", help="Optional SFX tag (e.g. deep-boom)"),
    as_json: bool = typer.Option(False, "--json", help="Emit compact single-line JSON"),
) -> None:
    try:
        _emit(insert_pause(project_dir, at_sec=at, duration_sec=duration, sfx_tag=sfx), as_json)
    except Exception as exc:
        _fail(exc, as_json)


@app.command("transition")
def cmd_transition(
    project_dir: Path = typer.Argument(..., help="Project directory path"),
    at: str = typer.Option(..., "--at", help="Timeline timestamp (MM:SS.d or seconds)"),
    transition_type: str = typer.Option("crossfade", "--type", help="whip-pan | crossfade | zoom | cut"),
    duration: float = typer.Option(0.25, "--duration", help="Transition duration in seconds"),
    as_json: bool = typer.Option(False, "--json", help="Emit compact single-line JSON"),
) -> None:
    try:
        _emit(add_transition(project_dir, at_sec=at, transition_type=transition_type, duration_sec=duration), as_json)
    except Exception as exc:
        _fail(exc, as_json)


@app.command("preview-cache")
def cmd_preview_cache(
    project_dir: Path = typer.Argument(..., help="Project directory path"),
    profile: str = typer.Option("cool", "--profile", help="cool | max"),
    as_json: bool = typer.Option(False, "--json", help="Emit compact single-line JSON"),
) -> None:
    try:
        _emit(render_preview_cache(project_dir, profile=profile), as_json)
    except Exception as exc:
        _fail(exc, as_json)


@app.command("export")
def cmd_export(
    project_dir: Path = typer.Argument(..., help="Project directory path"),
    res: str = typer.Option("1080p", "--res", help="1080p | 2k"),
    codec: str = typer.Option("videotoolbox", "--codec", help="videotoolbox | hevc_videotoolbox | libx264"),
    profile: str = typer.Option("cool", "--profile", help="cool | max"),
    output: Optional[Path] = typer.Option(None, "--output", help="Optional explicit output MP4 path"),
    as_json: bool = typer.Option(False, "--json", help="Emit compact single-line JSON"),
) -> None:
    try:
        _emit(export_timeline(project_dir, resolution=res, codec=codec, profile=profile, output_path=output), as_json)
    except Exception as exc:
        _fail(exc, as_json)


@app.command("cache-status")
def cmd_cache_status(
    project_dir: Path = typer.Argument(..., help="Project directory path"),
    as_json: bool = typer.Option(False, "--json", help="Emit compact single-line JSON"),
) -> None:
    try:
        _emit(inspect_cache(project_dir), as_json)
    except Exception as exc:
        _fail(exc, as_json)


@app.command("cache-pin")
def cmd_cache_pin(
    project_dir: Path = typer.Argument(..., help="Project directory path"),
    pin: bool = typer.Option(True, "--pin/--unpin", help="Pin or unpin cache from 48h auto-cleanup"),
    as_json: bool = typer.Option(False, "--json", help="Emit compact single-line JSON"),
) -> None:
    try:
        _emit(set_cache_pinned(project_dir, pinned=pin), as_json)
    except Exception as exc:
        _fail(exc, as_json)


@app.command("clean-cache")
def cmd_clean_cache(
    project_dir: Path = typer.Argument(..., help="Project directory path"),
    expired_only: bool = typer.Option(False, "--expired-only", help="Delete only files older than TTL (48h)"),
    force: bool = typer.Option(False, "--force", help="Delete cache even if pinned"),
    ttl_hours: Optional[int] = typer.Option(None, "--ttl-hours", help="Override cache TTL hours"),
    as_json: bool = typer.Option(False, "--json", help="Emit compact single-line JSON"),
) -> None:
    try:
        effective_force = force or (not expired_only and ttl_hours is None)
        _emit(clean_project_cache(project_dir, force=effective_force, ttl_hours=ttl_hours), as_json)
    except Exception as exc:
        _fail(exc, as_json)


@app.command("sweep-cache")
def cmd_sweep_cache(
    projects_root: Path = typer.Argument(..., help="Root directory containing NeuVinci projects"),
    ttl_hours: int = typer.Option(CACHE_TTL_HOURS, "--ttl-hours", help="TTL hours (default 48)"),
    as_json: bool = typer.Option(False, "--json", help="Emit compact single-line JSON"),
) -> None:
    try:
        _emit(sweep_projects_root(projects_root, ttl_hours=ttl_hours), as_json)
    except Exception as exc:
        _fail(exc, as_json)


@app.command("open")
def cmd_open(
    project_dir: Path = typer.Argument(..., help="Project directory path"),
    as_json: bool = typer.Option(False, "--json", help="Emit compact single-line JSON"),
) -> None:
    try:
        store = ProjectStore(project_dir)
        if not store.exists():
            raise FileNotFoundError(f"No project.json found at {store.project_file}")
        if sys.platform == "darwin":
            subprocess.Popen(["open", str(store.root)])
        _emit({"ok": True, "opened": str(store.root)}, as_json)
    except Exception as exc:
        _fail(exc, as_json)


@audio_app.command("analyze")
def cmd_audio_analyze(
    project_dir: Path = typer.Argument(..., help="Project directory path"),
    media_id: Optional[str] = typer.Option(None, "--media-id", help="Optional media ID"),
    as_json: bool = typer.Option(False, "--json", help="Emit compact single-line JSON"),
) -> None:
    try:
        _emit(analyze_audio(project_dir, media_id=media_id), as_json)
    except Exception as exc:
        _fail(exc, as_json)


@audio_app.command("clean")
def cmd_audio_clean(
    project_dir: Path = typer.Argument(..., help="Project directory path"),
    denoise: str = typer.Option("deepfilternet", "--denoise", help="deepfilternet | rnnoise | none"),
    hpf: int = typer.Option(80, "--hpf", help="High-pass filter Hz"),
    deesser_db: float = typer.Option(-4.0, "--deesser-db", help="De-esser reduction dB"),
    render: bool = typer.Option(False, "--render", help="Render cleaned WAV into cache/audio/"),
    media_id: Optional[str] = typer.Option(None, "--media-id", help="Optional media ID"),
    as_json: bool = typer.Option(False, "--json", help="Emit compact single-line JSON"),
) -> None:
    try:
        _emit(
            clean_voice(
                project_dir,
                denoise=denoise,
                hpf_hz=hpf,
                deesser_db=deesser_db,
                apply_render=render,
                media_id=media_id,
            ),
            as_json,
        )
    except Exception as exc:
        _fail(exc, as_json)


@audio_app.command("master")
def cmd_audio_master(
    project_dir: Path = typer.Argument(..., help="Project directory path"),
    lufs: float = typer.Option(-14.0, "--lufs", help="Target loudness LUFS (YouTube default -14)"),
    limiter: float = typer.Option(-1.0, "--limiter", help="Hard limiter ceiling dB"),
    ratio: float = typer.Option(3.0, "--ratio", help="Compressor ratio"),
    render: bool = typer.Option(False, "--render", help="Render mastered WAV into cache/audio/"),
    media_id: Optional[str] = typer.Option(None, "--media-id", help="Optional media ID"),
    as_json: bool = typer.Option(False, "--json", help="Emit compact single-line JSON"),
) -> None:
    try:
        _emit(
            master_audio(
                project_dir,
                target_lufs=lufs,
                limiter_db=limiter,
                compressor_ratio=ratio,
                apply_render=render,
                media_id=media_id,
            ),
            as_json,
        )
    except Exception as exc:
        _fail(exc, as_json)


@app.command("sfx")
def cmd_sfx(
    project_dir: Path = typer.Argument(..., help="Project directory path"),
    auto: bool = typer.Option(True, "--auto/--no-auto", help="Auto-place synced SFX on A2/A3"),
    library: Optional[Path] = typer.Option(None, "--library", help="Optional local sfx_library/ folder"),
    db: float = typer.Option(-6.0, "--db", help="Voice-relative dB level"),
    as_json: bool = typer.Option(False, "--json", help="Emit compact single-line JSON"),
) -> None:
    try:
        if auto:
            _emit(auto_sfx(project_dir, sfx_library_dir=library, default_db=db), as_json)
        else:
            _emit({"ok": True, "placed_count": 0, "sfx_clips": []}, as_json)
    except Exception as exc:
        _fail(exc, as_json)


@app.command("sfx-add")
def cmd_sfx_add(
    project_dir: Path = typer.Argument(..., help="Project directory path"),
    tag: str = typer.Option(..., "--tag", help="SFX tag (e.g. whoosh, pop, click, deep-boom)"),
    at: str = typer.Option(..., "--at", help="Timestamp (MM:SS.d or seconds)"),
    db: float = typer.Option(-6.0, "--db", help="Voice-relative dB level"),
    track: str = typer.Option("A2", "--track", help="A2 | A3"),
    library: Optional[Path] = typer.Option(None, "--library", help="Optional local sfx_library/ folder"),
    as_json: bool = typer.Option(False, "--json", help="Emit compact single-line JSON"),
) -> None:
    try:
        _emit(add_sfx(project_dir, tag=tag, at_sec=at, db=db, track=track, sfx_library_dir=library), as_json)
    except Exception as exc:
        _fail(exc, as_json)


@app.command("bgm")
def cmd_bgm(
    project_dir: Path = typer.Argument(..., help="Project directory path"),
    track: Path = typer.Option(..., "--track", help="Local BGM audio file (reference_only)"),
    ducking: str = typer.Option("auto", "--ducking", help="auto | off"),
    duck_db: float = typer.Option(-14.0, "--duck-db", help="Auto-ducking dB level"),
    as_json: bool = typer.Option(False, "--json", help="Emit compact single-line JSON"),
) -> None:
    try:
        _emit(
            configure_bgm(
                project_dir,
                track_path=track,
                ducking=(ducking.lower() != "off"),
                duck_db=duck_db,
            ),
            as_json,
        )
    except Exception as exc:
        _fail(exc, as_json)


@color_app.command("analyze")
def cmd_color_analyze(
    project_dir: Path = typer.Argument(..., help="Project directory path"),
    at: str = typer.Option("00:00.0", "--at", help="Timestamp (MM:SS.d or seconds)"),
    media_id: Optional[str] = typer.Option(None, "--media-id", help="Optional media ID"),
    as_json: bool = typer.Option(False, "--json", help="Emit compact single-line JSON"),
) -> None:
    try:
        _emit(analyze_color(project_dir, at_sec=at, media_id=media_id), as_json)
    except Exception as exc:
        _fail(exc, as_json)


@color_app.command("preset")
def cmd_color_preset(
    project_dir: Path = typer.Argument(..., help="Project directory path"),
    preset: str = typer.Option("facecam_pro", "--preset", help="facecam_pro | cinematic_teal_orange | clean_studio | reset"),
    as_json: bool = typer.Option(False, "--json", help="Emit compact single-line JSON"),
) -> None:
    try:
        _emit(apply_color_preset(project_dir, preset), as_json)
    except Exception as exc:
        _fail(exc, as_json)


@color_app.command("grade")
def cmd_color_grade(
    project_dir: Path = typer.Argument(..., help="Project directory path"),
    contrast: Optional[float] = typer.Option(None, "--contrast", help="Contrast (0.2 - 2.5)"),
    saturation: Optional[float] = typer.Option(None, "--saturation", help="Saturation (0.0 - 3.0)"),
    temp: Optional[float] = typer.Option(None, "--temp", help="White balance temperature (-100..100)"),
    cas: Optional[float] = typer.Option(None, "--cas", help="CAS sharpen strength (0.0 - 1.0)"),
    vignette: Optional[float] = typer.Option(None, "--vignette", help="Vignette strength (0.0 - 1.0)"),
    as_json: bool = typer.Option(False, "--json", help="Emit compact single-line JSON"),
) -> None:
    try:
        patch: dict[str, Any] = {}
        if contrast is not None or saturation is not None:
            wheels: dict[str, Any] = {"enabled": True}
            if contrast is not None:
                wheels["contrast"] = contrast
            if saturation is not None:
                wheels["saturation"] = saturation
            patch["wheels"] = wheels
        if temp is not None:
            patch["wb"] = {"enabled": True, "temperature": temp}
        if cas is not None:
            patch["cas"] = {"enabled": cas > 0, "strength": cas}
        if vignette is not None:
            patch["vignette"] = {"enabled": vignette > 0, "strength": vignette}
        _emit(apply_color_grade(project_dir, patch), as_json)
    except Exception as exc:
        _fail(exc, as_json)


@color_app.command("lut")
def cmd_color_lut(
    project_dir: Path = typer.Argument(..., help="Project directory path"),
    lut_path: Path = typer.Argument(..., help="Path to local .cube LUT file (reference_only)"),
    intensity: float = typer.Option(0.8, "--intensity", help="LUT intensity (0.0 - 1.0)"),
    as_json: bool = typer.Option(False, "--json", help="Emit compact single-line JSON"),
) -> None:
    try:
        _emit(apply_cube_lut(project_dir, lut_path, intensity=intensity), as_json)
    except Exception as exc:
        _fail(exc, as_json)


@color_app.command("before-after")
def cmd_color_before_after(
    project_dir: Path = typer.Argument(..., help="Project directory path"),
    at: str = typer.Option("00:00.0", "--at", help="Timestamp (MM:SS.d or seconds)"),
    media_id: Optional[str] = typer.Option(None, "--media-id", help="Optional media ID"),
    as_json: bool = typer.Option(False, "--json", help="Emit compact single-line JSON"),
) -> None:
    try:
        _emit(render_before_after(project_dir, at_sec=at, media_id=media_id), as_json)
    except Exception as exc:
        _fail(exc, as_json)


@fusion_app.command("templates")
def cmd_fusion_templates(
    as_json: bool = typer.Option(False, "--json", help="Emit compact single-line JSON"),
) -> None:
    try:
        _emit(list_motion_templates(), as_json)
    except Exception as exc:
        _fail(exc, as_json)


@fusion_app.command("add")
def cmd_fusion_add(
    project_dir: Path = typer.Argument(..., help="Project directory path"),
    template: str = typer.Option("curved_arrow_callout", "--template", help="Motion template ID"),
    at: str = typer.Option("00:00.0", "--at", help="Timeline timestamp (MM:SS.d or seconds)"),
    duration: Optional[float] = typer.Option(None, "--duration", help="Duration in seconds"),
    text: Optional[str] = typer.Option(None, "--text", help="Overlay text"),
    color: Optional[str] = typer.Option(None, "--color", help="Accent hex color"),
    engine: str = typer.Option("playwright", "--engine", help="playwright | remotion"),
    render: bool = typer.Option(False, "--render", help="Render transparent alpha .mov into cache/fusion/"),
    as_json: bool = typer.Option(False, "--json", help="Emit compact single-line JSON"),
) -> None:
    try:
        params: dict[str, Any] = {}
        if text is not None:
            params["text"] = text
        if color is not None:
            params["color"] = color
        _emit(
            add_fusion_overlay(
                project_dir,
                template_id=template,
                at_sec=at,
                duration_sec=duration,
                engine=engine,
                params=params,
                render_clip=render,
            ),
            as_json,
        )
    except Exception as exc:
        _fail(exc, as_json)


@native_app.command("status")
def cmd_native_status(
    as_json: bool = typer.Option(False, "--json", help="Emit compact single-line JSON"),
) -> None:
    try:
        _emit(native_helpers_status(), as_json)
    except Exception as exc:
        _fail(exc, as_json)


@native_app.command("validate-cursor")
def cmd_native_validate_cursor(
    cursor_path: Path = typer.Argument(..., help="Path to 60fps cursor.json"),
    as_json: bool = typer.Option(False, "--json", help="Emit compact single-line JSON"),
) -> None:
    try:
        _emit(validate_cursor_log(cursor_path), as_json)
    except Exception as exc:
        _fail(exc, as_json)


@app.command("serve")
def cmd_serve(
    host: str = typer.Option(DEFAULT_HOST, "--host", help="Bind host"),
    port: int = typer.Option(DEFAULT_PORT, "--port", help="Bind port"),
    reload: bool = typer.Option(False, "--reload", help="Enable auto-reload"),
) -> None:
    """Start the local FastAPI sidecar on 127.0.0.1:8430."""
    uvicorn.run("neuvinci.api.server:app", host=host, port=port, reload=reload)


if __name__ == "__main__":
    app()
