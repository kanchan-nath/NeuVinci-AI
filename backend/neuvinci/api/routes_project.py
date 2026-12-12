"""Project management, reference-only media linking, and Mode 1 AI Selection Bridge routes."""

from __future__ import annotations

from pathlib import Path
from typing import Any, Literal, Optional

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel

from neuvinci.core.project_store import ProjectStore
from neuvinci.core.schema import ActiveSelection, NeuVinciProject
from neuvinci.media.probe import probe_media

router = APIRouter(prefix="/api/projects", tags=["projects"])


class InitProjectRequest(BaseModel):
    project_dir: str
    name: Optional[str] = None
    aspect_ratio: Literal["9:16", "16:9", "1:1"] = "9:16"
    fps: int = 60
    performance_profile: Literal["cool", "max"] = "cool"
    overwrite: bool = False


class SaveProjectRequest(BaseModel):
    project_dir: str
    project: NeuVinciProject


class LinkMediaRequest(BaseModel):
    project_dir: str
    source_path: str
    media_type: Literal["video", "audio", "image", "broll", "animation"] = "video"
    media_id: Optional[str] = None


class SelectionRequest(BaseModel):
    project_dir: str
    selection: ActiveSelection


@router.post("/init")
def api_init_project(req: InitProjectRequest) -> dict[str, Any]:
    store = ProjectStore(req.project_dir)
    project = store.init_project(
        name=req.name,
        aspect_ratio=req.aspect_ratio,
        fps=req.fps,
        performance_profile=req.performance_profile,
        overwrite=req.overwrite,
    )
    return {"ok": True, "project": project.model_dump(mode="json"), "status": store.status_summary(project)}


@router.get("/status")
def api_project_status(project_dir: str = Query(...)) -> dict[str, Any]:
    store = ProjectStore(project_dir)
    try:
        return {"ok": True, **store.status_summary()}
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.get("/load")
def api_load_project(project_dir: str = Query(...)) -> dict[str, Any]:
    store = ProjectStore(project_dir)
    try:
        project = store.load()
        return {"ok": True, "project": project.model_dump(mode="json")}
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.put("/save")
def api_save_project(req: SaveProjectRequest) -> dict[str, Any]:
    store = ProjectStore(req.project_dir)
    saved_path = store.save(req.project)
    return {"ok": True, "project_file": str(saved_path)}


@router.post("/media/link")
def api_link_media(req: LinkMediaRequest) -> dict[str, Any]:
    store = ProjectStore(req.project_dir)
    try:
        project = store.load()
        src = Path(req.source_path).expanduser().resolve()
        if not src.exists():
            raise FileNotFoundError(f"Source media not found: {src}")
        meta = probe_media(src) if req.media_type in ("video", "audio", "broll") else {}
        asset = store.link_media(
            project,
            src,
            media_type=req.media_type,
            media_id=req.media_id,
            metadata=meta,
        )
        store.save(project)
        return {"ok": True, "asset": asset.model_dump(mode="json")}
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/selection")
def api_get_selection(project_dir: str = Query(...)) -> dict[str, Any]:
    store = ProjectStore(project_dir)
    sel = store.read_active_selection()
    return {"ok": True, "selection": sel.model_dump(mode="json") if sel else None}


@router.post("/selection")
def api_set_selection(req: SelectionRequest) -> dict[str, Any]:
    store = ProjectStore(req.project_dir)
    out = store.write_active_selection(req.selection)
    return {"ok": True, "selection_file": str(out), "selection": req.selection.model_dump(mode="json")}


@router.get("/discover")
def api_discover_projects() -> dict[str, Any]:
    """Discover NeuVinci AI project.json folders under ~/Movies for 1-click Open Project."""
    import json

    movies_dir = Path.home() / "Movies"
    found: list[dict[str, Any]] = []
    if movies_dir.exists():
        for candidate in sorted(movies_dir.glob("*/project.json"), key=lambda p: p.stat().st_mtime, reverse=True):
            try:
                raw = json.loads(candidate.read_text(encoding="utf-8"))
                found.append(
                    {
                        "name": raw.get("name") or candidate.parent.name,
                        "project_dir": str(candidate.parent),
                        "media_count": len(raw.get("media_pool", [])),
                    }
                )
            except Exception:
                continue
    return {"ok": True, "projects": found[:12]}
