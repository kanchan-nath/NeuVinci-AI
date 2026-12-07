"""Fairlight + Audacity Audio DSP, Auto-SFX, and Auto-BGM FastAPI routes (100% CLI parity)."""

from __future__ import annotations

from typing import Any, Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from neuvinci.engines.audio_dsp import analyze_audio, clean_voice, master_audio
from neuvinci.engines.sfx_bgm import add_sfx, auto_sfx, configure_bgm

router = APIRouter(prefix="/api/audio", tags=["audio"])


class AudioAnalyzeRequest(BaseModel):
    project_dir: str
    media_id: Optional[str] = None


class AudioCleanRequest(BaseModel):
    project_dir: str
    denoise: str = "deepfilternet"
    hpf_hz: int = 80
    deesser_db: float = -4.0
    gate_threshold_db: float = -42.0
    apply_render: bool = False
    media_id: Optional[str] = None


class AudioMasterRequest(BaseModel):
    project_dir: str
    target_lufs: float = -14.0
    limiter_db: float = -1.0
    compressor_ratio: float = 3.0
    compressor_threshold_db: float = -18.0
    eq_bands: Optional[list[dict[str, Any]]] = None
    apply_render: bool = False
    media_id: Optional[str] = None


class AutoSfxRequest(BaseModel):
    project_dir: str
    sfx_library_dir: Optional[str] = None
    default_db: float = -6.0


class AddSfxRequest(BaseModel):
    project_dir: str
    tag: str
    at_sec: str | float
    db: float = -6.0
    track: str = "A2"
    duration_sec: float = 0.8
    sfx_library_dir: Optional[str] = None


class BgmRequest(BaseModel):
    project_dir: str
    track_path: str
    ducking: bool = True
    duck_db: float = -14.0
    fade_in_sec: float = 0.5
    fade_out_sec: float = 1.2


@router.post("/analyze")
def api_audio_analyze(req: AudioAnalyzeRequest) -> dict[str, Any]:
    try:
        return analyze_audio(req.project_dir, media_id=req.media_id)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/clean")
def api_audio_clean(req: AudioCleanRequest) -> dict[str, Any]:
    try:
        return clean_voice(
            req.project_dir,
            denoise=req.denoise,
            hpf_hz=req.hpf_hz,
            deesser_db=req.deesser_db,
            gate_threshold_db=req.gate_threshold_db,
            apply_render=req.apply_render,
            media_id=req.media_id,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/master")
def api_audio_master(req: AudioMasterRequest) -> dict[str, Any]:
    try:
        return master_audio(
            req.project_dir,
            target_lufs=req.target_lufs,
            limiter_db=req.limiter_db,
            compressor_ratio=req.compressor_ratio,
            compressor_threshold_db=req.compressor_threshold_db,
            eq_bands=req.eq_bands,
            apply_render=req.apply_render,
            media_id=req.media_id,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/sfx/auto")
def api_sfx_auto(req: AutoSfxRequest) -> dict[str, Any]:
    try:
        return auto_sfx(req.project_dir, sfx_library_dir=req.sfx_library_dir, default_db=req.default_db)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/sfx/add")
def api_sfx_add(req: AddSfxRequest) -> dict[str, Any]:
    try:
        return add_sfx(
            req.project_dir,
            tag=req.tag,
            at_sec=req.at_sec,
            db=req.db,
            track=req.track,
            duration_sec=req.duration_sec,
            sfx_library_dir=req.sfx_library_dir,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/bgm")
def api_bgm(req: BgmRequest) -> dict[str, Any]:
    try:
        return configure_bgm(
            req.project_dir,
            track_path=req.track_path,
            ducking=req.ducking,
            duck_db=req.duck_db,
            fade_in_sec=req.fade_in_sec,
            fade_out_sec=req.fade_out_sec,
        )
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
