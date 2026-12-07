import { beforeEach, describe, expect, it } from "vitest";
import { createDemoProject, useTimelineStore } from "../store/timelineStore";

describe("timelineStore — Undo/Redo, Blade Split & Human-AI Parity", () => {
  beforeEach(() => {
    useTimelineStore.setState({
      projectDir: null,
      project: createDemoProject(),
      dirty: false,
      past: [],
      future: [],
      playheadSec: 4.0,
      selectedTrack: "V1",
      selectedClipId: "v1_seg_001",
      pickedPointPct: null,
      lastAIReferenceTag: null,
      trackUI: {
        V4: { muted: false, solo: false, locked: false },
        V3: { muted: false, solo: false, locked: false },
        V2: { muted: false, solo: false, locked: false },
        V1: { muted: false, solo: false, locked: false },
        A1: { muted: false, solo: false, locked: false },
        A2: { muted: false, solo: false, locked: false },
        A3: { muted: false, solo: false, locked: false },
        A4: { muted: false, solo: false, locked: false },
      },
    });
  });

  it("enforces reference_only link_mode on all media_pool assets", () => {
    const assets = useTimelineStore.getState().project.media_pool;
    expect(assets.length).toBeGreaterThan(0);
    for (const asset of assets) {
      expect(asset.link_mode).toBe("reference_only");
    }
  });

  it("splits a V1 clip at playhead and supports full Undo/Redo", () => {
    const initialCount = useTimelineStore.getState().project.tracks.V1.length;
    useTimelineStore.getState().setPlayhead(3.5);
    const didSplit = useTimelineStore.getState().splitClipAtPlayhead();
    expect(didSplit).toBe(true);
    expect(useTimelineStore.getState().project.tracks.V1.length).toBe(initialCount + 1);
    expect(useTimelineStore.getState().dirty).toBe(true);

    useTimelineStore.getState().undo();
    expect(useTimelineStore.getState().project.tracks.V1.length).toBe(initialCount);

    useTimelineStore.getState().redo();
    expect(useTimelineStore.getState().project.tracks.V1.length).toBe(initialCount + 1);
  });

  it("prevents splitting or deleting clips on a locked track", () => {
    useTimelineStore.getState().toggleTrackFlag("V1", "locked");
    expect(useTimelineStore.getState().splitClipAtPlayhead()).toBe(false);
    expect(useTimelineStore.getState().deleteSelectedClip()).toBe(false);
  });

  it("updates Video Transform, Audio Gain, and V3 Caption properties cleanly", () => {
    const store = useTimelineStore.getState();
    store.updateClipTransform("V1", "v1_seg_001", { scale: 1.35, layout_mode: "vertical-follow" });
    store.updateClipAudio("A1", "a1_seg_001", { gain_db: -3.5, muted: true });
    store.updateClipCaption("V3", "cap_0001", { text: "Updated Hook", style: "highlight" });

    const next = useTimelineStore.getState().project;
    expect(next.tracks.V1[0].transform.scale).toBe(1.35);
    expect(next.tracks.V1[0].transform.layout_mode).toBe("vertical-follow");
    expect(next.tracks.A1[0].audio.gain_db).toBe(-3.5);
    expect(next.tracks.A1[0].audio.muted).toBe(true);
    expect(next.tracks.V3[0].caption?.text).toBe("Updated Hook");
    expect(next.tracks.V3[0].caption?.style).toBe("highlight");
  });

  it("generates Mode 1 AI Reference selection payload with (x%, y%) coordinates", async () => {
    useTimelineStore.getState().setPickedPointPct([48.5, 62.0]);
    const selection = await useTimelineStore.getState().createAIReference();
    expect(selection.track).toBe("V1");
    expect(selection.clip_id).toBe("v1_seg_001");
    expect(selection.point_pct).toEqual([48.5, 62.0]);
    expect(selection.reference_tag).toContain("@neuvinci[V1:v1_seg_001");
    expect(selection.reference_tag).toContain("pt=(48.5%,62%)");
  });
});
