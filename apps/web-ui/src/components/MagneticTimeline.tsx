import React from "react";
import {
  Bookmark,
  Lock,
  Magnet,
  MousePointer2,
  Scissors,
  Trash2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useTimelineStore } from "../store/timelineStore";
import type { TimelineClip, TrackName } from "../types/project";
import { formatTimecode, getTimelineDuration } from "../utils/timecode";

const VIDEO_TRACKS: TrackName[] = ["V4", "V3", "V2", "V1"];
const AUDIO_TRACKS: TrackName[] = ["A1", "A2", "A3", "A4"];

function getClipColors(track: TrackName, clip: TimelineClip): { bg: string; border: string } {
  if (clip.kind === "pause") return { bg: "var(--rv-clip-pause)", border: "#9c7036" };
  if (track.startsWith("A")) {
    return { bg: "var(--rv-clip-a1)", border: "var(--rv-clip-a1-border)" };
  }
  if (track === "V3") return { bg: "var(--rv-clip-v3)", border: "#4473b0" };
  if (track === "V2") return { bg: "var(--rv-clip-v2)", border: "#4d8db5" };
  return { bg: "var(--rv-clip-v1)", border: "var(--rv-clip-v1-border)" };
}

/** Deterministic lightweight SVG waveform for audio clips (matches Resolve green waveform). */
const ClipWaveform: React.FC<{ seed: string; widthPx: number }> = ({ seed, widthPx }) => {
  const bars = Math.max(8, Math.min(90, Math.floor(widthPx / 5)));
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) % 997;

  return (
    <svg
      width="100%"
      height="16"
      preserveAspectRatio="none"
      style={{ position: "absolute", bottom: 1, left: 0, opacity: 0.78, pointerEvents: "none" }}
    >
      {Array.from({ length: bars }).map((_, idx) => {
        const h = 3 + ((hash + idx * 17 + (idx % 5) * 7) % 12);
        const xPct = (idx / bars) * 100;
        return (
          <rect
            key={idx}
            x={`${xPct}%`}
            y={16 - h}
            width={`${Math.max(0.6, 70 / bars)}%`}
            height={h}
            fill="#4cb592"
          />
        );
      })}
    </svg>
  );
};

export const MagneticTimeline: React.FC = () => {
  const {
    project,
    activeTool,
    snapping,
    playheadSec,
    pixelsPerSec,
    selectedTrack,
    selectedClipId,
    trackUI,
    setActiveTool,
    toggleSnapping,
    setPlayhead,
    setPixelsPerSec,
    selectClip,
    toggleTrackFlag,
    splitClipAtPlayhead,
    deleteSelectedClip,
    addMarkerAtPlayhead,
  } = useTimelineStore();

  const totalDur = getTimelineDuration(project.tracks);
  const timelineWidth = Math.max(900, Math.ceil((totalDur + 4) * pixelsPerSec));
  const rulerTicks = Array.from({ length: Math.ceil(totalDur + 4) }, (_, i) => i).filter(
    (s) => s % 2 === 0
  );

  const handleRulerClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const rawSec = Math.max(0, x / pixelsPerSec);
    const snapped = snapping ? Math.round(rawSec * 10) / 10 : rawSec;
    setPlayhead(snapped);
  };

  const renderTrackRow = (track: TrackName, isAudio: boolean) => {
    const clips = project.tracks[track];
    const ui = trackUI[track];
    const isActiveTrack = selectedTrack === track;

    return (
      <div
        key={track}
        data-testid={`timeline-track-${track}`}
        style={{
          display: "flex",
          height: "var(--rv-track-h)",
          borderBottom: "1px solid var(--rv-border-outer)",
        }}
      >
        {/* Left Track Header (Resolve 21: crimson active badge, lock, S/M) */}
        <div
          style={{
            width: "var(--rv-track-header-w)",
            flexShrink: 0,
            background: "var(--rv-bg-header)",
            borderRight: "1px solid var(--rv-border-outer)",
            padding: "0 8px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <span
            style={{
              width: 28,
              height: 18,
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 10.5,
              fontWeight: 700,
              fontFamily: "var(--rv-font-mono)",
              background: isActiveTrack ? "rgba(224,65,56,0.18)" : "#1b1c20",
              border: isActiveTrack ? "1px solid var(--rv-red)" : "1px solid var(--rv-border-hairline)",
              color: isActiveTrack ? "#ffffff" : "var(--rv-text-secondary)",
              borderRadius: 2,
            }}
          >
            {track}
          </span>

          <div style={{ display: "flex", alignItems: "center", gap: 3 }}>
            <button
              className={`rv-icon-btn ${ui.locked ? "active" : ""}`}
              style={{ width: 20, height: 18 }}
              onClick={() => toggleTrackFlag(track, "locked")}
              title={`Lock ${track}`}
            >
              <Lock size={10} />
            </button>
            {isAudio && (
              <>
                <button
                  className={`rv-btn ${ui.solo ? "active" : ""}`}
                  style={{ height: 18, padding: "0 5px", fontSize: 10 }}
                  onClick={() => toggleTrackFlag(track, "solo")}
                  title={`Solo ${track}`}
                >
                  S
                </button>
                <button
                  className={`rv-btn ${ui.muted ? "active" : ""}`}
                  style={{ height: 18, padding: "0 5px", fontSize: 10 }}
                  onClick={() => toggleTrackFlag(track, "muted")}
                  title={`Mute ${track}`}
                >
                  M
                </button>
              </>
            )}
          </div>
        </div>

        {/* Right Track Lane */}
        <div
          style={{
            position: "relative",
            width: timelineWidth,
            background: isAudio ? "var(--rv-bg-timeline)" : "var(--rv-bg-timeline-alt)",
            opacity: ui.muted ? 0.42 : 1,
          }}
        >
          {clips.map((clip) => {
            const leftPx = clip.start_sec * pixelsPerSec;
            const widthPx = Math.max(18, (clip.end_sec - clip.start_sec) * pixelsPerSec);
            const isSelected = selectedTrack === track && selectedClipId === clip.id;
            const colors = getClipColors(track, clip);

            return (
              <div
                key={clip.id}
                data-testid={`timeline-clip-${clip.id}`}
                onClick={(e) => {
                  e.stopPropagation();
                  selectClip(track, clip.id);
                  if (activeTool === "blade") {
                    const rect = e.currentTarget.parentElement?.getBoundingClientRect();
                    if (rect) {
                      const clickSec = (e.clientX - rect.left) / pixelsPerSec;
                      setPlayhead(clickSec);
                      splitClipAtPlayhead();
                    }
                  }
                }}
                style={{
                  position: "absolute",
                  left: leftPx,
                  top: 2,
                  width: widthPx,
                  height: "calc(var(--rv-track-h) - 5px)",
                  background: colors.bg,
                  border: isSelected ? "1.5px solid var(--rv-red)" : `1px solid ${colors.border}`,
                  borderRadius: 2,
                  padding: "2px 5px",
                  overflow: "hidden",
                  cursor: activeTool === "blade" ? "col-resize" : "pointer",
                  boxShadow: isSelected ? "0 0 0 1px rgba(224,65,56,0.45)" : "none",
                }}
              >
                <div
                  style={{
                    fontSize: 10,
                    fontWeight: 500,
                    color: "#e6eaf2",
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    position: "relative",
                    zIndex: 2,
                  }}
                >
                  {clip.label ?? clip.id}
                </div>
                {isAudio && <ClipWaveform seed={clip.id} widthPx={widthPx} />}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <section
      data-testid="rv-magnetic-timeline"
      style={{
        height: "44%",
        minHeight: 260,
        background: "var(--rv-bg-timeline)",
        borderTop: "1px solid var(--rv-border-outer)",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
      }}
    >
      {/* Resolve 21 Middle Edit Toolbar */}
      <div
        style={{
          height: "var(--rv-toolbar-h)",
          background: "var(--rv-bg-topbar)",
          borderBottom: "1px solid var(--rv-border-outer)",
          padding: "0 10px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        {/* Tool Selector (Select A, Blade B, Snap N, Marker M, Delete) */}
        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
          <button
            className={`rv-icon-btn ${activeTool === "select" ? "active" : ""}`}
            onClick={() => setActiveTool("select")}
            data-testid="tool-select-btn"
            title="Selection Mode (A)"
          >
            <MousePointer2 size={13} />
          </button>
          <button
            className={`rv-icon-btn ${activeTool === "blade" ? "active" : ""}`}
            onClick={() => setActiveTool("blade")}
            data-testid="tool-blade-btn"
            title="Blade Edit Mode (B)"
          >
            <Scissors size={13} />
          </button>
          <button
            className="rv-btn"
            onClick={() => splitClipAtPlayhead()}
            data-testid="blade-split-btn"
            title="Split clip at playhead (Cmd+B)"
          >
            <span>Split</span>
          </button>
          <button
            className={`rv-icon-btn ${snapping ? "active" : ""}`}
            onClick={toggleSnapping}
            title="Snapping (N)"
          >
            <Magnet size={13} />
          </button>
          <button
            className="rv-icon-btn"
            onClick={() => addMarkerAtPlayhead()}
            title="Add Marker (M)"
          >
            <Bookmark size={13} color="#3f82d9" />
          </button>
          <button
            className="rv-icon-btn"
            onClick={() => deleteSelectedClip()}
            title="Delete Selected Clip"
          >
            <Trash2 size={13} />
          </button>
        </div>

        {/* Timeline Zoom Controls */}
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <button className="rv-icon-btn" onClick={() => setPixelsPerSec(pixelsPerSec - 12)} title="Zoom Out">
            <ZoomOut size={13} />
          </button>
          <input
            aria-label="Timeline Zoom"
            type="range"
            className="rv-slider"
            min={16}
            max={160}
            value={pixelsPerSec}
            onChange={(e) => setPixelsPerSec(Number(e.target.value))}
            style={{ width: 96 }}
          />
          <button className="rv-icon-btn" onClick={() => setPixelsPerSec(pixelsPerSec + 12)} title="Zoom In">
            <ZoomIn size={13} />
          </button>
        </div>
      </div>

      {/* Scrollable Multi-Track Area with Ruler, Render Cache Bar, and Red Playhead */}
      <div style={{ flex: 1, overflow: "auto", position: "relative" }}>
        {/* Timecode Header + Ruler */}
        <div
          style={{
            display: "flex",
            height: 28,
            position: "sticky",
            top: 0,
            zIndex: 10,
            background: "var(--rv-bg-header)",
            borderBottom: "1px solid var(--rv-border-outer)",
          }}
        >
          <div
            style={{
              width: "var(--rv-track-header-w)",
              flexShrink: 0,
              borderRight: "1px solid var(--rv-border-outer)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontFamily: "var(--rv-font-mono)",
              fontSize: 13,
              fontWeight: 600,
              color: "var(--rv-text-bright)",
            }}
          >
            {formatTimecode(playheadSec, project.settings.fps)}
          </div>

          {/* Clickable Timecode Ruler + Blue/Red Render Cache Bar */}
          <div
            onClick={handleRulerClick}
            style={{
              position: "relative",
              width: timelineWidth,
              cursor: "pointer",
              background: "#1c1d21",
            }}
          >
            {/* Render Cache Status Bar (Blue = cached 720p proxy, Red = uncached) */}
            <div
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                right: 0,
                height: 2,
                background:
                  "linear-gradient(90deg, var(--rv-cache-blue) 0%, var(--rv-cache-blue) 68%, var(--rv-cache-red) 68%, var(--rv-cache-red) 100%)",
              }}
            />

            {rulerTicks.map((s) => (
              <div
                key={s}
                style={{
                  position: "absolute",
                  left: s * pixelsPerSec,
                  top: 4,
                  fontSize: 9.5,
                  fontFamily: "var(--rv-font-mono)",
                  color: "var(--rv-text-secondary)",
                  borderLeft: "1px solid #3c3f4a",
                  paddingLeft: 3,
                  height: 22,
                }}
              >
                {formatTimecode(s, project.settings.fps).slice(0, 8)}
              </div>
            ))}

            {/* Timeline Markers */}
            {project.markers.map((mk) => (
              <div
                key={mk.id}
                title={mk.label}
                style={{
                  position: "absolute",
                  left: mk.at_sec * pixelsPerSec - 4,
                  bottom: 2,
                  width: 8,
                  height: 8,
                  borderRadius: 1,
                  background: mk.color === "purple" ? "var(--rv-marker-purple)" : "var(--rv-marker-blue)",
                }}
              />
            ))}
          </div>
        </div>

        {/* Tracks Container with Continuous Crimson Playhead */}
        <div style={{ position: "relative" }}>
          {VIDEO_TRACKS.map((t) => renderTrackRow(t, false))}
          <div style={{ height: 3, background: "var(--rv-border-outer)" }} />
          {AUDIO_TRACKS.map((t) => renderTrackRow(t, true))}

          {/* DaVinci Resolve Crimson Playhead Needle */}
          <div
            data-testid="rv-playhead"
            style={{
              position: "absolute",
              top: 0,
              bottom: 0,
              left: `calc(var(--rv-track-header-w) + ${playheadSec * pixelsPerSec}px)`,
              width: 1.5,
              background: "var(--rv-red)",
              pointerEvents: "none",
              zIndex: 20,
            }}
          >
            <div
              style={{
                position: "absolute",
                top: -6,
                left: -5,
                width: 11,
                height: 7,
                background: "var(--rv-red)",
                clipPath: "polygon(0 0, 100% 0, 50% 100%)",
              }}
            />
          </div>
        </div>
      </div>
    </section>
  );
};
