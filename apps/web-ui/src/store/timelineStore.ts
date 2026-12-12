/**
 * Zustand Timeline & Project Store with Undo/Redo and 100% Human-AI Control Parity.
 * Every mutation updates `project` cleanly and can sync 2-way with `project.json` via FastAPI.
 */

import { create } from "zustand";
import { SIDECAR_BASE_URL, sidecarClient } from "../api/sidecarClient";
import type {
  ActiveSelection,
  CaptionStyle,
  LayoutMode,
  NeuVinciProject,
  TimelineClip,
  TrackName,
} from "../types/project";

export type EditTool = "select" | "trim" | "blade";
export type WorkspacePage = "edit" | "fusion" | "color" | "fairlight" | "deliver";
export type InspectorTab = "video" | "audio" | "captions";

export interface TrackUIState {
  muted: boolean;
  solo: boolean;
  locked: boolean;
}

/** Clean empty project used on app launch so no static demo files clutter the workspace. */
export function createEmptyProject(name = "Untitled Timeline"): NeuVinciProject {
  const now = new Date().toISOString();
  return {
    schema_version: "1.0.0",
    project_id: `neuvinci-${Date.now().toString(36)}`,
    name,
    created_at: now,
    settings: {
      aspect_ratio: "9:16",
      resolution: [1080, 1920],
      fps: 60,
      performance_profile: "cool",
      loudness_target_lufs: -14,
    },
    media_pool: [],
    tracks: {
      V1: [],
      V2: [],
      V3: [],
      V4: [],
      A1: [],
      A2: [],
      A3: [],
      A4: [],
    },
    audio_master_chain: {
      A1: { denoise: "deepfilternet", hpf_hz: 80, eq: [], compressor: {}, deesser: {}, limiter_db: -1.0 },
      A4: { auto_ducking: true, duck_db: -14.0 },
    },
    color_nodes: {},
    markers: [],
    cache_meta: { ttl_hours: 48, last_accessed: now, last_exported: null, pinned: false },
  };
}

/** Fixture helper for automated unit tests only (not loaded on app startup). */
export function createDemoProject(): NeuVinciProject {
  const now = new Date().toISOString();
  return {
    schema_version: "1.0.0",
    project_id: "demo-neuvinci-001",
    name: "Timeline 1_SilenceCut",
    created_at: now,
    settings: {
      aspect_ratio: "9:16",
      resolution: [1080, 1920],
      fps: 60,
      performance_profile: "cool",
      loudness_target_lufs: -14,
    },
    media_pool: [
      {
        id: "m_raw_01",
        type: "video",
        source_path: "/Users/kanchannath/Movies/Raw/FaceCam_Take01.mov",
        link_mode: "reference_only",
        proxy_path: "cache/proxies/m_raw_01_720p.mp4",
        cursor_log: null,
        duration_sec: 18.4,
        width: 1920,
        height: 1080,
        fps: 60,
        has_audio: true,
      },
      {
        id: "m_broll_01",
        type: "broll",
        source_path: "/Users/kanchannath/Movies/Broll/Vector_animation_showing.mp4",
        link_mode: "reference_only",
        proxy_path: null,
        cursor_log: null,
        duration_sec: 4.0,
        width: 1080,
        height: 1920,
        fps: 60,
        has_audio: false,
      },
      {
        id: "m_bgm_01",
        type: "audio",
        source_path: "/Users/kanchannath/Movies/Audio/SilenceCut_BGM_TrackA4.wav",
        link_mode: "reference_only",
        proxy_path: null,
        cursor_log: null,
        duration_sec: 22.0,
        width: null,
        height: null,
        fps: null,
        has_audio: true,
      },
    ],
    tracks: {
      V1: [
        {
          id: "v1_seg_001",
          media_id: "m_raw_01",
          kind: "video",
          start_sec: 0.0,
          end_sec: 7.45,
          source_in_sec: 0.0,
          source_out_sec: 7.45,
          label: "FaceCam_Seg_01.mov",
          transform: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1, crop: {}, layout_mode: "facecam" },
          audio: { gain_db: 0, muted: false, fade_in_sec: 0, fade_out_sec: 0 },
          caption: null,
          transition_in: null,
          transition_out: null,
          meta: {},
        },
        {
          id: "v1_seg_002",
          media_id: "m_raw_01",
          kind: "video",
          start_sec: 7.45,
          end_sec: 16.9,
          source_in_sec: 8.6,
          source_out_sec: 18.05,
          label: "FaceCam_Seg_02.mov",
          transform: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1, crop: {}, layout_mode: "screen-pip" },
          audio: { gain_db: 0, muted: false, fade_in_sec: 0, fade_out_sec: 0 },
          caption: null,
          transition_in: { type: "whip-pan", duration_sec: 0.25 },
          transition_out: null,
          meta: {},
        },
      ],
      V2: [
        {
          id: "v2_broll_001",
          media_id: "m_broll_01",
          kind: "broll",
          start_sec: 3.6,
          end_sec: 7.6,
          source_in_sec: 0,
          source_out_sec: 4.0,
          label: "Vector_animation_showing.mp4",
          transform: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1, crop: {}, layout_mode: null },
          audio: { gain_db: 0, muted: true, fade_in_sec: 0, fade_out_sec: 0 },
          caption: null,
          transition_in: null,
          transition_out: null,
          meta: {},
        },
      ],
      V3: [
        {
          id: "cap_0001",
          media_id: null,
          kind: "caption",
          start_sec: 0.2,
          end_sec: 2.1,
          source_in_sec: 0,
          source_out_sec: null,
          label: "NeuVinci AI replaces",
          transform: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1, crop: {}, layout_mode: null },
          audio: { gain_db: 0, muted: false, fade_in_sec: 0, fade_out_sec: 0 },
          caption: {
            text: "NeuVinci AI replaces",
            words: [
              { word: "NeuVinci", start_sec: 0.2, end_sec: 0.8, confidence: 0.99 },
              { word: "AI", start_sec: 0.8, end_sec: 1.3, confidence: 0.99 },
              { word: "replaces", start_sec: 1.3, end_sec: 2.1, confidence: 0.98 },
            ],
            style: "popup",
            safe_zone: "shorts_center",
          },
          transition_in: null,
          transition_out: null,
          meta: {},
        },
        {
          id: "cap_0002",
          media_id: null,
          kind: "caption",
          start_sec: 2.1,
          end_sec: 4.2,
          source_in_sec: 0,
          source_out_sec: null,
          label: "DaVinci Resolve offline",
          transform: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1, crop: {}, layout_mode: null },
          audio: { gain_db: 0, muted: false, fade_in_sec: 0, fade_out_sec: 0 },
          caption: {
            text: "DaVinci Resolve offline",
            words: [
              { word: "DaVinci", start_sec: 2.1, end_sec: 2.8, confidence: 0.99 },
              { word: "Resolve", start_sec: 2.8, end_sec: 3.5, confidence: 0.99 },
              { word: "offline", start_sec: 3.5, end_sec: 4.2, confidence: 0.99 },
            ],
            style: "popup",
            safe_zone: "shorts_center",
          },
          transition_in: null,
          transition_out: null,
          meta: {},
        },
      ],
      V4: [],
      A1: [
        {
          id: "a1_seg_001",
          media_id: "m_raw_01",
          kind: "audio",
          start_sec: 0.0,
          end_sec: 7.45,
          source_in_sec: 0.0,
          source_out_sec: 7.45,
          label: "SilenceCut_Voice_Enhanced.wav",
          transform: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1, crop: {}, layout_mode: null },
          audio: { gain_db: 0.0, muted: false, fade_in_sec: 0.05, fade_out_sec: 0.05 },
          caption: null,
          transition_in: null,
          transition_out: null,
          meta: {},
        },
        {
          id: "a1_seg_002",
          media_id: "m_raw_01",
          kind: "audio",
          start_sec: 7.45,
          end_sec: 16.9,
          source_in_sec: 8.6,
          source_out_sec: 18.05,
          label: "SilenceCut_Voice_Enhanced.wav",
          transform: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1, crop: {}, layout_mode: null },
          audio: { gain_db: 0.0, muted: false, fade_in_sec: 0.05, fade_out_sec: 0.05 },
          caption: null,
          transition_in: null,
          transition_out: null,
          meta: {},
        },
      ],
      A2: [
        {
          id: "a2_sfx_001",
          media_id: null,
          kind: "sfx",
          start_sec: 3.5,
          end_sec: 4.3,
          source_in_sec: 0,
          source_out_sec: 0.8,
          label: "sfx_whoosh_01",
          transform: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1, crop: {}, layout_mode: null },
          audio: { gain_db: -6.0, muted: false, fade_in_sec: 0, fade_out_sec: 0 },
          caption: null,
          transition_in: null,
          transition_out: null,
          meta: { tag: "whoosh" },
        },
      ],
      A3: [],
      A4: [
        {
          id: "a4_bgm_001",
          media_id: "m_bgm_01",
          kind: "bgm",
          start_sec: 0.0,
          end_sec: 16.9,
          source_in_sec: 0,
          source_out_sec: 16.9,
          label: "SilenceCut_BGM_TrackA4.wav",
          transform: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1, crop: {}, layout_mode: null },
          audio: { gain_db: -14.0, muted: false, fade_in_sec: 0.5, fade_out_sec: 1.0 },
          caption: null,
          transition_in: null,
          transition_out: null,
          meta: {},
        },
      ],
    },
    audio_master_chain: {
      A1: { denoise: "deepfilternet", hpf_hz: 80, eq: [], compressor: {}, deesser: {}, limiter_db: -1.0 },
      A4: { auto_ducking: true, duck_db: -14.0 },
    },
    color_nodes: {},
    markers: [
      { id: "mk_01", at_sec: 3.6, label: "B-Roll In", color: "purple", note: "Vector animation" },
      { id: "mk_02", at_sec: 7.45, label: "Whip-Pan Cut", color: "blue", note: null },
    ],
    cache_meta: { ttl_hours: 48, last_accessed: now, last_exported: null, pinned: false },
  };
}

const DEFAULT_TRACK_UI: Record<TrackName, TrackUIState> = {
  V4: { muted: false, solo: false, locked: false },
  V3: { muted: false, solo: false, locked: false },
  V2: { muted: false, solo: false, locked: false },
  V1: { muted: false, solo: false, locked: false },
  A1: { muted: false, solo: false, locked: false },
  A2: { muted: false, solo: false, locked: false },
  A3: { muted: false, solo: false, locked: false },
  A4: { muted: false, solo: false, locked: false },
};

const DEFAULT_TRACK_HEIGHTS: Record<TrackName, number> = {
  V4: 34,
  V3: 34,
  V2: 34,
  V1: 38,
  A1: 42,
  A2: 34,
  A3: 34,
  A4: 34,
};

function cloneProject(p: NeuVinciProject): NeuVinciProject {
  return JSON.parse(JSON.stringify(p)) as NeuVinciProject;
}

export interface TimelineStoreState {
  projectDir: string | null;
  project: NeuVinciProject;
  dirty: boolean;
  sidecarConnected: boolean;
  lastSyncedAt: string | null;
  localMediaUrls: Record<string, string>;

  // UI state
  activePage: WorkspacePage;
  activeTool: EditTool;
  inspectorTab: InspectorTab;
  showInspector: boolean;
  showAIDrawer: boolean;
  showEffectsToolbox: boolean;
  snapping: boolean;
  proxyMode: boolean;
  isPlaying: boolean;
  shuttleSpeed: number;
  loopPlayback: boolean;
  playheadSec: number;
  inPointSec: number | null;
  outPointSec: number | null;
  pixelsPerSec: number;
  viewerZoomPct: number;
  pickedPointPct: [number, number] | null;
  showShortcutsModal: boolean;
  clipboardClip: { track: TrackName; clip: TimelineClip } | null;

  selectedTrack: TrackName | null;
  selectedClipId: string | null;
  trackUI: Record<TrackName, TrackUIState>;
  trackHeights: Record<TrackName, number>;
  lastAIReferenceTag: string | null;
  statusMessage: string | null;

  // Undo / Redo history
  past: NeuVinciProject[];
  future: NeuVinciProject[];

  // Actions
  setActivePage: (page: WorkspacePage) => void;
  setActiveTool: (tool: EditTool) => void;
  setInspectorTab: (tab: InspectorTab) => void;
  toggleInspector: () => void;
  toggleAIDrawer: () => void;
  toggleEffectsToolbox: () => void;
  toggleSnapping: () => void;
  toggleProxyMode: () => void;
  setPlaying: (playing: boolean) => void;
  shuttleReverse: () => void;
  shuttleStop: () => void;
  shuttleForward: () => void;
  stepFrames: (frames: number) => void;
  jumpToEditPoint: (direction: "prev" | "next") => void;
  jumpToMarker: (direction: "prev" | "next") => void;
  toggleLoop: () => void;
  setPlayhead: (sec: number) => void;
  setInPoint: (sec: number | null) => void;
  setOutPoint: (sec: number | null) => void;
  clearInOut: () => void;
  setPixelsPerSec: (pps: number) => void;
  zoomToFit: () => void;
  setViewerZoomPct: (pct: number) => void;
  setPickedPointPct: (pt: [number, number] | null) => void;
  toggleShortcutsModal: () => void;
  selectClip: (track: TrackName | null, clipId: string | null) => void;
  toggleTrackFlag: (track: TrackName, flag: keyof TrackUIState) => void;
  setTrackHeight: (track: TrackName, heightPx: number) => void;

  // Project mutations (recorded in Undo/Redo)
  updateClipTransform: (
    track: TrackName,
    clipId: string,
    patch: Partial<TimelineClip["transform"]>
  ) => void;
  updateClipAudio: (
    track: TrackName,
    clipId: string,
    patch: Partial<TimelineClip["audio"]>
  ) => void;
  updateClipCaption: (
    track: TrackName,
    clipId: string,
    patch: { text?: string; style?: CaptionStyle }
  ) => void;
  setLayoutMode: (mode: LayoutMode) => void;
  updateA1Chain: (patch: Partial<NeuVinciProject["audio_master_chain"]["A1"]>) => void;
  updateA4Chain: (patch: Partial<NeuVinciProject["audio_master_chain"]["A4"]>) => void;
  setLoudnessTargetLufs: (lufs: number) => void;
  setCachePinned: (pinned: boolean) => void;
  updateColorNodes: (patch: Record<string, unknown>) => void;
  addFusionClipToV4: (spec: { templateId: string; label: string; atSec: number; durationSec: number; engine: string; params: Record<string, unknown> }) => void;
  moveClip: (track: TrackName, clipId: string, newStartSec: number) => void;
  trimClipEdge: (track: TrackName, clipId: string, edge: "start" | "end", newSec: number) => void;
  duplicateClip: (track: TrackName, clipId: string, newStartSec: number) => void;
  copySelectedClip: () => void;
  pasteClipAtPlayhead: () => void;
  toggleSelectedClipDisabled: () => void;
  splitClipAtPlayhead: () => boolean;
  splitAllTracksAtPlayhead: () => boolean;
  deleteSelectedClip: () => boolean;
  rippleDeleteSelectedClip: () => boolean;
  addMediaToTrack: (mediaId: string, track?: TrackName) => void;
  addMarkerAtPlayhead: (label?: string) => void;

  undo: () => void;
  redo: () => void;

  // Dynamic Media Import & Project Lifecycle
  importLocalFiles: (files: FileList | File[], asType?: "video" | "broll" | "audio") => Promise<void>;
  resetToEmptyProject: (name?: string) => void;
  openProjectDir: (dir: string) => Promise<void>;

  // 2-Way Sidecar & AI Reference Bridge
  setProjectDir: (dir: string | null) => void;
  syncFromSidecar: () => Promise<void>;
  saveToSidecar: () => Promise<void>;
  createAIReference: () => Promise<ActiveSelection>;
  setStatusMessage: (msg: string | null) => void;
}

export const useTimelineStore = create<TimelineStoreState>((set, get) => {
  const commit = (mutator: (draft: NeuVinciProject) => void, statusMsg?: string) => {
    const current = get().project;
    const draft = cloneProject(current);
    mutator(draft);
    set((s) => ({
      project: draft,
      dirty: true,
      past: [...s.past.slice(-39), cloneProject(current)],
      future: [],
      statusMessage: statusMsg ?? s.statusMessage,
    }));
  };

  return {
    projectDir: null,
    project: createEmptyProject(),
    dirty: false,
    sidecarConnected: false,
    lastSyncedAt: null,
    localMediaUrls: {},

    activePage: "edit",
    activeTool: "select",
    inspectorTab: "video",
    showInspector: true,
    showAIDrawer: false,
    showEffectsToolbox: true,
    snapping: true,
    proxyMode: true,
    isPlaying: false,
    shuttleSpeed: 0,
    loopPlayback: false,
    playheadSec: 0,
    inPointSec: null,
    outPointSec: null,
    pixelsPerSec: 48,
    viewerZoomPct: 52,
    pickedPointPct: null,
    showShortcutsModal: false,
    clipboardClip: null,

    selectedTrack: null,
    selectedClipId: null,
    trackUI: { ...DEFAULT_TRACK_UI },
    trackHeights: { ...DEFAULT_TRACK_HEIGHTS },
    lastAIReferenceTag: null,
    statusMessage: "Ready · Drop raw footage or open a project folder",

    past: [],
    future: [],

    setActivePage: (activePage) => set({ activePage }),
    setActiveTool: (activeTool) => set({ activeTool }),
    setInspectorTab: (inspectorTab) => set({ inspectorTab }),
    toggleInspector: () => set((s) => ({ showInspector: !s.showInspector })),
    toggleAIDrawer: () => set((s) => ({ showAIDrawer: !s.showAIDrawer })),
    toggleEffectsToolbox: () => set((s) => ({ showEffectsToolbox: !s.showEffectsToolbox })),
    toggleSnapping: () => set((s) => ({ snapping: !s.snapping })),
    toggleProxyMode: () =>
      set((s) => ({
        proxyMode: !s.proxyMode,
        statusMessage: !s.proxyMode ? "Proxy Mode: 720p Cool" : "Proxy Mode: Full Res",
      })),
    setPlaying: (isPlaying) =>
      set((s) => ({
        isPlaying,
        shuttleSpeed: isPlaying ? (s.shuttleSpeed === 0 ? 1 : s.shuttleSpeed) : 0,
      })),
    shuttleReverse: () =>
      set((s) => {
        const next = s.shuttleSpeed >= 0 ? -1 : Math.max(-4, s.shuttleSpeed * 2);
        return { isPlaying: true, shuttleSpeed: next, statusMessage: `Shuttle ${next}x` };
      }),
    shuttleStop: () => set({ isPlaying: false, shuttleSpeed: 0, statusMessage: "Stopped (K)" }),
    shuttleForward: () =>
      set((s) => {
        const next = s.shuttleSpeed <= 0 ? 1 : Math.min(4, s.shuttleSpeed * 2);
        return { isPlaying: true, shuttleSpeed: next, statusMessage: `Shuttle +${next}x` };
      }),
    stepFrames: (frames) =>
      set((s) => {
        const fps = s.project.settings.fps || 60;
        const next = Math.max(0, Number((s.playheadSec + frames / fps).toFixed(3)));
        return { playheadSec: next, isPlaying: false, shuttleSpeed: 0 };
      }),
    jumpToEditPoint: (direction) =>
      set((s) => {
        const pts = new Set<number>([0]);
        (Object.values(s.project.tracks) as TimelineClip[][]).forEach((arr) => {
          arr.forEach((c) => {
            pts.add(Number(c.start_sec.toFixed(3)));
            pts.add(Number(c.end_sec.toFixed(3)));
          });
        });
        const sorted = Array.from(pts).sort((a, b) => a - b);
        if (direction === "prev") {
          const prev = [...sorted].reverse().find((p) => p < s.playheadSec - 0.01);
          return prev !== undefined ? { playheadSec: prev } : s;
        }
        const next = sorted.find((p) => p > s.playheadSec + 0.01);
        return next !== undefined ? { playheadSec: next } : s;
      }),
    jumpToMarker: (direction) =>
      set((s) => {
        const sorted = [...s.project.markers].sort((a, b) => a.at_sec - b.at_sec);
        if (direction === "prev") {
          const prev = [...sorted].reverse().find((m) => m.at_sec < s.playheadSec - 0.01);
          return prev ? { playheadSec: prev.at_sec, statusMessage: `Marker: ${prev.label}` } : s;
        }
        const next = sorted.find((m) => m.at_sec > s.playheadSec + 0.01);
        return next ? { playheadSec: next.at_sec, statusMessage: `Marker: ${next.label}` } : s;
      }),
    toggleLoop: () => set((s) => ({ loopPlayback: !s.loopPlayback })),
    setPlayhead: (sec) => set({ playheadSec: Math.max(0, Number(sec.toFixed(3))) }),
    setInPoint: (inPointSec) => set({ inPointSec }),
    setOutPoint: (outPointSec) => set({ outPointSec }),
    clearInOut: () => set({ inPointSec: null, outPointSec: null, statusMessage: "Cleared In/Out points" }),
    setPixelsPerSec: (pps) => set({ pixelsPerSec: Math.max(2, Math.min(1200, Number(pps.toFixed(2)))) }),
    zoomToFit: () =>
      set((s) => {
        let maxEnd = 10;
        (Object.values(s.project.tracks) as TimelineClip[][]).forEach((arr) => {
          arr.forEach((c) => {
            if (c.end_sec > maxEnd) maxEnd = c.end_sec;
          });
        });
        const fit = Math.max(2, Math.min(1200, Number((900 / (maxEnd + 2)).toFixed(2))));
        return { pixelsPerSec: fit, statusMessage: "Zoom to Fit (Shift+Z)" };
      }),
    setViewerZoomPct: (pct) => set({ viewerZoomPct: Math.max(25, Math.min(200, pct)) }),
    setPickedPointPct: (pickedPointPct) => set({ pickedPointPct }),
    toggleShortcutsModal: () => set((s) => ({ showShortcutsModal: !s.showShortcutsModal })),
    selectClip: (selectedTrack, selectedClipId) => set({ selectedTrack, selectedClipId }),

    toggleTrackFlag: (track, flag) =>
      set((s) => ({
        trackUI: {
          ...s.trackUI,
          [track]: { ...s.trackUI[track], [flag]: !s.trackUI[track][flag] },
        },
      })),

    setTrackHeight: (track, heightPx) =>
      set((s) => ({
        trackHeights: {
          ...s.trackHeights,
          [track]: Math.max(22, Math.min(140, Math.round(heightPx))),
        },
      })),

    updateClipTransform: (track, clipId, patch) =>
      commit((draft) => {
        const clip = draft.tracks[track].find((c) => c.id === clipId);
        if (clip) clip.transform = { ...clip.transform, ...patch };
      }),

    updateClipAudio: (track, clipId, patch) =>
      commit((draft) => {
        const clip = draft.tracks[track].find((c) => c.id === clipId);
        if (clip) clip.audio = { ...clip.audio, ...patch };
      }),

    updateClipCaption: (track, clipId, patch) =>
      commit((draft) => {
        const clip = draft.tracks[track].find((c) => c.id === clipId);
        if (clip && clip.caption) {
          if (patch.text !== undefined) {
            clip.caption.text = patch.text;
            clip.label = patch.text.slice(0, 32);
          }
          if (patch.style !== undefined) {
            clip.caption.style = patch.style;
          }
        }
      }),

    setLayoutMode: (mode) =>
      commit((draft) => {
        draft.tracks.V1.forEach((clip) => {
          if (clip.kind === "video") clip.transform.layout_mode = mode;
        });
      }, `Layout set to ${mode}`),

    updateA1Chain: (patch) =>
      commit((draft) => {
        draft.audio_master_chain.A1 = { ...draft.audio_master_chain.A1, ...patch };
      }, "Updated A1 Voice DSP chain"),

    updateA4Chain: (patch) =>
      commit((draft) => {
        draft.audio_master_chain.A4 = { ...draft.audio_master_chain.A4, ...patch };
      }, "Updated A4 Auto-BGM ducking"),

    setLoudnessTargetLufs: (lufs) =>
      commit((draft) => {
        draft.settings.loudness_target_lufs = lufs;
      }, `Loudness target set to ${lufs} LUFS`),

    setCachePinned: (pinned) =>
      commit((draft) => {
        draft.cache_meta.pinned = pinned;
      }, pinned ? "Project cache pinned" : "Project cache unpinned"),

    updateColorNodes: (patch) =>
      commit((draft) => {
        draft.color_nodes = { ...draft.color_nodes, ...patch };
      }, "Updated color pipeline nodes"),

    addFusionClipToV4: (spec) =>
      commit((draft) => {
        const clipId = `v4_fx_${draft.tracks.V4.length + 1}`;
        draft.tracks.V4.push({
          id: clipId,
          media_id: null,
          kind: "animation",
          start_sec: Number(spec.atSec.toFixed(3)),
          end_sec: Number((spec.atSec + spec.durationSec).toFixed(3)),
          source_in_sec: 0,
          source_out_sec: spec.durationSec,
          label: spec.label,
          transform: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1, crop: {}, layout_mode: null },
          audio: { gain_db: 0, muted: true, fade_in_sec: 0, fade_out_sec: 0 },
          caption: null,
          transition_in: null,
          transition_out: null,
          meta: { template_id: spec.templateId, engine: spec.engine, params: spec.params },
        });
        draft.tracks.V4.sort((a, b) => a.start_sec - b.start_sec);
      }, `Placed Fusion overlay (${spec.templateId}) on V4`),

    moveClip: (track, clipId, newStartSec) =>
      commit((draft) => {
        const clip = draft.tracks[track].find((c) => c.id === clipId);
        if (!clip) return;
        const dur = clip.end_sec - clip.start_sec;
        const clamped = Math.max(0, Number(newStartSec.toFixed(3)));
        clip.start_sec = clamped;
        clip.end_sec = Number((clamped + dur).toFixed(3));
        draft.tracks[track].sort((a, b) => a.start_sec - b.start_sec);
      }),

    trimClipEdge: (track, clipId, edge, newSec) => {
      if (get().trackUI[track].locked) return;
      commit((draft) => {
        const clip = draft.tracks[track].find((c) => c.id === clipId);
        if (!clip) return;
        if (edge === "start") {
          const maxStart = clip.end_sec - 0.1;
          const clamped = Math.max(0, Math.min(maxStart, Number(newSec.toFixed(3))));
          const delta = clamped - clip.start_sec;
          clip.start_sec = clamped;
          clip.source_in_sec = Math.max(0, Number((clip.source_in_sec + delta).toFixed(3)));
        } else {
          const minEnd = clip.start_sec + 0.1;
          const clamped = Math.max(minEnd, Number(newSec.toFixed(3)));
          const delta = clamped - clip.end_sec;
          clip.end_sec = clamped;
          if (clip.source_out_sec !== null) {
            clip.source_out_sec = Math.max(clip.source_in_sec + 0.1, Number((clip.source_out_sec + delta).toFixed(3)));
          }
        }
      }, `Trimmed ${clipId} (${edge})`);
    },

    duplicateClip: (track, clipId, newStartSec) => {
      if (get().trackUI[track].locked) return;
      let newId: string | null = null;
      commit((draft) => {
        const orig = draft.tracks[track].find((c) => c.id === clipId);
        if (!orig) return;
        const dur = orig.end_sec - orig.start_sec;
        const clamped = Math.max(0, Number(newStartSec.toFixed(3)));
        newId = `${orig.id}_dup_${Date.now().toString(36).slice(-4)}`;
        const copy: TimelineClip = {
          ...JSON.parse(JSON.stringify(orig)),
          id: newId,
          start_sec: clamped,
          end_sec: Number((clamped + dur).toFixed(3)),
        };
        draft.tracks[track].push(copy);
        draft.tracks[track].sort((a, b) => a.start_sec - b.start_sec);
      }, `Duplicated ${clipId}`);
      if (newId) set({ selectedTrack: track, selectedClipId: newId });
    },

    copySelectedClip: () => {
      const { selectedTrack, selectedClipId, project } = get();
      if (!selectedTrack || !selectedClipId) return;
      const clip = project.tracks[selectedTrack].find((c) => c.id === selectedClipId);
      if (!clip) return;
      set({
        clipboardClip: { track: selectedTrack, clip: JSON.parse(JSON.stringify(clip)) },
        statusMessage: `Copied ${clip.label ?? clip.id} (Cmd+C)`,
      });
    },

    pasteClipAtPlayhead: () => {
      const { clipboardClip, playheadSec, trackUI } = get();
      if (!clipboardClip || trackUI[clipboardClip.track].locked) return;
      const dur = clipboardClip.clip.end_sec - clipboardClip.clip.start_sec;
      const newId = `${clipboardClip.clip.id}_p_${Date.now().toString(36).slice(-4)}`;
      commit((draft) => {
        const pasted: TimelineClip = {
          ...JSON.parse(JSON.stringify(clipboardClip.clip)),
          id: newId,
          start_sec: Number(playheadSec.toFixed(3)),
          end_sec: Number((playheadSec + dur).toFixed(3)),
        };
        draft.tracks[clipboardClip.track].push(pasted);
        draft.tracks[clipboardClip.track].sort((a, b) => a.start_sec - b.start_sec);
      }, `Pasted clip on ${clipboardClip.track} @ ${playheadSec.toFixed(2)}s`);
      set({ selectedTrack: clipboardClip.track, selectedClipId: newId });
    },

    toggleSelectedClipDisabled: () => {
      const { selectedTrack, selectedClipId, trackUI } = get();
      if (!selectedTrack || !selectedClipId || trackUI[selectedTrack].locked) return;
      commit((draft) => {
        const clip = draft.tracks[selectedTrack].find((c) => c.id === selectedClipId);
        if (!clip) return;
        clip.meta = { ...clip.meta, disabled: !Boolean(clip.meta?.disabled) };
      }, `Toggled clip enabled/disabled (D)`);
    },

    splitClipAtPlayhead: () => {
      const { selectedTrack, selectedClipId, playheadSec, project, trackUI } = get();
      const targetTrack: TrackName = selectedTrack ?? "V1";
      if (trackUI[targetTrack].locked) return false;

      const list = project.tracks[targetTrack];
      const target =
        list.find((c) => c.id === selectedClipId && playheadSec > c.start_sec + 0.05 && playheadSec < c.end_sec - 0.05) ??
        list.find((c) => playheadSec > c.start_sec + 0.05 && playheadSec < c.end_sec - 0.05);

      if (!target) return false;

      commit((draft) => {
        const arr = draft.tracks[targetTrack];
        const idx = arr.findIndex((c) => c.id === target.id);
        if (idx === -1) return;
        const orig = arr[idx];
        const splitOffset = Number((playheadSec - orig.start_sec).toFixed(4));
        const rightClip: TimelineClip = {
          ...JSON.parse(JSON.stringify(orig)),
          id: `${orig.id}_b${Date.now().toString(36).slice(-3)}`,
          start_sec: Number(playheadSec.toFixed(4)),
          source_in_sec: Number((orig.source_in_sec + splitOffset).toFixed(4)),
        };
        orig.end_sec = Number(playheadSec.toFixed(4));
        orig.source_out_sec = Number((orig.source_in_sec + splitOffset).toFixed(4));
        arr.splice(idx + 1, 0, rightClip);
      }, `Blade split on ${targetTrack} @ ${playheadSec.toFixed(2)}s`);
      return true;
    },

    splitAllTracksAtPlayhead: () => {
      const { playheadSec, project, trackUI } = get();
      const tracks = (Object.keys(project.tracks) as TrackName[]).filter((t) => !trackUI[t].locked);
      const hitTracks = tracks.filter((t) =>
        project.tracks[t].some((c) => playheadSec > c.start_sec + 0.05 && playheadSec < c.end_sec - 0.05)
      );
      if (hitTracks.length === 0) return false;

      commit((draft) => {
        hitTracks.forEach((t) => {
          const arr = draft.tracks[t];
          const idx = arr.findIndex((c) => playheadSec > c.start_sec + 0.05 && playheadSec < c.end_sec - 0.05);
          if (idx === -1) return;
          const orig = arr[idx];
          const splitOffset = Number((playheadSec - orig.start_sec).toFixed(4));
          const rightClip: TimelineClip = {
            ...JSON.parse(JSON.stringify(orig)),
            id: `${orig.id}_ba${Date.now().toString(36).slice(-3)}`,
            start_sec: Number(playheadSec.toFixed(4)),
            source_in_sec: Number((orig.source_in_sec + splitOffset).toFixed(4)),
          };
          orig.end_sec = Number(playheadSec.toFixed(4));
          orig.source_out_sec = Number((orig.source_in_sec + splitOffset).toFixed(4));
          arr.splice(idx + 1, 0, rightClip);
        });
      }, `Razor all unlocked tracks @ ${playheadSec.toFixed(2)}s`);
      return true;
    },

    deleteSelectedClip: () => {
      const { selectedTrack, selectedClipId, trackUI } = get();
      if (!selectedTrack || !selectedClipId || trackUI[selectedTrack].locked) return false;
      commit((draft) => {
        draft.tracks[selectedTrack] = draft.tracks[selectedTrack].filter((c) => c.id !== selectedClipId);
      }, `Lift deleted ${selectedClipId}`);
      set({ selectedClipId: null });
      return true;
    },

    rippleDeleteSelectedClip: () => {
      const { selectedTrack, selectedClipId, project, trackUI } = get();
      if (!selectedTrack || !selectedClipId || trackUI[selectedTrack].locked) return false;
      const target = project.tracks[selectedTrack].find((c) => c.id === selectedClipId);
      if (!target) return false;
      const gap = target.end_sec - target.start_sec;
      const removedEnd = target.end_sec;
      commit((draft) => {
        draft.tracks[selectedTrack] = draft.tracks[selectedTrack]
          .filter((c) => c.id !== selectedClipId)
          .map((c) => {
            if (c.start_sec >= removedEnd - 0.01) {
              return {
                ...c,
                start_sec: Math.max(0, Number((c.start_sec - gap).toFixed(3))),
                end_sec: Math.max(0.1, Number((c.end_sec - gap).toFixed(3))),
              };
            }
            return c;
          });
      }, `Ripple deleted ${selectedClipId}`);
      set({ selectedClipId: null });
      return true;
    },

    addMediaToTrack: (mediaId, track) => {
      const asset = get().project.media_pool.find((m) => m.id === mediaId);
      if (!asset) return;
      const targetTrack: TrackName =
        track ?? (asset.type === "broll" ? "V2" : asset.type === "audio" ? "A4" : "V1");
      commit((draft) => {
        const existing = draft.tracks[targetTrack];
        const lastEnd = existing.reduce((acc, c) => Math.max(acc, c.end_sec), 0);
        const dur = asset.duration_sec ?? 4.0;
        const fname = asset.source_path.split("/").pop() ?? asset.id;
        existing.push({
          id: `${targetTrack.toLowerCase()}_${Date.now().toString(36).slice(-4)}`,
          media_id: asset.id,
          kind: asset.type === "broll" ? "broll" : asset.type === "audio" ? "bgm" : "video",
          start_sec: Number(lastEnd.toFixed(3)),
          end_sec: Number((lastEnd + dur).toFixed(3)),
          source_in_sec: 0,
          source_out_sec: dur,
          label: fname,
          transform: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1, crop: {}, layout_mode: null },
          audio: { gain_db: 0, muted: false, fade_in_sec: 0, fade_out_sec: 0 },
          caption: null,
          transition_in: null,
          transition_out: null,
          meta: {},
        });
      }, `Added ${asset.id} to ${targetTrack}`);
    },

    addMarkerAtPlayhead: (label) => {
      const at = get().playheadSec;
      commit((draft) => {
        draft.markers.push({
          id: `mk_${Date.now().toString(36).slice(-4)}`,
          at_sec: at,
          label: label ?? `Marker ${draft.markers.length + 1}`,
          color: "blue",
          note: null,
        });
      }, `Added marker @ ${at.toFixed(2)}s`);
    },

    undo: () =>
      set((s) => {
        if (s.past.length === 0) return s;
        const prev = s.past[s.past.length - 1];
        return {
          project: cloneProject(prev),
          past: s.past.slice(0, -1),
          future: [cloneProject(s.project), ...s.future.slice(0, 39)],
          dirty: true,
          statusMessage: "Undo",
        };
      }),

    redo: () =>
      set((s) => {
        if (s.future.length === 0) return s;
        const next = s.future[0];
        return {
          project: cloneProject(next),
          past: [...s.past.slice(-39), cloneProject(s.project)],
          future: s.future.slice(1),
          dirty: true,
          statusMessage: "Redo",
        };
      }),

    importLocalFiles: async (fileList, asType) => {
      const files = Array.from(fileList);
      if (files.length === 0) return;

      const probeDuration = (url: string, isAudio: boolean): Promise<{ dur: number; w: number | null; h: number | null }> =>
        new Promise((resolve) => {
          if (typeof document === "undefined") {
            resolve({ dur: 10.0, w: isAudio ? null : 1920, h: isAudio ? null : 1080 });
            return;
          }
          const el = document.createElement(isAudio ? "audio" : "video");
          el.preload = "metadata";
          const done = () => {
            const dur = Number.isFinite(el.duration) && el.duration > 0 ? Number(el.duration.toFixed(2)) : 10.0;
            const w = isAudio ? null : (el as HTMLVideoElement).videoWidth || 1920;
            const h = isAudio ? null : (el as HTMLVideoElement).videoHeight || 1080;
            resolve({ dur, w, h });
          };
          el.onloadedmetadata = done;
          el.onerror = () => resolve({ dur: 10.0, w: isAudio ? null : 1920, h: isAudio ? null : 1080 });
          el.src = url;
          window.setTimeout(() => resolve({ dur: 10.0, w: isAudio ? null : 1920, h: isAudio ? null : 1080 }), 1200);
        });

      const newUrls: Record<string, string> = { ...get().localMediaUrls };
      const addedIds: string[] = [];

      for (const file of files) {
        const isAudio = asType === "audio" || file.type.startsWith("audio/") || /\.(wav|mp3|m4a|aac|flac)$/i.test(file.name);
        const mediaType = asType ?? (isAudio ? "audio" : "video");
        const id = `m_${Date.now().toString(36).slice(-4)}_${Math.random().toString(36).slice(2, 5)}`;
        const objectUrl = typeof URL !== "undefined" && URL.createObjectURL ? URL.createObjectURL(file) : "";
        if (objectUrl) newUrls[id] = objectUrl;
        const meta = objectUrl ? await probeDuration(objectUrl, isAudio) : { dur: 10.0, w: isAudio ? null : 1920, h: isAudio ? null : 1080 };

        const filePath = (file as File & { path?: string }).path || file.name;
        commit((draft) => {
          draft.media_pool.push({
            id,
            type: mediaType,
            source_path: filePath,
            link_mode: "reference_only",
            proxy_path: null,
            cursor_log: null,
            duration_sec: meta.dur,
            width: meta.w,
            height: meta.h,
            fps: isAudio ? null : 60,
            has_audio: true,
          });
        }, `Imported ${file.name}`);
        addedIds.push(id);
      }

      set({ localMediaUrls: newUrls });

      // If V1 is completely empty, auto-place the first imported video onto V1 for immediate playback
      if (get().project.tracks.V1.length === 0 && addedIds.length > 0) {
        get().addMediaToTrack(addedIds[0]);
      }
    },

    resetToEmptyProject: (name) =>
      set({
        project: createEmptyProject(name),
        projectDir: null,
        dirty: false,
        playheadSec: 0,
        inPointSec: null,
        outPointSec: null,
        selectedTrack: null,
        selectedClipId: null,
        localMediaUrls: {},
        past: [],
        future: [],
        statusMessage: "New empty project ready · Drop raw footage to begin",
      }),

    openProjectDir: async (dir) => {
      const trimmed = dir.trim();
      if (!trimmed) return;
      set({ projectDir: trimmed, statusMessage: `Loading ${trimmed}...` });
      await get().syncFromSidecar();
    },

    setProjectDir: (projectDir) => set({ projectDir }),

    syncFromSidecar: async () => {
      const dir = get().projectDir;
      if (!dir) return;
      try {
        const loaded = await sidecarClient.loadProject(dir);
        const urls: Record<string, string> = { ...get().localMediaUrls };
        loaded.media_pool.forEach((asset) => {
          if (asset.source_path && asset.source_path.startsWith("/")) {
            urls[asset.id] = `${SIDECAR_BASE_URL}/api/media/stream?path=${encodeURIComponent(asset.source_path)}`;
          }
        });
        set({
          project: loaded,
          localMediaUrls: urls,
          dirty: false,
          sidecarConnected: true,
          lastSyncedAt: new Date().toISOString(),
          statusMessage: `Loaded ${loaded.name} (${loaded.media_pool.length} media)`,
        });
      } catch (err) {
        const msg = (err as Error)?.message || "Sidecar offline";
        set({
          sidecarConnected: !msg.includes("Load failed") && !msg.includes("Failed to fetch"),
          statusMessage: `Load failed: ${msg}`,
        });
      }
    },

    saveToSidecar: async () => {
      const { projectDir, project } = get();
      if (!projectDir) {
        set({ statusMessage: "Saved in memory (connect project folder for disk sync)" });
        return;
      }
      try {
        await sidecarClient.saveProject(projectDir, project);
        set({
          dirty: false,
          sidecarConnected: true,
          lastSyncedAt: new Date().toISOString(),
          statusMessage: "Synced to project.json",
        });
      } catch (err) {
        set({ statusMessage: `Sidecar offline: ${(err as Error).message}` });
      }
    },

    createAIReference: async () => {
      const { selectedTrack, selectedClipId, inPointSec, outPointSec, playheadSec, pickedPointPct, project, projectDir } = get();
      const clip = selectedTrack
        ? project.tracks[selectedTrack].find((c) => c.id === selectedClipId) ?? null
        : null;
      const inSec = inPointSec ?? clip?.start_sec ?? playheadSec;
      const outSec = outPointSec ?? clip?.end_sec ?? Number((playheadSec + 2.0).toFixed(2));
      const ptPart = pickedPointPct ? ` pt=(${pickedPointPct[0]}%,${pickedPointPct[1]}%)` : "";
      const refTag = `@neuvinci[${selectedTrack ?? "TL"}:${selectedClipId ?? "range"} @ ${inSec.toFixed(2)}s-${outSec.toFixed(2)}s${ptPart}]`;

      const selection: ActiveSelection = {
        updated_at: new Date().toISOString(),
        clip_id: selectedClipId,
        track: selectedTrack,
        in_sec: inSec,
        out_sec: outSec,
        point_pct: pickedPointPct,
        transcript_slice: clip?.caption?.text ?? null,
        frame_snapshot_path: null,
        reference_tag: refTag,
      };

      if (projectDir) {
        try {
          await sidecarClient.writeSelection(projectDir, selection);
        } catch {
          // Still copy tag cleanly even if sidecar isn't running
        }
      }
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(refTag).catch(() => undefined);
      }
      set({
        lastAIReferenceTag: refTag,
        statusMessage: `AI Reference ready: ${refTag}`,
      });
      return selection;
    },

    setStatusMessage: (statusMessage) => set({ statusMessage }),
  };
});
