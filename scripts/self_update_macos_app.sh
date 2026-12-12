#!/usr/bin/env bash
set -euo pipefail

# Self-update /Applications/NeuVinci AI.app in place and relaunch automatically (no .dmg needed)
REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
export PATH="$HOME/.cargo/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"

APP_NAME="NeuVinci AI.app"
BUILT_APP="$REPO_ROOT/apps/desktop-tauri/target/release/bundle/macos/$APP_NAME"
TARGET_APP="/Applications/$APP_NAME"

echo "=== NeuVinci AI Self-Updater ==="
echo "[1/4] Building React UI..."
(cd "$REPO_ROOT/apps/web-ui" && npm run build)

echo "[2/4] Building native macOS .app bundle (skipping .dmg)..."
(cd "$REPO_ROOT/apps/desktop-tauri" && cargo tauri build --bundles app)

if [ ! -d "$BUILT_APP" ]; then
  echo "[ERROR] Built app not found at $BUILT_APP"
  exit 1
fi

echo "[3/4] Stopping old NeuVinci AI process & updating $TARGET_APP..."
pkill -x "neuvinci-ai" >/dev/null 2>&1 || true
pkill -x "NeuVinci AI" >/dev/null 2>&1 || true
pkill -f "uvicorn neuvinci.api.server:app" >/dev/null 2>&1 || true
sleep 0.7
rm -rf "$TARGET_APP"
cp -R "$BUILT_APP" "$TARGET_APP"

echo "[4/4] Recording build fingerprint & relaunching fresh NeuVinci AI..."
"$REPO_ROOT/.venv/bin/python" -c "from neuvinci.core.app_updater import save_build_state; save_build_state(mode='full_app', repo_root=__import__('pathlib').Path('$REPO_ROOT'))" || true
open -n -a "$TARGET_APP"

echo "=== NeuVinci AI Updated & Relaunched ==="
