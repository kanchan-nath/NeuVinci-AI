/**
 * 1-to-1 TypeScript contract mirroring backend/neuvinci/core/schema.py (project.json v1.0.0).
 * Enforces 100% Bidirectional Human-AI Control Parity.
 */

export type AspectRatio = "9:16" | "16:9" | "1:1";
export type PerformanceProfile = "cool" | "max";
export type TrackName = "V1" | "V2" | "V3" | "V4" | "A1" | "A2" | "A3" | "A4";
export type LayoutMode = "facecam" | "screen-pip" | "vertical-follow";
export type CaptionStyle = "popup" | "highlight" | "minimal";
export type SafeZone = "shorts_center" | "lower_third" | "top";
export type TransitionType = "whip-pan" | "crossfade" | "zoom" | "cut";

export interface ProjectSettings {
  aspect_ratio: AspectRatio;
  resolution: [number, number];
  fps: number;
  performance_profile: PerformanceProfile;
  loudness_target_lufs: number;
}

export interface MediaAsset {
  id: string;
  type: "video" | "audio" | "image" | "broll" | "animation";
  source_path: string;
  link_mode: "reference_only";
  proxy_path: string | null;
  cursor_log: string | null;
  duration_sec: number | null;
  width: number | null;
  height: number | null;
  fps: number | null;
  has_audio: boolean;
}

export interface ClipTransform {
  x: number;
  y: number;
  scale: number;
  rotation: number;
  opacity: number;
  crop: Record<string, number>;
  layout_mode: LayoutMode | null;
}

export interface ClipAudio {
  gain_db: number;
  muted: boolean;
  fade_in_sec: number;
  fade_out_sec: number;
}

export interface CaptionWord {
  word: string;
  start_sec: number;
  end_sec: number;
  confidence: number;
}

export interface CaptionData {
  text: string;
  words: CaptionWord[];
  style: CaptionStyle;
  safe_zone: SafeZone;
}

export interface TransitionSpec {
  type: TransitionType;
  duration_sec: number;
}

export interface TimelineClip {
  id: string;
  media_id: string | null;
  kind:
    | "video"
    | "audio"
    | "broll"
    | "caption"
    | "pause"
    | "animation"
    | "marking"
    | "sfx"
    | "bgm"
    | "transition";
  start_sec: number;
  end_sec: number;
  source_in_sec: number;
  source_out_sec: number | null;
  label: string | null;
  transform: ClipTransform;
  audio: ClipAudio;
  caption: CaptionData | null;
  transition_in: TransitionSpec | null;
  transition_out: TransitionSpec | null;
  meta: Record<string, unknown>;
}

export type TracksModel = Record<TrackName, TimelineClip[]>;

export interface AudioMasterChain {
  A1: {
    denoise: "deepfilternet" | "rnnoise" | "none";
    hpf_hz: number;
    eq: Array<Record<string, unknown>>;
    compressor: Record<string, unknown>;
    deesser: Record<string, unknown>;
    limiter_db: number;
  };
  A4: {
    auto_ducking: boolean;
    duck_db: number;
  };
}

export interface Marker {
  id: string;
  at_sec: number;
  label: string;
  color: string;
  note: string | null;
}

export interface CacheMeta {
  ttl_hours: number;
  last_accessed: string;
  last_exported: string | null;
  pinned: boolean;
}

export interface ActiveSelection {
  updated_at?: string;
  clip_id: string | null;
  track: TrackName | null;
  in_sec: number | null;
  out_sec: number | null;
  point_pct: [number, number] | null;
  transcript_slice: string | null;
  frame_snapshot_path: string | null;
  reference_tag: string | null;
}

export interface NeuVinciProject {
  schema_version: "1.0.0";
  project_id: string;
  name: string;
  created_at: string;
  settings: ProjectSettings;
  media_pool: MediaAsset[];
  tracks: TracksModel;
  audio_master_chain: AudioMasterChain;
  color_nodes: Record<string, unknown>;
  markers: Marker[];
  cache_meta: CacheMeta;
}
