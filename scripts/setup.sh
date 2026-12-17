#!/usr/bin/env bash
# One-time local setup: enable repo git hooks.
# TODO(owner): add dependency installation once the stack is chosen.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

git config core.hooksPath .githooks
chmod +x .githooks/* scripts/*.sh .claude/hooks/*.sh 2>/dev/null || true
echo "✔ git hooks enabled (.githooks)"
