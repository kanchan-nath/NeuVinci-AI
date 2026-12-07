"""Chunk 1C Fairlight + Audacity Audio DSP, Auto-SFX, Auto-BGM & CLI/API Parity Tests."""

from __future__ import annotations

import json
import subprocess
from pathlib import Path

from fastapi.testclient import TestClient
from typer.testing import CliRunner

from neuvinci.api.server import app as fastapi_app
from neuvinci.cli.main import app as cli_app
from neuvinci.core.config import get_ffmpeg_bin
from neuvinci.core.project_store import ProjectStore

client = TestClient(fastapi_app)
runner = CliRunner()


def _make_audio_fixture(out_path: Path, freq: int = 440, duration: float = 2.0) -> Path:
    cmd = [
        get_ffmpeg_bin(),
        "-v", "error", "-y",
        "-f", "lavfi", "-i", f"sine=frequency={freq}:duration={duration}",
        "-c:a", "pcm_s16le",
        str(out_path),
    ]
    res = subprocess.run(cmd, capture_output=True, text=True, check=False)
    assert res.returncode == 0, f"FFmpeg audio fixture failed: {res.stderr}"
    return out_path


def test_fairlight_audio_analyze_clean_master_cli_and_api(tmp_path: Path) -> None:
    proj_dir = tmp_path / "Fairlight_Test"
    voice_wav = _make_audio_fixture(tmp_path / "voice.wav", freq=440, duration=2.0)
    bgm_wav = _make_audio_fixture(tmp_path / "bgm.wav", freq=220, duration=5.0)

    assert runner.invoke(cli_app, ["init", str(proj_dir), "--ratio", "9:16", "--json"]).exit_code == 0
    assert runner.invoke(cli_app, ["link", str(proj_dir), str(voice_wav), "--type", "audio", "--json"]).exit_code == 0

    # 1. CLI audio analyze (real FFmpeg EBU R128 + volumedetect)
    r = runner.invoke(cli_app, ["audio", "analyze", str(proj_dir), "--json"])
    assert r.exit_code == 0, r.stdout
    analysis = json.loads(r.stdout)
    assert analysis["ok"] is True
    assert "integrated_lufs" in analysis
    assert "true_peak_db" in analysis
    assert analysis["recommended_chain"]["target_lufs"] == -14.0

    # 2. CLI audio clean + optional WAV render
    r = runner.invoke(cli_app, ["audio", "clean", str(proj_dir), "--denoise", "deepfilternet", "--hpf", "90", "--render", "--json"])
    assert r.exit_code == 0, r.stdout
    clean_res = json.loads(r.stdout)
    assert clean_res["chain"]["hpf_hz"] == 90
    assert Path(clean_res["rendered_path"]).exists()

    # 3. CLI audio master (-14 LUFS + optional WAV render)
    r = runner.invoke(cli_app, ["audio", "master", str(proj_dir), "--lufs", "-14", "--limiter", "-1.0", "--render", "--json"])
    assert r.exit_code == 0, r.stdout
    master_res = json.loads(r.stdout)
    assert master_res["target_lufs"] == -14.0
    assert Path(master_res["rendered_path"]).exists()

    # 4. CLI SFX add + BGM with auto-ducking (reference_only)
    r = runner.invoke(cli_app, ["sfx-add", str(proj_dir), "--tag", "whoosh", "--at", "00:01.0", "--db", "-6", "--track", "A2", "--json"])
    assert r.exit_code == 0, r.stdout
    assert json.loads(r.stdout)["tag"] == "whoosh"

    r = runner.invoke(cli_app, ["bgm", str(proj_dir), "--track", str(bgm_wav), "--duck-db", "-15", "--json"])
    assert r.exit_code == 0, r.stdout
    assert json.loads(r.stdout)["auto_ducking"] is True

    # 5. Verify FastAPI sidecar sees identical audio_master_chain & tracks
    load_r = client.get("/api/projects/load", params={"project_dir": str(proj_dir)})
    assert load_r.status_code == 200
    proj = load_r.json()["project"]
    assert proj["audio_master_chain"]["A1"]["hpf_hz"] == 90
    assert proj["audio_master_chain"]["A4"]["duck_db"] == -15.0
    assert len(proj["tracks"]["A2"]) == 1
    assert len(proj["tracks"]["A4"]) == 1

    # 6. Verify FastAPI /api/audio/analyze parity
    api_analyze = client.post("/api/audio/analyze", json={"project_dir": str(proj_dir)})
    assert api_analyze.status_code == 200
    assert api_analyze.json()["ok"] is True

    # 7. Reference-only check: raw bgm.wav was NOT copied into project dir
    assert not (proj_dir / "bgm.wav").exists()
    store = ProjectStore(proj_dir)
    assert all(a.link_mode == "reference_only" for a in store.load().media_pool)
