#!/usr/bin/env bash
# Claude Code PreToolUse guard (exit 2 = block, stderr is shown to the agent).
#  - Edit/Write/NotebookEdit while the checkout is on main/master
#  - Bash: git push to main/master, force pushes, and committing on main
set -uo pipefail

input="$(cat)"
read -r tool cmd < <(python3 -I -c '
import json,sys
d=json.load(sys.stdin); ti=d.get("tool_input",{})
print(d.get("tool_name",""), (ti.get("command","") or "").replace("\n"," ; "))
' <<<"$input" 2>/dev/null) || exit 0

dir="${CLAUDE_PROJECT_DIR:-$PWD}"
branch="$(git -C "$dir" symbolic-ref --short -q HEAD 2>/dev/null || true)"
on_main=false; [[ "$branch" == "main" || "$branch" == "master" ]] && on_main=true

block() { echo "🛑 $1" >&2; echo "   Use a task worktree: scripts/wt.sh new <type>/<desc>, then work there." >&2; exit 2; }

case "$tool" in
  Edit|Write|NotebookEdit)
    $on_main && block "You are on '$branch'. Editing files on main is not allowed."
    ;;
  Bash)
    if [[ "$cmd" =~ git[[:space:]]+push ]]; then
      [[ "$cmd" =~ (--force([[:space:]]|$)|[[:space:]]-f([[:space:]]|$)|--mirror|--delete) ]] && block "Force/mirror/delete pushes are not allowed (use --force-with-lease on your own branch)."
      [[ "$cmd" =~ (origin|upstream)[[:space:]]+(HEAD:)?(refs/heads/)?(main|master)([[:space:]]|$) ]] && block "Pushing to main is not allowed. Open a PR."
      $on_main && block "You are on '$branch'; pushing main is not allowed. Open a PR from a branch."
    fi
    if $on_main && [[ "$cmd" =~ git[[:space:]]+(commit|merge|rebase|cherry-pick|reset) ]]; then
      block "You are on '$branch'. Do not change history on main."
    fi
    ;;
esac
exit 0
