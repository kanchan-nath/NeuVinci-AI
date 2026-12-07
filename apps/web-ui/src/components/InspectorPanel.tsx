import React from "react";
import { Film, Music, Subtitles } from "lucide-react";
import { useTimelineStore, type InspectorTab } from "../store/timelineStore";
import type { CaptionStyle, LayoutMode } from "../types/project";

export const InspectorPanel: React.FC = () => {
  const {
    project,
    selectedTrack,
    selectedClipId,
    inspectorTab,
    setInspectorTab,
    updateClipTransform,
    updateClipAudio,
    updateClipCaption,
  } = useTimelineStore();

  const clip =
    selectedTrack && selectedClipId
      ? project.tracks[selectedTrack].find((c) => c.id === selectedClipId) ?? null
      : null;

  const tabs: Array<{ id: InspectorTab; label: string; icon: React.ReactNode }> = [
    { id: "video", label: "Video", icon: <Film size={12} /> },
    { id: "audio", label: "Audio", icon: <Music size={12} /> },
    { id: "captions", label: "Captions", icon: <Subtitles size={12} /> },
  ];

  return (
    <aside
      data-testid="rv-inspector"
      style={{
        width: 310,
        background: "var(--rv-bg-panel)",
        borderLeft: "1px solid var(--rv-border-outer)",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
      }}
    >
      {/* Selected Clip Header */}
      <div
        style={{
          height: "var(--rv-subbar-h)",
          background: "var(--rv-bg-header)",
          borderBottom: "1px solid var(--rv-border-outer)",
          padding: "0 10px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          fontSize: 11,
          fontWeight: 600,
        }}
      >
        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {clip?.label ?? "Inspector"}
        </span>
        <span style={{ fontFamily: "var(--rv-font-mono)", fontSize: 10, color: "var(--rv-text-muted)" }}>
          {selectedTrack ?? "—"}
        </span>
      </div>

      {/* Resolve 21 Inspector Tabs with Crimson Underline */}
      <div
        style={{
          display: "flex",
          background: "var(--rv-bg-panel-deep)",
          borderBottom: "1px solid var(--rv-border-outer)",
        }}
      >
        {tabs.map((tab) => {
          const isActive = inspectorTab === tab.id;
          return (
            <button
              key={tab.id}
              data-testid={`inspector-tab-${tab.id}`}
              onClick={() => setInspectorTab(tab.id)}
              style={{
                flex: 1,
                height: 36,
                border: "none",
                background: "transparent",
                color: isActive ? "var(--rv-text-bright)" : "var(--rv-text-secondary)",
                borderBottom: isActive ? "2px solid var(--rv-red)" : "2px solid transparent",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: 2,
                cursor: "pointer",
                fontSize: 10.5,
              }}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Inspector Controls Body */}
      <div style={{ flex: 1, overflowY: "auto", padding: 10, display: "flex", flexDirection: "column", gap: 10 }}>
        {!clip ? (
          <div style={{ color: "var(--rv-text-muted)", fontSize: 11 }}>
            Select a clip on the timeline to edit its Video, Audio, or Caption properties.
          </div>
        ) : inspectorTab === "video" ? (
          <>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <span style={{ fontWeight: 600 }}>Transform</span>
              <span className="rv-toggle on" aria-hidden="true" />
            </div>

            <label style={{ display: "grid", gridTemplateColumns: "74px 1fr 50px", alignItems: "center", gap: 6 }}>
              <span style={{ color: "var(--rv-text-secondary)" }}>Zoom</span>
              <input
                aria-label="Zoom"
                type="range"
                className="rv-slider"
                min={0.5}
                max={3.0}
                step={0.05}
                value={clip.transform.scale}
                onChange={(e) =>
                  selectedTrack && updateClipTransform(selectedTrack, clip.id, { scale: Number(e.target.value) })
                }
              />
              <input
                type="number"
                className="rv-input"
                step={0.05}
                value={clip.transform.scale}
                onChange={(e) =>
                  selectedTrack && updateClipTransform(selectedTrack, clip.id, { scale: Number(e.target.value) })
                }
              />
            </label>

            <label style={{ display: "grid", gridTemplateColumns: "74px 1fr 50px", alignItems: "center", gap: 6 }}>
              <span style={{ color: "var(--rv-text-secondary)" }}>Position X</span>
              <input
                aria-label="Position X"
                type="range"
                className="rv-slider"
                min={-500}
                max={500}
                step={5}
                value={clip.transform.x}
                onChange={(e) =>
                  selectedTrack && updateClipTransform(selectedTrack, clip.id, { x: Number(e.target.value) })
                }
              />
              <input
                type="number"
                className="rv-input"
                value={clip.transform.x}
                onChange={(e) =>
                  selectedTrack && updateClipTransform(selectedTrack, clip.id, { x: Number(e.target.value) })
                }
              />
            </label>

            <label style={{ display: "grid", gridTemplateColumns: "74px 1fr 50px", alignItems: "center", gap: 6 }}>
              <span style={{ color: "var(--rv-text-secondary)" }}>Opacity</span>
              <input
                aria-label="Opacity"
                type="range"
                className="rv-slider"
                min={0}
                max={1}
                step={0.05}
                value={clip.transform.opacity}
                onChange={(e) =>
                  selectedTrack && updateClipTransform(selectedTrack, clip.id, { opacity: Number(e.target.value) })
                }
              />
              <input
                type="number"
                className="rv-input"
                step={0.05}
                value={clip.transform.opacity}
                onChange={(e) =>
                  selectedTrack && updateClipTransform(selectedTrack, clip.id, { opacity: Number(e.target.value) })
                }
              />
            </label>

            <label style={{ display: "grid", gridTemplateColumns: "74px 1fr", alignItems: "center", gap: 6 }}>
              <span style={{ color: "var(--rv-text-secondary)" }}>Layout Mode</span>
              <select
                aria-label="Layout Mode"
                className="rv-input"
                value={clip.transform.layout_mode ?? "facecam"}
                onChange={(e) =>
                  selectedTrack &&
                  updateClipTransform(selectedTrack, clip.id, { layout_mode: e.target.value as LayoutMode })
                }
              >
                <option value="facecam">Facecam Full</option>
                <option value="screen-pip">Screen + Circular PiP</option>
                <option value="vertical-follow">Vertical Mouse-Follow</option>
              </select>
            </label>
          </>
        ) : inspectorTab === "audio" ? (
          <>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <span style={{ fontWeight: 600 }}>Volume</span>
              <button
                aria-label="Mute Clip"
                className={`rv-toggle ${!clip.audio.muted ? "on" : ""}`}
                onClick={() =>
                  selectedTrack && updateClipAudio(selectedTrack, clip.id, { muted: !clip.audio.muted })
                }
              />
            </div>

            <label style={{ display: "grid", gridTemplateColumns: "74px 1fr 52px", alignItems: "center", gap: 6 }}>
              <span style={{ color: "var(--rv-text-secondary)" }}>Gain (dB)</span>
              <input
                aria-label="Audio Gain dB"
                type="range"
                className="rv-slider"
                min={-36}
                max={12}
                step={0.5}
                value={clip.audio.gain_db}
                onChange={(e) =>
                  selectedTrack && updateClipAudio(selectedTrack, clip.id, { gain_db: Number(e.target.value) })
                }
              />
              <input
                type="number"
                className="rv-input"
                step={0.5}
                value={clip.audio.gain_db}
                onChange={(e) =>
                  selectedTrack && updateClipAudio(selectedTrack, clip.id, { gain_db: Number(e.target.value) })
                }
              />
            </label>

            <div
              style={{
                borderTop: "1px solid var(--rv-border-hairline)",
                paddingTop: 8,
                fontSize: 10.5,
                color: "var(--rv-text-secondary)",
              }}
            >
              <div>Master Target: {project.settings.loudness_target_lufs} LUFS</div>
              <div>A1 Denoise: {project.audio_master_chain.A1.denoise} · HPF {project.audio_master_chain.A1.hpf_hz} Hz</div>
              <div>A4 Auto-Ducking: {project.audio_master_chain.A4.auto_ducking ? `${project.audio_master_chain.A4.duck_db} dB` : "Off"}</div>
            </div>
          </>
        ) : (
          <>
            {clip.caption ? (
              <>
                <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  <span style={{ color: "var(--rv-text-secondary)" }}>Caption Text (V3)</span>
                  <textarea
                    aria-label="Caption Text"
                    rows={3}
                    className="rv-input"
                    style={{ height: "auto", padding: 6, fontFamily: "var(--rv-font-ui)" }}
                    value={clip.caption.text}
                    onChange={(e) =>
                      selectedTrack && updateClipCaption(selectedTrack, clip.id, { text: e.target.value })
                    }
                  />
                </label>

                <label style={{ display: "grid", gridTemplateColumns: "74px 1fr", alignItems: "center", gap: 6 }}>
                  <span style={{ color: "var(--rv-text-secondary)" }}>Style</span>
                  <select
                    aria-label="Caption Style"
                    className="rv-input"
                    value={clip.caption.style}
                    onChange={(e) =>
                      selectedTrack &&
                      updateClipCaption(selectedTrack, clip.id, { style: e.target.value as CaptionStyle })
                    }
                  >
                    <option value="popup">Shorts Pop-Up</option>
                    <option value="highlight">Word Highlight</option>
                    <option value="minimal">Minimal Clean</option>
                  </select>
                </label>
              </>
            ) : (
              <div style={{ color: "var(--rv-text-muted)", fontSize: 11 }}>
                Select a caption clip on V3 to edit text, timing, and pop-up style.
              </div>
            )}
          </>
        )}
      </div>
    </aside>
  );
};
