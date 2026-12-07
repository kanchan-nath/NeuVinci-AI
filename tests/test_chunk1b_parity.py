"""Chunk 1B Backend <-> GUI 100% Human-AI Control Parity & Graph Integrity tests."""

from __future__ import annotations

import json
from pathlib import Path

from fastapi.testclient import TestClient
from typer.testing import CliRunner

from neuvinci.api.server import app as fastapi_app
from neuvinci.cli.main import app as cli_app
from neuvinci.core.project_store import ProjectStore

client = TestClient(fastapi_app)
runner = CliRunner()


def test_gui_save_and_cli_status_2way_parity(tmp_path: Path) -> None:
    """Edits made via GUI (PUT /api/projects/save) must be immediately visible to CLI (`neuvinci status`)."""
    proj_dir = tmp_path / "Parity_2Way"
    init_r = client.post("/api/projects/init", json={"project_dir": str(proj_dir), "aspect_ratio": "9:16", "fps": 60})
    assert init_r.status_code == 200
    project = init_r.json()["project"]

    # Simulate GUI adding a caption clip on V3 and a marker
    project["tracks"]["V3"].append(
        {
            "id": "cap_gui_01",
            "media_id": None,
            "kind": "caption",
            "start_sec": 0.5,
            "end_sec": 2.5,
            "source_in_sec": 0.0,
            "source_out_sec": None,
            "label": "GUI Edited Caption",
            "transform": {"x": 0, "y": 0, "scale": 1, "rotation": 0, "opacity": 1, "crop": {}, "layout_mode": None},
            "audio": {"gain_db": 0, "muted": False, "fade_in_sec": 0, "fade_out_sec": 0},
            "caption": {"text": "GUI Edited Caption", "words": [], "style": "popup", "safe_zone": "shorts_center"},
            "transition_in": None,
            "transition_out": None,
            "meta": {},
        }
    )
    project["markers"].append({"id": "mk_gui", "at_sec": 1.0, "label": "GUI Beat", "color": "purple", "note": None})

    save_r = client.put("/api/projects/save", json={"project_dir": str(proj_dir), "project": project})
    assert save_r.status_code == 200

    # Verify CLI sees the exact GUI edit
    cli_r = runner.invoke(cli_app, ["status", str(proj_dir), "--json"])
    assert cli_r.exit_code == 0, cli_r.stdout
    status = json.loads(cli_r.stdout)
    assert status["track_counts"]["V3"] == 1
    assert status["markers_count"] == 1
    assert status["timeline_duration_sec"] == 2.5


def test_cli_mutation_visible_to_gui_load_endpoint(tmp_path: Path) -> None:
    """Edits made by AI agent via CLI (`neuvinci pause`) must immediately appear in GET /api/projects/load."""
    proj_dir = tmp_path / "CLI_To_GUI"
    assert runner.invoke(cli_app, ["init", str(proj_dir), "--ratio", "9:16", "--json"]).exit_code == 0
    pause_r = runner.invoke(
        cli_app,
        ["pause", str(proj_dir), "--at", "00:02.0", "--duration", "3.0", "--sfx", "deep-boom", "--json"],
    )
    assert pause_r.exit_code == 0, pause_r.stdout

    load_r = client.get("/api/projects/load", params={"project_dir": str(proj_dir)})
    assert load_r.status_code == 200
    proj = load_r.json()["project"]
    assert len(proj["tracks"]["V1"]) == 1
    assert proj["tracks"]["V1"][0]["kind"] == "pause"
    assert len(proj["tracks"]["A2"]) == 1
    assert proj["tracks"]["A2"][0]["meta"]["tag"] == "deep-boom"


def test_ai_reference_bridge_selection_file(tmp_path: Path) -> None:
    """Mode 1 AI Reference Bridge writes .neuvinci/active_selection.json cleanly."""
    proj_dir = tmp_path / "Selection_Bridge"
    store = ProjectStore(proj_dir)
    store.init_project()

    payload = {
        "project_dir": str(proj_dir),
        "selection": {
            "clip_id": "v1_seg_002",
            "track": "V1",
            "in_sec": 7.45,
            "out_sec": 12.0,
            "point_pct": [54.2, 31.8],
            "transcript_slice": "NeuVinci AI replaces Resolve",
            "reference_tag": "@neuvinci[V1:v1_seg_002 @ 7.45s-12.00s pt=(54.2%,31.8%)]",
        },
    }
    res = client.post("/api/projects/selection", json=payload)
    assert res.status_code == 200
    sel_file = proj_dir / ".neuvinci" / "active_selection.json"
    assert sel_file.exists()
    on_disk = json.loads(sel_file.read_text(encoding="utf-8"))
    assert on_disk["point_pct"] == [54.2, 31.8]
    assert on_disk["reference_tag"].startswith("@neuvinci[V1:v1_seg_002")


def test_codebase_graph_and_tauri_shell_exist() -> None:
    repo_root = Path(__file__).resolve().parent.parent
    graph_json = repo_root / ".neuvinci-graph" / "codebase-graph.json"
    assert graph_json.exists()
    data = json.loads(graph_json.read_text(encoding="utf-8"))
    assert len(data["nodes"]) >= 20
    assert (repo_root / "apps" / "desktop-tauri" / "tauri.conf.json").exists()
    assert (repo_root / "apps" / "web-ui" / "src" / "pages" / "EditPage.tsx").exists()
