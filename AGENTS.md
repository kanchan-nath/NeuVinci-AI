# AGENTS.md — NeuVinci AI Coding & Editing Agent Contract

## Cold-Start Protocol (Read First — ~2,500 Tokens)
Before scanning the repository, read `.neuvinci-graph/codebase-graph.json`. It maps every subsystem, file path, contract, and phase/chunk status.

## Core Invariants
1. **100% Human-AI Control Parity**: Every CLI command (`neuvinci ...`) and FastAPI route (`127.0.0.1:8430`) must call the exact same Python service layer and mutate `project.json` atomically so GUI and AI agents stay in 2-way live sync.
2. **Reference-Only Media Linking**: Never copy raw video footage into a project folder. Always link via `source_path` with `link_mode: "reference_only"`.
3. **Compact `--json` Output**: Every `neuvinci` CLI command must support `--json`, suppress noisy FFmpeg stderr, and return structured single-line or compact JSON so agents consume minimal tokens.
4. **Cool Mode Default**: Default to `--profile cool` (capped FFmpeg threads + `h264_videotoolbox`). Only use `--profile max` when explicitly requested.
5. **Specialist Track Ownership**:
   - `neuvinci-director`: Orchestration, storyboard, `status`, `pipeline`, `open`
   - `neuvinci-roughcut-editor`: `V1`, `A1` cuts (`init`, `rough-cut`, `pause`, `layout`, `transition`)
   - `neuvinci-caption-editor`: `V3` captions (`transcribe`, `captions`)
   - `neuvinci-broll-editor`: `V2` B-roll (`broll`, `contact-sheet`, `inspect`)
6. **End-of-Session Rule**: Always run `python3 scripts/update_graph.py` before ending a build session.
