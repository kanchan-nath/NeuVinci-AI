import React, { useEffect } from "react";
import { AIAgentDrawer } from "../components/AIAgentDrawer";
import { BottomPageBar } from "../components/BottomPageBar";
import { InspectorPanel } from "../components/InspectorPanel";
import { MagneticTimeline } from "../components/MagneticTimeline";
import { MediaPoolToolbox } from "../components/MediaPoolToolbox";
import { ShortcutsModal } from "../components/ShortcutsModal";
import { TopBar } from "../components/TopBar";
import { ViewerCanvas } from "../components/ViewerCanvas";
import { ColorPage } from "./ColorPage";
import { DeliverPage } from "./DeliverPage";
import { FairlightPage } from "./FairlightPage";
import { FusionPage } from "./FusionPage";
import { useTimelineStore } from "../store/timelineStore";
import { getTimelineDuration } from "../utils/timecode";

export const EditPage: React.FC = () => {
  const {
    project,
    activePage,
    showInspector,
    isPlaying,
    shuttleSpeed,
    loopPlayback,
    playheadSec,
    pixelsPerSec,
    setActivePage,
    setActiveTool,
    setPlaying,
    shuttleReverse,
    shuttleStop,
    shuttleForward,
    stepFrames,
    jumpToEditPoint,
    jumpToMarker,
    toggleLoop,
    toggleSnapping,
    addMarkerAtPlayhead,
    splitClipAtPlayhead,
    splitAllTracksAtPlayhead,
    deleteSelectedClip,
    rippleDeleteSelectedClip,
    copySelectedClip,
    pasteClipAtPlayhead,
    toggleSelectedClipDisabled,
    undo,
    redo,
    saveToSidecar,
    setPlayhead,
    setInPoint,
    setOutPoint,
    clearInOut,
    setPixelsPerSec,
    zoomToFit,
    toggleShortcutsModal,
  } = useTimelineStore();

  // Live playback / J-K-L shuttle timer
  useEffect(() => {
    if (!isPlaying || shuttleSpeed === 0) return;
    const totalDur = Math.max(1, getTimelineDuration(project.tracks));
    const timer = window.setInterval(() => {
      const cur = useTimelineStore.getState().playheadSec;
      const next = cur + 0.05 * shuttleSpeed;
      if (next < 0) {
        setPlayhead(0);
        shuttleStop();
      } else if (next > totalDur) {
        if (loopPlayback) {
          setPlayhead(0);
        } else {
          setPlayhead(totalDur);
          shuttleStop();
        }
      } else {
        setPlayhead(next);
      }
    }, 50);
    return () => window.clearInterval(timer);
  }, [isPlaying, shuttleSpeed, loopPlayback, project.tracks, setPlayhead, shuttleStop]);

  // Authentic DaVinci Resolve 21 Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT")) {
        return;
      }

      const mod = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();

      // Workspace page switching (Resolve Shift+4..8)
      if (!mod && e.shiftKey) {
        if (e.code === "Digit4") {
          e.preventDefault();
          setActivePage("edit");
          return;
        }
        if (e.code === "Digit5") {
          e.preventDefault();
          setActivePage("fusion");
          return;
        }
        if (e.code === "Digit6") {
          e.preventDefault();
          setActivePage("color");
          return;
        }
        if (e.code === "Digit7") {
          e.preventDefault();
          setActivePage("fairlight");
          return;
        }
        if (e.code === "Digit8") {
          e.preventDefault();
          setActivePage("deliver");
          return;
        }
      }

      // Shortcuts Cheat Sheet (?)
      if (e.key === "?" || (mod && e.altKey && key === "k")) {
        e.preventDefault();
        toggleShortcutsModal();
        return;
      }

      // Transport & J-K-L Shuttle
      if (e.code === "Space") {
        e.preventDefault();
        setPlaying(!isPlaying);
      } else if (!mod && !e.altKey && key === "j") {
        e.preventDefault();
        shuttleReverse();
      } else if (!mod && !e.altKey && key === "k") {
        e.preventDefault();
        shuttleStop();
      } else if (!mod && !e.altKey && key === "l") {
        e.preventDefault();
        shuttleForward();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        stepFrames(e.shiftKey ? -(project.settings.fps || 60) : -1);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        stepFrames(e.shiftKey ? project.settings.fps || 60 : 1);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        if (e.shiftKey) jumpToMarker("prev");
        else jumpToEditPoint("prev");
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        if (e.shiftKey) jumpToMarker("next");
        else jumpToEditPoint("next");
      } else if (e.key === "Home") {
        e.preventDefault();
        setPlayhead(0);
      } else if (e.key === "End") {
        e.preventDefault();
        setPlayhead(getTimelineDuration(project.tracks));
      } else if (mod && e.key === "/") {
        e.preventDefault();
        toggleLoop();

      // Tools & Editing Modes (A, T, B, N, M, D, I, O, Alt+X)
      } else if (!mod && !e.altKey && !e.shiftKey && key === "a") {
        setActiveTool("select");
      } else if (!mod && !e.altKey && !e.shiftKey && key === "t") {
        setActiveTool("trim");
      } else if (!mod && !e.altKey && !e.shiftKey && key === "b") {
        setActiveTool("blade");
      } else if (!mod && !e.altKey && !e.shiftKey && key === "n") {
        toggleSnapping();
      } else if (!mod && !e.altKey && !e.shiftKey && key === "m") {
        addMarkerAtPlayhead();
      } else if (!mod && !e.altKey && !e.shiftKey && key === "d") {
        toggleSelectedClipDisabled();
      } else if (!mod && !e.altKey && !e.shiftKey && key === "i") {
        setInPoint(playheadSec);
      } else if (!mod && !e.altKey && !e.shiftKey && key === "o") {
        setOutPoint(playheadSec);
      } else if (e.altKey && key === "x") {
        e.preventDefault();
        clearInOut();

      // Razor / Split, Delete / Ripple Delete, Copy / Paste
      } else if (mod && e.shiftKey && key === "b") {
        e.preventDefault();
        splitAllTracksAtPlayhead();
      } else if (mod && key === "b") {
        e.preventDefault();
        splitClipAtPlayhead();
      } else if (e.key === "Delete" || (e.key === "Backspace" && e.shiftKey)) {
        e.preventDefault();
        rippleDeleteSelectedClip();
      } else if (e.key === "Backspace") {
        e.preventDefault();
        deleteSelectedClip();
      } else if (mod && key === "c") {
        e.preventDefault();
        copySelectedClip();
      } else if (mod && key === "v") {
        e.preventDefault();
        pasteClipAtPlayhead();

      // Undo / Redo / Save / Zoom
      } else if (mod && e.shiftKey && key === "z") {
        e.preventDefault();
        redo();
      } else if (mod && key === "z") {
        e.preventDefault();
        undo();
      } else if (!mod && e.shiftKey && key === "z") {
        e.preventDefault();
        zoomToFit();
      } else if (mod && (e.key === "=" || e.key === "+")) {
        e.preventDefault();
        setPixelsPerSec(pixelsPerSec * 1.35);
      } else if (mod && e.key === "-") {
        e.preventDefault();
        setPixelsPerSec(pixelsPerSec / 1.35);
      } else if (mod && key === "s") {
        e.preventDefault();
        void saveToSidecar();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    project,
    isPlaying,
    playheadSec,
    pixelsPerSec,
    setActivePage,
    setActiveTool,
    setPlaying,
    shuttleReverse,
    shuttleStop,
    shuttleForward,
    stepFrames,
    jumpToEditPoint,
    jumpToMarker,
    toggleLoop,
    toggleSnapping,
    addMarkerAtPlayhead,
    splitClipAtPlayhead,
    splitAllTracksAtPlayhead,
    deleteSelectedClip,
    rippleDeleteSelectedClip,
    copySelectedClip,
    pasteClipAtPlayhead,
    toggleSelectedClipDisabled,
    undo,
    redo,
    saveToSidecar,
    setPlayhead,
    setInPoint,
    setOutPoint,
    clearInOut,
    setPixelsPerSec,
    zoomToFit,
    toggleShortcutsModal,
  ]);

  return (
    <div
      data-testid="neuvinci-edit-page"
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        background: "var(--rv-bg-app)",
      }}
    >
      <TopBar />

      {activePage === "edit" ? (
        <>
          <div style={{ flex: 1, display: "flex", minHeight: 0, overflow: "hidden" }}>
            <MediaPoolToolbox />
            <ViewerCanvas />
            {showInspector && <InspectorPanel />}
            <AIAgentDrawer />
          </div>
          <MagneticTimeline />
        </>
      ) : activePage === "fusion" ? (
        <FusionPage />
      ) : activePage === "color" ? (
        <ColorPage />
      ) : activePage === "fairlight" ? (
        <FairlightPage />
      ) : (
        <DeliverPage />
      )}

      <BottomPageBar />
      <ShortcutsModal />
    </div>
  );
};
