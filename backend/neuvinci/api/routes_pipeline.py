"""SilenceCut automation pipeline routes with 100% CLI parity."""

from __future__ import annotations

from typing import Any, Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from neuvinci.engines.broll_director import place_broll
from neuvinci.engines.layout_transitions import add_transition, apply_layout
from neuvinci.engines.pipeline_runner import run_pipeline
from neuvinci.engines.transcribe_captions import run_captions, run_transcribe
from neuvinci.engines.vad_roughcut import insert_pause, run_rough_cut

router = APIRouter(prefix="/api/pipeline", tags=["pipeline"])


class PipelineRunRequest(BaseModel):
    project_dir: str
    raw_dir: Optional[str] = None
    broll_dir: Optional[str] = None
    notes_path: Optional[str] = None
    mode: str = "shorts"
    profile: str = "cool"


class RoughCutRequest(BaseModel):
    project_dir: str
    vad: str = "silero"
    preserve_pauses: Optional[str] = None
    min_silence_sec: float = 0.45
    silence_db: float = -35.0
    media_id: Optional[str] = None


class PauseRequest(BaseModel):
    project_dir: str
    at_sec: str | float
    duration_sec: float = 3.0
    sfx_tag: Optional[str] = None


class TranscribeRequest(BaseModel):
    project_dir: str
    model: str = "base"
    cool: bool = True
    media_id: Optional[str] = None
    srt_path: Optional[str] = None


class CaptionsRequest(BaseModel):
    project_dir: str
    style: str = "popup"
    words_per_chunk: int = 3
    safe_zone: str = "shorts_center"


class LayoutRequest(BaseModel):
    project_dir: str
    mode: str = "facecam"
    cursor_path: Optional[str] = None


class BrollRequest(BaseModel):
    project_dir: str
    folder: str
    manifest: Optional[str] = None


class TransitionRequest(BaseModel):
    project_dir: str
    at_sec: str | float
    transition_type: str = "crossfade"
    duration_sec: float = 0.25


@router.post("/run")
def api_run_pipeline(req: PipelineRunRequest) -> dict[str, Any]:
    try:
        return run_pipeline(
            req.project_dir,
            raw_dir=req.raw_dir,
            broll_dir=req.broll_dir,
            notes_path=req.notes_path,
            mode=req.mode,
            profile=req.profile,
        )
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/rough-cut")
def api_rough_cut(req: RoughCutRequest) -> dict[str, Any]:
    try:
        return run_rough_cut(
            req.project_dir,
            vad=req.vad,
            preserve_pauses=req.preserve_pauses,
            min_silence_sec=req.min_silence_sec,
            silence_db=req.silence_db,
            media_id=req.media_id,
        )
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/pause")
def api_pause(req: PauseRequest) -> dict[str, Any]:
    try:
        return insert_pause(req.project_dir, at_sec=req.at_sec, duration_sec=req.duration_sec, sfx_tag=req.sfx_tag)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/transcribe")
def api_transcribe(req: TranscribeRequest) -> dict[str, Any]:
    try:
        return run_transcribe(
            req.project_dir,
            model=req.model,
            cool=req.cool,
            media_id=req.media_id,
            srt_path=req.srt_path,
        )
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/captions")
def api_captions(req: CaptionsRequest) -> dict[str, Any]:
    try:
        return run_captions(
            req.project_dir,
            style=req.style,
            words_per_chunk=req.words_per_chunk,
            safe_zone=req.safe_zone,
        )
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/layout")
def api_layout(req: LayoutRequest) -> dict[str, Any]:
    try:
        return apply_layout(req.project_dir, mode=req.mode, cursor_path=req.cursor_path)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/broll")
def api_broll(req: BrollRequest) -> dict[str, Any]:
    try:
        return place_broll(req.project_dir, folder=req.folder, manifest=req.manifest)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/transition")
def api_transition(req: TransitionRequest) -> dict[str, Any]:
    try:
        return add_transition(
            req.project_dir,
            at_sec=req.at_sec,
            transition_type=req.transition_type,
            duration_sec=req.duration_sec,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
