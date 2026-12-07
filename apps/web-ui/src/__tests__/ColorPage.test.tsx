import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { EditPage } from "../pages/EditPage";
import { useTimelineStore } from "../store/timelineStore";

describe("ColorPage (Phase 2A Resolve 21 Color Workspace)", () => {
  beforeEach(() => {
    useTimelineStore.setState({ activePage: "color" });
  });

  it("renders 7-node serial graph, color wheels, and applies Facecam Pro preset", () => {
    render(<EditPage />);
    expect(screen.getByTestId("neuvinci-color-page")).toBeTruthy();
    expect(screen.getByTestId("color-node-graph")).toBeTruthy();

    for (const node of ["denoise", "wb", "wheels", "skin_tone", "lut", "cas", "vignette"]) {
      expect(screen.getByTestId(`color-node-${node}`)).toBeTruthy();
    }

    fireEvent.click(screen.getByTestId("color-preset-facecam_pro"));
    const colorNodes = useTimelineStore.getState().project.color_nodes as Record<string, unknown>;
    expect(colorNodes.preset).toBe("facecam_pro");
  });

  it("adjusts contrast slider and toggles Before/After split-screen", () => {
    render(<EditPage />);
    const contrastSlider = screen.getByLabelText("Color Contrast") as HTMLInputElement;
    fireEvent.change(contrastSlider, { target: { value: "1.25" } });
    const wheels = (useTimelineStore.getState().project.color_nodes as { wheels: { contrast: number } }).wheels;
    expect(wheels.contrast).toBe(1.25);

    const splitBtn = screen.getByTestId("toggle-split-compare");
    expect(splitBtn.textContent).toContain("ON");
    fireEvent.click(splitBtn);
    expect(splitBtn.textContent).toContain("OFF");
  });
});
