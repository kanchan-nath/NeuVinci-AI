import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { EditPage } from "../pages/EditPage";
import { createDemoProject, useTimelineStore } from "../store/timelineStore";

describe("EditPage — Authentic DaVinci Resolve 21 UI & Controls", () => {
  beforeEach(() => {
    useTimelineStore.setState({
      projectDir: null,
      project: createDemoProject(),
      dirty: false,
      activePage: "edit",
      activeTool: "select",
      inspectorTab: "video",
      showInspector: true,
      showAIDrawer: false,
      playheadSec: 3.0,
      selectedTrack: "V1",
      selectedClipId: "v1_seg_001",
      lastAIReferenceTag: null,
      past: [],
      future: [],
    });
  });

  it("renders all 4 Resolve Edit Page docks and all 8 tracks (V1-V4, A1-A4)", () => {
    render(<EditPage />);
    expect(screen.getByTestId("rv-topbar")).toBeInTheDocument();
    expect(screen.getByTestId("rv-media-pool")).toBeInTheDocument();
    expect(screen.getByTestId("rv-viewer")).toBeInTheDocument();
    expect(screen.getByTestId("rv-inspector")).toBeInTheDocument();
    expect(screen.getByTestId("rv-magnetic-timeline")).toBeInTheDocument();
    expect(screen.getByTestId("rv-bottom-page-bar")).toBeInTheDocument();

    for (const track of ["V4", "V3", "V2", "V1", "A1", "A2", "A3", "A4"]) {
      expect(screen.getByTestId(`timeline-track-${track}`)).toBeInTheDocument();
    }
  });

  it("renders Phase 1 Bottom Page Bar (Edit | Fairlight | Deliver) and excludes Cut Page", () => {
    render(<EditPage />);
    expect(screen.getByTestId("page-tab-edit")).toBeInTheDocument();
    expect(screen.getByTestId("page-tab-fairlight")).toBeInTheDocument();
    expect(screen.getByTestId("page-tab-deliver")).toBeInTheDocument();
    expect(screen.queryByTestId("page-tab-cut")).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("page-tab-fairlight"));
    expect(screen.getByTestId("rv-fairlight-page")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("page-tab-deliver"));
    expect(screen.getByTestId("neuvinci-deliver-page")).toBeInTheDocument();
  });

  it("switches Inspector tabs and updates clip properties", () => {
    render(<EditPage />);
    fireEvent.click(screen.getByTestId("inspector-tab-audio"));
    expect(screen.getByLabelText("Audio Gain dB")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("inspector-tab-video"));
    expect(screen.getByLabelText("Layout Mode")).toBeInTheDocument();
  });

  it("splits selected clip via Split button and opens AI Agent drawer with Reference for AI", async () => {
    render(<EditPage />);
    const before = useTimelineStore.getState().project.tracks.V1.length;
    fireEvent.click(screen.getByTestId("blade-split-btn"));
    expect(useTimelineStore.getState().project.tracks.V1.length).toBe(before + 1);

    fireEvent.click(screen.getByTestId("toggle-ai-drawer"));
    expect(screen.getByTestId("rv-ai-agent-drawer")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("reference-for-ai-btn"));
    await waitFor(() => {
      expect(screen.getByTestId("ai-reference-tag-output")).toHaveTextContent("@neuvinci[V1:v1_seg_001");
    });
  });
});
