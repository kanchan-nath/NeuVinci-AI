import React, { useEffect } from "react";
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
import { useTimelineStore } from "../store/timelineStore";
import { formatTimecode, getTimelineDuration } from "../utils/timecode";

export const ViewerCanvas: React.FC = () => {
  const {
    project,
    playheadSec,
    isPlaying,
    loopPlayback,
    proxyMode,
    viewerZoomPct,
    pickedPointPct,
    selectedTrack,
    selectedClipId,
    setPlaying,
    toggleLoop,
    toggleProxyMode,
    setPlayhead,
    setViewerZoomPct,
    setPickedPointPct,
    createAIReference,
    setStatusMessage,
  } = useTimelineStore();

  const totalDur = getTimelineDuration(project.tracks);

  // Smooth playback loop when playing
  useEffect(() => {
    if (!isPlaying) return;
    const interval = window.setInterval(() => {
      const curr = useTimelineStore.getState().playheadSec;
      const next = curr + 0.05;
      if (next >= totalDur) {
        if (useTimelineStore.getState().loopPlayback) {
          setPlayhead(0);
        } else {
          setPlaying(false);
        }
      } else {
        setPlayhead(next);
      }
    }, 50);
    return () => window.clearInterval(interval);
  }, [isPlaying, totalDur, setPlayhead, setPlaying]);

  const activeCaption = project.tracks.V3.find(
    (c) => c.kind === "caption" && playheadSec >= c.start_sec && playheadSec <= c.end_sec
  );
  const activeV1 = project.tracks.V1.find(
    (c) => playheadSec >= c.start_sec && playheadSec <= c.end_sec
  );
  const activeV2 = project.tracks.V2.find(
    (c) => playheadSec >= c.start_sec && playheadSec <= c.end_sec
  );

  const isVertical = project.settings.aspect_ratio === "9:16";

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
            background: "#1c1f26",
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
          {/* Active Clip Layer Indicator */}
          <div
            style={{
              fontSize: 10.5,
              color: "#9aa3b2",
              fontFamily: "var(--rv-font-mono)",
              textAlign: "center",
              padding: "0 10px",
            }}
          >
            {activeV2 ? (
              <div style={{ color: "#79b9e3", fontWeight: 600 }}>V2 B-ROLL: {activeV2.label}</div>
            ) : activeV1 ? (
              <div>
                <div style={{ color: "#d6d8de", fontWeight: 600 }}>{activeV1.label}</div>
                <div style={{ fontSize: 9.5, color: "#788090", marginTop: 2 }}>
                  Layout: {activeV1.transform.layout_mode ?? "facecam"} · Scale{" "}
                  {activeV1.transform.scale.toFixed(2)}x
                </div>
              </div>
            ) : (
              <div>Black Frame</div>
            )}
          </div>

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
        {/* Mini Scrubber with Markers */}
        <div style={{ position: "relative", height: 12, display: "flex", alignItems: "center" }}>
          <input
            aria-label="Viewer Scrubber"
            type="range"
            className="rv-slider"
            min={0}
            max={totalDur}
            step={0.05}
            value={Math.min(playheadSec, totalDur)}
            onChange={(e) => setPlayhead(Number(e.target.value))}
            style={{ width: "100%" }}
          />
        </div>

        {/* Transport Controls + Mode 1 'Reference for AI' Button */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ fontSize: 10, color: "var(--rv-text-muted)", fontFamily: "var(--rv-font-mono)" }}>
            {selectedTrack && selectedClipId ? `${selectedTrack} · ${selectedClipId}` : "No clip selected"}
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <button className="rv-icon-btn" onClick={() => setPlayhead(0)} title="Jump to Start">
              <SkipBack size={13} />
            </button>
            <button
              className="rv-icon-btn"
              onClick={() => setPlayhead(Math.max(0, playheadSec - 1))}
              title="Step Back (J)"
            >
              <Rewind size={13} />
            </button>
            <button className="rv-icon-btn" onClick={() => setPlaying(false)} title="Stop (K)">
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
            <button
              className="rv-icon-btn"
              onClick={() => setPlayhead(Math.min(totalDur, playheadSec + 1))}
              title="Step Forward (L)"
            >
              <FastForward size={13} />
            </button>
            <button
              className={`rv-icon-btn ${loopPlayback ? "active" : ""}`}
              onClick={toggleLoop}
              title="Loop Playback"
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
