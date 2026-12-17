@AGENTS.md

## Claude Code specifics

- Shared settings live in `.claude/settings.json` (committed). Personal overrides go in `.claude/settings.local.json` (gitignored).
- Hooks in `.claude/settings.json` block file edits while on `main` and block pushes to `main` / force-pushes. If a hook blocks you, create a worktree with `scripts/wt.sh new <type>/<desc>` and continue there — do not try to bypass it.
- Parallel work: use one worktree per agent/session. Subagents that edit code must also work on their own branch/worktree.
- Prefer plan mode for anything touching > 3 files or architecture; record outcomes in an ADR.
- Don't paste secrets into the chat or files; `.env*` reads are denied by permissions.
