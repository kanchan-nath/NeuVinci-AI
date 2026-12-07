"""Chunk 1A end-to-end integration & Human-AI Control Parity test suite."""

from __future__ import annotations

import json
import subprocess
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from typer.testing import CliRunner

from neuvinci.api.server import app as fastapi_app
from neuvinci.cli.main import app as cli_app
from neuvinci.core.config import get_ffmpeg_bin
from neuvinci.core.project_store import ProjectStore
from neuvinci.core.schema import MediaAsset

runner = CliRunner()
client = TestClient(fastapi_app)


def _make_sample_video(out_path: Path, with_silence_gap: bool = True) -> Path:
    """Create a tiny real MP4 with synthetic video + audio (tone-silence-tone) using FFmpeg."""
    if with_silence_gap:
        # 1.2s 440Hz tone -> 1.0s silence -> 1.2s 550Hz tone (total 3.4s)
        cmd = [
            get_ffmpeg_bin(),
            "-v", "error", "-y",
            "-f", "lavfi", "-i", "testsrc2=size=640x360:rate=30:duration=3.4",
            "-f", "lavfi", "-i", "sine=frequency=440:duration=1.2",
            "-f", "lavfi", "-i", "anullsrc=r=44100:cl=mono:d=1.0",
            "-f", "lavfi", "-i", "sine=frequency=550:duration=1.2",
            "-filter_complex", "[1:a][2:a][3:a]concat=n=3:v=0:a=1[aout]",
            "-map", "0:v", "-map", "[aout]",
            "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p",
            "-c:a", "aac", "-shortest",
            str(out_path),
        ]
    else:
        cmd = [
            get_ffmpeg_bin(),
            "-v", "error", "-y",
            "-f", "lavfi", "-i", "color=c=0x2b5482:s=640x360:r=30:d=2.0",
            "-f", "lavfi", "-i", "anullsrc=r=44100:cl=mono:d=2.0",
            "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p",
            "-c:a", "aac", "-shortest",
            str(out_path),
        ]
    res = subprocess.run(cmd, capture_output=True, text=True, check=False)
    assert res.returncode == 0, f"FFmpeg fixture failed: {res.stderr}"
    return out_path


def test_schema_enforces_reference_only() -> None:
    asset = MediaAsset(id="m_raw_01", source_path="/tmp/test.mp4")
    assert asset.link_mode == "reference_only"
    with pytest.raises(Exception):
        MediaAsset(id="m_bad", source_path="/tmp/test.mp4", link_mode="copy")  # type: ignore[arg-type]


def test_cli_full_chunk1a_workflow(tmp_path: Path) -> None:
    proj_dir = tmp_path / "Short_Demo"
    raw_dir = tmp_path / "raw"
    broll_dir = tmp_path / "broll"
    raw_dir.mkdir()
    broll_dir.mkdir()

    raw_vid = _make_sample_video(raw_dir / "talking.mp4", with_silence_gap=True)
    broll_vid = _make_sample_video(broll_dir / "flow_clip1.mp4", with_silence_gap=False)
    manifest = tmp_path / "broll.md"
    manifest.write_text("- 00:00.5 - 00:02.0: flow_clip1.mp4\n", encoding="utf-8")

    srt_file = tmp_path / "sample.srt"
    srt_file.write_text(
        "1\n00:00:00,000 --> 00:00:01,200\nNeuVinci AI replaces Resolve\n\n"
        "2\n00:00:01,200 --> 00:00:02,400\nOffline on Apple Silicon\n",
        encoding="utf-8",
    )

    # 1. Init
    r = runner.invoke(cli_app, ["init", str(proj_dir), "--ratio", "9:16", "--fps", "60", "--json"])
    assert r.exit_code == 0, r.stdout
    data = json.loads(r.stdout)
    assert data["ok"] is True
    assert data["status"]["aspect_ratio"] == "9:16"

    # 2. Reference-only Link (must not copy raw bytes into project dir)
    r = runner.invoke(cli_app, ["link", str(proj_dir), str(raw_vid), "--type", "video", "--json"])
    assert r.exit_code == 0, r.stdout
    link_data = json.loads(r.stdout)
    assert link_data["asset"]["link_mode"] == "reference_only"
    assert not (proj_dir / "talking.mp4").exists()

    # 3. Proxy (Apple VideoToolbox / fallback)
    r = runner.invoke(cli_app, ["proxy", str(proj_dir), "--profile", "cool", "--json"])
    assert r.exit_code == 0, r.stdout
    proxy_data = json.loads(r.stdout)
    assert proxy_data["ok"] is True
    assert Path(proxy_data["proxies"][0]["proxy_path"]).exists()

    # 4. Inspect --grid & Contact Sheet
    r = runner.invoke(cli_app, ["inspect", str(proj_dir), "--at", "00:00.5", "--grid", "--json"])
    assert r.exit_code == 0, r.stdout
    assert Path(json.loads(r.stdout)["image_path"]).exists()

    r = runner.invoke(cli_app, ["contact-sheet", str(proj_dir), "--start", "00:00", "--end", "00:03", "--interval", "1", "--json"])
    assert r.exit_code == 0, r.stdout
    assert Path(json.loads(r.stdout)["image_path"]).exists()

    # 5. Rough-cut VAD (detects the 1.0s silence gap -> keeps 2 segments)
    r = runner.invoke(cli_app, ["rough-cut", str(proj_dir), "--vad", "silero", "--min-silence", "0.5", "--json"])
    assert r.exit_code == 0, r.stdout
    rc = json.loads(r.stdout)
    assert rc["segments_kept"] >= 2
    assert rc["removed_sec"] > 0.5

    # 6. Pause, Layout, Transition
    r = runner.invoke(cli_app, ["pause", str(proj_dir), "--at", "00:01.0", "--duration", "1.5", "--sfx", "deep-boom", "--json"])
    assert r.exit_code == 0, r.stdout

    r = runner.invoke(cli_app, ["layout", str(proj_dir), "--mode", "screen-pip", "--json"])
    assert r.exit_code == 0, r.stdout
    assert json.loads(r.stdout)["clips_updated"] >= 2

    r = runner.invoke(cli_app, ["transition", str(proj_dir), "--at", "00:00.0", "--type", "whip-pan", "--json"])
    assert r.exit_code == 0, r.stdout

    # 7. Transcribe (SRT import) + Captions on V3
    r = runner.invoke(cli_app, ["transcribe", str(proj_dir), "--srt", str(srt_file), "--json"])
    assert r.exit_code == 0, r.stdout
    assert json.loads(r.stdout)["segment_count"] == 2

    r = runner.invoke(cli_app, ["captions", str(proj_dir), "--style", "popup", "--words", "3", "--json"])
    assert r.exit_code == 0, r.stdout
    assert json.loads(r.stdout)["caption_clips"] >= 2

    # 8. B-Roll placement on V2
    r = runner.invoke(cli_app, ["broll", str(proj_dir), "--folder", str(broll_dir), "--manifest", str(manifest), "--json"])
    assert r.exit_code == 0, r.stdout
    assert json.loads(r.stdout)["placed_count"] == 1

    # 9. Export + Clean Cache (must keep export & raw video intact)
    r = runner.invoke(cli_app, ["export", str(proj_dir), "--res", "1080p", "--codec", "videotoolbox", "--json"])
    assert r.exit_code == 0, r.stdout
    exp_path = Path(json.loads(r.stdout)["output_path"])
    assert exp_path.exists()

    r = runner.invoke(cli_app, ["clean-cache", str(proj_dir), "--json"])
    assert r.exit_code == 0, r.stdout
    assert json.loads(r.stdout)["deleted_files"] >= 1
    assert exp_path.exists()
    assert raw_vid.exists()
    assert broll_vid.exists()


def test_fastapi_sidecar_parity(tmp_path: Path) -> None:
    proj_dir = tmp_path / "API_Parity_Project"
    raw_vid = _make_sample_video(tmp_path / "api_raw.mp4", with_silence_gap=False)

    assert client.get("/health").json()["ok"] is True

    init_res = client.post("/api/projects/init", json={"project_dir": str(proj_dir), "aspect_ratio": "16:9", "fps": 60})
    assert init_res.status_code == 200
    assert init_res.json()["status"]["resolution"] == [2560, 1440]

    link_res = client.post("/api/projects/media/link", json={"project_dir": str(proj_dir), "source_path": str(raw_vid), "media_type": "video"})
    assert link_res.status_code == 200
    assert link_res.json()["asset"]["link_mode"] == "reference_only"

    sel_res = client.post(
        "/api/projects/selection",
        json={
            "project_dir": str(proj_dir),
            "selection": {"clip_id": "v1_seg_001", "track": "V1", "in_sec": 0.5, "out_sec": 1.5, "point_pct": [42.0, 68.0]},
        },
    )
    assert sel_res.status_code == 200
    assert (proj_dir / ".neuvinci" / "active_selection.json").exists()

    get_sel = client.get("/api/projects/selection", params={"project_dir": str(proj_dir)})
    assert get_sel.status_code == 200
    assert get_sel.json()["selection"]["clip_id"] == "v1_seg_001"

    store = ProjectStore(proj_dir)
    assert store.exists()
