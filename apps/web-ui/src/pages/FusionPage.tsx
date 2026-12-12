import React, { useState } from "react";
import { sidecarClient } from "../api/sidecarClient";
import { useTimelineStore } from "../store/timelineStore";

interface MotionTemplate {
  id: string;
  name: string;
  category: string;
  defaultDuration: number;
  defaultText: string;
  defaultColor: string;
  defaultX: number;
  defaultY: number;
}

const MOTION_TEMPLATES: MotionTemplate[] = [
  { id: "curved_arrow_callout", name: "Curved Arrow Callout", category: "Callouts & Arrows", defaultDuration: 2.5, defaultText: "Look here!", defaultColor: "#e04138", defaultX: 55, defaultY: 42 },
  { id: "spotlight_box", name: "UI Spotlight Box", category: "Callouts & Arrows", defaultDuration: 3.0, defaultText: "Key Button", defaultColor: "#3f82d9", defaultX: 50, defaultY: 50 },
  { id: "circle_highlight", name: "Hand-Drawn Circle Highlight", category: "Callouts & Arrows", defaultDuration: 2.2, defaultText: "Focus", defaultColor: "#e5a93c", defaultX: 48, defaultY: 48 },
  { id: "pointer_zoom_ring", name: "Click Ripple Ring", category: "Callouts & Arrows", defaultDuration: 1.2, defaultText: "Click", defaultColor: "#4cb592", defaultX: 50, defaultY: 50 },
  { id: "lower_third_resolve", name: "Resolve Minimal Lower Third", category: "Lower Thirds", defaultDuration: 4.0, defaultText: "Kanchan Nath · Full-Stack AI", defaultColor: "#e04138", defaultX: 25, defaultY: 82 },
  { id: "chapter_pill", name: "Chapter Pill Banner", category: "Lower Thirds", defaultDuration: 3.5, defaultText: "01 · Architecture", defaultColor: "#3f82d9", defaultX: 50, defaultY: 16 },
  { id: "subscribe_pill", name: "Clean Subscribe Pill", category: "Lower Thirds", defaultDuration: 3.0, defaultText: "The Rover Kanchan", defaultColor: "#e04138", defaultX: 50, defaultY: 84 },
  { id: "source_citation_badge", name: "Source Citation Tag", category: "Lower Thirds", defaultDuration: 3.5, defaultText: "Source: Official Docs", defaultColor: "#9354d6", defaultX: 78, defaultY: 88 },
  { id: "kpi_counter_card", name: "Animated KPI Counter", category: "KPI & Stats", defaultDuration: 3.0, defaultText: "6.34 GB → 1.5 GB", defaultColor: "#4cb592", defaultX: 50, defaultY: 32 },
  { id: "comparison_split_bar", name: "Before / After Stat Bar", category: "KPI & Stats", defaultDuration: 3.5, defaultText: "Speedup: 4.2x", defaultColor: "#3f82d9", defaultX: 50, defaultY: 50 },
  { id: "benchmark_sparkline", name: "Metric Sparkline Card", category: "KPI & Stats", defaultDuration: 3.5, defaultText: "M2 Cool Mode · 48°C", defaultColor: "#4cb592", defaultX: 70, defaultY: 26 },
  { id: "timeline_progress_bar", name: "Shorts Progress Bar", category: "KPI & Stats", defaultDuration: 5.0, defaultText: "Progress", defaultColor: "#e04138", defaultX: 50, defaultY: 94 },
  { id: "floating_code_card", name: "3D Floating Code Snippet", category: "Code & UI Cards", defaultDuration: 4.0, defaultText: "neuvinci pipeline --cool", defaultColor: "#4cb592", defaultX: 50, defaultY: 45 },
  { id: "terminal_command_toast", name: "macOS Terminal Toast", category: "Code & UI Cards", defaultDuration: 3.2, defaultText: "$ neuvinci export --res 2k", defaultColor: "#3f82d9", defaultX: 50, defaultY: 74 },
  { id: "keycap_shortcut_badge", name: "Shortcut Keycap Badge", category: "Code & UI Cards", defaultDuration: 2.0, defaultText: "⌘ + B  Split Clip", defaultColor: "#e5a93c", defaultX: 50, defaultY: 80 },
  { id: "glass_ui_callout_card", name: "3D Tilted Feature Card", category: "Code & UI Cards", defaultDuration: 3.5, defaultText: "100% Local Offline AI", defaultColor: "#9354d6", defaultX: 50, defaultY: 42 },
];

export const FusionPage: React.FC = () => {
  const { project, projectDir, playheadSec, sidecarConnected, addFusionClipToV4 } = useTimelineStore();
  const [selectedId, setSelectedId] = useState<string>(MOTION_TEMPLATES[0].id);
  const [engine, setEngine] = useState<"playwright" | "remotion">("playwright");
  const [text, setText] = useState<string>(MOTION_TEMPLATES[0].defaultText);
  const [color, setColor] = useState<string>(MOTION_TEMPLATES[0].defaultColor);
  const [xPct, setXPct] = useState<number>(MOTION_TEMPLATES[0].defaultX);
  const [yPct, setYPct] = useState<number>(MOTION_TEMPLATES[0].defaultY);
  const [scale, setScale] = useState<number>(1.0);
  const [durationSec, setDurationSec] = useState<number>(MOTION_TEMPLATES[0].defaultDuration);
  const [notice, setNotice] = useState<string>("Select any of the 16 templates and place directly onto Track V4.");

  const tpl = MOTION_TEMPLATES.find((t) => t.id === selectedId) ?? MOTION_TEMPLATES[0];

  const selectTemplate = (t: MotionTemplate) => {
    setSelectedId(t.id);
    setText(t.defaultText);
    setColor(t.defaultColor);
    setXPct(t.defaultX);
    setYPct(t.defaultY);
    setDurationSec(t.defaultDuration);
  };

  const placeOnV4 = async () => {
    const params = { text, color, x_pct: xPct, y_pct: yPct, scale };
    addFusionClipToV4({
      templateId: tpl.id,
      label: `${tpl.name}: ${text}`,
      atSec: playheadSec,
      durationSec,
      engine,
      params,
    });
    if (sidecarConnected && projectDir) {
      try {
        await sidecarClient.addFusionOverlay(projectDir, {
          template_id: tpl.id,
          at_sec: playheadSec,
          duration_sec: durationSec,
          engine,
          params,
          render_clip: true,
        });
      } catch {
        // Local store already updated cleanly
      }
    }
    setNotice(`Placed "${tpl.name}" on V4 @ ${playheadSec.toFixed(2)}s (${engine} engine).`);
  };

  return (
    <div
      data-testid="neuvinci-fusion-page"
      style={{
        flex: 1,
        display: "flex",
        minHeight: 0,
        background: "var(--rv-bg-app)",
        color: "var(--rv-text-primary)",
      }}
    >
      {/* Left: 16-Template Library */}
      <aside
        data-testid="fusion-template-library"
        style={{
          width: 260,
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
          Motion Templates ({MOTION_TEMPLATES.length})
        </div>

        <div style={{ padding: 8, display: "flex", flexDirection: "column", gap: 4 }}>
          {MOTION_TEMPLATES.map((t) => {
            const active = t.id === selectedId;
            return (
              <button
                key={t.id}
                type="button"
                data-testid={`fusion-tpl-${t.id}`}
                onClick={() => selectTemplate(t)}
                style={{
                  textAlign: "left",
                  padding: "6px 8px",
                  borderRadius: 4,
                  border: active ? "1px solid var(--rv-red)" : "1px solid var(--rv-border-subtle)",
                  background: active ? "#2d2224" : "var(--rv-bg-panel-deep)",
                  color: "var(--rv-text-bright)",
                  cursor: "pointer",
                }}
              >
                <div style={{ fontSize: 11.5, fontWeight: 600 }}>{t.name}</div>
                <div style={{ fontSize: 9.5, color: "var(--rv-text-secondary)" }}>
                  {t.category} • {t.defaultDuration}s
                </div>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Center: Live Transparent Stage Preview + Node Flow */}
      <section
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          padding: 12,
          gap: 10,
          minWidth: 0,
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 11.5 }}>
          <span>
            Fusion Stage • Active Template: <strong style={{ color: "var(--rv-text-bright)" }}>{tpl.name}</strong>
          </span>
          <span style={{ color: "var(--rv-text-secondary)" }}>
            Track V4 Clips: <strong data-testid="fusion-v4-count">{project.tracks.V4.length}</strong>
          </span>
        </div>

        {/* Transparent Alpha Checkerboard Stage */}
        <div
          style={{
            flex: 1,
            position: "relative",
            borderRadius: 4,
            border: "1px solid var(--rv-border-subtle)",
            background:
              "repeating-conic-gradient(#1a1b1f 0% 25%, #22242a 0% 50%) 50% / 16px 16px",
            overflow: "hidden",
            minHeight: 220,
          }}
        >
          <div
            style={{
              position: "absolute",
              left: `${xPct}%`,
              top: `${yPct}%`,
              transform: `translate(-50%, -50%) scale(${scale})`,
              background: color,
              color: "#ffffff",
              padding: "10px 16px",
              borderRadius: 6,
              border: "1px solid rgba(255,255,255,0.45)",
              fontWeight: 600,
              fontSize: 13,
              boxShadow: "0 8px 24px rgba(0,0,0,0.45)",
              whiteSpace: "nowrap",
            }}
          >
            {text || tpl.name}
          </div>
        </div>

        {/* Fusion Node Flow Strip */}
        <div
          data-testid="fusion-node-flow"
          style={{
            height: 76,
            background: "var(--rv-bg-panel)",
            border: "1px solid var(--rv-border-subtle)",
            borderRadius: 4,
            padding: "8px 12px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            fontSize: 11,
          }}
        >
          {["TemplateIn", "Transform2D", "DropShadow", "AlphaPremult", "MediaOut (V4)"].map((node, idx) => (
            <React.Fragment key={node}>
              <div
                style={{
                  padding: "6px 10px",
                  borderRadius: 4,
                  background: "var(--rv-bg-panel-deep)",
                  border: idx === 4 ? "1px solid var(--rv-red)" : "1px solid var(--rv-border-subtle)",
                  color: "var(--rv-text-bright)",
                  fontWeight: 600,
                }}
              >
                {node}
              </div>
              {idx < 4 && <span style={{ color: "var(--rv-text-secondary)" }}>→</span>}
            </React.Fragment>
          ))}
        </div>

        <div style={{ fontSize: 11, color: "var(--rv-text-secondary)" }}>{notice}</div>
      </section>

      {/* Right: Motion Inspector & Swappable Engine Controls */}
      <aside
        style={{
          width: 280,
          background: "var(--rv-bg-panel)",
          borderLeft: "1px solid var(--rv-border-subtle)",
          padding: 12,
          display: "flex",
          flexDirection: "column",
          gap: 10,
          fontSize: 11,
        }}
      >
        <div style={{ fontSize: 12, fontWeight: 600, color: "var(--rv-text-bright)" }}>
          Fusion Inspector
        </div>

        <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <span style={{ color: "var(--rv-text-secondary)" }}>Render Engine</span>
          <select
            aria-label="Motion Render Engine"
            value={engine}
            onChange={(e) => setEngine(e.target.value as "playwright" | "remotion")}
            style={{
              background: "var(--rv-bg-panel-deep)",
              border: "1px solid var(--rv-border-subtle)",
              borderRadius: 3,
              padding: "5px 8px",
              color: "var(--rv-text-bright)",
            }}
          >
            <option value="playwright">Playwright + SVG/GSAP (MIT Free)</option>
            <option value="remotion">Remotion Adapter (Swappable)</option>
          </select>
        </label>

        <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <span style={{ color: "var(--rv-text-secondary)" }}>Overlay Label / Text</span>
          <input
            aria-label="Overlay Text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            style={{
              background: "var(--rv-bg-panel-deep)",
              border: "1px solid var(--rv-border-subtle)",
              borderRadius: 3,
              padding: "5px 8px",
              color: "var(--rv-text-bright)",
            }}
          />
        </label>

        <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <span>Position X ({xPct}%)</span>
          <input type="range" min={10} max={90} value={xPct} onChange={(e) => setXPct(Number(e.target.value))} />
        </label>

        <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <span>Position Y ({yPct}%)</span>
          <input type="range" min={10} max={94} value={yPct} onChange={(e) => setYPct(Number(e.target.value))} />
        </label>

        <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <span>Scale ({scale.toFixed(2)}x)</span>
          <input
            type="range"
            min={0.5}
            max={1.8}
            step={0.05}
            value={scale}
            onChange={(e) => setScale(Number(e.target.value))}
          />
        </label>

        <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <span>Duration ({durationSec.toFixed(1)}s)</span>
          <input
            type="range"
            min={0.5}
            max={8.0}
            step={0.1}
            value={durationSec}
            onChange={(e) => setDurationSec(Number(e.target.value))}
          />
        </label>

        <button
          type="button"
          data-testid="place-on-v4-btn"
          onClick={() => void placeOnV4()}
          style={{
            marginTop: 6,
            padding: "8px 12px",
            borderRadius: 4,
            border: "none",
            background: "var(--rv-red)",
            color: "#ffffff",
            fontWeight: 600,
            fontSize: 12,
            cursor: "pointer",
          }}
        >
          Place on V4 Track
        </button>
      </aside>
    </div>
  );
};
