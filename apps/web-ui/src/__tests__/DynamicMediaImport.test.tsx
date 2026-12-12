import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { EditPage } from "../pages/EditPage";
import { createEmptyProject, useTimelineStore } from "../store/timelineStore";

describe("Dynamic Raw Footage Workflow (Zero Static Demo Files)", () => {
  beforeEach(() => {
    useTimelineStore.setState({
      project: createEmptyProject(),
      projectDir: null,
      localMediaUrls: {},
      activePage: "edit",
      playheadSec: 0,
      selectedTrack: null,
      selectedClipId: null,
      past: [],
      future: [],
    });
  });

  it("boots completely clean with zero static files and dynamically imports raw video onto V1", async () => {
    const createUrlSpy = vi.fn(() => "blob:http://localhost/raw-take-01");
    (URL as unknown as { createObjectURL: typeof createUrlSpy }).createObjectURL = createUrlSpy;

    render(<EditPage />);

    // Clean empty states on boot
    expect(useTimelineStore.getState().project.media_pool).toHaveLength(0);
    expect(useTimelineStore.getState().project.tracks.V1).toHaveLength(0);
    expect(screen.getByTestId("rv-empty-media-pool")).toBeTruthy();

    // Dynamically import a real raw footage file
    const rawFile = new File(["mock-video-bytes"], "MyRawFootage.mov", { type: "video/quicktime" });
    const input = screen.getByTestId("rv-import-file-input") as HTMLInputElement;
    fireEvent.change(input, { target: { files: [rawFile] } });

    await waitFor(
      () => {
        const state = useTimelineStore.getState();
        expect(state.project.media_pool).toHaveLength(1);
        expect(state.project.media_pool[0].source_path).toBe("MyRawFootage.mov");
        expect(state.project.tracks.V1).toHaveLength(1);
      },
      { timeout: 2500 }
    );

    expect(screen.getByTestId("viewer-live-video")).toBeTruthy();
  });
});
