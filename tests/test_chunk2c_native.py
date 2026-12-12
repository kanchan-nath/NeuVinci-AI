"""Phase 2C verification tests: Swift ScreenCaptureKit Recorder, Apple Vision Cutout, Electron Adapter & CLI/API parity."""

from __future__ import annotations

import json
from pathlib import Path

from fastapi.testclient import TestClient
from typer.testing import CliRunner

from neuvinci.api.server import app
from neuvinci.cli.main import app as cli_app
from neuvinci.core.project_store import ProjectStore

REPO_ROOT = Path(__file__).resolve().parent.parent
runner = CliRunner()
client = TestClient(app)


def test_chunk2c_native_packages_and_status_parity() -> None:
    assert (REPO_ROOT / "native" / "swift-recorder" / "Package.swift").exists()
    assert (REPO_ROOT / "native" / "swift-recorder" / "Sources" / "main.swift").exists()
    assert (REPO_ROOT / "native" / "swift-vision-cutout" / "Package.swift").exists()
    assert (REPO_ROOT / "native" / "swift-vision-cutout" / "Sources" / "main.swift").exists()
    assert (REPO_ROOT / "apps" / "desktop-electron" / "main.js").exists()

    # FastAPI /api/native/status
    api_res = client.get("/api/native/status")
    assert api_res.status_code == 200
    api_data = api_res.json()
    assert api_data["swift_recorder"]["source_ready"] is True
    assert api_data["swift_vision_cutout"]["source_ready"] is True
    assert api_data["desktop_shells"]["tauri_v2"] is True
    assert api_data["desktop_shells"]["electron_adapter"] is True

    # CLI parity
    cli_res = runner.invoke(cli_app, ["native", "status", "--json"])
    assert cli_res.exit_code == 0, cli_res.stdout
    assert json.loads(cli_res.stdout)["swift_vision_cutout"]["source_ready"] is True


def test_cursor_json_validation_and_vertical_follow_layout(tmp_path: Path) -> None:
    proj_dir = tmp_path / "cursor_follow_proj"
    store = ProjectStore(proj_dir)
    store.init_project(name="Cursor Follow", aspect_ratio="9:16", fps=60)

    cursor_file = tmp_path / "cursor.json"
    cursor_file.write_text(
        json.dumps(
            {
                "schema_version": "1.0.0",
                "fps": 60,
                "screen_width": 2560,
                "screen_height": 1440,
                "samples": [
                    {"t": 0.0, "x": 0.42, "y": 0.50, "click": False},
                    {"t": 0.5, "x": 0.55, "y": 0.48, "click": True},
                    {"t": 1.0, "x": 0.62, "y": 0.44, "click": False},
                ],
            }
        ),
        encoding="utf-8",
    )

    api_val = client.post("/api/native/validate-cursor", json={"cursor_path": str(cursor_file)})
    assert api_val.status_code == 200
    assert api_val.json()["sample_count"] == 3
    assert api_val.json()["click_events"] == 1

    # Link cursor.json into vertical-follow layout via CLI
    r_layout = runner.invoke(
        cli_app,
        ["layout", str(proj_dir), "--mode", "vertical-follow", "--cursor", str(cursor_file), "--json"],
    )
    assert r_layout.exit_code == 0, r_layout.stdout
    assert json.loads(r_layout.stdout)["ok"] is True
