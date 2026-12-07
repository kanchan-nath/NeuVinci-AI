# NeuVinci AI

An AI-native, offline-first macOS video editor with an authentic DaVinci Resolve Edit Page workflow and native SilenceCut automation — built for 1080p YouTube Shorts (`9:16`) and 2K Long-Form (`16:9`) editing on Apple Silicon (MacBook M2, 16 GB RAM, 256 GB SSD).

## Quickstart (Phase 1 — Chunk 1A)

```bash
# 1. Create virtual environment & install editable package
uv venv .venv
source .venv/bin/activate
uv pip install -e ".[dev]"

# 2. Initialize a new project (reference-only media linking)
neuvinci init ~/Movies/NeuVinci-Projects/My_Short --ratio 9:16 --fps 60 --json

# 3. Check project status
neuvinci status ~/Movies/NeuVinci-Projects/My_Short --json

# 4. Run the local FastAPI sidecar (127.0.0.1:8430)
uvicorn neuvinci.api.server:app --host 127.0.0.1 --port 8430 --reload
```

## Codebase Knowledge Graph

Open `.neuvinci-graph/index.html` directly in your browser to inspect every Phase 1 and Phase 2 subsystem, track ownership, and copy a cold-start boot prompt for any coding agent.

Sync the graph after changes:
```bash
python3 scripts/update_graph.py
```

## Non-Negotiable Architecture Rules

1. **100% Bidirectional Human-AI Control Parity**: Every parameter editable by AI via `neuvinci` CLI or `project.json` is equally editable in the GUI and hot-reloads live.
2. **Zero-Duplicate Media Linking**: `project.json` stores `link_mode: "reference_only"` paths to original footage — never copies raw videos.
3. **Cool Mode Default**: Apple Silicon `h264_videotoolbox` / `hevc_videotoolbox` offload with capped CPU threads by default (`--profile cool`), with `--profile max` available on demand.
4. **Authentic DaVinci Resolve UI**: Zero AI-slop gradients or generic SaaS cards.
