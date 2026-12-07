"""FastAPI local sidecar API (127.0.0.1:8430) with WebSocket live project.json sync."""

from .server import app, create_app

__all__ = ["app", "create_app"]
