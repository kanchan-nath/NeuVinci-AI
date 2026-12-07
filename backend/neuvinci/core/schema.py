"""Pydantic v2 schema for NeuVinci AI project.json v1.0.0.

Enforces:
- Reference-only media linking (link_mode == "reference_only", never copies raw footage)
- 100% Human-AI Control Parity across GUI, FastAPI sidecar, and Typer CLI
- Strict V1-V4 / A1-A4 Resolve-style multi-track structure
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Literal, Optional
from uuid import uuid4

from pydantic import BaseModel, Field, field_validator


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds")


class ProjectSettings(BaseModel):
    aspect_ratio: Literal["9:16", "16:9", "1:1"] = "9:16"
    resolution: tuple[int, int] = (1080, 1920)
    fps: int = Field(default=60, ge=15, le=120)
    performance_profile: Literal["cool", "max"] = "cool"
    loudness_target_lufs: float = -14.0


class MediaAsset(BaseModel):
    id: str
    type: Literal["video", "audio", "image", "broll", "animation"] = "video"
    source_path: str
    link_mode: Literal["reference_only"] = "reference_only"
    proxy_path: Optional[str] = None
    cursor_log: Optional[str] = None
    duration_sec: Optional[float] = None
    width: Optional[int] = None
    height: Optional[int] = None
    fps: Optional[float] = None
    has_audio: bool = True

    @field_validator("link_mode")
    @classmethod
    def _enforce_reference_only(cls, v: str) -> str:
        if v != "reference_only":
            raise ValueError("NeuVinci AI only permits link_mode='reference_only' to protect the 256 GB SSD.")
        return v


class ClipTransform(BaseModel):
    x: float = 0.0
    y: float = 0.0
    scale: float = 1.0
    rotation: float = 0.0
    opacity: float = 1.0
    crop: dict[str, float] = Field(default_factory=dict)
    layout_mode: Optional[Literal["facecam", "screen-pip", "vertical-follow"]] = None


class ClipAudio(BaseModel):
    gain_db: float = 0.0
    muted: bool = False
    fade_in_sec: float = 0.0
    fade_out_sec: float = 0.0


class CaptionWord(BaseModel):
    word: str
    start_sec: float
    end_sec: float
    confidence: float = 1.0


class CaptionData(BaseModel):
    text: str
    words: list[CaptionWord] = Field(default_factory=list)
    style: Literal["popup", "highlight", "minimal"] = "popup"
    safe_zone: Literal["shorts_center", "lower_third", "top"] = "shorts_center"


class TransitionSpec(BaseModel):
    type: Literal["whip-pan", "crossfade", "zoom", "cut"] = "crossfade"
    duration_sec: float = 0.25


class TimelineClip(BaseModel):
    id: str = Field(default_factory=lambda: f"clip_{uuid4().hex[:8]}")
    media_id: Optional[str] = None
    kind: Literal[
        "video",
        "audio",
        "broll",
        "caption",
        "pause",
        "animation",
        "marking",
        "sfx",
        "bgm",
        "transition",
    ] = "video"
    start_sec: float = Field(ge=0.0)
    end_sec: float = Field(ge=0.0)
    source_in_sec: float = Field(default=0.0, ge=0.0)
    source_out_sec: Optional[float] = None
    label: Optional[str] = None
    transform: ClipTransform = Field(default_factory=ClipTransform)
    audio: ClipAudio = Field(default_factory=ClipAudio)
    caption: Optional[CaptionData] = None
    transition_in: Optional[TransitionSpec] = None
    transition_out: Optional[TransitionSpec] = None
    meta: dict[str, Any] = Field(default_factory=dict)

    @property
    def duration_sec(self) -> float:
        return max(0.0, round(self.end_sec - self.start_sec, 4))


class TracksModel(BaseModel):
    V1: list[TimelineClip] = Field(default_factory=list)
    V2: list[TimelineClip] = Field(default_factory=list)
    V3: list[TimelineClip] = Field(default_factory=list)
    V4: list[TimelineClip] = Field(default_factory=list)
    A1: list[TimelineClip] = Field(default_factory=list)
    A2: list[TimelineClip] = Field(default_factory=list)
    A3: list[TimelineClip] = Field(default_factory=list)
    A4: list[TimelineClip] = Field(default_factory=list)

    def get_track(self, track_name: str) -> list[TimelineClip]:
        if not hasattr(self, track_name):
            raise ValueError(f"Unknown track '{track_name}'. Expected one of V1-V4, A1-A4.")
        return getattr(self, track_name)


class AudioTrackA1Chain(BaseModel):
    denoise: Literal["deepfilternet", "rnnoise", "none"] = "deepfilternet"
    hpf_hz: int = 80
    eq: list[dict[str, Any]] = Field(default_factory=list)
    compressor: dict[str, Any] = Field(default_factory=dict)
    deesser: dict[str, Any] = Field(default_factory=dict)
    limiter_db: float = -1.0


class AudioTrackA4Chain(BaseModel):
    auto_ducking: bool = True
    duck_db: float = -14.0


class AudioMasterChain(BaseModel):
    A1: AudioTrackA1Chain = Field(default_factory=AudioTrackA1Chain)
    A4: AudioTrackA4Chain = Field(default_factory=AudioTrackA4Chain)


class Marker(BaseModel):
    id: str = Field(default_factory=lambda: f"mk_{uuid4().hex[:6]}")
    at_sec: float = Field(ge=0.0)
    label: str
    color: str = "blue"
    note: Optional[str] = None


class CacheMeta(BaseModel):
    ttl_hours: int = 48
    last_accessed: str = Field(default_factory=utc_now_iso)
    last_exported: Optional[str] = None
    pinned: bool = False


class ActiveSelection(BaseModel):
    """Mode 1 AI Reference Bridge (.neuvinci/active_selection.json)."""

    updated_at: str = Field(default_factory=utc_now_iso)
    clip_id: Optional[str] = None
    track: Optional[str] = None
    in_sec: Optional[float] = None
    out_sec: Optional[float] = None
    point_pct: Optional[tuple[float, float]] = None
    transcript_slice: Optional[str] = None
    frame_snapshot_path: Optional[str] = None
    reference_tag: Optional[str] = None


class NeuVinciProject(BaseModel):
    schema_version: Literal["1.0.0"] = "1.0.0"
    project_id: str = Field(default_factory=lambda: str(uuid4()))
    name: str
    created_at: str = Field(default_factory=utc_now_iso)
    settings: ProjectSettings = Field(default_factory=ProjectSettings)
    media_pool: list[MediaAsset] = Field(default_factory=list)
    tracks: TracksModel = Field(default_factory=TracksModel)
    audio_master_chain: AudioMasterChain = Field(default_factory=AudioMasterChain)
    color_nodes: dict[str, Any] = Field(default_factory=dict)
    markers: list[Marker] = Field(default_factory=list)
    cache_meta: CacheMeta = Field(default_factory=CacheMeta)

    def timeline_duration_sec(self) -> float:
        max_end = 0.0
        for track_name in ("V1", "V2", "V3", "V4", "A1", "A2", "A3", "A4"):
            for clip in getattr(self.tracks, track_name):
                if clip.end_sec > max_end:
                    max_end = clip.end_sec
        return round(max_end, 4)

    def get_media(self, media_id: str) -> Optional[MediaAsset]:
        for item in self.media_pool:
            if item.id == media_id:
                return item
        return None
