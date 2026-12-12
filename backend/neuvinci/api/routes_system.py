"""FastAPI routes for NeuVinci AI in-app self-update detection and 1-click apply."""

from __future__ import annotations

from typing import Any, Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from neuvinci.core.app_updater import apply_update, get_update_status

router = APIRouter(prefix="/api/system", tags=["system"])


class ApplyUpdateRequest(BaseModel):
    mode: Literal["auto", "fast_ui", "full_app"] = "auto"
    dry_run: bool = False


@router.get("/update-status")
def api_update_status() -> dict[str, Any]:
    return get_update_status()


@router.post("/apply-update")
def api_apply_update(req: ApplyUpdateRequest) -> dict[str, Any]:
    try:
        result = apply_update(mode=req.mode, dry_run=req.dry_run)
        if not result.get("ok"):
            raise HTTPException(status_code=500, detail=result.get("error", "Update failed"))
        return result
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
