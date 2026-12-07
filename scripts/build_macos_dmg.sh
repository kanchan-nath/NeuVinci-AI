#!/usr/bin/env bash
set -euo pipefail

# Build NeuVinci AI native macOS .app and .dmg installer (Apple Silicon aarch64)
REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
export PATH="$HOME/.cargo/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"

echo "=== NeuVinci AI — macOS .app & .dmg Builder ==="

if ! command -v cargo >/dev/null 2>&1; then
  echo "[ERROR] Rust (cargo) is not installed on this Mac yet."
  echo "Install Rust once with:"
  echo "  curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh"
  echo "Then restart your terminal and re-run:"
  echo "  bash scripts/build_macos_dmg.sh"
  exit 1
fi

echo "[1/4] Building Resolve 21 React frontend (apps/web-ui)..."
(cd "$REPO_ROOT/apps/web-ui" && npm run build)

echo "[2/4] Ensuring Tauri CLI is available..."
if ! cargo tauri --version >/dev/null 2>&1; then
  echo "Installing tauri-cli v2..."
  cargo install tauri-cli --version "^2.0.0"
fi

echo "[3/4] Generating macOS .icns icon bundle..."
if [ ! -f "$REPO_ROOT/apps/desktop-tauri/icons/icon.icns" ]; then
  (cd "$REPO_ROOT/apps/desktop-tauri" && cargo tauri icon app-icon.png)
fi

echo "[4/4] Packaging NeuVinci AI.app and NeuVinci AI_0.1.0_aarch64.dmg..."
(cd "$REPO_ROOT/apps/desktop-tauri" && cargo tauri build --bundles app,dmg)

echo ""
echo "=== Build Complete ==="
echo "App bundle: $REPO_ROOT/apps/desktop-tauri/target/release/bundle/macos/NeuVinci AI.app"
echo "DMG image : $REPO_ROOT/apps/desktop-tauri/target/release/bundle/dmg/"
