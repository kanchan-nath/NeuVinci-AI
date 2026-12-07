import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { EditPage } from "../pages/EditPage";
import { createDemoProject, useTimelineStore } from "../store/timelineStore";

describe("FairlightPage — Resolve 21 Mixer, Voice DSP Rack & -14 LUFS Parity", () => {
  beforeEach(() => {
    useTimelineStore.setState({
      projectDir: null,
      project: createDemoProject(),
      dirty: false,
      activePage: "fairlight",
      past: [],
      future: [],
    });
  });

  it("renders A1-A4 audio waveform lanes, Mixer strips (A1-A4 + Bus 1), and DSP rack", () => {
    render(<EditPage />);
    expect(screen.getByTestId("rv-fairlight-page")).toBeInTheDocument();
    expect(screen.getByTestId("fairlight-mixer")).toBeInTheDocument();
    expect(screen.getByTestId("fairlight-dsp-rack")).toBeInTheDocument();

    for (const track of ["A1", "A2", "A3", "A4"]) {
      expect(screen.getByTestId(`fairlight-lane-${track}`)).toBeInTheDocument();
      expect(screen.getByTestId(`mixer-strip-${track}`)).toBeInTheDocument();
    }
    expect(screen.getByTestId("mixer-strip-BUS1")).toBeInTheDocument();
  });

  it("updates audio_master_chain (A1 Denoise/HPF and A4 Auto-Ducking) with 2-way parity", () => {
    render(<EditPage />);
    fireEvent.change(screen.getByLabelText("AI Denoise Engine"), { target: { value: "rnnoise" } });
    fireEvent.change(screen.getByLabelText("High-Pass Filter Hz"), { target: { value: "100" } });
    fireEvent.click(screen.getByTestId("fairlight-ducking-toggle"));

    const chain = useTimelineStore.getState().project.audio_master_chain;
    expect(chain.A1.denoise).toBe("rnnoise");
    expect(chain.A1.hpf_hz).toBe(100);
    expect(chain.A4.auto_ducking).toBe(false);

    // 1-Click -14 LUFS Master button resets to YouTube broadcast standard
    fireEvent.click(screen.getByTestId("fairlight-master-lufs-btn"));
    const mastered = useTimelineStore.getState().project;
    expect(mastered.settings.loudness_target_lufs).toBe(-14);
    expect(mastered.audio_master_chain.A1.denoise).toBe("deepfilternet");
    expect(mastered.audio_master_chain.A1.hpf_hz).toBe(80);
  });
});
