"""Tests for NeuVinci AI in-app self-updater detection and API parity."""

from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from neuvinci.api.server import create_app
from neuvinci.core.app_updater import apply_update, get_update_status, save_build_state


def test_app_updater_detects_ui_and_native_changes(tmp_path: Path) -> None:
    ui_file = tmp_path / "apps" / "web-ui" / "src" / "App.tsx"
    ui_file.parent.mkdir(parents=True, exist_ok=True)
    ui_file.write_text("export const App = () => 1;\n", encoding="utf-8")

    native_file = tmp_path / "backend" / "neuvinci" / "demo.py"
    native_file.parent.mkdir(parents=True, exist_ok=True)
    native_file.write_text("X = 1\n", encoding="utf-8")

    # Before first saved build state -> update available
    s0 = get_update_status(tmp_path)
    assert s0["ok"] is True
    assert s0["update_available"] is True

    # Save current state -> up to date
    save_build_state(tmp_path, "fast_ui")
    s1 = get_update_status(tmp_path)
    assert s1["update_available"] is False
    assert s1["changed_files_count"] == 0

    # Modify UI file -> recommends fast_ui
    ui_file.write_text("export const App = () => 2;\n", encoding="utf-8")
    s2 = get_update_status(tmp_path)
    assert s2["update_available"] is True
    assert s2["recommended_mode"] == "fast_ui"

    # Dry-run apply returns reload_ui
    dry = apply_update(tmp_path, mode="auto", dry_run=True)
    assert dry["ok"] is True
    assert dry["mode"] == "fast_ui"
    assert dry["action"] == "reload_ui"

    # Modify backend/native file -> recommends full_app
    native_file.write_text("X = 2\n", encoding="utf-8")
    s3 = get_update_status(tmp_path)
    assert s3["update_available"] is True
    assert s3["recommended_mode"] == "full_app"


def test_system_update_api_endpoints() -> None:
    client = TestClient(create_app())
    r1 = client.get("/api/system/update-status")
    assert r1.status_code == 200
    data = r1.json()
    assert data["ok"] is True
    assert "current_fingerprint" in data

    r2 = client.post("/api/system/apply-update", json={"mode": "fast_ui", "dry_run": True})
    assert r2.status_code == 200
    body = r2.json()
    assert body["ok"] is True
    assert body["action"] == "reload_ui"
