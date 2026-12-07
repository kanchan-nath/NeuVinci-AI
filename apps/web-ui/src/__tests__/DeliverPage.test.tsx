import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { EditPage } from "../pages/EditPage";
import { useTimelineStore } from "../store/timelineStore";

describe("DeliverPage (Chunk 1D Resolve 21 Export & 48h Cache Janitor)", () => {
  beforeEach(() => {
    useTimelineStore.setState({ activePage: "deliver" });
  });

  it("renders Resolve 21 Deliver workspace and switches between YouTube Shorts and 2K Long-Form presets", () => {
    render(<EditPage />);
    expect(screen.getByTestId("neuvinci-deliver-page")).toBeTruthy();

    const filenameInput = screen.getByLabelText("Export File Name") as HTMLInputElement;
    expect(filenameInput.value).toBe("Shorts_Export_1080p.mp4");

    fireEvent.click(screen.getByTestId("preset-yt_2k_16x9"));
    expect(filenameInput.value).toBe("YouTube_2K_Master.mp4");

    // Toggle thermal profile to Max Speed (reflected in both button and live output summary)
    fireEvent.click(screen.getByTestId("thermal-max"));
    expect(screen.getAllByText(/Max Speed/i).length).toBeGreaterThanOrEqual(2);
  });

  it("queues a render job and toggles 48h cache pin protection", () => {
    render(<EditPage />);
    fireEvent.click(screen.getByTestId("add-to-render-queue"));
    expect(screen.getAllByTestId("render-queue-item")).toHaveLength(1);

    fireEvent.click(screen.getByTestId("render-all-btn"));
    expect(screen.getByText("Completed")).toBeTruthy();

    const pinBtn = screen.getByTestId("toggle-cache-pin");
    expect(pinBtn.textContent).toContain("Pin Project Cache");
    fireEvent.click(pinBtn);
    expect(useTimelineStore.getState().project.cache_meta.pinned).toBe(true);
    expect(pinBtn.textContent).toContain("Unpin Project Cache");
  });
});
