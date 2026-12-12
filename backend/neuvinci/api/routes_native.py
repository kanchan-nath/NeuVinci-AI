"""Phase 2C FastAPI routes for Native macOS Swift Helpers & Cursor Telemetry."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from neuvinci.engines.native_macos import native_helpers_status, validate_cursor_log

router = APIRouter(prefix="/api/native", tags=["native"])


class ValidateCursorRequest(BaseModel):
    cursor_path: str


@router.get("/status")
def api_native_status() -> dict[str, Any]:
    return native_helpers_status()


@router.post("/validate-cursor")
def api_validate_cursor(req: ValidateCursorRequest) -> dict[str, Any]:
    try:
        return validate_cursor_log(req.cursor_path)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
