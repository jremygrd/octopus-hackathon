#!/usr/bin/env bash
# One-time local setup: enable repo git hooks and install JS dependencies (Node 22+).
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

git config core.hooksPath .githooks
chmod +x .githooks/* scripts/*.sh .claude/hooks/*.sh 2>/dev/null || true
echo "✔ git hooks enabled (.githooks)"

if command -v npm >/dev/null; then
  npm ci --prefix server --no-audit --no-fund
  npm ci --prefix client --no-audit --no-fund
  echo "✔ dependencies installed (server/, client/)"
else
  echo "⚠ npm not found: install Node 22+, or use Docker only (docker compose up --build)"
fi
