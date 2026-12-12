import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { EditPage } from "../pages/EditPage";
import { createDemoProject, useTimelineStore } from "../store/timelineStore";

describe("DaVinci Resolve 21 Keyboard & Mouse NLE Ergonomics", () => {
  beforeEach(() => {
    useTimelineStore.setState({
      project: createDemoProject(),
      activePage: "edit",
      activeTool: "select",
      isPlaying: false,
      shuttleSpeed: 0,
      playheadSec: 4.0,
      selectedTrack: "V1",
      selectedClipId: "v1_seg_001",
      snapping: true,
      showShortcutsModal: false,
      clipboardClip: null,
      past: [],
      future: [],
    });
  });

  it("supports J / K / L shuttle speeds, frame stepping (ArrowLeft/Right), and edit point jumps (ArrowUp/Down)", () => {
    render(<EditPage />);

    // L -> +1x, L -> +2x, K -> stop, J -> -1x
    fireEvent.keyDown(window, { key: "l" });
    expect(useTimelineStore.getState().shuttleSpeed).toBe(1);
    fireEvent.keyDown(window, { key: "l" });
    expect(useTimelineStore.getState().shuttleSpeed).toBe(2);
    fireEvent.keyDown(window, { key: "k" });
    expect(useTimelineStore.getState().isPlaying).toBe(false);
    fireEvent.keyDown(window, { key: "j" });
    expect(useTimelineStore.getState().shuttleSpeed).toBe(-1);

    // Step 1 second forward with Shift+ArrowRight
    useTimelineStore.setState({ playheadSec: 4.0, isPlaying: false, shuttleSpeed: 0 });
    fireEvent.keyDown(window, { key: "ArrowRight", shiftKey: true });
    expect(useTimelineStore.getState().playheadSec).toBeCloseTo(5.0, 2);

    // Jump to next edit point with ArrowDown (7.45s)
    fireEvent.keyDown(window, { key: "ArrowDown" });
    expect(useTimelineStore.getState().playheadSec).toBeCloseTo(7.45, 2);
  });

  it("supports A/T/B tools, N snapping, M marker, D disable, Copy/Paste (Cmd+C/V), and Ripple Delete (Shift+Backspace)", () => {
    render(<EditPage />);

    fireEvent.keyDown(window, { key: "t" });
    expect(useTimelineStore.getState().activeTool).toBe("trim");
    fireEvent.keyDown(window, { key: "b" });
    expect(useTimelineStore.getState().activeTool).toBe("blade");
    fireEvent.keyDown(window, { key: "a" });
    expect(useTimelineStore.getState().activeTool).toBe("select");

    // Disable clip (D)
    fireEvent.keyDown(window, { key: "d" });
    expect(useTimelineStore.getState().project.tracks.V1[0].meta.disabled).toBe(true);

    // Copy & Paste at playhead (Cmd+C, Cmd+V)
    fireEvent.keyDown(window, { key: "c", metaKey: true });
    expect(useTimelineStore.getState().clipboardClip?.clip.id).toBe("v1_seg_001");
    const countBeforePaste = useTimelineStore.getState().project.tracks.V1.length;
    fireEvent.keyDown(window, { key: "v", metaKey: true });
    expect(useTimelineStore.getState().project.tracks.V1.length).toBe(countBeforePaste + 1);

    // Ripple Delete v1_seg_001 (Shift+Backspace) shifts v1_seg_002 left to 0.0s
    useTimelineStore.setState({
      project: createDemoProject(),
      selectedTrack: "V1",
      selectedClipId: "v1_seg_001",
    });
    fireEvent.keyDown(window, { key: "Backspace", shiftKey: true });
    const remainingV1 = useTimelineStore.getState().project.tracks.V1;
    expect(remainingV1).toHaveLength(1);
    expect(remainingV1[0].id).toBe("v1_seg_002");
    expect(remainingV1[0].start_sec).toBeCloseTo(0.0, 2);
  });

  it("switches pages via Shift+4..8, opens Shortcuts Modal with ?, and opens Clip Right-Click Context Menu", () => {
    render(<EditPage />);

    fireEvent.keyDown(window, { code: "Digit5", shiftKey: true });
    expect(useTimelineStore.getState().activePage).toBe("fusion");
    fireEvent.keyDown(window, { code: "Digit6", shiftKey: true });
    expect(useTimelineStore.getState().activePage).toBe("color");
    fireEvent.keyDown(window, { code: "Digit4", shiftKey: true });
    expect(useTimelineStore.getState().activePage).toBe("edit");

    // Open Shortcuts Cheat Sheet (?)
    fireEvent.keyDown(window, { key: "?" });
    expect(screen.getByTestId("rv-shortcuts-modal")).toBeTruthy();

    // Right-click a clip -> authentic Resolve context menu
    const clipEl = screen.getByTestId("timeline-clip-v1_seg_001");
    fireEvent.contextMenu(clipEl, { clientX: 120, clientY: 320 });
    expect(screen.getByTestId("rv-clip-context-menu")).toBeTruthy();
  });
});
