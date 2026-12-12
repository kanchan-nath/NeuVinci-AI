import React, { useEffect, useRef, useState } from "react";
import {
  Bookmark,
  Keyboard,
  Lock,
  Magnet,
  MousePointer2,
  Scissors,
  SlidersHorizontal,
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

/** Deterministic lightweight SVG waveform for audio clips (scales with track height). */
const ClipWaveform: React.FC<{ seed: string; widthPx: number; heightPx: number }> = ({
  seed,
  widthPx,
  heightPx,
}) => {
  const waveH = Math.max(12, Math.min(96, heightPx - 16));
  const bars = Math.max(8, Math.min(120, Math.floor(widthPx / 5)));
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) % 997;

  return (
    <svg
      width="100%"
      height={waveH}
      preserveAspectRatio="none"
      style={{ position: "absolute", bottom: 1, left: 0, opacity: 0.78, pointerEvents: "none" }}
    >
      {Array.from({ length: bars }).map((_, idx) => {
        const ratio = 0.2 + (((hash + idx * 17 + (idx % 5) * 7) % 12) / 15);
        const h = Math.max(3, Math.round(waveH * ratio));
        const xPct = (idx / bars) * 100;
        return (
          <rect
            key={idx}
            x={`${xPct}%`}
            y={waveH - h}
            width={`${Math.max(0.6, 70 / bars)}%`}
            height={h}
            fill="#4cb592"
          />
        );
      })}
    </svg>
  );
};

interface ContextMenuState {
  x: number;
  y: number;
  track: TrackName;
  clipId: string;
}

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
    trackHeights,
    setActiveTool,
    toggleSnapping,
    setPlayhead,
    setPixelsPerSec,
    zoomToFit,
    selectClip,
    toggleTrackFlag,
    setTrackHeight,
    moveClip,
    trimClipEdge,
    duplicateClip,
    copySelectedClip,
    toggleSelectedClipDisabled,
    splitClipAtPlayhead,
    deleteSelectedClip,
    rippleDeleteSelectedClip,
    addMarkerAtPlayhead,
    createAIReference,
    toggleShortcutsModal,
  } = useTimelineStore();

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const rulerRef = useRef<HTMLDivElement | null>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);

  const dragRef = useRef<{
    mode: "scrub" | "move" | "duplicate" | "trim-start" | "trim-end" | "resize-track";
    track?: TrackName;
    clipId?: string;
    startClientX: number;
    startClientY?: number;
    origSec: number;
    origEndSec?: number;
    origHeight?: number;
  } | null>(null);

  const totalDur = getTimelineDuration(project.tracks);
  const timelineWidth = Math.max(900, Math.ceil((totalDur + 8) * pixelsPerSec));

  // Adaptive non-overlapping ruler tick spacing across infinite zoom [2..1200 px/s]
  const tickStepSec =
    pixelsPerSec >= 240
      ? 0.5
      : pixelsPerSec >= 90
      ? 1
      : pixelsPerSec >= 42
      ? 2
      : pixelsPerSec >= 18
      ? 5
      : pixelsPerSec >= 7
      ? 15
      : 30;

  const rulerTicks: number[] = [];
  for (let t = 0; t <= totalDur + 8; t = Number((t + tickStepSec).toFixed(3))) {
    rulerTicks.push(t);
  }

  const snapTime = (rawSec: number, excludeClipId?: string): number => {
    const clamped = Math.max(0, rawSec);
    if (!snapping) return Number(clamped.toFixed(3));
    const snapThresholdSec = 10 / Math.max(2, pixelsPerSec);
    const targets: number[] = [0, playheadSec];
    (Object.values(project.tracks) as TimelineClip[][]).forEach((arr) => {
      arr.forEach((c) => {
        if (c.id !== excludeClipId) {
          targets.push(c.start_sec, c.end_sec);
        }
      });
    });
    for (const t of targets) {
      if (Math.abs(clamped - t) <= snapThresholdSec) return Number(t.toFixed(3));
    }
    return Math.round(clamped * 10) / 10;
  };

  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      const drag = dragRef.current;
      if (!drag) return;

      if (drag.mode === "resize-track" && drag.track && drag.startClientY !== undefined && drag.origHeight !== undefined) {
        const deltaY = e.clientY - drag.startClientY;
        setTrackHeight(drag.track, drag.origHeight + deltaY);
        return;
      }

      if (drag.mode === "scrub" && rulerRef.current) {
        const rect = rulerRef.current.getBoundingClientRect();
        const rawSec = Math.max(0, (e.clientX - rect.left) / pixelsPerSec);
        setPlayhead(snapTime(rawSec));
        return;
      }

      if (!drag.track || !drag.clipId) return;
      const deltaSec = (e.clientX - drag.startClientX) / pixelsPerSec;
      if (drag.mode === "move") {
        moveClip(drag.track, drag.clipId, snapTime(drag.origSec + deltaSec, drag.clipId));
      } else if (drag.mode === "trim-start") {
        trimClipEdge(drag.track, drag.clipId, "start", snapTime(drag.origSec + deltaSec, drag.clipId));
      } else if (drag.mode === "trim-end" && drag.origEndSec !== undefined) {
        trimClipEdge(drag.track, drag.clipId, "end", snapTime(drag.origEndSec + deltaSec, drag.clipId));
      }
    };

    const onMouseUp = (e: MouseEvent) => {
      const drag = dragRef.current;
      if (!drag) return;
      if (drag.mode === "duplicate" && drag.track && drag.clipId) {
        const deltaSec = (e.clientX - drag.startClientX) / pixelsPerSec;
        if (Math.abs(deltaSec) > 0.05) {
          duplicateClip(drag.track, drag.clipId, snapTime(drag.origSec + deltaSec));
        }
      }
      dragRef.current = null;
    };

    const closeMenu = () => setContextMenu(null);

    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
    window.addEventListener("click", closeMenu);
    return () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
      window.removeEventListener("click", closeMenu);
    };
  }, [pixelsPerSec, snapping, playheadSec, project.tracks, setPlayhead, setTrackHeight, moveClip, trimClipEdge, duplicateClip]);

  const handleRulerMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const rawSec = Math.max(0, (e.clientX - rect.left) / pixelsPerSec);
    setPlayhead(snapTime(rawSec));
    dragRef.current = { mode: "scrub", startClientX: e.clientX, origSec: rawSec };
  };

  // Smooth infinite-feel multiplicative zoom with Alt+Scroll (and Shift+Scroll horizontal pan)
  const handleTimelineWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (e.altKey || e.ctrlKey) {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.18 : 1 / 1.18;
      setPixelsPerSec(pixelsPerSec * factor);
    } else if (e.shiftKey && scrollContainerRef.current) {
      e.preventDefault();
      scrollContainerRef.current.scrollLeft += e.deltaY;
    }
  };

  // Logarithmic slider mapping for [2..1200] px/s
  const sliderVal = Math.round(((Math.log(pixelsPerSec) - Math.log(2)) / (Math.log(1200) - Math.log(2))) * 100);
  const setFromSlider = (val: number) => {
    const pps = Math.exp(Math.log(2) + (val / 100) * (Math.log(1200) - Math.log(2)));
    setPixelsPerSec(pps);
  };

  const renderTrackRow = (track: TrackName, isAudio: boolean) => {
    const clips = project.tracks[track];
    const ui = trackUI[track];
    const rowHeight = trackHeights[track] ?? 34;
    const isActiveTrack = selectedTrack === track;

    return (
      <div
        key={track}
        data-testid={`timeline-track-${track}`}
        style={{
          display: "flex",
          height: rowHeight,
          borderBottom: "1px solid var(--rv-border-outer)",
        }}
      >
        {/* Sticky Left Track Header with DaVinci Resolve Bottom-Border Height Resizer */}
        <div
          style={{
            width: "var(--rv-track-header-w)",
            flexShrink: 0,
            position: "sticky",
            left: 0,
            zIndex: 15,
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

          {/* DaVinci Resolve Track Height Resize Handle (hover bottom border -> ns-resize) */}
          <div
            data-testid={`track-resize-${track}`}
            title={`Drag to resize ${track} track height`}
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              dragRef.current = {
                mode: "resize-track",
                track,
                startClientX: e.clientX,
                startClientY: e.clientY,
                origSec: 0,
                origHeight: rowHeight,
              };
            }}
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              bottom: -2,
              height: 5,
              cursor: "ns-resize",
              zIndex: 25,
            }}
          />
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
            const widthPx = Math.max(8, (clip.end_sec - clip.start_sec) * pixelsPerSec);
            const isSelected = selectedTrack === track && selectedClipId === clip.id;
            const isDisabled = Boolean(clip.meta?.disabled);
            const colors = getClipColors(track, clip);

            return (
              <div
                key={clip.id}
                data-testid={`timeline-clip-${clip.id}`}
                onMouseDown={(e) => {
                  if (e.button !== 0 || ui.locked) return;
                  e.stopPropagation();
                  selectClip(track, clip.id);
                  if (activeTool === "blade") {
                    const rect = e.currentTarget.parentElement?.getBoundingClientRect();
                    if (rect) {
                      const clickSec = (e.clientX - rect.left) / pixelsPerSec;
                      setPlayhead(clickSec);
                      splitClipAtPlayhead();
                    }
                    return;
                  }
                  dragRef.current = {
                    mode: e.altKey ? "duplicate" : "move",
                    track,
                    clipId: clip.id,
                    startClientX: e.clientX,
                    origSec: clip.start_sec,
                  };
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  selectClip(track, clip.id);
                  setContextMenu({ x: e.clientX, y: e.clientY, track, clipId: clip.id });
                }}
                style={{
                  position: "absolute",
                  left: leftPx,
                  top: 2,
                  width: widthPx,
                  height: Math.max(16, rowHeight - 5),
                  background: colors.bg,
                  border: isSelected ? "1.5px solid var(--rv-red)" : `1px solid ${colors.border}`,
                  borderRadius: 2,
                  padding: "2px 7px",
                  overflow: "hidden",
                  opacity: isDisabled ? 0.35 : 1,
                  cursor: activeTool === "blade" ? "col-resize" : activeTool === "trim" ? "ew-resize" : "grab",
                  boxShadow: isSelected ? "0 0 0 1px rgba(224,65,56,0.45)" : "none",
                }}
              >
                {/* Left Trim Handle */}
                <div
                  data-testid={`trim-left-${clip.id}`}
                  onMouseDown={(e) => {
                    if (ui.locked) return;
                    e.stopPropagation();
                    selectClip(track, clip.id);
                    dragRef.current = {
                      mode: "trim-start",
                      track,
                      clipId: clip.id,
                      startClientX: e.clientX,
                      origSec: clip.start_sec,
                    };
                  }}
                  style={{
                    position: "absolute",
                    left: 0,
                    top: 0,
                    bottom: 0,
                    width: 6,
                    cursor: "ew-resize",
                    zIndex: 5,
                  }}
                />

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
                    textDecoration: isDisabled ? "line-through" : "none",
                  }}
                >
                  {clip.label ?? clip.id}
                </div>
                {isAudio && <ClipWaveform seed={clip.id} widthPx={widthPx} heightPx={rowHeight} />}

                {/* Right Trim Handle */}
                <div
                  data-testid={`trim-right-${clip.id}`}
                  onMouseDown={(e) => {
                    if (ui.locked) return;
                    e.stopPropagation();
                    selectClip(track, clip.id);
                    dragRef.current = {
                      mode: "trim-end",
                      track,
                      clipId: clip.id,
                      startClientX: e.clientX,
                      origSec: clip.start_sec,
                      origEndSec: clip.end_sec,
                    };
                  }}
                  style={{
                    position: "absolute",
                    right: 0,
                    top: 0,
                    bottom: 0,
                    width: 6,
                    cursor: "ew-resize",
                    zIndex: 5,
                  }}
                />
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
      onWheel={handleTimelineWheel}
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
        {/* Tool Selector (Select A, Trim T, Blade B, Snap N, Marker M, Delete) */}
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
            className={`rv-icon-btn ${activeTool === "trim" ? "active" : ""}`}
            onClick={() => setActiveTool("trim")}
            data-testid="tool-trim-btn"
            title="Trim Edit Mode (T)"
          >
            <SlidersHorizontal size={13} />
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
            title="Lift Delete (Backspace) · Ripple Delete (Shift+Backspace)"
          >
            <Trash2 size={13} />
          </button>
          <button
            className="rv-btn"
            onClick={toggleShortcutsModal}
            data-testid="shortcuts-help-btn"
            title="DaVinci Resolve Keyboard Shortcuts & Mouse Gestures (?)"
          >
            <Keyboard size={12} />
            <span>Shortcuts</span>
          </button>
        </div>

        {/* Timeline Zoom Controls (Logarithmic 2..1200 px/s) */}
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <button className="rv-btn" onClick={() => zoomToFit()} title="Zoom to Fit (Shift+Z)">
            Fit
          </button>
          <button
            className="rv-icon-btn"
            onClick={() => setPixelsPerSec(pixelsPerSec / 1.35)}
            title="Zoom Out (Cmd+- / Alt+Scroll)"
          >
            <ZoomOut size={13} />
          </button>
          <input
            aria-label="Timeline Zoom"
            type="range"
            className="rv-slider"
            min={0}
            max={100}
            value={Math.max(0, Math.min(100, sliderVal))}
            onChange={(e) => setFromSlider(Number(e.target.value))}
            style={{ width: 96 }}
          />
          <button
            className="rv-icon-btn"
            onClick={() => setPixelsPerSec(pixelsPerSec * 1.35)}
            title="Zoom In (Cmd++ / Alt+Scroll)"
          >
            <ZoomIn size={13} />
          </button>
        </div>
      </div>

      {/* Scrollable Multi-Track Area with Ruler, Render Cache Bar, and Red Playhead */}
      <div ref={scrollContainerRef} style={{ flex: 1, overflow: "auto", position: "relative" }}>
        {/* Timecode Header + Ruler */}
        <div
          style={{
            display: "flex",
            height: 28,
            position: "sticky",
            top: 0,
            zIndex: 20,
            background: "var(--rv-bg-header)",
            borderBottom: "1px solid var(--rv-border-outer)",
          }}
        >
          <div
            style={{
              width: "var(--rv-track-header-w)",
              flexShrink: 0,
              position: "sticky",
              left: 0,
              zIndex: 25,
              background: "var(--rv-bg-header)",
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

          {/* Click & Drag Scrubbable Timecode Ruler + Blue/Red Render Cache Bar */}
          <div
            ref={rulerRef}
            data-testid="rv-timeline-ruler"
            onMouseDown={handleRulerMouseDown}
            style={{
              position: "relative",
              width: timelineWidth,
              cursor: "ew-resize",
              background: "#1c1d21",
            }}
          >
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
                  whiteSpace: "nowrap",
                  pointerEvents: "none",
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
                  pointerEvents: "none",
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
              zIndex: 18,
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

      {/* Authentic Resolve Clip Right-Click Context Menu */}
      {contextMenu && (
        <div
          data-testid="rv-clip-context-menu"
          onClick={(e) => e.stopPropagation()}
          style={{
            position: "fixed",
            left: contextMenu.x,
            top: contextMenu.y,
            zIndex: 90,
            minWidth: 190,
            background: "#23252b",
            border: "1px solid #3c3f49",
            borderRadius: 4,
            boxShadow: "0 10px 28px rgba(0,0,0,0.6)",
            padding: 4,
            display: "flex",
            flexDirection: "column",
            gap: 2,
          }}
        >
          {[
            { label: "Split at Playhead (⌘B)", action: () => splitClipAtPlayhead() },
            { label: "Copy Clip (⌘C)", action: () => copySelectedClip() },
            { label: "Enable / Disable Clip (D)", action: () => toggleSelectedClipDisabled() },
            { label: "Lift Delete (⌫)", action: () => deleteSelectedClip() },
            { label: "Ripple Delete (⇧⌫)", action: () => rippleDeleteSelectedClip() },
            { label: "Reference for AI", action: () => void createAIReference() },
          ].map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => {
                item.action();
                setContextMenu(null);
              }}
              style={{
                textAlign: "left",
                background: "transparent",
                border: "none",
                color: "var(--rv-text-bright)",
                fontSize: 11,
                padding: "5px 8px",
                borderRadius: 3,
                cursor: "pointer",
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </section>
  );
};
