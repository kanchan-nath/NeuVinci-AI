import React from "react";
import { Copy, RefreshCw } from "lucide-react";
import { useTimelineStore } from "../store/timelineStore";

export const AIReferenceBridge: React.FC = () => {
  const {
    lastAIReferenceTag,
    sidecarConnected,
    lastSyncedAt,
    createAIReference,
    syncFromSidecar,
  } = useTimelineStore();

  return (
    <div
      data-testid="ai-reference-bridge"
      style={{
        background: "var(--rv-bg-panel-deep)",
        border: "1px solid var(--rv-border-hairline)",
        borderRadius: 2,
        padding: 8,
        display: "flex",
        flexDirection: "column",
        gap: 6,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <span style={{ fontSize: 10.5, fontWeight: 600, color: "var(--rv-text-bright)" }}>
          Mode 1 · Select &amp; Reference (₹0 API)
        </span>
        <span
          style={{
            fontSize: 9.5,
            fontFamily: "var(--rv-font-mono)",
            color: sidecarConnected ? "var(--rv-meter-green)" : "var(--rv-text-muted)",
          }}
        >
          {sidecarConnected ? "2-WAY LIVE" : "LOCAL DEMO"}
        </span>
      </div>

      <p style={{ fontSize: 10.5, color: "var(--rv-text-secondary)", lineHeight: 1.4 }}>
        Writes exact clip, track, In/Out, and (x%, y%) coordinates to{" "}
        <code>.neuvinci/active_selection.json</code> for Gemini Tasks, Claude Code, or Codex.
      </p>

      <div style={{ display: "flex", gap: 4 }}>
        <button className="rv-btn rv-btn-accent" onClick={() => void createAIReference()}>
          <Copy size={11} />
          <span>Copy AI Reference</span>
        </button>
        <button className="rv-btn" onClick={() => void syncFromSidecar()} title="Reload project.json from disk">
          <RefreshCw size={11} />
          <span>Hot Reload</span>
        </button>
      </div>

      {lastAIReferenceTag && (
        <div
          data-testid="ai-reference-tag-output"
          style={{
            background: "var(--rv-bg-input)",
            border: "1px solid var(--rv-border-hairline)",
            padding: "4px 6px",
            fontFamily: "var(--rv-font-mono)",
            fontSize: 10,
            color: "#9fd4b8",
            wordBreak: "break-all",
          }}
        >
          {lastAIReferenceTag}
        </div>
      )}

      {lastSyncedAt && (
        <div style={{ fontSize: 9.5, color: "var(--rv-text-muted)", fontFamily: "var(--rv-font-mono)" }}>
          Last synced: {lastSyncedAt}
        </div>
      )}
    </div>
  );
};
