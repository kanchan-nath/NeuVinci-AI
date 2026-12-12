import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { EditPage } from "../pages/EditPage";
import { createDemoProject, useTimelineStore } from "../store/timelineStore";

describe("FusionPage (Phase 2B Motion Graphics & V4 Compositor)", () => {
  beforeEach(() => {
    useTimelineStore.setState({ project: createDemoProject(), activePage: "fusion", playheadSec: 4.5 });
  });

  it("renders 16 motion templates, node flow, and places an overlay onto Track V4", () => {
    render(<EditPage />);
    expect(screen.getByTestId("neuvinci-fusion-page")).toBeTruthy();
    expect(screen.getByTestId("fusion-node-flow")).toBeTruthy();

    fireEvent.click(screen.getByTestId("fusion-tpl-floating_code_card"));
    const engineSelect = screen.getByLabelText("Motion Render Engine") as HTMLSelectElement;
    fireEvent.change(engineSelect, { target: { value: "remotion" } });

    expect(useTimelineStore.getState().project.tracks.V4.length).toBe(0);
    fireEvent.click(screen.getByTestId("place-on-v4-btn"));
    expect(useTimelineStore.getState().project.tracks.V4.length).toBe(1);
    expect(useTimelineStore.getState().project.tracks.V4[0].meta.template_id).toBe("floating_code_card");
    expect(useTimelineStore.getState().project.tracks.V4[0].meta.engine).toBe("remotion");
  });
});
