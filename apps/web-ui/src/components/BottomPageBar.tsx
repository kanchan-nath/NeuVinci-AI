import React from "react";
import { Clapperboard, Music4, Palette, Rocket, Sparkles, Video } from "lucide-react";
import { useTimelineStore, type WorkspacePage } from "../store/timelineStore";

const WORKSPACE_PAGES: Array<{ id: WorkspacePage; label: string; icon: React.ReactNode }> = [
  { id: "edit", label: "Edit", icon: <Clapperboard size={15} /> },
  { id: "fusion", label: "Fusion", icon: <Sparkles size={15} /> },
  { id: "color", label: "Color", icon: <Palette size={15} /> },
  { id: "fairlight", label: "Fairlight", icon: <Music4 size={15} /> },
  { id: "deliver", label: "Deliver", icon: <Rocket size={15} /> },
];

export const BottomPageBar: React.FC = () => {
  const { activePage, setActivePage, statusMessage, setStatusMessage } = useTimelineStore();

  return (
    <footer
      data-testid="rv-bottom-page-bar"
      style={{
        height: "var(--rv-bottombar-h)",
        background: "var(--rv-bg-topbar)",
        borderTop: "1px solid var(--rv-border-outer)",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "0 12px",
        flexShrink: 0,
      }}
    >
      {/* Left Brand Mark (matches 'DaVinci Resolve 21' slot) */}
      <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 200 }}>
        <span
          style={{
            width: 8,
            height: 8,
            borderRadius: 2,
            background: "var(--rv-red)",
            display: "inline-block",
          }}
        />
        <span style={{ fontWeight: 600, fontSize: 11.5, color: "var(--rv-text-primary)" }}>
          NeuVinci AI
        </span>
        <span style={{ fontSize: 10.5, color: "var(--rv-text-muted)", fontFamily: "var(--rv-font-mono)" }}>
          {statusMessage ?? ""}
        </span>
      </div>

      {/* Center Resolve Page Switcher — Edit | Fusion | Color | Fairlight | Deliver (Cut Page excluded) */}
      <nav
        aria-label="Workspace Pages"
        style={{ display: "flex", alignItems: "stretch", height: "100%", gap: 4 }}
      >
        {WORKSPACE_PAGES.map((page) => {
          const isActive = activePage === page.id;
          return (
            <button
              key={page.id}
              data-testid={`page-tab-${page.id}`}
              onClick={() => setActivePage(page.id)}
              style={{
                width: 82,
                height: "100%",
                border: "none",
                background: isActive ? "#26282e" : "transparent",
                color: isActive ? "var(--rv-text-bright)" : "var(--rv-text-secondary)",
                borderBottom: isActive ? "2px solid var(--rv-red)" : "2px solid transparent",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 6,
                cursor: "pointer",
                fontSize: 11,
                fontWeight: isActive ? 600 : 400,
              }}
            >
              {page.icon}
              <span>{page.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Right Quick Tool: Record Screen + Cursor */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", minWidth: 200 }}>
        <button
          className="rv-btn"
          onClick={() =>
            setStatusMessage("Swift ScreenCaptureKit Recorder ready (native/swift-recorder)")
          }
          title="Record Retina/2K Screen + 60fps cursor.json"
        >
          <Video size={12} color="#e04138" />
          <span>Record Screen</span>
        </button>
      </div>
    </footer>
  );
};
