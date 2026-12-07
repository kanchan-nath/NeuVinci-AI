"""48-hour Auto-Cache Janitor for NeuVinci AI (256 GB SSD guardrail).

Safety invariants:
1. Deletes ONLY files inside `<project_dir>/cache/` whose mtime exceeds `ttl_hours` (default 48h).
2. Respects `project.cache_meta.pinned == True` (skips deletion unless `force=True`).
3. NEVER touches raw linked media, `project.json`, `exports/`, or `.neuvinci/` metadata.
"""

from __future__ import annotations

import os
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from neuvinci.core.config import CACHE_TTL_HOURS
from neuvinci.core.project_store import ProjectStore


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def inspect_cache(project_dir: str | Path) -> dict[str, Any]:
    """Return current cache footprint, file counts, and TTL status without modifying disk."""
    store = ProjectStore(project_dir)
    project = store.load()
    ttl_hours = project.cache_meta.ttl_hours or CACHE_TTL_HOURS
    cutoff_ts = time.time() - (ttl_hours * 3600)

    total_bytes = 0
    total_files = 0
    expired_bytes = 0
    expired_files = 0

    if store.cache_dir.exists():
        for item in store.cache_dir.rglob("*"):
            if item.is_file():
                stat = item.stat()
                total_files += 1
                total_bytes += stat.st_size
                if stat.st_mtime < cutoff_ts:
                    expired_files += 1
                    expired_bytes += stat.st_size

    return {
        "ok": True,
        "project_dir": str(store.root),
        "cache_dir": str(store.cache_dir),
        "ttl_hours": ttl_hours,
        "pinned": project.cache_meta.pinned,
        "last_accessed": project.cache_meta.last_accessed,
        "total_files": total_files,
        "total_bytes": total_bytes,
        "total_mb": round(total_bytes / (1024 * 1024), 2),
        "expired_files": expired_files,
        "expired_bytes": expired_bytes,
        "expired_mb": round(expired_bytes / (1024 * 1024), 2),
    }


def set_cache_pinned(project_dir: str | Path, pinned: bool) -> dict[str, Any]:
    """Toggle `cache_meta.pinned` in project.json to protect or allow 48h auto-cleanup."""
    store = ProjectStore(project_dir)
    project = store.load()
    project.cache_meta.pinned = pinned
    store.save(project)
    return {
        "ok": True,
        "project_dir": str(store.root),
        "pinned": project.cache_meta.pinned,
        "ttl_hours": project.cache_meta.ttl_hours,
    }


def clean_project_cache(
    project_dir: str | Path,
    *,
    force: bool = False,
    ttl_hours: int | None = None,
) -> dict[str, Any]:
    """Delete expired cache files (>ttl_hours) inside `<project_dir>/cache/` only."""
    store = ProjectStore(project_dir)
    project = store.load()
    effective_ttl = ttl_hours if ttl_hours is not None else (project.cache_meta.ttl_hours or CACHE_TTL_HOURS)

    if project.cache_meta.pinned and not force:
        return {
            "ok": True,
            "project_dir": str(store.root),
            "skipped_pinned": True,
            "removed_files": 0,
            "freed_bytes": 0,
            "freed_mb": 0.0,
            "ttl_hours": effective_ttl,
        }

    cutoff_ts = time.time() - (effective_ttl * 3600)
    removed_files = 0
    freed_bytes = 0
    cache_root_resolved = store.cache_dir.resolve()

    if store.cache_dir.exists():
        for item in sorted(store.cache_dir.rglob("*"), reverse=True):
            if not item.is_file():
                continue
            # Hard safety boundary: only unlink files strictly inside <project_dir>/cache/
            if cache_root_resolved not in item.resolve().parents:
                continue
            stat = item.stat()
            if force or stat.st_mtime < cutoff_ts:
                size = stat.st_size
                item.unlink(missing_ok=True)
                removed_files += 1
                freed_bytes += size

    project.cache_meta.last_accessed = _now_iso()
    store.save(project)

    return {
        "ok": True,
        "project_dir": str(store.root),
        "skipped_pinned": False,
        "force": force,
        "ttl_hours": effective_ttl,
        "removed_files": removed_files,
        "deleted_files": removed_files,
        "freed_bytes": freed_bytes,
        "freed_mb": round(freed_bytes / (1024 * 1024), 2),
        "last_cleaned_at": project.cache_meta.last_accessed,
    }


def sweep_projects_root(
    projects_root: str | Path,
    *,
    ttl_hours: int = CACHE_TTL_HOURS,
) -> dict[str, Any]:
    """Scan a workspace directory for NeuVinci projects and clean expired caches."""
    root = Path(projects_root).expanduser().resolve()
    if not root.exists():
        return {
            "ok": True,
            "projects_root": str(root),
            "scanned_projects": 0,
            "removed_files": 0,
            "freed_bytes": 0,
            "freed_mb": 0.0,
            "results": [],
        }

    results: list[dict[str, Any]] = []
    total_removed = 0
    total_freed = 0

    for project_file in root.rglob("project.json"):
        proj_dir = project_file.parent
        # Skip hidden folders or node_modules
        if any(part.startswith(".") or part == "node_modules" for part in proj_dir.parts):
            continue
        try:
            res = clean_project_cache(proj_dir, force=False, ttl_hours=ttl_hours)
            results.append(res)
            total_removed += int(res.get("removed_files", 0))
            total_freed += int(res.get("freed_bytes", 0))
        except Exception as exc:
            results.append({"ok": False, "project_dir": str(proj_dir), "error": str(exc)})

    return {
        "ok": True,
        "projects_root": str(root),
        "ttl_hours": ttl_hours,
        "scanned_projects": len(results),
        "removed_files": total_removed,
        "freed_bytes": total_freed,
        "freed_mb": round(total_freed / (1024 * 1024), 2),
        "results": results,
    }
