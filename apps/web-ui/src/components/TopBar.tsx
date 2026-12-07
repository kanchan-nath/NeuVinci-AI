import React from "react";
import {
  Bot,
  FolderOpen,
  Layers,
  Save,
  SlidersHorizontal,
  Sparkles,
  Undo2,
  Redo2,
} from "lucide-react";
import { useTimelineStore } from "../store/timelineStore";

export const TopBar: React.FC = () => {
  const {
    project,
    dirty,
    showInspector,
    showAIDrawer,
    showEffectsToolbox,
    past,
    future,
    toggleInspector,
    toggleAIDrawer,
    toggleEffectsToolbox,
    undo,
    redo,
    saveToSidecar,
  } = useTimelineStore();

  return (
    <header
      data-testid="rv-topbar"
      style={{
        height: "var(--rv-topbar-h)",
        background: "var(--rv-bg-topbar)",
        borderBottom: "1px solid var(--rv-border-outer)",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "0 10px",
        flexShrink: 0,
      }}
    >
      {/* Left Workspace Panel Toggles (Resolve 21 style) */}
      <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
        <button className="rv-btn active" title="Media Pool">
          <FolderOpen size={13} />
          <span>Media Pool</span>
        </button>
        <button
          className={`rv-btn ${showEffectsToolbox ? "active" : ""}`}
          onClick={toggleEffectsToolbox}
          title="Effects & SilenceCut Toolbox"
        >
          <Sparkles size={13} />
          <span>Effects</span>
        </button>
        <button className="rv-icon-btn" onClick={undo} disabled={past.length === 0} title="Undo (Cmd+Z)">
          <Undo2 size={13} />
        </button>
        <button className="rv-icon-btn" onClick={redo} disabled={future.length === 0} title="Redo (Cmd+Shift+Z)">
          <Redo2 size={13} />
        </button>
      </div>

      {/* Center Project Title + Resolve Crimson 'Edited' indicator */}
      <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12 }}>
        <span style={{ fontWeight: 600, color: "var(--rv-text-bright)" }}>{project.name}</span>
        {dirty && (
          <span style={{ color: "var(--rv-red)", fontWeight: 500, fontSize: 11 }}>Edited</span>
        )}
        <span
          style={{
            fontSize: 10,
            fontFamily: "var(--rv-font-mono)",
            color: "var(--rv-text-muted)",
            border: "1px solid var(--rv-border-hairline)",
            padding: "1px 5px",
            borderRadius: 2,
          }}
        >
          {project.settings.aspect_ratio} · {project.settings.fps}fps · {project.settings.performance_profile.toUpperCase()}
        </span>
      </div>

      {/* Right Panel Toggles */}
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <button className="rv-btn" onClick={() => void saveToSidecar()} title="Save & Sync project.json (Cmd+S)">
          <Save size={12} />
          <span>Sync JSON</span>
        </button>
        <button
          className={`rv-btn ${showInspector ? "active" : ""}`}
          onClick={toggleInspector}
          title="Toggle Inspector"
        >
          <SlidersHorizontal size={12} />
          <span>Inspector</span>
        </button>
        <button
          className={`rv-btn ${showAIDrawer ? "active" : ""}`}
          onClick={toggleAIDrawer}
          data-testid="toggle-ai-drawer"
          title="Toggle AI Agent Drawer"
        >
          <Bot size={12} />
          <span>AI Agent</span>
        </button>
        <span className="rv-icon-btn" title="Tracks">
          <Layers size={13} />
        </span>
      </div>
    </header>
  );
};
