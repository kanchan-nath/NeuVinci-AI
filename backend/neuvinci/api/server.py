"""FastAPI local sidecar server for NeuVinci AI."""

from __future__ import annotations

from pathlib import Path
from typing import Any

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from neuvinci import __version__

from .routes_audio import router as audio_router
from .routes_color import router as color_router
from .routes_fusion import router as fusion_router
from .routes_media import router as media_router
from .routes_native import router as native_router
from .routes_pipeline import router as pipeline_router
from .routes_project import router as project_router
from .routes_system import router as system_router


def create_app() -> FastAPI:
    application = FastAPI(
        title="NeuVinci AI Sidecar",
        version=__version__,
        description="Local offline-first video editing sidecar with 100% Human-AI Control Parity.",
    )

    application.add_middleware(
        CORSMiddleware,
        allow_origins=[
            "http://localhost:1420",
            "http://localhost:5173",
            "http://localhost:8430",
            "tauri://localhost",
            "http://tauri.localhost",
        ],
        allow_credentials=False,
        allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type"],
    )

    application.include_router(project_router)
    application.include_router(media_router)
    application.include_router(pipeline_router)
    application.include_router(audio_router)
    application.include_router(color_router)
    application.include_router(fusion_router)
    application.include_router(native_router)
    application.include_router(system_router)

    @application.get("/health")
    def health() -> dict[str, Any]:
        return {"ok": True, "service": "neuvinci-sidecar", "version": __version__}

    ui_dist = Path(__file__).resolve().parents[3] / "apps" / "web-ui" / "dist"
    if ui_dist.exists():
        application.mount("/ui", StaticFiles(directory=str(ui_dist), html=True), name="live-ui")

    return application


app = create_app()
