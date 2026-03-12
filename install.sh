#!/usr/bin/env bash
# Bridge — one-line installer
# Usage: curl -fsSL https://raw.githubusercontent.com/yummylabs-coder/bridge/main/install.sh | bash

set -e

REPO="yummylabs-coder/bridge"
INSTALL_DIR="$HOME/.bridge"
BIN_DIR="$HOME/.local/bin"

echo ""
echo "  ██████╗ ██████╗ ██╗██████╗  ██████╗ ███████╗"
echo "  ██╔══██╗██╔══██╗██║██╔══██╗██╔════╝ ██╔════╝"
echo "  ██████╔╝██████╔╝██║██║  ██║██║  ███╗█████╗  "
echo "  ██╔══██╗██╔══██╗██║██║  ██║██║   ██║██╔══╝  "
echo "  ██████╔╝██║  ██║██║██████╔╝╚██████╔╝███████╗"
echo "  ╚═════╝ ╚═╝  ╚═╝╚═╝╚═════╝  ╚═════╝ ╚══════╝"
echo ""
echo "  Installing Bridge v2.0 by Yummy Labs"
echo ""

# Check Node.js
if ! command -v node &>/dev/null; then
  echo "  ✕ Node.js not found. Install Node.js ≥18 from https://nodejs.org"
  exit 1
fi

NODE_MAJOR=$(node -e "process.stdout.write(process.versions.node.split('.')[0])")
if [ "$NODE_MAJOR" -lt 18 ]; then
  echo "  ✕ Node.js ≥18 required (found v$(node -v))"
  exit 1
fi

echo "  ✓ Node.js $(node -v)"

# Clone or update
if [ -d "$INSTALL_DIR/.git" ]; then
  echo "  → Updating Bridge in $INSTALL_DIR..."
  cd "$INSTALL_DIR" && git pull --quiet
else
  echo "  → Installing Bridge to $INSTALL_DIR..."
  git clone --quiet "https://github.com/$REPO.git" "$INSTALL_DIR"
fi

# Install dependencies
echo "  → Installing dependencies..."
cd "$INSTALL_DIR" && npm install --silent

# Create symlink
mkdir -p "$BIN_DIR"
chmod +x "$INSTALL_DIR/cli/bridge.js"
ln -sf "$INSTALL_DIR/cli/bridge.js" "$BIN_DIR/bridge"

# Check PATH
if [[ ":$PATH:" != *":$BIN_DIR:"* ]]; then
  echo ""
  echo "  → Add this to your shell profile (~/.zshrc or ~/.bashrc):"
  echo "     export PATH=\"\$HOME/.local/bin:\$PATH\""
  echo ""
fi

echo ""
echo "  ✓ Bridge installed successfully!"
echo ""
echo "  Next steps:"
echo "    bridge init    — interactive setup"
echo "    bridge start   — start the server"
echo "    bridge help    — see all commands"
echo ""
