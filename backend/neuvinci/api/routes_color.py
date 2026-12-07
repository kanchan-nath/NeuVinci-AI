"""Phase 2A FastAPI routes for Color Page & AI Colorist (100% CLI parity)."""

from __future__ import annotations

from typing import Any, Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from neuvinci.engines.color_pipeline import (
    analyze_color,
    apply_color_grade,
    apply_color_preset,
    apply_cube_lut,
    render_before_after,
)

router = APIRouter(prefix="/api/color", tags=["color"])


class ColorAnalyzeRequest(BaseModel):
    project_dir: str
    at_sec: str | float = 0.0
    media_id: Optional[str] = None


class ColorGradeRequest(BaseModel):
    project_dir: str
    patch: dict[str, Any]


class ColorPresetRequest(BaseModel):
    project_dir: str
    preset: str = "facecam_pro"


class ColorLutRequest(BaseModel):
    project_dir: str
    lut_path: str
    intensity: float = 0.8


class ColorBeforeAfterRequest(BaseModel):
    project_dir: str
    at_sec: str | float = 0.0
    media_id: Optional[str] = None


@router.post("/analyze")
def api_color_analyze(req: ColorAnalyzeRequest) -> dict[str, Any]:
    try:
        return analyze_color(req.project_dir, at_sec=req.at_sec, media_id=req.media_id)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/grade")
def api_color_grade(req: ColorGradeRequest) -> dict[str, Any]:
    try:
        return apply_color_grade(req.project_dir, req.patch)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/preset")
def api_color_preset(req: ColorPresetRequest) -> dict[str, Any]:
    try:
        return apply_color_preset(req.project_dir, req.preset)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/lut")
def api_color_lut(req: ColorLutRequest) -> dict[str, Any]:
    try:
        return apply_cube_lut(req.project_dir, req.lut_path, intensity=req.intensity)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/before-after")
def api_color_before_after(req: ColorBeforeAfterRequest) -> dict[str, Any]:
    try:
        return render_before_after(req.project_dir, at_sec=req.at_sec, media_id=req.media_id)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
