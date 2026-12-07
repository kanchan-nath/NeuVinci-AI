"""1-command SilenceCut pipeline orchestrator following pipeline_order.json."""

from __future__ import annotations

from pathlib import Path
from typing import Any

from neuvinci.core.project_store import ProjectStore
from neuvinci.media.probe import probe_media

from .broll_director import VIDEO_EXTS, place_broll
from .layout_transitions import apply_layout
from .transcribe_captions import run_captions, run_transcribe
from .vad_roughcut import run_rough_cut


def run_pipeline(
    project_dir: str | Path,
    raw_dir: str | Path | None = None,
    broll_dir: str | Path | None = None,
    notes_path: str | Path | None = None,
    mode: str = "shorts",
    profile: str = "cool",
) -> dict[str, Any]:
    """Run the Phase 1A end-to-end automated pipeline in approved order."""
    store = ProjectStore(project_dir)
    ratio = "9:16" if mode == "shorts" else "16:9"
    project = store.init_project(aspect_ratio=ratio, fps=60, performance_profile=profile)

    steps: dict[str, Any] = {}

    if raw_dir:
        rdir = Path(raw_dir).expanduser().resolve()
        if not rdir.exists():
            raise FileNotFoundError(f"Raw media folder not found: {rdir}")
        linked: list[str] = []
        candidates = [rdir] if rdir.is_file() else sorted(p for p in rdir.iterdir() if p.is_file() and p.suffix.lower() in VIDEO_EXTS)
        for p in candidates:
            meta = probe_media(p)
            asset = store.link_media(project, p, media_type="video", metadata=meta)
            linked.append(asset.id)
        store.save(project)
        steps["link_raw"] = {"linked_ids": linked}

    # Step 2: Rough cut
    steps["rough_cut"] = run_rough_cut(store.root, vad="silero")

    # Step 3: Transcribe & captions
    transcribe_res = run_transcribe(store.root, model="base" if profile == "cool" else "turbo-q4", cool=(profile == "cool"))
    steps["transcribe"] = transcribe_res
    if transcribe_res.get("segment_count", 0) > 0:
        steps["captions"] = run_captions(
            store.root,
            style="popup",
            words_per_chunk=3 if mode == "shorts" else 5,
            safe_zone="shorts_center" if mode == "shorts" else "lower_third",
        )

    # Step 4: Layout
    steps["layout"] = apply_layout(store.root, mode="facecam")

    # Step 5: B-Roll
    if broll_dir:
        steps["broll"] = place_broll(store.root, folder=broll_dir, manifest=notes_path)

    return {
        "ok": True,
        "mode": mode,
        "profile": profile,
        "status": store.status_summary(),
        "steps": steps,
    }
