import React, { useEffect, useRef } from "react";
import {
  Crosshair,
  FastForward,
  Maximize2,
  Pause,
  Play,
  Repeat,
  Rewind,
  SkipBack,
  Square,
} from "lucide-react";
import { SIDECAR_BASE_URL } from "../api/sidecarClient";
import { useTimelineStore } from "../store/timelineStore";
import { formatTimecode, getTimelineDuration } from "../utils/timecode";

export const ViewerCanvas: React.FC = () => {
  const {
    project,
    localMediaUrls,
    playheadSec,
    isPlaying,
    shuttleSpeed,
    loopPlayback,
    proxyMode,
    viewerZoomPct,
    pickedPointPct,
    selectedTrack,
    selectedClipId,
    setPlaying,
    shuttleReverse,
    shuttleStop,
    shuttleForward,
    toggleLoop,
    toggleProxyMode,
    setPlayhead,
    setViewerZoomPct,
    setPickedPointPct,
    createAIReference,
    setStatusMessage,
  } = useTimelineStore();

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const totalDur = getTimelineDuration(project.tracks);

  const activeCaption = project.tracks.V3.find(
    (c) => c.kind === "caption" && !c.meta?.disabled && playheadSec >= c.start_sec && playheadSec <= c.end_sec
  );
  const activeV1 = project.tracks.V1.find(
    (c) => !c.meta?.disabled && playheadSec >= c.start_sec && playheadSec <= c.end_sec
  );
  const activeV2 = project.tracks.V2.find(
    (c) => !c.meta?.disabled && playheadSec >= c.start_sec && playheadSec <= c.end_sec
  );

  const activeVisualClip = activeV2 ?? activeV1 ?? null;
  const activeMediaAsset = activeVisualClip?.media_id
    ? project.media_pool.find((m) => m.id === activeVisualClip.media_id) ?? null
    : null;

  const activeMediaUrl = activeVisualClip?.media_id
    ? localMediaUrls[activeVisualClip.media_id] ??
      (activeMediaAsset?.source_path?.startsWith("/")
        ? `${SIDECAR_BASE_URL}/api/media/stream?path=${encodeURIComponent(activeMediaAsset.source_path)}`
        : null)
    : null;

  // Keep real HTML5 <video> element synchronized with playhead & shuttle playback
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || !activeVisualClip || !activeMediaUrl) return;
    const clipTime = Math.max(0, playheadSec - activeVisualClip.start_sec + activeVisualClip.source_in_sec);
    if (Math.abs(vid.currentTime - clipTime) > 0.18) {
      try {
        vid.currentTime = clipTime;
      } catch {
        // Ignore seek errors before metadata loads
      }
    }
    if (isPlaying && shuttleSpeed > 0) {
      vid.playbackRate = Math.min(4, Math.max(0.25, shuttleSpeed));
      if (vid.paused) {
        const playPromise = vid.play?.();
        if (playPromise && typeof playPromise.catch === "function") {
          playPromise.catch(() => undefined);
        }
      }
    } else if (!vid.paused) {
      vid.pause?.();
    }
  }, [playheadSec, isPlaying, shuttleSpeed, activeVisualClip, activeMediaUrl]);

  const isVertical = project.settings.aspect_ratio === "9:16";
  const hasAnyClips = Object.values(project.tracks).some((arr) => arr.length > 0);

  const handleCanvasClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const xPct = Number((((e.clientX - rect.left) / rect.width) * 100).toFixed(1));
    const yPct = Number((((e.clientY - rect.top) / rect.height) * 100).toFixed(1));
    setPickedPointPct([xPct, yPct]);
    setStatusMessage(`Picked viewer point (${xPct}%, ${yPct}%)`);
  };

  return (
    <section
      data-testid="rv-viewer"
      style={{
        flex: 1,
        background: "var(--rv-bg-viewer)",
        borderRight: "1px solid var(--rv-border-outer)",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
      }}
    >
      {/* Viewer Top Bar (Resolve 21: Zoom %, Proxy HQ, Timecodes, Full Preview) */}
      <div
        style={{
          height: "var(--rv-subbar-h)",
          background: "var(--rv-bg-header)",
          borderBottom: "1px solid var(--rv-border-outer)",
          padding: "0 10px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          fontFamily: "var(--rv-font-mono)",
          fontSize: 11,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ color: "var(--rv-text-primary)" }}>
            {formatTimecode(playheadSec, project.settings.fps)}
          </span>
          <select
            aria-label="Viewer Zoom"
            value={viewerZoomPct}
            onChange={(e) => setViewerZoomPct(Number(e.target.value))}
            className="rv-input"
            style={{ width: 58 }}
          >
            <option value={33}>33%</option>
            <option value={52}>52%</option>
            <option value={75}>75%</option>
            <option value={100}>100%</option>
          </select>
        </div>

        <span style={{ fontFamily: "var(--rv-font-ui)", fontWeight: 600, color: "var(--rv-text-bright)" }}>
          {project.name}
        </span>

        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <button
            className={`rv-btn ${proxyMode ? "active" : ""}`}
            onClick={toggleProxyMode}
            title="Toggle 720p Cool Proxy vs Full Res"
          >
            <span>{proxyMode ? "720p Proxy" : "HQ Full"}</span>
          </button>
          <button
            className="rv-btn"
            onClick={() => setStatusMessage("Full Preview stitched playback ready")}
            title="Full Preview"
          >
            <Maximize2 size={11} />
            <span>Full Preview</span>
          </button>
          <span style={{ color: "var(--rv-text-secondary)" }}>
            {formatTimecode(totalDur, project.settings.fps)}
          </span>
        </div>
      </div>

      {/* Pure Black Viewer Canvas */}
      <div
        style={{
          flex: 1,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 10,
          position: "relative",
          overflow: "hidden",
        }}
      >
        <div
          data-testid="viewer-frame-canvas"
          onClick={handleCanvasClick}
          title="Click anywhere to pick exact (x%, y%) coordinate for AI animations & callouts"
          style={{
            height: "100%",
            aspectRatio: isVertical ? "9 / 16" : "16 / 9",
            maxWidth: "100%",
            background: "#12141a",
            border: "1px solid #353842",
            position: "relative",
            cursor: "crosshair",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            overflow: "hidden",
          }}
        >
          {/* Real Local Video Playback when media is loaded */}
          {activeVisualClip && activeMediaUrl ? (
            <video
              ref={videoRef}
              data-testid="viewer-live-video"
              src={activeMediaUrl}
              playsInline
              style={{
                width: "100%",
                height: "100%",
                objectFit: "contain",
                opacity: activeVisualClip.transform.opacity,
                transform: `translate(${activeVisualClip.transform.x}px, ${activeVisualClip.transform.y}px) scale(${activeVisualClip.transform.scale})`,
              }}
            />
          ) : (
            <div
              style={{
                fontSize: 10.5,
                color: "#9aa3b2",
                fontFamily: "var(--rv-font-mono)",
                textAlign: "center",
                padding: "0 12px",
              }}
            >
              {!hasAnyClips ? (
                <div>
                  <div style={{ color: "#cfd4de", fontWeight: 600 }}>No Media on Timeline</div>
                  <div style={{ fontSize: 9.5, color: "#788090", marginTop: 4 }}>
                    Import raw footage in Media Pool or Open Project Folder
                  </div>
                </div>
              ) : activeVisualClip ? (
                <div>
                  <div style={{ color: "#d6d8de", fontWeight: 600 }}>{activeVisualClip.label}</div>
                  <div style={{ fontSize: 9.5, color: "#788090", marginTop: 2 }}>
                    Layout: {activeVisualClip.transform.layout_mode ?? "facecam"} · Scale{" "}
                    {activeVisualClip.transform.scale.toFixed(2)}x
                  </div>
                </div>
              ) : (
                <div>Black Frame</div>
              )}
            </div>
          )}

          {/* Live V3 Pop-up Caption Overlay */}
          {activeCaption?.caption && (
            <div
              data-testid="viewer-caption-overlay"
              style={{
                position: "absolute",
                bottom: isVertical ? "24%" : "12%",
                left: "8%",
                right: "8%",
                textAlign: "center",
                fontWeight: 700,
                fontSize: 13,
                color: "#ffffff",
                background: "rgba(18, 19, 22, 0.78)",
                padding: "4px 8px",
                borderRadius: 2,
                border: "1px solid rgba(255,255,255,0.16)",
              }}
            >
              {activeCaption.caption.text}
            </div>
          )}

          {/* Picked (x%, y%) Coordinate Crosshair for AI Reference */}
          {pickedPointPct && (
            <div
              data-testid="viewer-picked-point"
              style={{
                position: "absolute",
                left: `${pickedPointPct[0]}%`,
                top: `${pickedPointPct[1]}%`,
                transform: "translate(-50%, -50%)",
                pointerEvents: "none",
              }}
            >
              <Crosshair size={16} color="#e04138" />
              <span
                style={{
                  position: "absolute",
                  left: 12,
                  top: -8,
                  background: "#121316",
                  color: "#f0f2f6",
                  border: "1px solid #e04138",
                  fontSize: 9.5,
                  fontFamily: "var(--rv-font-mono)",
                  padding: "1px 4px",
                  whiteSpace: "nowrap",
                }}
              >
                {pickedPointPct[0]}%, {pickedPointPct[1]}%
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Viewer Scrubber + Transport Bar */}
      <div
        style={{
          background: "var(--rv-bg-header)",
          borderTop: "1px solid var(--rv-border-outer)",
          padding: "5px 10px 6px",
          display: "flex",
          flexDirection: "column",
          gap: 5,
        }}
      >
        <div style={{ position: "relative", height: 12, display: "flex", alignItems: "center" }}>
          <input
            aria-label="Viewer Scrubber"
            type="range"
            className="rv-slider"
            min={0}
            max={Math.max(1, totalDur)}
            step={0.05}
            value={Math.min(playheadSec, Math.max(1, totalDur))}
            onChange={(e) => setPlayhead(Number(e.target.value))}
            style={{ width: "100%" }}
          />
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ fontSize: 10, color: "var(--rv-text-muted)", fontFamily: "var(--rv-font-mono)" }}>
            {selectedTrack && selectedClipId ? `${selectedTrack} · ${selectedClipId}` : "No clip selected"}
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <button className="rv-icon-btn" onClick={() => setPlayhead(0)} title="Jump to Start (Home)">
              <SkipBack size={13} />
            </button>
            <button className="rv-icon-btn" onClick={shuttleReverse} title="Shuttle Reverse (J)">
              <Rewind size={13} />
            </button>
            <button className="rv-icon-btn" onClick={shuttleStop} title="Stop (K)">
              <Square size={11} />
            </button>
            <button
              className={`rv-icon-btn ${isPlaying ? "active" : ""}`}
              onClick={() => setPlaying(!isPlaying)}
              data-testid="transport-play-btn"
              title="Play / Pause (Space)"
            >
              {isPlaying ? <Pause size={13} /> : <Play size={13} />}
            </button>
            <button className="rv-icon-btn" onClick={shuttleForward} title="Shuttle Forward (L)">
              <FastForward size={13} />
            </button>
            <button
              className={`rv-icon-btn ${loopPlayback ? "active" : ""}`}
              onClick={toggleLoop}
              title="Loop Playback (Cmd+/)"
            >
              <Repeat size={12} />
            </button>
          </div>

          <button
            className="rv-btn rv-btn-accent"
            data-testid="reference-for-ai-btn"
            onClick={() => void createAIReference()}
            title="Write .neuvinci/active_selection.json & copy AI reference tag"
          >
            <span>Reference for AI</span>
          </button>
        </div>
      </div>
    </section>
  );
};
