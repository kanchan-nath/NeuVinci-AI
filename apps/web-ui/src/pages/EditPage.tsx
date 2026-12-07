import React, { useEffect } from "react";
import { AIAgentDrawer } from "../components/AIAgentDrawer";
import { BottomPageBar } from "../components/BottomPageBar";
import { InspectorPanel } from "../components/InspectorPanel";
import { MagneticTimeline } from "../components/MagneticTimeline";
import { MediaPoolToolbox } from "../components/MediaPoolToolbox";
import { TopBar } from "../components/TopBar";
import { ViewerCanvas } from "../components/ViewerCanvas";
import { ColorPage } from "./ColorPage";
import { DeliverPage } from "./DeliverPage";
import { FairlightPage } from "./FairlightPage";
import { useTimelineStore } from "../store/timelineStore";

export const EditPage: React.FC = () => {
  const {
    activePage,
    showInspector,
    isPlaying,
    setPlaying,
    splitClipAtPlayhead,
    undo,
    redo,
    saveToSidecar,
    setInPoint,
    setOutPoint,
    playheadSec,
  } = useTimelineStore();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT")) {
        return;
      }

      if (e.code === "Space") {
        e.preventDefault();
        setPlaying(!isPlaying);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        splitClipAtPlayhead();
      } else if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === "z") {
        e.preventDefault();
        redo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        undo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void saveToSidecar();
      } else if (e.key.toLowerCase() === "i") {
        setInPoint(playheadSec);
      } else if (e.key.toLowerCase() === "o") {
        setOutPoint(playheadSec);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isPlaying, playheadSec, setPlaying, splitClipAtPlayhead, undo, redo, saveToSidecar, setInPoint, setOutPoint]);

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
      ) : activePage === "color" ? (
        <ColorPage />
      ) : activePage === "fairlight" ? (
        <FairlightPage />
      ) : (
        <DeliverPage />
      )}

      <BottomPageBar />
    </div>
  );
};
