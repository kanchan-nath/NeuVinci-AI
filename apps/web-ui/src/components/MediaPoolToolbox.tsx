import React, { useRef, useState } from "react";
import {
  Film,
  Folder,
  FolderPlus,
  Music,
  Plus,
  Scissors,
  Sparkles,
  Subtitles,
  Upload,
  Wand2,
} from "lucide-react";
import { sidecarClient } from "../api/sidecarClient";
import { useTimelineStore } from "../store/timelineStore";

type BinFilter = "all" | "video" | "broll" | "audio";

export const MediaPoolToolbox: React.FC = () => {
  const {
    project,
    projectDir,
    showEffectsToolbox,
    addMediaToTrack,
    importLocalFiles,
    syncFromSidecar,
    setLayoutMode,
    setStatusMessage,
  } = useTimelineStore();
  const [activeBin, setActiveBin] = useState<BinFilter>("all");
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const filteredAssets = project.media_pool.filter((a) =>
    activeBin === "all" ? true : a.type === activeBin
  );

  const handleFilesSelected = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const asType = activeBin === "all" ? undefined : activeBin;
    void importLocalFiles(files, asType);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFilesSelected(e.dataTransfer.files);
    }
  };

  const handleRunRoughCut = async () => {
    if (!projectDir) {
      setStatusMessage("Open a project folder first to run Silero VAD Cut");
      return;
    }
    setStatusMessage("Running Silero VAD Cut via sidecar...");
    try {
      await sidecarClient.runRoughCut(projectDir);
      await syncFromSidecar();
      setStatusMessage("Silero VAD Cut applied to timeline");
    } catch (err) {
      setStatusMessage(`VAD Cut failed: ${(err as Error).message}`);
    }
  };

  const handleRunCaptions = async () => {
    if (!projectDir) {
      setStatusMessage("Open a project folder first to generate Pop-Up Captions");
      return;
    }
    setStatusMessage("Generating Pop-Up Captions via sidecar...");
    try {
      await sidecarClient.runCaptions(projectDir, "popup");
      await syncFromSidecar();
      setStatusMessage("Pop-Up Captions added to V3");
    } catch (err) {
      setStatusMessage(`Captions failed: ${(err as Error).message}`);
    }
  };

  return (
    <section
      data-testid="rv-media-pool"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDraggingOver(true);
      }}
      onDragLeave={() => setIsDraggingOver(false)}
      onDrop={handleDrop}
      style={{
        width: "30%",
        minWidth: 280,
        maxWidth: 420,
        background: "var(--rv-bg-panel)",
        borderRight: isDraggingOver ? "2px solid var(--rv-red)" : "1px solid var(--rv-border-outer)",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
      }}
    >
      <input
        ref={fileInputRef}
        data-testid="rv-import-file-input"
        type="file"
        multiple
        accept="video/*,audio/*,.mov,.mp4,.mkv,.wav,.mp3,.m4a"
        style={{ display: "none" }}
        onChange={(e) => {
          handleFilesSelected(e.target.files);
          e.target.value = "";
        }}
      />

      {/* Sub-header with Dynamic Import Media button */}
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
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <button
            className="rv-btn"
            data-testid="rv-import-media-btn"
            style={{ height: 20, padding: "0 7px", fontSize: 10 }}
            onClick={() => fileInputRef.current?.click()}
            title="Import raw video, B-roll, or audio files (reference_only)"
          >
            <FolderPlus size={11} />
            <span>Import Media</span>
          </button>
          <span style={{ fontSize: 9.5, color: "var(--rv-text-muted)", fontFamily: "var(--rv-font-mono)" }}>
            reference_only
          </span>
        </div>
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

        {/* Right Thumbnail Grid or Empty Drop Zone */}
        <div
          style={{
            flex: 1,
            padding: 8,
            overflowY: "auto",
            display: filteredAssets.length === 0 ? "flex" : "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(96px, 1fr))",
            gap: 8,
            alignContent: "start",
            alignItems: filteredAssets.length === 0 ? "center" : undefined,
            justifyContent: filteredAssets.length === 0 ? "center" : undefined,
          }}
        >
          {filteredAssets.length === 0 ? (
            <div
              data-testid="rv-empty-media-pool"
              onClick={() => fileInputRef.current?.click()}
              style={{
                width: "100%",
                padding: "20px 12px",
                border: isDraggingOver ? "1.5px dashed var(--rv-red)" : "1px dashed #3c404b",
                borderRadius: 4,
                background: isDraggingOver ? "rgba(224,65,56,0.08)" : "#191b20",
                textAlign: "center",
                cursor: "pointer",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 6,
              }}
            >
              <Upload size={18} color="#8c93a3" />
              <div style={{ fontSize: 11, fontWeight: 600, color: "var(--rv-text-primary)" }}>
                Drop raw footage here
              </div>
              <div style={{ fontSize: 10, color: "var(--rv-text-muted)" }}>
                .mov, .mp4, .wav, .mp3 · or click Import Media
              </div>
            </div>
          ) : (
            filteredAssets.map((asset) => {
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
            })
          )}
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
            <button className="rv-btn" onClick={() => void handleRunRoughCut()}>
              <Scissors size={11} />
              <span>Silero VAD Cut</span>
            </button>
            <button className="rv-btn" onClick={() => void handleRunCaptions()}>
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
