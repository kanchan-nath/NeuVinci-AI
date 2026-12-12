#!/usr/bin/env python3
"""Master verification runner for NeuVinci AI (Backend pytest + Frontend Vitest + TypeScript + Vite build).

Run manually anytime:
    python3 scripts/verify_all_tests.py
"""

from __future__ import annotations

import json
import os
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parent.parent
WEB_UI_DIR = REPO_ROOT / "apps" / "web-ui"
REPORT_PATH = REPO_ROOT / ".neuvinci-graph" / "last-test-report.json"


def _run_step(name: str, cmd: list[str], cwd: Path) -> dict[str, Any]:
    env = os.environ.copy()
    env["PATH"] = f"/opt/homebrew/bin:/usr/local/bin:{env.get('PATH', '')}"
    proc = subprocess.run(cmd, cwd=str(cwd), env=env, capture_output=True, text=True, check=False)
    return {
        "name": name,
        "command": " ".join(cmd),
        "cwd": str(cwd),
        "passed": proc.returncode == 0,
        "exit_code": proc.returncode,
        "stdout_tail": "\n".join((proc.stdout or "").splitlines()[-15:]),
        "stderr_tail": "\n".join((proc.stderr or "").splitlines()[-10:]),
    }


def main() -> int:
    pytest_bin = str(REPO_ROOT / ".venv" / "bin" / "pytest")
    checks: list[tuple[str, list[str], Path]] = [
        ("Backend Pytest (Phase 1 + Phase 2 Full Parity)", [pytest_bin, "-v"], REPO_ROOT),
        ("Frontend Vitest (Edit/Fusion/Color/Fairlight/Deliver)", ["npm", "run", "test"], WEB_UI_DIR),
        ("Frontend TypeScript Typecheck", ["npm", "run", "typecheck"], WEB_UI_DIR),
        ("Frontend Vite Production Build", ["npm", "run", "build"], WEB_UI_DIR),
        ("Codebase Knowledge Graph Sync", ["python3", "scripts/update_graph.py", "--json"], REPO_ROOT),
    ]

    results = [_run_step(name, cmd, cwd) for name, cmd, cwd in checks]
    all_passed = all(r["passed"] for r in results)

    report = {
        "timestamp": datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds"),
        "all_passed": all_passed,
        "passed_count": sum(1 for r in results if r["passed"]),
        "total_checks": len(results),
        "checks": results,
    }
    REPORT_PATH.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")

    print("\n=== NeuVinci AI — Automated Test Verification Scorecard ===")
    for r in results:
        mark = "PASS" if r["passed"] else "FAIL"
        print(f"  [{mark}] {r['name']}")
        if not r["passed"]:
            print(f"         stdout: {r['stdout_tail']}")
            print(f"         stderr: {r['stderr_tail']}")
    print(f"\nOverall: {'ALL PASSED' if all_passed else 'FAILURES DETECTED'} ({report['passed_count']}/{report['total_checks']})")
    print(f"Report saved to: {REPORT_PATH}\n")
    return 0 if all_passed else 1


if __name__ == "__main__":
    raise SystemExit(main())
