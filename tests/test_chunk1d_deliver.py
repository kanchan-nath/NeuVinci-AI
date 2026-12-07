"""Chunk 1D verification tests: 48h Auto-Cache Janitor, CLI/API parity, launchd plist, and DMG script."""

from __future__ import annotations

import json
import os
import plistlib
import time
from pathlib import Path

from fastapi.testclient import TestClient
from typer.testing import CliRunner

from neuvinci.api.server import app
from neuvinci.cli.main import app as cli_app
from neuvinci.core.cache_janitor import clean_project_cache, inspect_cache, set_cache_pinned, sweep_projects_root
from neuvinci.core.project_store import ProjectStore

REPO_ROOT = Path(__file__).resolve().parent.parent
runner = CliRunner()
client = TestClient(app)


def test_cache_janitor_48h_ttl_and_safety_boundaries(tmp_path: Path) -> None:
    proj_dir = tmp_path / "shorts_janitor_test"
    raw_media = tmp_path / "raw_footage.mp4"
    raw_media.write_bytes(b"raw-video-do-not-touch")

    store = ProjectStore(proj_dir)
    project = store.init_project(name="Janitor Test", aspect_ratio="9:16", fps=60)
    store.link_media(project, raw_media, media_type="video")
    store.save(project)

    # Create an export file (must NEVER be deleted)
    export_file = store.exports_dir / "final_export.mp4"
    export_file.write_bytes(b"final-export-safe")

    # Create one expired (>48h) cache file and one fresh (<48h) cache file
    expired_cache = store.cache_dir / "proxies" / "old_proxy.mp4"
    expired_cache.write_bytes(b"x" * 2048)
    old_mtime = time.time() - (72 * 3600)
    os.utime(expired_cache, (old_mtime, old_mtime))

    fresh_cache = store.cache_dir / "proxies" / "fresh_proxy.mp4"
    fresh_cache.write_bytes(b"y" * 1024)

    status = inspect_cache(proj_dir)
    assert status["ok"] is True
    assert status["total_files"] == 2
    assert status["expired_files"] == 1

    # Pin cache -> expired file must be protected
    set_cache_pinned(proj_dir, pinned=True)
    pinned_res = clean_project_cache(proj_dir, force=False)
    assert pinned_res["skipped_pinned"] is True
    assert expired_cache.exists()

    # Unpin cache -> only expired cache file removed; fresh cache, raw media, export, project.json untouched
    set_cache_pinned(proj_dir, pinned=False)
    clean_res = clean_project_cache(proj_dir, force=False)
    assert clean_res["ok"] is True
    assert clean_res["removed_files"] == 1
    assert not expired_cache.exists()
    assert fresh_cache.exists()
    assert raw_media.exists()
    assert export_file.exists()
    assert store.project_file.exists()


def test_cache_janitor_cli_and_api_parity_and_sweep(tmp_path: Path) -> None:
    proj_dir = tmp_path / "projects_root" / "demo_proj"
    store = ProjectStore(proj_dir)
    store.init_project(name="Parity Proj", aspect_ratio="16:9", fps=60)

    stale = store.cache_dir / "previews" / "stale_preview.mp4"
    stale.parent.mkdir(parents=True, exist_ok=True)
    stale.write_bytes(b"stale-bytes")
    old_mtime = time.time() - (60 * 3600)
    os.utime(stale, (old_mtime, old_mtime))

    # FastAPI /api/media/cache-status
    api_status = client.get("/api/media/cache-status", params={"project_dir": str(proj_dir)})
    assert api_status.status_code == 200
    assert api_status.json()["expired_files"] == 1

    # CLI cache-pin --pin -> reflected in FastAPI
    pin_cli = runner.invoke(cli_app, ["cache-pin", str(proj_dir), "--pin", "--json"])
    assert pin_cli.exit_code == 0, pin_cli.stdout
    assert json.loads(pin_cli.stdout)["pinned"] is True

    # FastAPI unpin
    api_unpin = client.post("/api/media/cache-pin", json={"project_dir": str(proj_dir), "pinned": False})
    assert api_unpin.status_code == 200
    assert api_unpin.json()["pinned"] is False

    # Sweep projects root
    sweep = sweep_projects_root(tmp_path / "projects_root", ttl_hours=48)
    assert sweep["ok"] is True
    assert sweep["scanned_projects"] == 1
    assert sweep["removed_files"] == 1
    assert not stale.exists()


def test_chunk1d_packaging_and_skill_assets_exist() -> None:
    plist_path = REPO_ROOT / "scripts" / "com.neuvinci.cachejanitor.plist"
    dmg_script = REPO_ROOT / "scripts" / "build_macos_dmg.sh"
    skill_md = REPO_ROOT / "skills" / "neuvinci-delivery-engineer" / "SKILL.md"

    assert plist_path.exists()
    assert dmg_script.exists()
    assert skill_md.exists()

    plist_data = plistlib.loads(plist_path.read_bytes())
    assert plist_data["Label"] == "com.neuvinci.cachejanitor"
    assert "sweep-cache" in plist_data["ProgramArguments"]
