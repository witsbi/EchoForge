#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
# GOLDEN PATH — One-command setup
#
# Usage:
#   cd golden-path
#   bash setup.sh
# ─────────────────────────────────────────────────────────────────────────────

set -e

echo ""
echo "  EchoForge Golden Path — Setup"
echo "  ─────────────────────────────"
echo ""

# ── Check Node.js ───────────────────────────────────────────────────────────

if ! command -v node &> /dev/null; then
    echo "  ERROR: Node.js is required but not installed."
    echo "  Install it from https://nodejs.org (v18+ recommended)"
    exit 1
fi

NODE_VERSION=$(node -v | sed 's/v//' | cut -d. -f1)
if [ "$NODE_VERSION" -lt 18 ]; then
    echo "  WARNING: Node.js v18+ recommended (you have v$NODE_VERSION)"
fi

echo "  Node.js $(node -v) detected"

# ── Verify repo structure ──────────────────────────────────────────────────

if [ ! -f "../index.js" ]; then
    echo "  ERROR: Run this from inside the golden-path/ directory of the EchoForge repo."
    echo "  Expected: cd EchoForge/golden-path && bash setup.sh"
    exit 1
fi

if [ ! -d "../deps/EchoAuth" ] || [ ! -d "../deps/EchoWorker" ]; then
    echo "  ERROR: Missing vendored SDKs in ../deps/"
    echo "  Expected: deps/EchoAuth and deps/EchoWorker"
    exit 1
fi

echo "  Repo structure verified"

# ── Install dependencies ───────────────────────────────────────────────────

echo "  Installing dependencies..."
npm install --silent 2>/dev/null || npm install
echo "  Dependencies installed"

# ── Create .env if missing ──────────────────────────────────────────────────

if [ ! -f .env ]; then
    cp .env.example .env
    echo "  Created .env from .env.example"
    echo "  (Edit .env to add OAuth credentials for the server)"
else
    echo "  .env already exists — skipping"
fi

# ── Run tests ───────────────────────────────────────────────────────────────

echo ""
echo "  Running integration tests..."
echo ""
npm test

echo ""
echo "  Setup complete! Next steps:"
echo ""
echo "    node cli.js          # CLI demo — all 3 SDKs, all workers"
echo "    npm start            # Live server on http://localhost:4000"
echo "    node ../templates/worker-basic.js   # Try a starter template"
echo ""
