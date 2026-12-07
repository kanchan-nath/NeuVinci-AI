import React, { useState } from "react";
import { sidecarClient } from "../api/sidecarClient";
import { useTimelineStore } from "../store/timelineStore";

interface ColorPipelineState {
  preset: string;
  denoise: { enabled: boolean; strength: number };
  wb: { enabled: boolean; temperature: number; tint: number };
  wheels: {
    enabled: boolean;
    lift: [number, number, number];
    gamma: [number, number, number];
    gain: [number, number, number];
    exposure: number;
    contrast: number;
    saturation: number;
  };
  skin_tone: { enabled: boolean; warmth: number; smoothness: number };
  lut: { enabled: boolean; path: string | null; intensity: number };
  cas: { enabled: boolean; strength: number };
  vignette: { enabled: boolean; strength: number };
}

const DEFAULT_COLOR_STATE: ColorPipelineState = {
  preset: "neutral",
  denoise: { enabled: false, strength: 0.2 },
  wb: { enabled: true, temperature: 0, tint: 0 },
  wheels: {
    enabled: true,
    lift: [0, 0, 0],
    gamma: [0, 0, 0],
    gain: [0, 0, 0],
    exposure: 0,
    contrast: 1.0,
    saturation: 1.0,
  },
  skin_tone: { enabled: false, warmth: 0, smoothness: 0 },
  lut: { enabled: false, path: null, intensity: 0.8 },
  cas: { enabled: false, strength: 0.25 },
  vignette: { enabled: false, strength: 0.2 },
};

const PRESET_MAP: Record<string, ColorPipelineState> = {
  facecam_pro: {
    preset: "facecam_pro",
    denoise: { enabled: true, strength: 0.22 },
    wb: { enabled: true, temperature: 6, tint: 2 },
    wheels: {
      enabled: true,
      lift: [-0.02, -0.01, 0.01],
      gamma: [0.02, 0.01, -0.01],
      gain: [0.04, 0.03, 0.01],
      exposure: 0.05,
      contrast: 1.08,
      saturation: 1.08,
    },
    skin_tone: { enabled: true, warmth: 0.15, smoothness: 0.18 },
    lut: { enabled: false, path: null, intensity: 0.75 },
    cas: { enabled: true, strength: 0.3 },
    vignette: { enabled: true, strength: 0.18 },
  },
  cinematic_teal_orange: {
    preset: "cinematic_teal_orange",
    denoise: { enabled: true, strength: 0.18 },
    wb: { enabled: true, temperature: 4, tint: -2 },
    wheels: {
      enabled: true,
      lift: [-0.06, 0.01, 0.07],
      gamma: [0.03, 0, -0.03],
      gain: [0.08, 0.02, -0.05],
      exposure: 0.02,
      contrast: 1.15,
      saturation: 1.12,
    },
    skin_tone: { enabled: true, warmth: 0.2, smoothness: 0.1 },
    lut: { enabled: false, path: null, intensity: 0.8 },
    cas: { enabled: true, strength: 0.25 },
    vignette: { enabled: true, strength: 0.28 },
  },
  clean_studio: {
    preset: "clean_studio",
    denoise: { enabled: true, strength: 0.15 },
    wb: { enabled: true, temperature: 0, tint: 0 },
    wheels: {
      enabled: true,
      lift: [-0.01, -0.01, -0.01],
      gamma: [0.01, 0.01, 0.01],
      gain: [0.03, 0.03, 0.03],
      exposure: 0.03,
      contrast: 1.05,
      saturation: 1.04,
    },
    skin_tone: { enabled: true, warmth: 0.08, smoothness: 0.12 },
    lut: { enabled: false, path: null, intensity: 0.7 },
    cas: { enabled: true, strength: 0.2 },
    vignette: { enabled: false, strength: 0 },
  },
  reset: DEFAULT_COLOR_STATE,
};

const NODE_STEPS = [
  { key: "denoise", code: "01", label: "Denoise" },
  { key: "wb", code: "02", label: "White Bal" },
  { key: "wheels", code: "03", label: "Lift/Gam/Gain" },
  { key: "skin_tone", code: "04", label: "Skin-Tone" },
  { key: "lut", code: "05", label: ".cube LUT" },
  { key: "cas", code: "06", label: "CAS Sharp" },
  { key: "vignette", code: "07", label: "Vignette" },
] as const;

export const ColorPage: React.FC = () => {
  const { project, projectDir, sidecarConnected, updateColorNodes } = useTimelineStore();
  const [splitCompare, setSplitCompare] = useState(true);
  const [selectedNode, setSelectedNode] = useState<string>("wheels");
  const [verifyNote, setVerifyNote] = useState<string>("7-Node JSON Color Pipeline ready (100% CLI parity)");

  const nodes: ColorPipelineState = {
    ...DEFAULT_COLOR_STATE,
    ...(project.color_nodes as Partial<ColorPipelineState>),
    wb: { ...DEFAULT_COLOR_STATE.wb, ...((project.color_nodes as Partial<ColorPipelineState>).wb ?? {}) },
    wheels: {
      ...DEFAULT_COLOR_STATE.wheels,
      ...((project.color_nodes as Partial<ColorPipelineState>).wheels ?? {}),
    },
    denoise: {
      ...DEFAULT_COLOR_STATE.denoise,
      ...((project.color_nodes as Partial<ColorPipelineState>).denoise ?? {}),
    },
    skin_tone: {
      ...DEFAULT_COLOR_STATE.skin_tone,
      ...((project.color_nodes as Partial<ColorPipelineState>).skin_tone ?? {}),
    },
    lut: { ...DEFAULT_COLOR_STATE.lut, ...((project.color_nodes as Partial<ColorPipelineState>).lut ?? {}) },
    cas: { ...DEFAULT_COLOR_STATE.cas, ...((project.color_nodes as Partial<ColorPipelineState>).cas ?? {}) },
    vignette: {
      ...DEFAULT_COLOR_STATE.vignette,
      ...((project.color_nodes as Partial<ColorPipelineState>).vignette ?? {}),
    },
  };

  const applyPreset = async (presetId: string) => {
    const presetObj = PRESET_MAP[presetId] ?? DEFAULT_COLOR_STATE;
    updateColorNodes(presetObj as unknown as Record<string, unknown>);
    setVerifyNote(`Applied preset: ${presetId}`);
    if (sidecarConnected && projectDir) {
      try {
        await sidecarClient.applyColorPreset(projectDir, presetId);
      } catch {
        // Keep local store updated in offline mode
      }
    }
  };

  const patchWheels = (patch: Partial<ColorPipelineState["wheels"]>) => {
    const next = { ...nodes.wheels, ...patch };
    updateColorNodes({ wheels: next });
  };

  const patchWb = (patch: Partial<ColorPipelineState["wb"]>) => {
    const next = { ...nodes.wb, ...patch };
    updateColorNodes({ wb: next });
  };

  const runBeforeAfter = async () => {
    if (sidecarConnected && projectDir) {
      try {
        const res = await sidecarClient.renderColorBeforeAfter(projectDir, 0);
        setVerifyNote(`Before/After PNG rendered: ${String(res.before_after_png ?? "cache/color/")}`);
        return;
      } catch {
        // Fall through to offline status
      }
    }
    setVerifyNote("Before/After split-screen active in Color Viewer (connect sidecar to write PNG).");
  };

  const cssFilter = `brightness(${(1 + nodes.wheels.exposure).toFixed(2)}) contrast(${nodes.wheels.contrast.toFixed(
    2
  )}) saturate(${nodes.wheels.saturation.toFixed(2)})`;

  return (
    <div
      data-testid="neuvinci-color-page"
      style={{
        flex: 1,
        display: "flex",
        flexDirection: "column",
        minHeight: 0,
        background: "var(--rv-bg-app)",
        color: "var(--rv-text-primary)",
      }}
    >
      {/* Top Half: Presets Gallery | Color Viewer | 7-Node Serial Graph */}
      <div style={{ flex: 1, display: "flex", minHeight: 0, borderBottom: "1px solid var(--rv-border-outer)" }}>
        {/* Left: AI Colorist Presets */}
        <aside
          style={{
            width: 220,
            background: "var(--rv-bg-panel)",
            borderRight: "1px solid var(--rv-border-subtle)",
            display: "flex",
            flexDirection: "column",
            padding: 10,
            gap: 6,
          }}
        >
          <div style={{ fontSize: 11, fontWeight: 600, color: "var(--rv-text-secondary)" }}>
            AI COLORIST PRESETS
          </div>
          {[
            { id: "facecam_pro", label: "Facecam Pro", desc: "Warm skin + CAS + subtle vignette" },
            { id: "cinematic_teal_orange", label: "Teal & Orange", desc: "Cool shadows + warm highlights" },
            { id: "clean_studio", label: "Clean Studio", desc: "Balanced neutral YouTube grade" },
            { id: "reset", label: "Reset Grade", desc: "Neutral 0.0 baseline" },
          ].map((p) => (
            <button
              key={p.id}
              type="button"
              data-testid={`color-preset-${p.id}`}
              onClick={() => void applyPreset(p.id)}
              style={{
                textAlign: "left",
                padding: "7px 9px",
                borderRadius: 4,
                border:
                  nodes.preset === p.id
                    ? "1px solid var(--rv-red)"
                    : "1px solid var(--rv-border-subtle)",
                background: nodes.preset === p.id ? "#2d2224" : "var(--rv-bg-panel-deep)",
                color: "var(--rv-text-bright)",
                cursor: "pointer",
              }}
            >
              <div style={{ fontSize: 11.5, fontWeight: 600 }}>{p.label}</div>
              <div style={{ fontSize: 10, color: "var(--rv-text-secondary)", marginTop: 2 }}>{p.desc}</div>
            </button>
          ))}
        </aside>

        {/* Center: Color Viewer + Split-Screen Toggle */}
        <section
          style={{
            flex: 1,
            background: "var(--rv-bg-viewer)",
            display: "flex",
            flexDirection: "column",
            padding: 12,
            gap: 10,
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontSize: 11.5, color: "var(--rv-text-secondary)" }}>
              Color Viewer • Preset: <strong style={{ color: "var(--rv-text-bright)" }}>{nodes.preset}</strong>
            </span>
            <div style={{ display: "flex", gap: 6 }}>
              <button
                type="button"
                data-testid="toggle-split-compare"
                onClick={() => setSplitCompare((s) => !s)}
                style={{
                  padding: "4px 8px",
                  borderRadius: 3,
                  border: "1px solid var(--rv-border-subtle)",
                  background: splitCompare ? "#2d2224" : "var(--rv-bg-panel-deep)",
                  color: "var(--rv-text-bright)",
                  fontSize: 11,
                  cursor: "pointer",
                }}
              >
                {splitCompare ? "Split-Screen: ON" : "Split-Screen: OFF"}
              </button>
              <button
                type="button"
                data-testid="render-before-after-btn"
                onClick={() => void runBeforeAfter()}
                style={{
                  padding: "4px 8px",
                  borderRadius: 3,
                  border: "none",
                  background: "var(--rv-red)",
                  color: "#fff",
                  fontSize: 11,
                  cursor: "pointer",
                }}
              >
                Render Before/After QA
              </button>
            </div>
          </div>

          <div
            style={{
              flex: 1,
              borderRadius: 4,
              border: "1px solid var(--rv-border-subtle)",
              display: "flex",
              overflow: "hidden",
              minHeight: 160,
            }}
          >
            {splitCompare && (
              <div
                style={{
                  flex: 1,
                  background: "linear-gradient(135deg, #2a2c33, #3d3e46)",
                  borderRight: "2px solid var(--rv-red)",
                  display: "flex",
                  alignItems: "flex-end",
                  padding: 8,
                  fontSize: 10.5,
                  color: "#d4d6dc",
                }}
              >
                BEFORE (Original)
              </div>
            )}
            <div
              style={{
                flex: 1,
                background: "linear-gradient(135deg, #2a2c33, #4a4038)",
                filter: cssFilter,
                display: "flex",
                alignItems: "flex-end",
                justifyContent: "flex-end",
                padding: 8,
                fontSize: 10.5,
                color: "#fff",
              }}
            >
              AFTER (Graded · {nodes.preset})
            </div>
          </div>

          <div style={{ fontSize: 10.5, color: "var(--rv-text-secondary)" }}>{verifyNote}</div>
        </section>

        {/* Right: Resolve 7-Node Serial Graph */}
        <aside
          data-testid="color-node-graph"
          style={{
            width: 310,
            background: "var(--rv-bg-panel)",
            borderLeft: "1px solid var(--rv-border-subtle)",
            padding: 10,
            display: "flex",
            flexDirection: "column",
            gap: 8,
            overflowY: "auto",
          }}
        >
          <div style={{ fontSize: 11, fontWeight: 600, color: "var(--rv-text-secondary)" }}>
            SERIAL NODE GRAPH (7 NODES)
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
            {NODE_STEPS.map((step) => {
              const nodeObj = nodes[step.key] as { enabled: boolean };
              const active = selectedNode === step.key;
              return (
                <button
                  key={step.key}
                  type="button"
                  data-testid={`color-node-${step.key}`}
                  onClick={() => setSelectedNode(step.key)}
                  style={{
                    padding: "8px 8px",
                    borderRadius: 4,
                    border: active ? "1px solid var(--rv-red)" : "1px solid var(--rv-border-subtle)",
                    background: "var(--rv-bg-panel-deep)",
                    color: "var(--rv-text-bright)",
                    textAlign: "left",
                    cursor: "pointer",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10 }}>
                    <span style={{ color: "var(--rv-text-secondary)" }}>{step.code}</span>
                    <span style={{ color: nodeObj.enabled ? "#4cb592" : "#787c86" }}>
                      {nodeObj.enabled ? "ON" : "BYPASS"}
                    </span>
                  </div>
                  <div style={{ fontSize: 11, fontWeight: 600, marginTop: 3 }}>{step.label}</div>
                </button>
              );
            })}
          </div>
        </aside>
      </div>

      {/* Bottom Half: Primary Color Wheels (Lift / Gamma / Gain) & Sliders */}
      <div
        style={{
          height: 220,
          background: "var(--rv-bg-panel)",
          display: "flex",
          padding: 12,
          gap: 16,
          alignItems: "center",
        }}
      >
        {(["lift", "gamma", "gain"] as const).map((wheel) => (
          <div
            key={wheel}
            style={{
              width: 150,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 6,
            }}
          >
            <div style={{ fontSize: 11, fontWeight: 600, textTransform: "uppercase", color: "var(--rv-text-secondary)" }}>
              {wheel}
            </div>
            <div
              style={{
                width: 116,
                height: 116,
                borderRadius: "50%",
                border: "2px solid var(--rv-border-subtle)",
                background:
                  "conic-gradient(from 0deg, #6e2d2d, #6e5a2d, #2d6e41, #2d5a6e, #3b2d6e, #6e2d5a, #6e2d2d)",
                position: "relative",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <div
                style={{
                  width: 84,
                  height: 84,
                  borderRadius: "50%",
                  background: "var(--rv-bg-panel-deep)",
                  border: "1px solid var(--rv-border-subtle)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 10,
                  fontFamily: "var(--rv-font-mono)",
                  color: "var(--rv-text-secondary)",
                }}
              >
                {nodes.wheels[wheel].map((v) => v.toFixed(2)).join(" ")}
              </div>
            </div>
          </div>
        ))}

        {/* Primary Sliders */}
        <div
          style={{
            flex: 1,
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 10,
            fontSize: 11,
          }}
        >
          <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <span>Contrast ({nodes.wheels.contrast.toFixed(2)})</span>
            <input
              aria-label="Color Contrast"
              type="range"
              min={0.5}
              max={1.8}
              step={0.01}
              value={nodes.wheels.contrast}
              onChange={(e) => patchWheels({ contrast: Number(e.target.value) })}
            />
          </label>
          <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <span>Saturation ({nodes.wheels.saturation.toFixed(2)})</span>
            <input
              aria-label="Color Saturation"
              type="range"
              min={0.0}
              max={2.0}
              step={0.01}
              value={nodes.wheels.saturation}
              onChange={(e) => patchWheels({ saturation: Number(e.target.value) })}
            />
          </label>
          <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <span>White Balance Temp ({nodes.wb.temperature})</span>
            <input
              aria-label="White Balance Temp"
              type="range"
              min={-50}
              max={50}
              step={1}
              value={nodes.wb.temperature}
              onChange={(e) => patchWb({ temperature: Number(e.target.value) })}
            />
          </label>
          <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <span>CAS Sharpen ({nodes.cas.strength.toFixed(2)})</span>
            <input
              aria-label="CAS Sharpen"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={nodes.cas.strength}
              onChange={(e) =>
                updateColorNodes({ cas: { enabled: Number(e.target.value) > 0, strength: Number(e.target.value) } })
              }
            />
          </label>
        </div>
      </div>
    </div>
  );
};
