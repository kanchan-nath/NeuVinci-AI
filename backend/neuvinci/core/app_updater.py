"""Local build status and 1-click update helper for NeuVinci AI."""

from __future__ import annotations

import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

UI_DIRS = ["apps/web-ui/src"]
NATIVE_DIRS = ["apps/desktop-tauri/src", "backend/neuvinci"]


def get_repo_root() -> Path:
    return Path(__file__).resolve().parents[3]


def _scan_dir(repo_root: Path, rel_dirs: list[str]) -> list[tuple[str, int]]:
    out: list[tuple[str, int]] = []
    for rel in rel_dirs:
        base = repo_root / rel
        if not base.exists():
            continue
        for item in sorted(base.rglob("*")):
            if item.is_file() and "__pycache__" not in item.parts:
                out.append((str(item.relative_to(repo_root)), item.stat().st_mtime_ns))
    return out


def _fingerprint(items: list[tuple[str, int]]) -> str:
    digest = hashlib.sha256()
    for rel, mtime in items:
        digest.update(f"{rel}:{mtime}\n".encode("utf-8"))
    return digest.hexdigest()[:12]


def save_build_state(repo_root: Path, mode: str) -> dict[str, Any]:
    ui_items = _scan_dir(repo_root, UI_DIRS)
    native_items = _scan_dir(repo_root, NATIVE_DIRS)
    state = {
        "updated_at": datetime.now(timezone.utc).isoformat(),
        "mode": mode,
        "ui_hash": _fingerprint(ui_items),
        "native_hash": _fingerprint(native_items),
        "combined_hash": _fingerprint(ui_items + native_items),
        "mtimes": dict(ui_items + native_items),
    }
    state_path = repo_root / ".neuvinci-graph" / "last-app-build.json"
    state_path.parent.mkdir(parents=True, exist_ok=True)
    state_path.write_text(json.dumps(state, indent=2), encoding="utf-8")
    return state


def get_update_status(repo_root: Path | None = None) -> dict[str, Any]:
    root = repo_root or get_repo_root()
    ui_items = _scan_dir(root, UI_DIRS)
    native_items = _scan_dir(root, NATIVE_DIRS)
    ui_hash = _fingerprint(ui_items)
    native_hash = _fingerprint(native_items)
    combined_hash = _fingerprint(ui_items + native_items)

    state_path = root / ".neuvinci-graph" / "last-app-build.json"
    last: dict[str, Any] = {}
    if state_path.exists():
        try:
            last = json.loads(state_path.read_text(encoding="utf-8"))
        except Exception:
            last = {}

    prev_mtimes: dict[str, int] = last.get("mtimes", {})
    changed = [rel for rel, mt in (ui_items + native_items) if prev_mtimes.get(rel) != mt]

    if not last.get("combined_hash"):
        update_available = True
        recommended_mode = "fast_ui"
    else:
        native_changed = native_hash != last.get("native_hash")
        ui_changed = ui_hash != last.get("ui_hash")
        update_available = native_changed or ui_changed
        recommended_mode = "full_app" if native_changed else "fast_ui"

    return {
        "ok": True,
        "update_available": update_available,
        "recommended_mode": recommended_mode,
        "current_fingerprint": combined_hash,
        "last_built_fingerprint": last.get("combined_hash"),
        "last_updated_at": last.get("updated_at"),
        "changed_files_count": len(changed),
        "changed_files": changed[:10],
        "live_ui_url": "/ui/",
    }


import subprocess


def apply_update(
    repo_root: Path | None = None,
    mode: str = "auto",
    dry_run: bool = False,
) -> dict[str, Any]:
    root = repo_root or get_repo_root()
    status = get_update_status(root)
    chosen_mode = status["recommended_mode"] if mode == "auto" else mode
    if chosen_mode not in {"fast_ui", "full_app"}:
        raise ValueError(f"Unsupported update mode: {chosen_mode}")

    if dry_run:
        return {
            "ok": True,
            "dry_run": True,
            "mode": chosen_mode,
            "action": "reload_ui" if chosen_mode == "fast_ui" else "relaunch_app",
            "live_ui_url": status["live_ui_url"],
            "message": f"Dry run complete for {chosen_mode} update.",
        }

    if chosen_mode == "fast_ui":
        proc = subprocess.run(
            ["npm", "run", "build"],
            cwd=str(root / "apps" / "web-ui"),
            capture_output=True,
            text=True,
            timeout=120,
            check=False,
        )
        if proc.returncode != 0:
            return {
                "ok": False,
                "mode": "fast_ui",
                "action": "none",
                "error": (proc.stderr or proc.stdout)[-800:],
            }
        state = save_build_state(root, "fast_ui")
        return {
            "ok": True,
            "mode": "fast_ui",
            "action": "reload_ui",
            "live_ui_url": status["live_ui_url"],
            "fingerprint": state["combined_hash"],
            "message": "UI rebuilt in place. Reloading NeuVinci AI...",
        }

    script_path = root / "scripts" / "self_update_macos_app.sh"
    if not script_path.exists():
        return {
            "ok": False,
            "mode": "full_app",
            "action": "none",
            "error": f"Self-update script not found: {script_path}",
        }

    log_path = root / ".neuvinci-graph" / "last-self-update.log"
    log_path.parent.mkdir(parents=True, exist_ok=True)
    with open(log_path, "w", encoding="utf-8") as log_file:
        subprocess.Popen(
            ["bash", str(script_path)],
            cwd=str(root),
            stdout=log_file,
            stderr=subprocess.STDOUT,
            start_new_session=True,
        )

    return {
        "ok": True,
        "mode": "full_app",
        "action": "relaunch_app",
        "log_path": str(log_path),
        "message": "Rebuilding NeuVinci AI.app and relaunching automatically (~20s)...",
    }

