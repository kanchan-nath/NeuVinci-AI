import React from "react";
import { X } from "lucide-react";
import { useTimelineStore } from "../store/timelineStore";

const SHORTCUT_GROUPS: Array<{ title: string; items: Array<[string, string]> }> = [
  {
    title: "Transport & J-K-L Shuttle",
    items: [
      ["Space", "Play / Pause"],
      ["J / K / L", "Reverse (-1x/-2x/-4x) / Stop / Forward (+1x/+2x/+4x)"],
      ["← / →", "Step 1 frame backward / forward"],
      ["⇧ + ← / →", "Step 1 second backward / forward"],
      ["↑ / ↓", "Jump to previous / next edit point"],
      ["Home / End", "Jump to timeline start / end"],
      ["⌘ + /", "Toggle Loop Playback"],
    ],
  },
  {
    title: "Edit Tools & Clip Operations",
    items: [
      ["A / T / B", "Selection / Trim / Blade tool"],
      ["⌘ + B", "Split (Razor) clip at playhead"],
      ["⌘ + ⇧ + B", "Split ALL unlocked tracks at playhead"],
      ["⌫ (Backspace)", "Lift Delete (leaves gap)"],
      ["⇧ + ⌫ / Delete", "Ripple Delete (closes gap)"],
      ["D", "Enable / Disable selected clip"],
      ["⌘ + C / ⌘ + V", "Copy / Paste clip at playhead"],
      ["N / M", "Toggle Snapping / Add Marker"],
      ["I / O / ⌥ + X", "Set In / Set Out / Clear In & Out"],
      ["⌘ + Z / ⌘ + ⇧ + Z", "Undo / Redo"],
    ],
  },
  {
    title: "Mouse & Trackpad Gestures",
    items: [
      ["Drag Ruler", "Continuous live playhead scrub"],
      ["Drag Clip", "Move clip (snaps when N is active)"],
      ["⌥ + Drag Clip", "Duplicate clip to new position"],
      ["Drag Clip Edges", "Trim clip In / Out non-destructively"],
      ["Right-Click Clip", "Resolve Context Menu"],
      ["⌥ + Scroll", "Zoom Timeline In / Out"],
      ["⇧ + Scroll", "Pan Timeline Horizontally"],
    ],
  },
  {
    title: "Pages & View",
    items: [
      ["⇧ + 4", "Edit Page"],
      ["⇧ + 5", "Fusion Page"],
      ["⇧ + 6", "Color Page"],
      ["⇧ + 7", "Fairlight Page"],
      ["⇧ + 8", "Deliver Page"],
      ["⌘ + + / ⌘ + - / ⇧ + Z", "Zoom In / Zoom Out / Zoom to Fit"],
      ["?", "Toggle this Shortcuts Overlay"],
    ],
  },
];

export const ShortcutsModal: React.FC = () => {
  const { showShortcutsModal, toggleShortcutsModal } = useTimelineStore();
  if (!showShortcutsModal) return null;

  return (
    <div
      data-testid="rv-shortcuts-modal"
      onClick={toggleShortcutsModal}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0, 0, 0, 0.72)",
        zIndex: 100,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 20,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 780,
          maxWidth: "95vw",
          maxHeight: "85vh",
          overflowY: "auto",
          background: "var(--rv-bg-panel)",
          border: "1px solid var(--rv-border-hairline)",
          borderRadius: 6,
          boxShadow: "0 20px 60px rgba(0,0,0,0.65)",
          color: "var(--rv-text-primary)",
        }}
      >
        <div
          style={{
            padding: "10px 14px",
            background: "var(--rv-bg-topbar)",
            borderBottom: "1px solid var(--rv-border-outer)",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <span style={{ fontSize: 13, fontWeight: 600, color: "var(--rv-text-bright)" }}>
            DaVinci Resolve Keyboard Shortcuts & Mouse Gestures
          </span>
          <button
            className="rv-icon-btn"
            onClick={toggleShortcutsModal}
            aria-label="Close Shortcuts"
          >
            <X size={14} />
          </button>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 14,
            padding: 14,
          }}
        >
          {SHORTCUT_GROUPS.map((group) => (
            <div
              key={group.title}
              style={{
                background: "var(--rv-bg-panel-deep)",
                border: "1px solid var(--rv-border-outer)",
                borderRadius: 4,
                padding: 10,
              }}
            >
              <div
                style={{
                  fontSize: 11,
                  fontWeight: 600,
                  color: "var(--rv-red)",
                  marginBottom: 8,
                  textTransform: "uppercase",
                }}
              >
                {group.title}
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                {group.items.map(([key, desc]) => (
                  <div
                    key={key}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      gap: 10,
                      fontSize: 11,
                    }}
                  >
                    <kbd
                      style={{
                        fontFamily: "var(--rv-font-mono)",
                        fontSize: 10,
                        padding: "1px 6px",
                        borderRadius: 3,
                        background: "#1c1e24",
                        border: "1px solid #3a3d47",
                        color: "var(--rv-text-bright)",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {key}
                    </kbd>
                    <span style={{ color: "var(--rv-text-secondary)", textAlign: "right" }}>
                      {desc}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
