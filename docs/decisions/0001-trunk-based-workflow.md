# 0001. Use trunk-based development with protected main and per-task worktrees

- Status: accepted
- Date: 2026-12-17
- Deciders: @jremygrd

## Context

Many contributors, human and AI agents, will push to this repo in a very short time. The main risks are
a broken `main`, merge conflicts from long-lived branches, leaked secrets, and agents polluting each
other's context (shared checkouts, stray status files, undocumented decisions).

## Decision

- **Trunk-based development:** single long-lived branch `main`, protected; all changes via short-lived
  `<type>/<desc>` branches and PRs (squash-merge, linear history, required `ci` check, 1 approval).
- **One task = one branch = one git worktree = one PR.** Agents never share a working directory.
- **Agent context lives in the repo:** `AGENTS.md` (canonical, short) + `CLAUDE.md` (imports it) + `docs/`
  (architecture, ADRs). No shared mutable status files.
- **Guardrails are automated, not just documented:** git hooks, Claude Code hooks/permissions, CI
  (PR-title, branch-name, gitleaks), CODEOWNERS.
- Humans merge; agents open PRs.

## Alternatives considered

- **GitFlow / long-lived `develop` + release branches:** too much ceremony and merge debt for an event
  measured in hours or days.
- **Direct commits to `main`:** fastest, but one bad push (or agent) blocks everyone.
- **Merge queue:** useful at high PR volume; deferred. `strict` up-to-date check is off to avoid rebase
  churn. Revisit if `main` breaks from semantic conflicts.

## Consequences

- Contributors must rebase and keep PRs small; reviewers must be responsive.
- Repo admin has to run `scripts/setup-github.sh` once to enable the ruleset.
- Unfinished features need a flag/config switch to merge early.
