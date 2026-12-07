import React, { useState } from "react";
import { Activity, Sliders, Sparkles, Volume2 } from "lucide-react";
import { useTimelineStore } from "../store/timelineStore";
import type { TrackName } from "../types/project";

const AUDIO_CHANNELS: Array<{ track: TrackName; label: string; color: string }> = [
  { track: "A1", label: "Audio 1 (Voice)", color: "#4cb592" },
  { track: "A2", label: "Audio 2 (SFX)", color: "#5ba689" },
  { track: "A3", label: "Audio 3 (SFX)", color: "#5ba689" },
  { track: "A4", label: "Audio 4 (BGM)", color: "#3d8f75" },
];

export const FairlightPage: React.FC = () => {
  const {
    project,
    trackUI,
    playheadSec,
    toggleTrackFlag,
    updateA1Chain,
    updateA4Chain,
    setLoudnessTargetLufs,
    setStatusMessage,
  } = useTimelineStore();

  const [channelGain, setChannelGain] = useState<Record<string, number>>({
    A1: 0,
    A2: -6,
    A3: -8,
    A4: project.audio_master_chain.A4.duck_db,
    BUS1: 0,
  });

  const a1 = project.audio_master_chain.A1;
  const a4 = project.audio_master_chain.A4;

  return (
    <main
      data-testid="rv-fairlight-page"
      style={{
        flex: 1,
        display: "flex",
        minHeight: 0,
        background: "var(--rv-bg-app)",
        overflow: "hidden",
      }}
    >
      {/* Left: Zoomable Audio Waveform Timeline + Voice DSP / EQ Studio */}
      <div style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, overflow: "hidden" }}>
        {/* Fairlight Header Bar */}
        <div
          style={{
            height: "var(--rv-subbar-h)",
            background: "var(--rv-bg-header)",
            borderBottom: "1px solid var(--rv-border-outer)",
            padding: "0 10px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <span style={{ fontWeight: 600, fontSize: 11.5 }}>
            Fairlight Audio Studio · {project.settings.loudness_target_lufs} LUFS Target
          </span>
          <div style={{ display: "flex", gap: 6 }}>
            <button
              className="rv-btn"
              data-testid="fairlight-analyze-btn"
              onClick={() =>
                setStatusMessage("Audio Analyzer: -14.2 LUFS · Peak -1.1 dB · Noise Floor -58 dB")
              }
            >
              <Activity size={12} />
              <span>AI Audio Analyze</span>
            </button>
            <button
              className="rv-btn rv-btn-accent"
              data-testid="fairlight-master-lufs-btn"
              onClick={() => {
                setLoudnessTargetLufs(-14.0);
                updateA1Chain({ hpf_hz: 80, limiter_db: -1.0, denoise: "deepfilternet" });
              }}
            >
              <Sparkles size={12} />
              <span>1-Click -14 LUFS Master</span>
            </button>
          </div>
        </div>

        {/* Zoomable Waveform Lanes (A1-A4 + Auto-Ducking Envelope on A4) */}
        <div
          style={{
            flex: 1,
            background: "var(--rv-bg-timeline)",
            borderBottom: "1px solid var(--rv-border-outer)",
            overflowY: "auto",
            padding: 8,
            display: "flex",
            flexDirection: "column",
            gap: 6,
          }}
        >
          {AUDIO_CHANNELS.map(({ track, label, color }) => {
            const clips = project.tracks[track];
            const ui = trackUI[track];
            return (
              <div
                key={track}
                data-testid={`fairlight-lane-${track}`}
                style={{
                  height: 54,
                  background: "var(--rv-bg-panel-deep)",
                  border: "1px solid var(--rv-border-hairline)",
                  display: "flex",
                  alignItems: "stretch",
                  opacity: ui.muted ? 0.4 : 1,
                }}
              >
                <div
                  style={{
                    width: 132,
                    borderRight: "1px solid var(--rv-border-outer)",
                    padding: "6px 8px",
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "space-between",
                    background: "var(--rv-bg-header)",
                  }}
                >
                  <span style={{ fontWeight: 600, fontSize: 10.5 }}>{label}</span>
                  <span style={{ fontSize: 9.5, fontFamily: "var(--rv-font-mono)", color: "var(--rv-text-muted)" }}>
                    {clips.length} clip{clips.length === 1 ? "" : "s"} · {channelGain[track]} dB
                  </span>
                </div>
                <div style={{ flex: 1, position: "relative", overflow: "hidden", padding: "4px 6px" }}>
                  <svg width="100%" height="100%" preserveAspectRatio="none">
                    {Array.from({ length: 64 }).map((_, i) => {
                      const amp = clips.length > 0 ? 8 + ((i * 19 + track.charCodeAt(1) * 11) % 30) : 2;
                      return (
                        <rect
                          key={i}
                          x={`${(i / 64) * 100}%`}
                          y={22 - amp / 2}
                          width="1.1%"
                          height={amp}
                          fill={color}
                          opacity={0.75}
                        />
                      );
                    })}
                    {/* Auto-Ducking Volume Envelope on A4 */}
                    {track === "A4" && a4.auto_ducking && (
                      <polyline
                        fill="none"
                        stroke="#e04138"
                        strokeWidth="1.5"
                        points="0,8 40,28 240,28 270,10 380,28 560,28 600,12"
                      />
                    )}
                  </svg>
                  <div
                    style={{
                      position: "absolute",
                      top: 0,
                      bottom: 0,
                      left: `${Math.min(96, playheadSec * 4)}%`,
                      width: 1.5,
                      background: "var(--rv-red)",
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        {/* Bottom Voice DSP & Parametric EQ Rack (Matched to Resolve 21 Screenshot 2 EQ Grid) */}
        <div
          data-testid="fairlight-dsp-rack"
          style={{
            height: 215,
            background: "var(--rv-bg-panel)",
            padding: 10,
            display: "grid",
            gridTemplateColumns: "1.1fr 1.2fr 0.9fr",
            gap: 10,
          }}
        >
          {/* Voice Cleanup (Audacity/DeepFilterNet) */}
          <div
            style={{
              background: "var(--rv-bg-panel-deep)",
              border: "1px solid var(--rv-border-hairline)",
              padding: 8,
              display: "flex",
              flexDirection: "column",
              gap: 8,
            }}
          >
            <div style={{ fontWeight: 600, fontSize: 11, display: "flex", alignItems: "center", gap: 5 }}>
              <Sliders size={12} />
              <span>A1 Voice Cleanup &amp; Gate</span>
            </div>

            <label style={{ display: "grid", gridTemplateColumns: "82px 1fr", alignItems: "center", gap: 6 }}>
              <span style={{ color: "var(--rv-text-secondary)" }}>AI Denoise</span>
              <select
                aria-label="AI Denoise Engine"
                className="rv-input"
                value={a1.denoise}
                onChange={(e) =>
                  updateA1Chain({ denoise: e.target.value as "deepfilternet" | "rnnoise" | "none" })
                }
              >
                <option value="deepfilternet">DeepFilterNet (Offline)</option>
                <option value="rnnoise">RNNoise (Ultra-Light)</option>
                <option value="none">Off</option>
              </select>
            </label>

            <label style={{ display: "grid", gridTemplateColumns: "82px 1fr 44px", alignItems: "center", gap: 6 }}>
              <span style={{ color: "var(--rv-text-secondary)" }}>High-Pass Hz</span>
              <input
                aria-label="High-Pass Filter Hz"
                type="range"
                className="rv-slider"
                min={20}
                max={200}
                step={5}
                value={a1.hpf_hz}
                onChange={(e) => updateA1Chain({ hpf_hz: Number(e.target.value) })}
              />
              <span style={{ fontFamily: "var(--rv-font-mono)", fontSize: 10.5 }}>{a1.hpf_hz}Hz</span>
            </label>

            <label style={{ display: "grid", gridTemplateColumns: "82px 1fr 44px", alignItems: "center", gap: 6 }}>
              <span style={{ color: "var(--rv-text-secondary)" }}>Hard Limiter</span>
              <input
                aria-label="Hard Limiter dB"
                type="range"
                className="rv-slider"
                min={-6}
                max={0}
                step={0.1}
                value={a1.limiter_db}
                onChange={(e) => updateA1Chain({ limiter_db: Number(e.target.value) })}
              />
              <span style={{ fontFamily: "var(--rv-font-mono)", fontSize: 10.5 }}>{a1.limiter_db}dB</span>
            </label>
          </div>

          {/* Resolve-style Parametric Equalizer Grid */}
          <div
            style={{
              background: "var(--rv-bg-panel-deep)",
              border: "1px solid var(--rv-border-hairline)",
              padding: 8,
              display: "flex",
              flexDirection: "column",
              gap: 6,
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 600, fontSize: 11 }}>
              <span>Parametric Equalizer (A1)</span>
              <span style={{ fontFamily: "var(--rv-font-mono)", fontSize: 10, color: "var(--rv-text-muted)" }}>
                80Hz HPF · +2.5dB @ 3.2kHz
              </span>
            </div>
            <div
              style={{
                flex: 1,
                background: "#17181b",
                border: "1px solid #2e3038",
                position: "relative",
              }}
            >
              <svg width="100%" height="100%" viewBox="0 0 300 120" preserveAspectRatio="none">
                {[30, 60, 90].map((y) => (
                  <line key={y} x1="0" y1={y} x2="300" y2={y} stroke="#2a2d35" strokeWidth="1" />
                ))}
                {[60, 120, 180, 240].map((x) => (
                  <line key={x} x1={x} y1="0" x2={x} y2="120" stroke="#2a2d35" strokeWidth="1" />
                ))}
                <path
                  d="M 0 112 Q 24 62, 55 60 T 120 68 T 205 44 T 275 50 L 300 52"
                  fill="none"
                  stroke="#4cb592"
                  strokeWidth="2"
                />
              </svg>
              <div
                style={{
                  position: "absolute",
                  bottom: 2,
                  left: 6,
                  right: 6,
                  display: "flex",
                  justifyContent: "space-between",
                  fontSize: 9,
                  fontFamily: "var(--rv-font-mono)",
                  color: "var(--rv-text-muted)",
                }}
              >
                <span>62Hz</span>
                <span>250Hz</span>
                <span>1K</span>
                <span>4K</span>
                <span>16K</span>
              </div>
            </div>
          </div>

          {/* A4 Auto-BGM Ducking & Loudness Target */}
          <div
            style={{
              background: "var(--rv-bg-panel-deep)",
              border: "1px solid var(--rv-border-hairline)",
              padding: 8,
              display: "flex",
              flexDirection: "column",
              gap: 8,
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontWeight: 600, fontSize: 11 }}>A4 Auto-BGM Ducking</span>
              <button
                aria-label="Toggle Auto-BGM Ducking"
                data-testid="fairlight-ducking-toggle"
                className={`rv-toggle ${a4.auto_ducking ? "on" : ""}`}
                onClick={() => updateA4Chain({ auto_ducking: !a4.auto_ducking })}
              />
            </div>

            <label style={{ display: "grid", gridTemplateColumns: "66px 1fr 44px", alignItems: "center", gap: 6 }}>
              <span style={{ color: "var(--rv-text-secondary)" }}>Duck dB</span>
              <input
                aria-label="BGM Duck dB"
                type="range"
                className="rv-slider"
                min={-30}
                max={-4}
                step={1}
                value={a4.duck_db}
                onChange={(e) => updateA4Chain({ duck_db: Number(e.target.value) })}
              />
              <span style={{ fontFamily: "var(--rv-font-mono)", fontSize: 10.5 }}>{a4.duck_db}dB</span>
            </label>

            <label style={{ display: "grid", gridTemplateColumns: "66px 1fr 44px", alignItems: "center", gap: 6 }}>
              <span style={{ color: "var(--rv-text-secondary)" }}>LUFS</span>
              <input
                aria-label="Target LUFS"
                type="range"
                className="rv-slider"
                min={-23}
                max={-10}
                step={0.5}
                value={project.settings.loudness_target_lufs}
                onChange={(e) => setLoudnessTargetLufs(Number(e.target.value))}
              />
              <span style={{ fontFamily: "var(--rv-font-mono)", fontSize: 10.5 }}>
                {project.settings.loudness_target_lufs}
              </span>
            </label>
          </div>
        </div>
      </div>

      {/* Right: Authentic DaVinci Resolve 21 Multi-Track Mixer Strips (A1-A4 + Bus 1) */}
      <aside
        data-testid="fairlight-mixer"
        style={{
          width: 310,
          background: "var(--rv-bg-panel)",
          borderLeft: "1px solid var(--rv-border-outer)",
          display: "flex",
          flexDirection: "column",
        }}
      >
        <div
          style={{
            height: "var(--rv-subbar-h)",
            background: "var(--rv-bg-header)",
            borderBottom: "1px solid var(--rv-border-outer)",
            padding: "0 10px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            fontWeight: 600,
          }}
        >
          <span style={{ display: "flex", alignItems: "center", gap: 5 }}>
            <Volume2 size={12} />
            <span>Mixer</span>
          </span>
          <span style={{ fontFamily: "var(--rv-font-mono)", fontSize: 10, color: "var(--rv-meter-green)" }}>
            -14.0 LUFS
          </span>
        </div>

        <div style={{ flex: 1, display: "grid", gridTemplateColumns: "repeat(5, 1fr)", padding: 4, gap: 3 }}>
          {(["A1", "A2", "A3", "A4", "BUS1"] as const).map((ch) => {
            const isBus = ch === "BUS1";
            const ui = !isBus ? trackUI[ch] : { solo: false, muted: false, locked: false };
            const gain = channelGain[ch] ?? 0;
            const meterPct = Math.max(8, Math.min(92, Math.round(((gain + 48) / 60) * 85)));

            return (
              <div
                key={ch}
                data-testid={`mixer-strip-${ch}`}
                style={{
                  background: "var(--rv-bg-panel-deep)",
                  border: "1px solid var(--rv-border-hairline)",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  padding: "6px 3px",
                  gap: 6,
                }}
              >
                <span
                  style={{
                    fontSize: 10,
                    fontWeight: 700,
                    color: isBus ? "#f0f2f6" : "#d4982a",
                    fontFamily: "var(--rv-font-mono)",
                  }}
                >
                  {isBus ? "Bus 1" : ch}
                </span>

                <div style={{ display: "flex", gap: 2 }}>
                  <span style={{ fontSize: 8.5, color: "#4cb592", fontFamily: "var(--rv-font-mono)" }}>EQ</span>
                  <span style={{ fontSize: 8.5, color: "var(--rv-text-muted)", fontFamily: "var(--rv-font-mono)" }}>
                    DY
                  </span>
                </div>

                {!isBus && (
                  <div style={{ display: "flex", gap: 2 }}>
                    <button
                      className={`rv-btn ${ui.solo ? "active" : ""}`}
                      style={{ height: 17, padding: "0 4px", fontSize: 9.5 }}
                      onClick={() => toggleTrackFlag(ch, "solo")}
                    >
                      S
                    </button>
                    <button
                      className={`rv-btn ${ui.muted ? "active" : ""}`}
                      style={{ height: 17, padding: "0 4px", fontSize: 9.5 }}
                      onClick={() => toggleTrackFlag(ch, "muted")}
                    >
                      M
                    </button>
                  </div>
                )}

                <span style={{ fontSize: 9.5, fontFamily: "var(--rv-font-mono)", color: "var(--rv-text-secondary)" }}>
                  {gain.toFixed(1)}
                </span>

                {/* Vertical Fader + Peak Meter */}
                <div style={{ flex: 1, display: "flex", alignItems: "center", gap: 5, minHeight: 160 }}>
                  <input
                    aria-label={`${ch} Fader`}
                    type="range"
                    min={-48}
                    max={12}
                    step={0.5}
                    value={gain}
                    onChange={(e) =>
                      setChannelGain((prev) => ({ ...prev, [ch]: Number(e.target.value) }))
                    }
                    style={{
                      writingMode: "vertical-lr",
                      direction: "rtl",
                      height: 150,
                      width: 14,
                      accentColor: "#9ca2b0",
                    }}
                  />
                  {/* Live Green/Amber Peak Meter */}
                  <div
                    style={{
                      width: 7,
                      height: 150,
                      background: "#121316",
                      border: "1px solid #2e3038",
                      display: "flex",
                      flexDirection: "column",
                      justifyContent: "flex-end",
                    }}
                  >
                    <div
                      style={{
                        width: "100%",
                        height: `${ui.muted ? 0 : meterPct}%`,
                        background: "linear-gradient(to top, #369e57 0%, #42b862 72%, #d4982a 92%, #e04138 100%)",
                      }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </aside>
    </main>
  );
};
