/**
 * Zustand Timeline & Project Store with Undo/Redo and 100% Human-AI Control Parity.
 * Every mutation updates `project` cleanly and can sync 2-way with `project.json` via FastAPI.
 */

import { create } from "zustand";
import { sidecarClient } from "../api/sidecarClient";
import type {
  ActiveSelection,
  CaptionStyle,
  LayoutMode,
  NeuVinciProject,
  TimelineClip,
  TrackName,
} from "../types/project";

export type EditTool = "select" | "trim" | "blade";
export type WorkspacePage = "edit" | "color" | "fairlight" | "deliver";
export type InspectorTab = "video" | "audio" | "captions";

export interface TrackUIState {
  muted: boolean;
  solo: boolean;
  locked: boolean;
}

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

function cloneProject(p: NeuVinciProject): NeuVinciProject {
  return JSON.parse(JSON.stringify(p)) as NeuVinciProject;
}

export interface TimelineStoreState {
  projectDir: string | null;
  project: NeuVinciProject;
  dirty: boolean;
  sidecarConnected: boolean;
  lastSyncedAt: string | null;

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
  loopPlayback: boolean;
  playheadSec: number;
  inPointSec: number | null;
  outPointSec: number | null;
  pixelsPerSec: number;
  viewerZoomPct: number;
  pickedPointPct: [number, number] | null;

  selectedTrack: TrackName | null;
  selectedClipId: string | null;
  trackUI: Record<TrackName, TrackUIState>;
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
  toggleLoop: () => void;
  setPlayhead: (sec: number) => void;
  setInPoint: (sec: number | null) => void;
  setOutPoint: (sec: number | null) => void;
  setPixelsPerSec: (pps: number) => void;
  setViewerZoomPct: (pct: number) => void;
  setPickedPointPct: (pt: [number, number] | null) => void;
  selectClip: (track: TrackName | null, clipId: string | null) => void;
  toggleTrackFlag: (track: TrackName, flag: keyof TrackUIState) => void;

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
  moveClip: (track: TrackName, clipId: string, newStartSec: number) => void;
  splitClipAtPlayhead: () => boolean;
  deleteSelectedClip: () => boolean;
  addMediaToTrack: (mediaId: string, track?: TrackName) => void;
  addMarkerAtPlayhead: (label?: string) => void;

  undo: () => void;
  redo: () => void;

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
    project: createDemoProject(),
    dirty: false,
    sidecarConnected: false,
    lastSyncedAt: null,

    activePage: "edit",
    activeTool: "select",
    inspectorTab: "video",
    showInspector: true,
    showAIDrawer: false,
    showEffectsToolbox: true,
    snapping: true,
    proxyMode: true,
    isPlaying: false,
    loopPlayback: false,
    playheadSec: 4.2,
    inPointSec: null,
    outPointSec: null,
    pixelsPerSec: 48,
    viewerZoomPct: 52,
    pickedPointPct: null,

    selectedTrack: "V1",
    selectedClipId: "v1_seg_001",
    trackUI: { ...DEFAULT_TRACK_UI },
    lastAIReferenceTag: null,
    statusMessage: "Ready (Cool Mode · 720p Proxy)",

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
    setPlaying: (isPlaying) => set({ isPlaying }),
    toggleLoop: () => set((s) => ({ loopPlayback: !s.loopPlayback })),
    setPlayhead: (sec) => set({ playheadSec: Math.max(0, Number(sec.toFixed(3))) }),
    setInPoint: (inPointSec) => set({ inPointSec }),
    setOutPoint: (outPointSec) => set({ outPointSec }),
    setPixelsPerSec: (pps) => set({ pixelsPerSec: Math.max(16, Math.min(180, pps)) }),
    setViewerZoomPct: (pct) => set({ viewerZoomPct: Math.max(25, Math.min(200, pct)) }),
    setPickedPointPct: (pickedPointPct) => set({ pickedPointPct }),
    selectClip: (selectedTrack, selectedClipId) => set({ selectedTrack, selectedClipId }),

    toggleTrackFlag: (track, flag) =>
      set((s) => ({
        trackUI: {
          ...s.trackUI,
          [track]: { ...s.trackUI[track], [flag]: !s.trackUI[track][flag] },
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

    deleteSelectedClip: () => {
      const { selectedTrack, selectedClipId, trackUI } = get();
      if (!selectedTrack || !selectedClipId || trackUI[selectedTrack].locked) return false;
      commit((draft) => {
        draft.tracks[selectedTrack] = draft.tracks[selectedTrack].filter((c) => c.id !== selectedClipId);
      }, `Deleted ${selectedClipId}`);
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

    setProjectDir: (projectDir) => set({ projectDir }),

    syncFromSidecar: async () => {
      const dir = get().projectDir;
      if (!dir) return;
      try {
        const loaded = await sidecarClient.loadProject(dir);
        set({
          project: loaded,
          dirty: false,
          sidecarConnected: true,
          lastSyncedAt: new Date().toISOString(),
        });
      } catch {
        set({ sidecarConnected: false });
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
