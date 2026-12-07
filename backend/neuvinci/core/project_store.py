"""Atomic filesystem store for NeuVinci AI projects (project.json + cache metadata + AI selection bridge)."""

from __future__ import annotations

import json
import os
import shutil
import tempfile
from pathlib import Path
from typing import Any, Optional

from .config import ASPECT_PRESETS
from .schema import (
    ActiveSelection,
    MediaAsset,
    NeuVinciProject,
    ProjectSettings,
    utc_now_iso,
)


class ProjectStore:
    """Manages a NeuVinci project directory on disk without duplicating raw media."""

    def __init__(self, project_dir: str | Path) -> None:
        self.root = Path(project_dir).expanduser().resolve()
        self.project_file = self.root / "project.json"
        self.cache_dir = self.root / "cache"
        self.proxies_dir = self.cache_dir / "proxies"
        self.inspect_dir = self.cache_dir / "inspect"
        self.preview_dir = self.cache_dir / "preview"
        self.exports_dir = self.root / "exports"
        self.neuvinci_meta_dir = self.root / ".neuvinci"
        self.selection_file = self.neuvinci_meta_dir / "active_selection.json"

    def ensure_dirs(self) -> None:
        for d in (
            self.root,
            self.cache_dir,
            self.proxies_dir,
            self.inspect_dir,
            self.preview_dir,
            self.exports_dir,
            self.neuvinci_meta_dir,
        ):
            d.mkdir(parents=True, exist_ok=True)

    def exists(self) -> bool:
        return self.project_file.exists()

    def init_project(
        self,
        name: Optional[str] = None,
        aspect_ratio: str = "9:16",
        fps: int = 60,
        performance_profile: str = "cool",
        overwrite: bool = False,
    ) -> NeuVinciProject:
        if self.exists() and not overwrite:
            return self.load()

        self.ensure_dirs()
        res = ASPECT_PRESETS.get(aspect_ratio, (1080, 1920))
        ratio_literal = aspect_ratio if aspect_ratio in ("9:16", "16:9", "1:1") else "9:16"
        profile_literal = performance_profile if performance_profile in ("cool", "max") else "cool"

        project = NeuVinciProject(
            name=name or self.root.name,
            settings=ProjectSettings(
                aspect_ratio=ratio_literal,
                resolution=res,
                fps=fps,
                performance_profile=profile_literal,
            ),
        )
        self.save(project)
        return project

    def load(self) -> NeuVinciProject:
        if not self.exists():
            raise FileNotFoundError(f"No project.json found at {self.project_file}")
        raw = json.loads(self.project_file.read_text(encoding="utf-8"))
        project = NeuVinciProject.model_validate(raw)
        project.cache_meta.last_accessed = utc_now_iso()
        return project

    def save(self, project: NeuVinciProject) -> Path:
        """Atomically write project.json so file-watchers never read partial JSON."""
        self.ensure_dirs()
        project.cache_meta.last_accessed = utc_now_iso()
        payload = project.model_dump(mode="json")
        serialized = json.dumps(payload, indent=2) + "\n"

        fd, tmp_path = tempfile.mkstemp(dir=str(self.root), prefix=".project_", suffix=".tmp")
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as fh:
                fh.write(serialized)
            os.replace(tmp_path, self.project_file)
        finally:
            if os.path.exists(tmp_path):
                os.unlink(tmp_path)
        return self.project_file

    def link_media(
        self,
        project: NeuVinciProject,
        source_path: str | Path,
        media_type: str = "video",
        media_id: Optional[str] = None,
        metadata: Optional[dict[str, Any]] = None,
    ) -> MediaAsset:
        """Link a source file in reference_only mode without copying bytes."""
        resolved = str(Path(source_path).expanduser().resolve())
        for existing in project.media_pool:
            if existing.source_path == resolved:
                return existing

        prefix = "m_broll" if media_type == "broll" else "m_raw"
        next_idx = len(project.media_pool) + 1
        asset_id = media_id or f"{prefix}_{next_idx:02d}"
        meta = metadata or {}

        asset = MediaAsset(
            id=asset_id,
            type=media_type,  # type: ignore[arg-type]
            source_path=resolved,
            link_mode="reference_only",
            duration_sec=meta.get("duration_sec"),
            width=meta.get("width"),
            height=meta.get("height"),
            fps=meta.get("fps"),
            has_audio=meta.get("has_audio", True),
        )
        project.media_pool.append(asset)
        return asset

    def write_active_selection(self, selection: ActiveSelection) -> Path:
        self.ensure_dirs()
        self.selection_file.write_text(
            json.dumps(selection.model_dump(mode="json"), indent=2) + "\n",
            encoding="utf-8",
        )
        return self.selection_file

    def read_active_selection(self) -> Optional[ActiveSelection]:
        if not self.selection_file.exists():
            return None
        return ActiveSelection.model_validate(
            json.loads(self.selection_file.read_text(encoding="utf-8"))
        )

    def clean_cache(self) -> dict[str, Any]:
        """Delete only cache/ contents (proxies, inspect frames, preview chunks). Never touches raw media or exports."""
        freed_bytes = 0
        deleted_files = 0
        if self.cache_dir.exists():
            for child in self.cache_dir.rglob("*"):
                if child.is_file():
                    freed_bytes += child.stat().st_size
                    deleted_files += 1
            shutil.rmtree(self.cache_dir)
        self.ensure_dirs()
        return {
            "deleted_files": deleted_files,
            "freed_bytes": freed_bytes,
            "freed_mb": round(freed_bytes / (1024 * 1024), 2),
        }

    def status_summary(self, project: Optional[NeuVinciProject] = None) -> dict[str, Any]:
        proj = project or self.load()
        track_counts = {
            t: len(getattr(proj.tracks, t))
            for t in ("V1", "V2", "V3", "V4", "A1", "A2", "A3", "A4")
        }
        cache_bytes = 0
        if self.cache_dir.exists():
            for f in self.cache_dir.rglob("*"):
                if f.is_file():
                    cache_bytes += f.stat().st_size

        return {
            "project_id": proj.project_id,
            "name": proj.name,
            "project_dir": str(self.root),
            "schema_version": proj.schema_version,
            "aspect_ratio": proj.settings.aspect_ratio,
            "resolution": list(proj.settings.resolution),
            "fps": proj.settings.fps,
            "performance_profile": proj.settings.performance_profile,
            "timeline_duration_sec": proj.timeline_duration_sec(),
            "media_count": len(proj.media_pool),
            "track_counts": track_counts,
            "markers_count": len(proj.markers),
            "cache_mb": round(cache_bytes / (1024 * 1024), 2),
            "has_active_selection": self.selection_file.exists(),
        }
