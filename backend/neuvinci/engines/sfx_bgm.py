"""Auto-SFX (A2/A3) & Auto-BGM Voiceover Ducking (A4) Engine (reference-only linking)."""

from __future__ import annotations

from pathlib import Path
from typing import Any

from neuvinci.core.project_store import ProjectStore
from neuvinci.core.schema import ClipAudio, TimelineClip
from neuvinci.media.ffmpeg_engine import parse_timestamp
from neuvinci.media.probe import probe_media

AUDIO_EXTS = {".wav", ".mp3", ".m4a", ".aac", ".flac", ".ogg"}


def _find_sfx_file(sfx_library_dir: str | Path | None, tag: str) -> Path | None:
    if not sfx_library_dir:
        return None
    root = Path(sfx_library_dir).expanduser().resolve()
    if not root.exists():
        return None
    needle = tag.lower().replace("-", "_")
    for p in sorted(root.rglob("*")):
        if p.is_file() and p.suffix.lower() in AUDIO_EXTS:
            if needle in p.stem.lower().replace("-", "_"):
                return p
    return None


def add_sfx(
    project_dir: str | Path,
    tag: str,
    at_sec: str | float,
    db: float = -6.0,
    track: str = "A2",
    duration_sec: float = 0.8,
    sfx_library_dir: str | Path | None = None,
) -> dict[str, Any]:
    """Place a single voice-relative SFX clip onto A2 or A3."""
    if track not in ("A2", "A3"):
        raise ValueError("SFX track must be 'A2' or 'A3'.")

    store = ProjectStore(project_dir)
    project = store.load()
    t_at = parse_timestamp(at_sec)

    media_id: str | None = None
    dur = max(0.15, float(duration_sec))
    matched_file = _find_sfx_file(sfx_library_dir, tag)
    if matched_file:
        try:
            meta = probe_media(matched_file)
            dur = float(meta.get("duration_sec") or dur)
        except Exception:
            meta = {"duration_sec": dur, "has_audio": True}
        asset = store.link_media(project, matched_file, media_type="audio", metadata=meta)
        media_id = asset.id

    clip = TimelineClip(
        media_id=media_id,
        kind="sfx",
        start_sec=round(t_at, 4),
        end_sec=round(t_at + dur, 4),
        source_in_sec=0.0,
        source_out_sec=round(dur, 4),
        label=f"sfx_{tag}",
        audio=ClipAudio(gain_db=float(db), muted=False),
        meta={"tag": tag, "voice_relative_db": float(db)},
    )
    target_list = project.tracks.get_track(track)
    target_list.append(clip)
    target_list.sort(key=lambda c: c.start_sec)
    store.save(project)

    return {
        "ok": True,
        "track": track,
        "clip_id": clip.id,
        "tag": tag,
        "at_sec": clip.start_sec,
        "db": float(db),
        "linked_media_id": media_id,
    }


def auto_sfx(
    project_dir: str | Path,
    sfx_library_dir: str | Path | None = None,
    default_db: float = -6.0,
) -> dict[str, Any]:
    """Automatically place frame-synced SFX on A2/A3 for V1 transitions, V1 pauses, and V2 B-roll hits."""
    store = ProjectStore(project_dir)
    project = store.load()

    placed: list[dict[str, Any]] = []
    # 1. V1 transitions -> A2 whoosh
    for clip in project.tracks.V1:
        if clip.transition_in and clip.transition_in.type in ("whip-pan", "zoom"):
            placed.append(
                add_sfx(
                    project_dir,
                    tag="whoosh",
                    at_sec=max(0.0, clip.start_sec - 0.1),
                    db=default_db,
                    track="A2",
                    duration_sec=0.6,
                    sfx_library_dir=sfx_library_dir,
                )
            )
        elif clip.kind == "pause":
            placed.append(
                add_sfx(
                    project_dir,
                    tag=str(clip.meta.get("sfx_tag") or "deep-boom"),
                    at_sec=clip.start_sec,
                    db=default_db - 2.0,
                    track="A2",
                    duration_sec=min(1.8, clip.duration_sec or 1.2),
                    sfx_library_dir=sfx_library_dir,
                )
            )

    # 2. V2 B-roll entrances -> A3 subtle pop/swoosh
    for bclip in project.tracks.V2:
        placed.append(
            add_sfx(
                project_dir,
                tag="pop",
                at_sec=bclip.start_sec,
                db=default_db - 3.0,
                track="A3",
                duration_sec=0.4,
                sfx_library_dir=sfx_library_dir,
            )
        )

    return {"ok": True, "placed_count": len(placed), "sfx_clips": placed}


def configure_bgm(
    project_dir: str | Path,
    track_path: str | Path,
    ducking: bool = True,
    duck_db: float = -14.0,
    fade_in_sec: float = 0.5,
    fade_out_sec: float = 1.2,
) -> dict[str, Any]:
    """Link BGM onto A4 (reference_only), trim overhang to timeline length, and configure auto-ducking."""
    store = ProjectStore(project_dir)
    project = store.load()

    bgm_file = Path(track_path).expanduser().resolve()
    if not bgm_file.exists():
        raise FileNotFoundError(f"BGM audio file not found: {bgm_file}")

    try:
        meta = probe_media(bgm_file)
    except Exception:
        meta = {"duration_sec": 30.0, "has_audio": True}

    asset = store.link_media(project, bgm_file, media_type="audio", metadata=meta)
    timeline_end = project.timeline_duration_sec()
    bgm_dur = float(meta.get("duration_sec") or 30.0)
    target_end = timeline_end if timeline_end > 0 else bgm_dur
    final_end = round(min(bgm_dur, target_end), 4) if bgm_dur > 0 else round(target_end, 4)

    bgm_clip = TimelineClip(
        id="a4_bgm_001",
        media_id=asset.id,
        kind="bgm",
        start_sec=0.0,
        end_sec=max(0.5, final_end),
        source_in_sec=0.0,
        source_out_sec=max(0.5, final_end),
        label=bgm_file.name,
        audio=ClipAudio(
            gain_db=float(duck_db) if ducking else -10.0,
            muted=False,
            fade_in_sec=float(fade_in_sec),
            fade_out_sec=float(fade_out_sec),
        ),
        meta={"auto_ducking": ducking, "duck_db": float(duck_db)},
    )
    project.tracks.A4 = [bgm_clip]
    project.audio_master_chain.A4.auto_ducking = bool(ducking)
    project.audio_master_chain.A4.duck_db = float(duck_db)
    store.save(project)

    return {
        "ok": True,
        "track": "A4",
        "media_id": asset.id,
        "end_sec": bgm_clip.end_sec,
        "auto_ducking": ducking,
        "duck_db": float(duck_db),
    }
