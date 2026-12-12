"""FFmpeg VideoToolbox proxy, inspect, contact-sheet, preview-cache, export, and 48h cache janitor routes."""

from __future__ import annotations

from pathlib import Path
from typing import Any, Optional

from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel

from neuvinci.core.cache_janitor import (
    clean_project_cache,
    inspect_cache,
    set_cache_pinned,
)
from neuvinci.media.ffmpeg_engine import (
    export_timeline,
    generate_contact_sheet,
    generate_proxy,
    inspect_frame,
    render_preview_cache,
)

router = APIRouter(prefix="/api/media", tags=["media"])


class ProxyRequest(BaseModel):
    project_dir: str
    media_id: Optional[str] = None
    profile: str = "cool"


class InspectRequest(BaseModel):
    project_dir: str
    at_sec: str | float = 0.0
    grid: bool = False
    media_id: Optional[str] = None


class ContactSheetRequest(BaseModel):
    project_dir: str
    start_sec: str | float = 0.0
    end_sec: str | float = 60.0
    interval_sec: float = 2.0
    cols: int = 5
    media_id: Optional[str] = None


class PreviewCacheRequest(BaseModel):
    project_dir: str
    profile: str = "cool"


class ExportRequest(BaseModel):
    project_dir: str
    resolution: str = "1080p"
    codec: str = "videotoolbox"
    profile: str = "cool"
    output_path: Optional[str] = None


class CleanCacheRequest(BaseModel):
    project_dir: str
    force: bool = False
    ttl_hours: Optional[int] = None


class CachePinRequest(BaseModel):
    project_dir: str
    pinned: bool


@router.post("/proxy")
def api_proxy(req: ProxyRequest) -> dict[str, Any]:
    try:
        return generate_proxy(req.project_dir, media_id=req.media_id, profile=req.profile)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/inspect")
def api_inspect(req: InspectRequest) -> dict[str, Any]:
    try:
        return inspect_frame(req.project_dir, at_sec=req.at_sec, grid=req.grid, media_id=req.media_id)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/contact-sheet")
def api_contact_sheet(req: ContactSheetRequest) -> dict[str, Any]:
    try:
        return generate_contact_sheet(
            req.project_dir,
            start_sec=req.start_sec,
            end_sec=req.end_sec,
            interval_sec=req.interval_sec,
            cols=req.cols,
            media_id=req.media_id,
        )
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/preview-cache")
def api_preview_cache(req: PreviewCacheRequest) -> dict[str, Any]:
    try:
        return render_preview_cache(req.project_dir, profile=req.profile)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/export")
def api_export(req: ExportRequest) -> dict[str, Any]:
    try:
        return export_timeline(
            req.project_dir,
            resolution=req.resolution,
            codec=req.codec,
            profile=req.profile,
            output_path=req.output_path,
        )
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/cache-status")
def api_cache_status(project_dir: str) -> dict[str, Any]:
    try:
        return inspect_cache(project_dir)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/cache-pin")
def api_cache_pin(req: CachePinRequest) -> dict[str, Any]:
    try:
        return set_cache_pinned(req.project_dir, pinned=req.pinned)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/clean-cache")
def api_clean_cache(req: CleanCacheRequest) -> dict[str, Any]:
    try:
        return clean_project_cache(req.project_dir, force=req.force, ttl_hours=req.ttl_hours)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


ALLOWED_STREAM_EXTS = {
    ".mp4", ".mov", ".m4v", ".mkv", ".webm",
    ".wav", ".mp3", ".m4a", ".aac", ".flac",
    ".png", ".jpg", ".jpeg", ".webp",
}


@router.get("/stream")
def api_stream_media(path: str) -> FileResponse:
    """Stream a local raw video/audio/image file with HTTP Range support for smooth NLE scrubbing."""
    target = Path(path).expanduser().resolve()
    if not target.exists() or not target.is_file():
        raise HTTPException(status_code=404, detail=f"Media file not found: {path}")
    if target.suffix.lower() not in ALLOWED_STREAM_EXTS:
        raise HTTPException(status_code=400, detail=f"Unsupported media extension: {target.suffix}")
    return FileResponse(path=str(target))
