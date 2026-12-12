"""Phase 2B FastAPI routes for Fusion Page & Playwright/Remotion Motion Engine."""

from __future__ import annotations

from typing import Any, Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from neuvinci.engines.motion_engine import add_fusion_overlay, list_motion_templates

router = APIRouter(prefix="/api/fusion", tags=["fusion"])


class FusionOverlayRequest(BaseModel):
    project_dir: str
    template_id: str
    at_sec: str | float = 0.0
    duration_sec: Optional[float] = None
    engine: str = "playwright"
    params: Optional[dict[str, Any]] = None
    render_clip: bool = False


@router.get("/templates")
def api_fusion_templates() -> dict[str, Any]:
    return list_motion_templates()


@router.post("/overlay")
def api_fusion_overlay(req: FusionOverlayRequest) -> dict[str, Any]:
    try:
        return add_fusion_overlay(
            req.project_dir,
            template_id=req.template_id,
            at_sec=req.at_sec,
            duration_sec=req.duration_sec,
            engine=req.engine,
            params=req.params,
            render_clip=req.render_clip,
        )
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
