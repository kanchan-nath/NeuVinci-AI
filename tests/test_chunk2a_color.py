"""Phase 2A verification tests: 7-node JSON Color Pipeline, FFmpeg before/after QA, CLI & API parity."""

from __future__ import annotations

import json
import subprocess
from pathlib import Path

from fastapi.testclient import TestClient
from typer.testing import CliRunner

from neuvinci.api.server import app
from neuvinci.cli.main import app as cli_app
from neuvinci.core.config import get_ffmpeg_bin
from neuvinci.core.project_store import ProjectStore
from neuvinci.engines.color_pipeline import build_ffmpeg_color_filter

runner = CliRunner()
client = TestClient(app)


def _make_sample_video(dest: Path) -> None:
    ffmpeg = get_ffmpeg_bin()
    subprocess.run(
        [
            ffmpeg,
            "-y",
            "-hide_banner",
            "-loglevel",
            "error",
            "-f",
            "lavfi",
            "-i",
            "testsrc=duration=1.5:size=320x180:rate=30",
            "-c:v",
            "libx264",
            "-pix_fmt",
            "yuv420p",
            str(dest),
        ],
        check=True,
    )


def test_color_pipeline_cli_api_parity_and_before_after_png(tmp_path: Path) -> None:
    proj_dir = tmp_path / "color_proj"
    video_path = tmp_path / "facecam_sample.mp4"
    _make_sample_video(video_path)

    store = ProjectStore(proj_dir)
    project = store.init_project(name="Color Test", aspect_ratio="16:9", fps=30)
    store.link_media(project, video_path, media_type="video")
    store.save(project)

    # 1. CLI color analyze
    r_analyze = runner.invoke(cli_app, ["color", "analyze", str(proj_dir), "--at", "0.5", "--json"])
    assert r_analyze.exit_code == 0, r_analyze.stdout
    a_data = json.loads(r_analyze.stdout)
    assert a_data["ok"] is True
    assert a_data["luma_avg"] > 0

    # 2. FastAPI preset -> facecam_pro
    api_preset = client.post("/api/color/preset", json={"project_dir": str(proj_dir), "preset": "facecam_pro"})
    assert api_preset.status_code == 200
    preset_data = api_preset.json()
    assert preset_data["preset"] == "facecam_pro"
    assert "hqdn3d=" in preset_data["ffmpeg_filter"]
    assert "cas=" in preset_data["ffmpeg_filter"]
    assert "vignette=" in preset_data["ffmpeg_filter"]

    # 3. CLI grade override -> reflected in project.json & filtergraph
    r_grade = runner.invoke(
        cli_app,
        ["color", "grade", str(proj_dir), "--contrast", "1.22", "--temp", "12", "--cas", "0.4", "--json"],
    )
    assert r_grade.exit_code == 0, r_grade.stdout
    g_data = json.loads(r_grade.stdout)
    assert g_data["color_nodes"]["wheels"]["contrast"] == 1.22
    assert g_data["color_nodes"]["wb"]["temperature"] == 12.0
    assert "contrast=1.220" in build_ffmpeg_color_filter(g_data["color_nodes"])

    # 4. Visual Before/After PNG verification via FastAPI
    api_ba = client.post("/api/color/before-after", json={"project_dir": str(proj_dir), "at_sec": 0.5})
    assert api_ba.status_code == 200
    ba_png = Path(api_ba.json()["before_after_png"])
    assert ba_png.exists()
    assert ba_png.stat().st_size > 1000
