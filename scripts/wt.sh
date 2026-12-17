#!/usr/bin/env bash
# Manage one git worktree per task/agent.
#   scripts/wt.sh new <type>/<kebab-desc>   create branch from latest origin/main in ../<repo>.worktrees/<slug>
#   scripts/wt.sh rm  <type>/<kebab-desc>   remove the worktree (and the local branch if merged)
#   scripts/wt.sh ls                        list worktrees
set -euo pipefail

root="$(git rev-parse --show-toplevel)"
# Resolve the main checkout even when run from inside a worktree.
common="$(cd "$(git rev-parse --git-common-dir)/.." && pwd)"
repo="$(basename "$common")"
base_dir="$(dirname "$common")/${repo}.worktrees"
pattern='^(feat|fix|docs|chore|refactor|test|perf|ci|build|hotfix)/[a-z0-9][a-z0-9._-]*$'

cmd="${1:-}"; branch="${2:-}"
slug="${branch//\//-}"
path="$base_dir/$slug"

check_branch() {
  [[ "$branch" =~ $pattern ]] || {
    echo "Branch must match <type>/<kebab-desc> (feat fix docs chore refactor test perf ci build hotfix), got: '$branch'" >&2
    exit 1
  }
}

case "$cmd" in
  new)
    check_branch
    [[ -e "$path" ]] && { echo "Worktree already exists: $path" >&2; exit 1; }
    git -C "$root" fetch origin main --quiet
    mkdir -p "$base_dir"
    git -C "$root" worktree add -b "$branch" "$path" origin/main
    # Make hooks apply in the new worktree too (core.hooksPath is shared via the common config).
    echo "✔ Worktree ready: $path"
    echo "  cd \"$path\"   # start your agent/editor here"
    ;;
  rm)
    check_branch
    git -C "$root" worktree remove "$path"
    git -C "$root" branch -d "$branch" 2>/dev/null || echo "  (local branch '$branch' kept: not merged locally; delete with 'git branch -D' if the PR was squash-merged)"
    echo "✔ Removed $path"
    ;;
  ls)
    git -C "$root" worktree list
    ;;
  *)
    sed -n '2,6p' "$0"; exit 1
    ;;
esac
