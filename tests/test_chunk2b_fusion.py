"""Phase 2B verification tests: Fusion Motion Engine (16 templates, transparent RGBA clip, V4 CLI & API parity)."""

from __future__ import annotations

import json
from pathlib import Path

from fastapi.testclient import TestClient
from typer.testing import CliRunner

from neuvinci.api.server import app
from neuvinci.cli.main import app as cli_app
from neuvinci.core.project_store import ProjectStore

runner = CliRunner()
client = TestClient(app)


def test_fusion_templates_and_transparent_clip_v4_parity(tmp_path: Path) -> None:
    proj_dir = tmp_path / "fusion_proj"
    store = ProjectStore(proj_dir)
    store.init_project(name="Fusion Test", aspect_ratio="9:16", fps=30)

    # 1. FastAPI GET /api/fusion/templates -> >= 15 templates
    api_tpls = client.get("/api/fusion/templates")
    assert api_tpls.status_code == 200
    assert api_tpls.json()["count"] >= 15

    # 2. CLI `neuvinci fusion add` with --render -> transparent .mov in cache/fusion/ + clip on V4
    r_add = runner.invoke(
        cli_app,
        [
            "fusion",
            "add",
            str(proj_dir),
            "--template",
            "curved_arrow_callout",
            "--at",
            "00:02.5",
            "--text",
            "Look here!",
            "--render",
            "--json",
        ],
    )
    assert r_add.exit_code == 0, r_add.stdout
    data = json.loads(r_add.stdout)
    assert data["ok"] is True
    assert data["v4_count"] == 1
    rendered_path = Path(data["rendered"]["transparent_clip"])
    assert rendered_path.exists()
    assert rendered_path.stat().st_size > 1000

    # 3. FastAPI POST /api/fusion/overlay with swappable remotion engine
    api_overlay = client.post(
        "/api/fusion/overlay",
        json={
            "project_dir": str(proj_dir),
            "template_id": "floating_code_card",
            "at_sec": 6.0,
            "engine": "remotion",
            "params": {"text": "neuvinci export --res 2k"},
            "render_clip": False,
        },
    )
    assert api_overlay.status_code == 200
    assert api_overlay.json()["v4_count"] == 2
    assert api_overlay.json()["clip"]["meta"]["engine"] == "remotion"
