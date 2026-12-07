#!/usr/bin/env python3
"""Auto-sync NeuVinci AI's Codebase Knowledge Graph (.neuvinci-graph/codebase-graph.json & index.html).

Inspects the repository on disk, updates node statuses and discovered file counts,
and embeds the latest JSON directly into .neuvinci-graph/index.html so the browser
visualizer never goes stale.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


REPO_ROOT = Path(__file__).resolve().parent.parent
GRAPH_DIR = REPO_ROOT / ".neuvinci-graph"
GRAPH_JSON = GRAPH_DIR / "codebase-graph.json"
GRAPH_HTML = GRAPH_DIR / "index.html"

START_MARKER = "/* __NEUVINCI_GRAPH_START__ */"
END_MARKER = "/* __NEUVINCI_GRAPH_END__ */"


def _inspect_paths(paths: list[str]) -> tuple[int, int, list[str]]:
    """Return (existing_count, total_count, existing_files) for declared node paths."""
    existing = 0
    found_files: list[str] = []
    for rel in paths:
        p = REPO_ROOT / rel
        if p.exists():
            existing += 1
            if p.is_file():
                found_files.append(rel)
            elif p.is_dir():
                for child in sorted(p.rglob("*")):
                    if child.is_file() and "__pycache__" not in child.parts:
                        found_files.append(str(child.relative_to(REPO_ROOT)))
    return existing, len(paths), found_files


def sync_graph(
    overrides: dict[str, str] | None = None,
    dry_run: bool = False,
) -> dict[str, Any]:
    if not GRAPH_JSON.exists():
        raise FileNotFoundError(f"Graph file not found: {GRAPH_JSON}")

    data = json.loads(GRAPH_JSON.read_text(encoding="utf-8"))
    overrides = overrides or {}

    done_count = 0
    in_progress_count = 0
    planned_count = 0

    for node in data.get("nodes", []):
        node_id = node["id"]
        paths = node.get("paths", [])
        existing, total, _ = _inspect_paths(paths)

        if node_id in overrides:
            node["status"] = overrides[node_id]
        elif total > 0:
            if existing == total:
                node["status"] = "done"
            elif existing > 0:
                node["status"] = "in_progress"
            else:
                node["status"] = "planned"

        status = node.get("status", "planned")
        if status == "done":
            done_count += 1
        elif status == "in_progress":
            in_progress_count += 1
        else:
            planned_count += 1

    now_iso = datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds")
    data["last_synced"] = now_iso
    data["repo_root"] = str(REPO_ROOT)
    data["stats"] = {
        "total_nodes": len(data.get("nodes", [])),
        "done": done_count,
        "in_progress": in_progress_count,
        "planned": planned_count,
    }

    if not dry_run:
        GRAPH_JSON.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")

        if GRAPH_HTML.exists():
            html = GRAPH_HTML.read_text(encoding="utf-8")
            pattern = re.compile(
                re.escape(START_MARKER) + r".*?" + re.escape(END_MARKER),
                re.DOTALL,
            )
            replacement = (
                f"{START_MARKER}\nconst GRAPH_DATA = "
                f"{json.dumps(data, indent=2)};\n{END_MARKER}"
            )
            if pattern.search(html):
                new_html = pattern.sub(lambda _: replacement, html, count=1)
                GRAPH_HTML.write_text(new_html, encoding="utf-8")

    return data


def main() -> int:
    parser = argparse.ArgumentParser(description="Sync NeuVinci AI Codebase Knowledge Graph")
    parser.add_argument(
        "--set-status",
        action="append",
        default=[],
        help="Override node status as node_id=done|in_progress|planned",
    )
    parser.add_argument("--dry-run", action="store_true", help="Compute stats without writing files")
    parser.add_argument("--json", action="store_true", dest="as_json", help="Print compact JSON summary")
    args = parser.parse_args()

    overrides: dict[str, str] = {}
    for item in args.set_status:
        if "=" not in item:
            print(f"Invalid --set-status value: {item}", file=sys.stderr)
            return 2
        k, v = item.split("=", 1)
        if v not in {"done", "in_progress", "planned"}:
            print(f"Invalid status '{v}' for node '{k}'", file=sys.stderr)
            return 2
        overrides[k.strip()] = v.strip()

    data = sync_graph(overrides=overrides, dry_run=args.dry_run)

    if args.as_json:
        print(json.dumps({"ok": True, "last_synced": data["last_synced"], "stats": data["stats"]}))
    else:
        s = data["stats"]
        print(
            f"[NeuVinci Graph Synced] total={s['total_nodes']} "
            f"done={s['done']} in_progress={s['in_progress']} planned={s['planned']} "
            f"({data['last_synced']})"
        )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
