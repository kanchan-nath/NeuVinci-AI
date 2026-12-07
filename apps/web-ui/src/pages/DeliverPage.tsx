import React, { useState } from "react";
import { sidecarClient } from "../api/sidecarClient";
import { useTimelineStore } from "../store/timelineStore";

type ExportPresetId = "yt_shorts_9x16" | "yt_2k_16x9" | "yt_1080p_16x9";

interface RenderJob {
  id: string;
  presetName: string;
  filename: string;
  resolution: string;
  aspectRatio: string;
  codec: string;
  profile: "cool" | "max";
  status: "Queued" | "Rendering" | "Completed" | "Failed";
  outputPath?: string;
}

const PRESETS: Record<
  ExportPresetId,
  {
    label: string;
    subtitle: string;
    resolution: "1080p" | "2k";
    dimensions: string;
    aspectRatio: string;
    codec: "videotoolbox" | "hevc_videotoolbox";
    defaultFilename: string;
  }
> = {
  yt_shorts_9x16: {
    label: "YouTube Shorts",
    subtitle: "9:16 Vertical • 1080×1920 • 60fps",
    resolution: "1080p",
    dimensions: "1080×1920",
    aspectRatio: "9:16",
    codec: "videotoolbox",
    defaultFilename: "Shorts_Export_1080p.mp4",
  },
  yt_2k_16x9: {
    label: "YouTube 2K Long-Form",
    subtitle: "16:9 Horizontal • 2560×1440 • 60fps",
    resolution: "2k",
    dimensions: "2560×1440",
    aspectRatio: "16:9",
    codec: "hevc_videotoolbox",
    defaultFilename: "YouTube_2K_Master.mp4",
  },
  yt_1080p_16x9: {
    label: "1080p Standard",
    subtitle: "16:9 Horizontal • 1920×1080 • 60fps",
    resolution: "1080p",
    dimensions: "1920×1080",
    aspectRatio: "16:9",
    codec: "videotoolbox",
    defaultFilename: "Standard_1080p.mp4",
  },
};

export const DeliverPage: React.FC = () => {
  const { project, projectDir, sidecarConnected, updateProject } = useTimelineStore();

  const [selectedPreset, setSelectedPreset] = useState<ExportPresetId>("yt_shorts_9x16");
  const [filename, setFilename] = useState(PRESETS.yt_shorts_9x16.defaultFilename);
  const [codec, setCodec] = useState<string>(PRESETS.yt_shorts_9x16.codec);
  const [profile, setProfile] = useState<"cool" | "max">(project.performance_profile);
  const [renderQueue, setRenderQueue] = useState<RenderJob[]>([]);
  const [cacheNotice, setCacheNotice] = useState<string>("48h Auto-Cache Janitor active (raw media never touched)");

  const preset = PRESETS[selectedPreset];
  const v1Clips = project.tracks.video.find((t) => t.id === "V1")?.clips.length ?? 0;
  const loudnessLufs = project.audio_master_chain.loudness_target_lufs;
  const cachePinned = project.cache_meta.pinned;
  const cacheTtl = project.cache_meta.ttl_hours;

  const selectPreset = (id: ExportPresetId) => {
    setSelectedPreset(id);
    setFilename(PRESETS[id].defaultFilename);
    setCodec(PRESETS[id].codec);
  };

  const addToRenderQueue = () => {
    const job: RenderJob = {
      id: `job_${Date.now()}`,
      presetName: preset.label,
      filename: filename.trim() || preset.defaultFilename,
      resolution: preset.dimensions,
      aspectRatio: preset.aspectRatio,
      codec,
      profile,
      status: "Queued",
    };
    setRenderQueue((prev) => [...prev, job]);
  };

  const renderAllJobs = async () => {
    for (const job of renderQueue) {
      if (job.status === "Completed") continue;
      setRenderQueue((prev) =>
        prev.map((j) => (j.id === job.id ? { ...j, status: "Rendering" } : j))
      );
      if (sidecarConnected && projectDir) {
        try {
          const res = await sidecarClient.exportTimeline(projectDir, {
            resolution: job.resolution === "2560×1440" ? "2k" : "1080p",
            codec: job.codec,
            profile: job.profile,
          });
          setRenderQueue((prev) =>
            prev.map((j) =>
              j.id === job.id
                ? { ...j, status: "Completed", outputPath: String(res.output_path ?? job.filename) }
                : j
            )
          );
        } catch {
          setRenderQueue((prev) =>
            prev.map((j) => (j.id === job.id ? { ...j, status: "Failed" } : j))
          );
        }
      } else {
        setRenderQueue((prev) =>
          prev.map((j) =>
            j.id === job.id
              ? { ...j, status: "Completed", outputPath: `exports/${job.filename}` }
              : j
          )
        );
      }
    }
  };

  const toggleCachePinned = async () => {
    const nextPinned = !cachePinned;
    updateProject((p) => ({
      ...p,
      cache_meta: { ...p.cache_meta, pinned: nextPinned },
    }));
    if (sidecarConnected && projectDir) {
      try {
        await sidecarClient.setCachePinned(projectDir, nextPinned);
      } catch {
        // Local store remains updated for offline preview
      }
    }
    setCacheNotice(
      nextPinned
        ? "Cache pinned — protected from 48h auto-cleanup."
        : "Cache unpinned — eligible for 48h auto-cleanup."
    );
  };

  const runCleanCache = async () => {
    if (sidecarConnected && projectDir) {
      try {
        const res = await sidecarClient.cleanCache(projectDir, false);
        setCacheNotice(
          `Cleaned ${String(res.removed_files ?? 0)} expired files (${String(res.freed_mb ?? 0)} MB freed).`
        );
        return;
      } catch {
        setCacheNotice("Sidecar cache cleanup unavailable in offline demo mode.");
        return;
      }
    }
    setCacheNotice("48h Janitor dry-run complete — 0 expired files in demo session.");
  };

  return (
    <div
      data-testid="neuvinci-deliver-page"
      style={{
        flex: 1,
        display: "flex",
        minHeight: 0,
        background: "var(--rv-bg-app)",
        color: "var(--rv-text-primary)",
      }}
    >
      {/* Left: Resolve Render Settings */}
      <aside
        style={{
          width: 310,
          background: "var(--rv-bg-panel)",
          borderRight: "1px solid var(--rv-border-subtle)",
          display: "flex",
          flexDirection: "column",
          overflowY: "auto",
        }}
      >
        <div
          style={{
            padding: "8px 12px",
            background: "var(--rv-bg-topbar)",
            borderBottom: "1px solid var(--rv-border-subtle)",
            fontSize: 12,
            fontWeight: 600,
            color: "var(--rv-text-bright)",
          }}
        >
          Render Settings
        </div>

        {/* 1-Click Presets */}
        <div style={{ padding: 10, display: "flex", flexDirection: "column", gap: 6 }}>
          <span style={{ fontSize: 11, color: "var(--rv-text-secondary)", fontWeight: 600 }}>
            EXPORT PRESETS
          </span>
          {(Object.keys(PRESETS) as ExportPresetId[]).map((id) => {
            const p = PRESETS[id];
            const active = id === selectedPreset;
            return (
              <button
                key={id}
                type="button"
                data-testid={`preset-${id}`}
                onClick={() => selectPreset(id)}
                style={{
                  textAlign: "left",
                  padding: "8px 10px",
                  borderRadius: 4,
                  border: active
                    ? "1px solid var(--rv-accent-crimson)"
                    : "1px solid var(--rv-border-subtle)",
                  background: active ? "#2d2224" : "var(--rv-bg-panel-deep)",
                  color: "var(--rv-text-bright)",
                  cursor: "pointer",
                }}
              >
                <div style={{ fontSize: 12, fontWeight: 600 }}>{p.label}</div>
                <div style={{ fontSize: 10, color: "var(--rv-text-secondary)", marginTop: 2 }}>
                  {p.subtitle}
                </div>
              </button>
            );
          })}
        </div>

        {/* File & Codec Controls */}
        <div
          style={{
            padding: "10px 12px",
            borderTop: "1px solid var(--rv-border-subtle)",
            display: "flex",
            flexDirection: "column",
            gap: 10,
            fontSize: 11,
          }}
        >
          <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <span style={{ color: "var(--rv-text-secondary)" }}>File Name</span>
            <input
              aria-label="Export File Name"
              value={filename}
              onChange={(e) => setFilename(e.target.value)}
              style={{
                background: "var(--rv-bg-panel-deep)",
                border: "1px solid var(--rv-border-subtle)",
                borderRadius: 3,
                padding: "5px 8px",
                color: "var(--rv-text-bright)",
                fontSize: 11,
              }}
            />
          </label>

          <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <span style={{ color: "var(--rv-text-secondary)" }}>Apple Silicon Hardware Encoder</span>
            <select
              aria-label="Hardware Encoder"
              value={codec}
              onChange={(e) => setCodec(e.target.value)}
              style={{
                background: "var(--rv-bg-panel-deep)",
                border: "1px solid var(--rv-border-subtle)",
                borderRadius: 3,
                padding: "5px 8px",
                color: "var(--rv-text-bright)",
                fontSize: 11,
              }}
            >
              <option value="videotoolbox">H.264 VideoToolbox (Apple Silicon)</option>
              <option value="hevc_videotoolbox">H.265 / HEVC VideoToolbox (2K/4K)</option>
              <option value="libx264">Software x264 (Fallback)</option>
            </select>
          </label>

          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <span style={{ color: "var(--rv-text-secondary)" }}>MacBook M2 Thermal Profile</span>
            <div style={{ display: "flex", gap: 6 }}>
              {(["cool", "max"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  data-testid={`thermal-${mode}`}
                  onClick={() => setProfile(mode)}
                  style={{
                    flex: 1,
                    padding: "5px 8px",
                    borderRadius: 3,
                    border:
                      profile === mode
                        ? "1px solid var(--rv-accent-crimson)"
                        : "1px solid var(--rv-border-subtle)",
                    background: profile === mode ? "#2d2224" : "var(--rv-bg-panel-deep)",
                    color: "var(--rv-text-bright)",
                    fontSize: 11,
                    cursor: "pointer",
                  }}
                >
                  {mode === "cool" ? "Cool Mode (Default)" : "Max Speed"}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            data-testid="add-to-render-queue"
            onClick={addToRenderQueue}
            style={{
              marginTop: 4,
              padding: "8px 12px",
              borderRadius: 4,
              border: "none",
              background: "var(--rv-accent-crimson)",
              color: "#ffffff",
              fontWeight: 600,
              fontSize: 12,
              cursor: "pointer",
            }}
          >
            Add to Render Queue
          </button>
        </div>
      </aside>

      {/* Center: Preview + Pre-Flight + 48h Cache Janitor */}
      <section
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          padding: 14,
          gap: 12,
          overflowY: "auto",
        }}
      >
        {/* Export Summary Banner */}
        <div
          style={{
            background: "var(--rv-bg-viewer)",
            border: "1px solid var(--rv-border-subtle)",
            borderRadius: 4,
            padding: 16,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <div>
            <div style={{ fontSize: 14, fontWeight: 600, color: "var(--rv-text-bright)" }}>
              {project.name} — {preset.label}
            </div>
            <div style={{ fontSize: 11, color: "var(--rv-text-secondary)", marginTop: 4 }}>
              Output: {preset.dimensions} ({preset.aspectRatio}) • {project.fps} fps • {codec} •{" "}
              {profile === "cool" ? "Cool Mode" : "Max Speed"}
            </div>
          </div>
          <span
            style={{
              fontSize: 11,
              padding: "4px 8px",
              borderRadius: 3,
              background: "#1f3a2e",
              color: "#4cb592",
              fontWeight: 600,
            }}
          >
            VideoToolbox Ready
          </span>
        </div>

        {/* Pre-Flight Checklist */}
        <div
          style={{
            background: "var(--rv-bg-panel)",
            border: "1px solid var(--rv-border-subtle)",
            borderRadius: 4,
            padding: 12,
          }}
        >
          <div style={{ fontSize: 11, fontWeight: 600, color: "var(--rv-text-secondary)", marginBottom: 8 }}>
            PRE-FLIGHT VERIFICATION
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, fontSize: 12 }}>
            <div>• Media Linking: <strong>reference_only</strong> ({project.media_pool.length} assets)</div>
            <div>• Timeline V1 Clips: <strong>{v1Clips}</strong></div>
            <div>• Audio Mastering Target: <strong>{loudnessLufs.toFixed(1)} LUFS</strong></div>
            <div>• Sync Bridge: <strong>{sidecarConnected ? "Live Sidecar" : "Offline Demo"}</strong></div>
          </div>
        </div>

        {/* 48h Auto-Cache Janitor Guardrail */}
        <div
          data-testid="cache-janitor-panel"
          style={{
            background: "var(--rv-bg-panel)",
            border: "1px solid var(--rv-border-subtle)",
            borderRadius: 4,
            padding: 12,
            display: "flex",
            flexDirection: "column",
            gap: 8,
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontSize: 11, fontWeight: 600, color: "var(--rv-text-secondary)" }}>
              48H AUTO-CACHE JANITOR (256 GB SSD GUARDRAIL)
            </span>
            <span style={{ fontSize: 11, color: cachePinned ? "#e5a93c" : "#4cb592" }}>
              TTL: {cacheTtl}h • {cachePinned ? "Pinned" : "Auto-Clean Active"}
            </span>
          </div>
          <div style={{ fontSize: 11, color: "var(--rv-text-secondary)" }}>{cacheNotice}</div>
          <div style={{ display: "flex", gap: 8 }}>
            <button
              type="button"
              data-testid="toggle-cache-pin"
              onClick={() => void toggleCachePinned()}
              style={{
                padding: "5px 10px",
                borderRadius: 3,
                border: "1px solid var(--rv-border-subtle)",
                background: "var(--rv-bg-panel-deep)",
                color: "var(--rv-text-bright)",
                fontSize: 11,
                cursor: "pointer",
              }}
            >
              {cachePinned ? "Unpin Project Cache" : "Pin Project Cache"}
            </button>
            <button
              type="button"
              data-testid="clean-expired-cache"
              onClick={() => void runCleanCache()}
              style={{
                padding: "5px 10px",
                borderRadius: 3,
                border: "1px solid var(--rv-border-subtle)",
                background: "var(--rv-bg-panel-deep)",
                color: "var(--rv-text-bright)",
                fontSize: 11,
                cursor: "pointer",
              }}
            >
              Clean Expired Cache Now
            </button>
          </div>
        </div>
      </section>

      {/* Right: Render Queue */}
      <aside
        data-testid="render-queue-panel"
        style={{
          width: 300,
          background: "var(--rv-bg-panel)",
          borderLeft: "1px solid var(--rv-border-subtle)",
          display: "flex",
          flexDirection: "column",
        }}
      >
        <div
          style={{
            padding: "8px 12px",
            background: "var(--rv-bg-topbar)",
            borderBottom: "1px solid var(--rv-border-subtle)",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <span style={{ fontSize: 12, fontWeight: 600, color: "var(--rv-text-bright)" }}>
            Render Queue ({renderQueue.length})
          </span>
          <button
            type="button"
            data-testid="render-all-btn"
            disabled={renderQueue.length === 0}
            onClick={() => void renderAllJobs()}
            style={{
              padding: "4px 10px",
              borderRadius: 3,
              border: "none",
              background: renderQueue.length > 0 ? "var(--rv-accent-crimson)" : "#3a3c42",
              color: "#ffffff",
              fontSize: 11,
              fontWeight: 600,
              cursor: renderQueue.length > 0 ? "pointer" : "not-allowed",
            }}
          >
            Render All
          </button>
        </div>

        <div style={{ flex: 1, padding: 10, display: "flex", flexDirection: "column", gap: 8, overflowY: "auto" }}>
          {renderQueue.length === 0 ? (
            <div style={{ fontSize: 11, color: "var(--rv-text-secondary)", textAlign: "center", marginTop: 24 }}>
              No render jobs queued yet. Select a preset on the left and click Add to Render Queue.
            </div>
          ) : (
            renderQueue.map((job) => (
              <div
                key={job.id}
                data-testid="render-queue-item"
                style={{
                  background: "var(--rv-bg-panel-deep)",
                  border: "1px solid var(--rv-border-subtle)",
                  borderRadius: 4,
                  padding: 10,
                  fontSize: 11,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 600, color: "var(--rv-text-bright)" }}>
                  <span>{job.filename}</span>
                  <span style={{ color: job.status === "Completed" ? "#4cb592" : "#e5a93c" }}>
                    {job.status}
                  </span>
                </div>
                <div style={{ color: "var(--rv-text-secondary)", marginTop: 4 }}>
                  {job.presetName} • {job.resolution} • {job.profile === "cool" ? "Cool" : "Max"}
                </div>
                {job.outputPath && (
                  <div style={{ color: "#4cb592", marginTop: 4, fontSize: 10 }}>
                    Saved: {job.outputPath}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </aside>
    </div>
  );
};
