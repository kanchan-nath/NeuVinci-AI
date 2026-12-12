import React, { useEffect, useState } from "react";
import {
  Bot,
  FilePlus2,
  FolderOpen,
  Layers,
  RefreshCw,
  Save,
  SlidersHorizontal,
  Sparkles,
  Undo2,
  Redo2,
} from "lucide-react";
import { SIDECAR_BASE_URL, sidecarClient } from "../api/sidecarClient";
import { useTimelineStore } from "../store/timelineStore";

interface UpdateStatusState {
  update_available: boolean;
  recommended_mode: "fast_ui" | "full_app";
  current_fingerprint: string;
  changed_files_count: number;
  changed_files: string[];
  live_ui_url: string;
}

interface DiscoveredProject {
  name: string;
  project_dir: string;
  media_count: number;
}

export const TopBar: React.FC = () => {
  const {
    project,
    projectDir,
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
    syncFromSidecar,
    openProjectDir,
    resetToEmptyProject,
    setStatusMessage,
  } = useTimelineStore();

  const [updateStatus, setUpdateStatus] = useState<UpdateStatusState | null>(null);
  const [discoveredProjects, setDiscoveredProjects] = useState<DiscoveredProject[]>([]);
  const [showUpdateMenu, setShowUpdateMenu] = useState(false);
  const [showOpenFolder, setShowOpenFolder] = useState(false);
  const [folderInput, setFolderInput] = useState(projectDir ?? "");
  const [updating, setUpdating] = useState(false);
  const [updateFeedback, setUpdateFeedback] = useState<string | null>(null);

  const checkUpdates = async () => {
    try {
      const status = await sidecarClient.getUpdateStatus();
      setUpdateStatus(status);
    } catch {
      // Sidecar offline — keep UI quiet and functional
    }
  };

  const refreshDiscovered = async () => {
    try {
      const list = await sidecarClient.discoverProjects();
      setDiscoveredProjects(list);
    } catch {
      // Sidecar offline
    }
  };

  useEffect(() => {
    void checkUpdates();
    void refreshDiscovered();
    const initialRetry = window.setTimeout(() => {
      void checkUpdates();
      void refreshDiscovered();
    }, 1500);
    const timer = window.setInterval(() => {
      void checkUpdates();
    }, 15000);
    return () => {
      window.clearTimeout(initialRetry);
      window.clearInterval(timer);
    };
  }, []);

  // Live 2-way sync: whenever a local project folder is connected, poll project.json every 3s
  useEffect(() => {
    if (!projectDir) return;
    const syncTimer = window.setInterval(() => {
      if (!useTimelineStore.getState().dirty) {
        void syncFromSidecar();
      }
    }, 3000);
    return () => window.clearInterval(syncTimer);
  }, [projectDir, syncFromSidecar]);

  const handleApplyUpdate = async (mode: "auto" | "fast_ui" | "full_app") => {
    setUpdating(true);
    setUpdateFeedback(
      mode === "full_app"
        ? "Rebuilding NeuVinci AI.app & relaunching (~20s)..."
        : "Rebuilding React UI (~2s)..."
    );
    try {
      const res = await sidecarClient.applyUpdate(mode);
      const msg = res.message ?? "Update applied";
      setUpdateFeedback(msg);
      setStatusMessage(msg);
      if (res.action === "reload_ui") {
        const targetUrl = `${SIDECAR_BASE_URL}${res.live_ui_url || "/ui/"}`;
        window.setTimeout(() => {
          if (typeof window !== "undefined" && window.location) {
            if (window.location.href.startsWith(SIDECAR_BASE_URL)) {
              window.location.reload();
            } else {
              window.location.assign(targetUrl);
            }
          }
        }, 400);
      }
      void checkUpdates();
    } catch (err) {
      const raw = (err as Error).message || "Load failed";
      setUpdateFeedback(
        raw.includes("Load failed") || raw.includes("Failed to fetch")
          ? "Local sidecar is starting or offline (port 8430). Wait 2s and click again."
          : `Update error: ${raw}`
      );
    } finally {
      setUpdating(false);
    }
  };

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
        position: "relative",
      }}
    >
      {/* Left Workspace Panel Toggles (Resolve 21 style) */}
      <div style={{ display: "flex", alignItems: "center", gap: 4, position: "relative" }}>
        <button
          className={`rv-btn ${showOpenFolder ? "active" : ""}`}
          data-testid="rv-open-project-btn"
          onClick={() => {
            const next = !showOpenFolder;
            setShowOpenFolder(next);
            if (next) void refreshDiscovered();
          }}
          title="Open local NeuVinci project folder (loads project.json & raw footage)"
        >
          <FolderOpen size={13} />
          <span>Open Project</span>
        </button>

        {showOpenFolder && (
          <div
            data-testid="rv-open-project-popover"
            style={{
              position: "absolute",
              top: 32,
              left: 0,
              width: 330,
              zIndex: 95,
              background: "#23252b",
              border: "1px solid #3c3f49",
              borderRadius: 5,
              boxShadow: "0 14px 32px rgba(0,0,0,0.65)",
              padding: 10,
              display: "flex",
              flexDirection: "column",
              gap: 8,
            }}
          >
            <span style={{ fontSize: 11, fontWeight: 700, color: "var(--rv-text-bright)" }}>
              Open Local Project Folder
            </span>

            {discoveredProjects.length > 0 && (
              <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                <span style={{ fontSize: 9.5, color: "var(--rv-text-muted)", textTransform: "uppercase" }}>
                  Detected in ~/Movies (1-Click Open)
                </span>
                {discoveredProjects.map((dp) => (
                  <button
                    key={dp.project_dir}
                    type="button"
                    className="rv-btn"
                    data-testid={`rv-discovered-${dp.name}`}
                    onClick={() => {
                      setFolderInput(dp.project_dir);
                      void openProjectDir(dp.project_dir);
                      setShowOpenFolder(false);
                    }}
                    style={{
                      justifyContent: "space-between",
                      width: "100%",
                      padding: "5px 8px",
                      height: "auto",
                    }}
                  >
                    <span style={{ fontWeight: 600, color: "var(--rv-text-bright)" }}>{dp.name}</span>
                    <span style={{ fontSize: 9.5, color: "var(--rv-text-muted)", fontFamily: "var(--rv-font-mono)" }}>
                      {dp.media_count} media · {dp.project_dir.split("/").pop()}
                    </span>
                  </button>
                ))}
              </div>
            )}

            <input
              type="text"
              className="rv-input"
              placeholder="/Users/kanchannath/Movies/23"
              value={folderInput}
              onChange={(e) => setFolderInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && folderInput.trim()) {
                  void openProjectDir(folderInput);
                  setShowOpenFolder(false);
                }
              }}
              style={{ width: "100%" }}
            />
            <div style={{ display: "flex", gap: 6 }}>
              <button
                type="button"
                className="rv-btn active"
                onClick={() => {
                  void openProjectDir(folderInput);
                  setShowOpenFolder(false);
                }}
                style={{ flex: 1, justifyContent: "center" }}
              >
                Load project.json
              </button>
              <button
                type="button"
                className="rv-btn"
                onClick={() => {
                  resetToEmptyProject();
                  setShowOpenFolder(false);
                }}
                title="Start a clean empty timeline"
              >
                <FilePlus2 size={11} />
                <span>New</span>
              </button>
            </div>
          </div>
        )}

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

      {/* Right Panel Toggles + In-App Self-Updater */}
      <div style={{ display: "flex", alignItems: "center", gap: 6, position: "relative" }}>
        <button
          className="rv-btn"
          data-testid="rv-update-btn"
          onClick={() => setShowUpdateMenu((v) => !v)}
          title={
            updateStatus?.update_available
              ? `Codebase changes detected (${updateStatus.changed_files_count} files)`
              : "Check or apply local codebase updates"
          }
          style={{
            borderColor: updateStatus?.update_available ? "var(--rv-red)" : undefined,
            background: updateStatus?.update_available ? "rgba(224,65,56,0.18)" : undefined,
            color: updateStatus?.update_available ? "#ffffff" : undefined,
          }}
        >
          <RefreshCw size={12} />
          <span>
            {updating
              ? "Updating..."
              : updateStatus?.update_available
                ? `Update${updateStatus.changed_files_count > 0 ? ` (${updateStatus.changed_files_count})` : ""}`
                : "Up to Date"}
          </span>
        </button>

        {showUpdateMenu && (
          <div
            data-testid="rv-update-popover"
            style={{
              position: "absolute",
              top: 32,
              right: 0,
              width: 270,
              zIndex: 95,
              background: "#23252b",
              border: "1px solid #3c3f49",
              borderRadius: 5,
              boxShadow: "0 14px 32px rgba(0,0,0,0.65)",
              padding: 10,
              display: "flex",
              flexDirection: "column",
              gap: 8,
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontSize: 11.5, fontWeight: 700, color: "var(--rv-text-bright)" }}>
                NeuVinci AI Self-Updater
              </span>
              <span
                style={{
                  fontSize: 9.5,
                  fontFamily: "var(--rv-font-mono)",
                  color: "var(--rv-text-muted)",
                }}
              >
                {updateStatus?.current_fingerprint ?? "offline"}
              </span>
            </div>

            <div style={{ fontSize: 10.5, color: "var(--rv-text-secondary)" }}>
              {updateStatus?.update_available
                ? `${updateStatus.changed_files_count || 1} local change(s) ready to apply.`
                : "Running latest local build."}
            </div>

            <button
              type="button"
              className="rv-btn active"
              data-testid="rv-apply-fast-update"
              disabled={updating}
              onClick={() => void handleApplyUpdate("fast_ui")}
              style={{ justifyContent: "center", width: "100%" }}
            >
              <span>Fast UI Update & Reload (~2s)</span>
            </button>

            <button
              type="button"
              className="rv-btn"
              data-testid="rv-apply-full-update"
              disabled={updating}
              onClick={() => void handleApplyUpdate("full_app")}
              style={{ justifyContent: "center", width: "100%" }}
            >
              <span>Full .app Rebuild & Relaunch (~20s)</span>
            </button>

            {updateFeedback && (
              <div
                data-testid="rv-update-feedback"
                style={{
                  fontSize: 10,
                  color: "var(--rv-text-bright)",
                  background: "#1a1b20",
                  padding: "5px 7px",
                  borderRadius: 3,
                  border: "1px solid var(--rv-border-hairline)",
                }}
              >
                {updateFeedback}
              </div>
            )}
          </div>
        )}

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
