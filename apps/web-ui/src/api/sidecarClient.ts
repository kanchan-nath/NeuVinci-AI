/**
 * Typed HTTP client for the local NeuVinci AI FastAPI sidecar.
 * Calls the exact same backend service layer as the `neuvinci` Typer CLI.
 */

import type { ActiveSelection, NeuVinciProject } from "../types/project";

export const SIDECAR_BASE_URL: string =
  (typeof import.meta !== "undefined" && import.meta.env?.VITE_SIDECAR_URL) ||
  "http://localhost:8430";

async function postJson<T>(path: string, body: Record<string, unknown>): Promise<T> {
  const res = await fetch(`${SIDECAR_BASE_URL}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Sidecar ${path} failed (${res.status}): ${errText}`);
  }
  return (await res.json()) as T;
}

export const sidecarClient = {
  async health(): Promise<{ ok: boolean; version: string }> {
    const res = await fetch(`${SIDECAR_BASE_URL}/health`);
    if (!res.ok) throw new Error("Sidecar unreachable");
    return (await res.json()) as { ok: boolean; version: string };
  },

  async loadProject(projectDir: string): Promise<NeuVinciProject> {
    const res = await fetch(
      `${SIDECAR_BASE_URL}/api/projects/load?project_dir=${encodeURIComponent(projectDir)}`
    );
    if (!res.ok) {
      let detail = `HTTP ${res.status}`;
      try {
        const body = (await res.json()) as { detail?: string };
        if (body.detail) detail = body.detail;
      } catch {
        // ignore parse failure
      }
      throw new Error(detail);
    }
    const data = (await res.json()) as { ok: boolean; project: NeuVinciProject };
    return data.project;
  },

  async discoverProjects(): Promise<Array<{ name: string; project_dir: string; media_count: number }>> {
    const res = await fetch(`${SIDECAR_BASE_URL}/api/projects/discover`);
    if (!res.ok) return [];
    const data = (await res.json()) as {
      ok: boolean;
      projects: Array<{ name: string; project_dir: string; media_count: number }>;
    };
    return data.projects ?? [];
  },

  async saveProject(projectDir: string, project: NeuVinciProject): Promise<{ ok: boolean }> {
    const res = await fetch(`${SIDECAR_BASE_URL}/api/projects/save`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ project_dir: projectDir, project }),
    });
    if (!res.ok) throw new Error(`Failed to save project: ${res.status}`);
    return (await res.json()) as { ok: boolean };
  },

  async writeSelection(
    projectDir: string,
    selection: ActiveSelection
  ): Promise<{ ok: boolean; selection_file: string }> {
    return postJson("/api/projects/selection", {
      project_dir: projectDir,
      selection,
    });
  },

  async runRoughCut(projectDir: string): Promise<Record<string, unknown>> {
    return postJson("/api/pipeline/rough-cut", { project_dir: projectDir, vad: "silero" });
  },

  async runCaptions(projectDir: string, style = "popup"): Promise<Record<string, unknown>> {
    return postJson("/api/pipeline/captions", { project_dir: projectDir, style });
  },

  async applyLayout(projectDir: string, mode: string): Promise<Record<string, unknown>> {
    return postJson("/api/pipeline/layout", { project_dir: projectDir, mode });
  },

  async renderPreviewCache(projectDir: string, profile = "cool"): Promise<Record<string, unknown>> {
    return postJson("/api/media/preview-cache", { project_dir: projectDir, profile });
  },

  async exportTimeline(
    projectDir: string,
    opts: { resolution: string; codec: string; profile: string; outputPath?: string }
  ): Promise<Record<string, unknown>> {
    return postJson("/api/media/export", {
      project_dir: projectDir,
      resolution: opts.resolution,
      codec: opts.codec,
      profile: opts.profile,
      output_path: opts.outputPath,
    });
  },

  async getCacheStatus(projectDir: string): Promise<Record<string, unknown>> {
    const res = await fetch(
      `${SIDECAR_BASE_URL}/api/media/cache-status?project_dir=${encodeURIComponent(projectDir)}`
    );
    if (!res.ok) throw new Error(`Failed to fetch cache status: ${res.status}`);
    return (await res.json()) as Record<string, unknown>;
  },

  async setCachePinned(projectDir: string, pinned: boolean): Promise<Record<string, unknown>> {
    return postJson("/api/media/cache-pin", { project_dir: projectDir, pinned });
  },

  async cleanCache(projectDir: string, force = false): Promise<Record<string, unknown>> {
    return postJson("/api/media/clean-cache", { project_dir: projectDir, force });
  },

  async applyColorPreset(projectDir: string, preset: string): Promise<Record<string, unknown>> {
    return postJson("/api/color/preset", { project_dir: projectDir, preset });
  },

  async applyColorGrade(projectDir: string, patch: Record<string, unknown>): Promise<Record<string, unknown>> {
    return postJson("/api/color/grade", { project_dir: projectDir, patch });
  },

  async renderColorBeforeAfter(projectDir: string, atSec = 0): Promise<Record<string, unknown>> {
    return postJson("/api/color/before-after", { project_dir: projectDir, at_sec: atSec });
  },

  async addFusionOverlay(
    projectDir: string,
    body: {
      template_id: string;
      at_sec: number;
      duration_sec: number;
      engine: string;
      params: Record<string, unknown>;
      render_clip?: boolean;
    }
  ): Promise<Record<string, unknown>> {
    return postJson("/api/fusion/overlay", { project_dir: projectDir, ...body });
  },

  async getUpdateStatus(): Promise<{
    ok: boolean;
    update_available: boolean;
    recommended_mode: "fast_ui" | "full_app";
    current_fingerprint: string;
    last_built_fingerprint: string | null;
    last_updated_at: string | null;
    changed_files_count: number;
    changed_files: string[];
    live_ui_url: string;
  }> {
    const res = await fetch(`${SIDECAR_BASE_URL}/api/system/update-status`);
    if (!res.ok) throw new Error(`Failed to check update status: ${res.status}`);
    return (await res.json()) as {
      ok: boolean;
      update_available: boolean;
      recommended_mode: "fast_ui" | "full_app";
      current_fingerprint: string;
      last_built_fingerprint: string | null;
      last_updated_at: string | null;
      changed_files_count: number;
      changed_files: string[];
      live_ui_url: string;
    };
  },

  async applyUpdate(
    mode: "auto" | "fast_ui" | "full_app" = "auto"
  ): Promise<{
    ok: boolean;
    mode: "fast_ui" | "full_app";
    action: "reload_ui" | "relaunch_app" | "none";
    live_ui_url?: string;
    message?: string;
  }> {
    return postJson("/api/system/apply-update", { mode });
  },
};
