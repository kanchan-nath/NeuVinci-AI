import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { sidecarClient } from "../api/sidecarClient";
import { TopBar } from "../components/TopBar";

describe("TopBar In-App Self-Updater", () => {
  it("shows Update badge when local changes are detected and triggers 1-click update", async () => {
    vi.spyOn(sidecarClient, "getUpdateStatus").mockResolvedValue({
      ok: true,
      update_available: true,
      recommended_mode: "fast_ui",
      current_fingerprint: "abc123def456",
      last_built_fingerprint: "000000000000",
      last_updated_at: null,
      changed_files_count: 3,
      changed_files: ["apps/web-ui/src/pages/EditPage.tsx"],
      live_ui_url: "/ui/",
    });

    const applySpy = vi.spyOn(sidecarClient, "applyUpdate").mockResolvedValue({
      ok: true,
      mode: "fast_ui",
      action: "none",
      message: "UI rebuilt in place.",
    });

    render(<TopBar />);

    await waitFor(() => {
      expect(screen.getByTestId("rv-update-btn").textContent).toContain("Update (3)");
    });

    fireEvent.click(screen.getByTestId("rv-update-btn"));
    expect(screen.getByTestId("rv-update-popover")).toBeTruthy();

    fireEvent.click(screen.getByTestId("rv-apply-fast-update"));
    await waitFor(() => {
      expect(applySpy).toHaveBeenCalledWith("fast_ui");
      expect(screen.getByTestId("rv-update-feedback").textContent).toContain("UI rebuilt in place.");
    });
  });
});
