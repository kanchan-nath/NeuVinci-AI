import React, { useState } from "react";
import { Bot, X } from "lucide-react";
import { useTimelineStore } from "../store/timelineStore";
import { AIReferenceBridge } from "./AIReferenceBridge";

export const AIAgentDrawer: React.FC = () => {
  const { showAIDrawer, toggleAIDrawer, setStatusMessage } = useTimelineStore();
  const [prompt, setPrompt] = useState("");

  if (!showAIDrawer) return null;

  return (
    <aside
      data-testid="rv-ai-agent-drawer"
      style={{
        width: 280,
        background: "var(--rv-bg-panel)",
        borderLeft: "1px solid var(--rv-border-outer)",
        display: "flex",
        flexDirection: "column",
      }}
    >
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
        <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <Bot size={13} />
          <span>AI Agent</span>
        </span>
        <button className="rv-icon-btn" onClick={toggleAIDrawer} title="Close AI Agent Drawer">
          <X size={13} />
        </button>
      </div>

      <div style={{ flex: 1, padding: 10, display: "flex", flexDirection: "column", gap: 10, overflowY: "auto" }}>
        <AIReferenceBridge />

        {/* Mode 2: Future-Ready In-App Agent Panel (Resolve Dark Neutral UI) */}
        <div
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
          <span style={{ fontSize: 10.5, fontWeight: 600, color: "var(--rv-text-bright)" }}>
            Mode 2 · In-App CLI Agent (Phase 2C)
          </span>
          <textarea
            rows={3}
            className="rv-input"
            style={{ height: "auto", padding: 6, fontFamily: "var(--rv-font-ui)" }}
            placeholder="e.g. Insert a 2.5s dramatic pause at playhead with deep-boom SFX..."
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
          />
          <button
            className="rv-btn"
            onClick={() => {
              if (!prompt.trim()) return;
              setStatusMessage(`Queued local CLI agent command: "${prompt.trim()}"`);
              setPrompt("");
            }}
          >
            Queue Agent Action
          </button>
        </div>
      </div>
    </aside>
  );
};
