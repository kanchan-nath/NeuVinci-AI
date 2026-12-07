import React, { useState } from "react";
import {
  Film,
  Folder,
  Music,
  Plus,
  Scissors,
  Sparkles,
  Subtitles,
  Wand2,
} from "lucide-react";
import { useTimelineStore } from "../store/timelineStore";

type BinFilter = "all" | "video" | "broll" | "audio";

export const MediaPoolToolbox: React.FC = () => {
  const {
    project,
    showEffectsToolbox,
    addMediaToTrack,
    setLayoutMode,
    setStatusMessage,
  } = useTimelineStore();
  const [activeBin, setActiveBin] = useState<BinFilter>("all");

  const filteredAssets = project.media_pool.filter((a) =>
    activeBin === "all" ? true : a.type === activeBin
  );

  return (
    <section
      data-testid="rv-media-pool"
      style={{
        width: "30%",
        minWidth: 280,
        maxWidth: 420,
        background: "var(--rv-bg-panel)",
        borderRight: "1px solid var(--rv-border-outer)",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
      }}
    >
      {/* Sub-header */}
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
        <span>Master ({filteredAssets.length})</span>
        <span style={{ fontSize: 10, color: "var(--rv-text-muted)", fontFamily: "var(--rv-font-mono)" }}>
          reference_only
        </span>
      </div>

      {/* Bins + Media Grid */}
      <div style={{ flex: 1, display: "flex", overflow: "hidden" }}>
        {/* Left Bins Tree */}
        <div
          style={{
            width: 96,
            background: "var(--rv-bg-panel-deep)",
            borderRight: "1px solid var(--rv-border-outer)",
            padding: "6px 4px",
            display: "flex",
            flexDirection: "column",
            gap: 2,
          }}
        >
          {(
            [
              { id: "all", label: "Master" },
              { id: "video", label: "Raw Video" },
              { id: "broll", label: "B-Roll" },
              { id: "audio", label: "Audio" },
            ] as Array<{ id: BinFilter; label: string }>
          ).map((bin) => (
            <button
              key={bin.id}
              onClick={() => setActiveBin(bin.id)}
              style={{
                border: "none",
                background: activeBin === bin.id ? "var(--rv-bg-active)" : "transparent",
                color: activeBin === bin.id ? "var(--rv-text-bright)" : "var(--rv-text-secondary)",
                padding: "4px 6px",
                borderRadius: 2,
                display: "flex",
                alignItems: "center",
                gap: 5,
                cursor: "pointer",
                fontSize: 11,
                textAlign: "left",
              }}
            >
              <Folder size={11} />
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {bin.label}
              </span>
            </button>
          ))}
        </div>

        {/* Right Thumbnail Grid */}
        <div
          style={{
            flex: 1,
            padding: 8,
            overflowY: "auto",
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(96px, 1fr))",
            gap: 8,
            alignContent: "start",
          }}
        >
          {filteredAssets.map((asset) => {
            const fname = asset.source_path.split("/").pop() ?? asset.id;
            return (
              <div
                key={asset.id}
                onDoubleClick={() => addMediaToTrack(asset.id)}
                title={`${asset.source_path} (Double-click to append to timeline)`}
                style={{
                  background: "var(--rv-bg-panel-deep)",
                  border: "1px solid var(--rv-border-hairline)",
                  borderRadius: 2,
                  overflow: "hidden",
                  cursor: "pointer",
                }}
              >
                <div
                  style={{
                    height: 54,
                    background:
                      asset.type === "audio"
                        ? "#16382d"
                        : asset.type === "broll"
                        ? "#1d384d"
                        : "#15171c",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    position: "relative",
                  }}
                >
                  {asset.type === "audio" ? (
                    <Music size={18} color="#4cb592" />
                  ) : (
                    <Film size={18} color="#6ea5cf" />
                  )}
                  <span
                    style={{
                      position: "absolute",
                      bottom: 3,
                      right: 4,
                      fontSize: 9.5,
                      fontFamily: "var(--rv-font-mono)",
                      background: "rgba(0,0,0,0.7)",
                      padding: "0 3px",
                      borderRadius: 1,
                      color: "#cfd4de",
                    }}
                  >
                    {asset.duration_sec ? `${asset.duration_sec.toFixed(1)}s` : "—"}
                  </span>
                </div>
                <div
                  style={{
                    padding: "4px 5px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 4,
                  }}
                >
                  <span
                    style={{
                      fontSize: 10,
                      color: "var(--rv-text-primary)",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {fname}
                  </span>
                  <button
                    className="rv-icon-btn"
                    style={{ width: 16, height: 16 }}
                    onClick={() => addMediaToTrack(asset.id)}
                    title="Append to timeline"
                  >
                    <Plus size={10} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Collapsible Resolve-style Effects & SilenceCut Automation Toolbox */}
      {showEffectsToolbox && (
        <div
          data-testid="rv-effects-toolbox"
          style={{
            borderTop: "1px solid var(--rv-border-outer)",
            background: "var(--rv-bg-panel-deep)",
            padding: "7px 8px",
          }}
        >
          <div
            style={{
              fontSize: 10,
              fontWeight: 600,
              textTransform: "uppercase",
              letterSpacing: "0.5px",
              color: "var(--rv-text-muted)",
              marginBottom: 6,
              display: "flex",
              alignItems: "center",
              gap: 5,
            }}
          >
            <Sparkles size={11} />
            <span>SilenceCut & Automation Toolbox</span>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 4 }}>
            <button
              className="rv-btn"
              onClick={() => setStatusMessage("Run `neuvinci rough-cut` via sidecar/CLI")}
            >
              <Scissors size={11} />
              <span>Silero VAD Cut</span>
            </button>
            <button
              className="rv-btn"
              onClick={() => setStatusMessage("Run `neuvinci captions --style popup`")}
            >
              <Subtitles size={11} />
              <span>Pop-Up Captions</span>
            </button>
            <button className="rv-btn" onClick={() => setLayoutMode("screen-pip")}>
              <Wand2 size={11} />
              <span>Screen + PiP</span>
            </button>
            <button className="rv-btn" onClick={() => setLayoutMode("vertical-follow")}>
              <Wand2 size={11} />
              <span>Mouse Follow</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
