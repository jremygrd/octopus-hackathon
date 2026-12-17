# AGENTS.md

Canonical instructions for every AI coding agent (and human) working in this repo.
Claude Code reads this through `CLAUDE.md`. Keep this file short; put detail in `docs/`.

## Project

An **isometric, Age-of-Empires-style real-time strategy game** built for the Octopus hackathon.
Stack: TypeScript + Vite + Three.js (browser), Vitest — see [ADR 0002](docs/decisions/0002-stack-and-art-style.md).
<!-- TODO(owner): demo date. -->

Game-specific rules:
- **Keep simulation and rendering separate.** Game logic (units, resources, pathfinding, combat, tick/update) must not depend on the renderer, so it stays testable and agents can work on it in parallel with art/UI.
- **Data-driven content.** Units, buildings, techs and balance values live in data files (JSON/YAML/etc.), not hard-coded, so many people can tune content without touching engine code.
- **Binary assets** (sprites, tilesets, audio, scenes/prefabs/maps) don't merge. One owner per asset/scene at a time; say so in the issue. Don't commit huge or generated binaries without asking (see `docs/architecture.md#assets`).
- **Only use assets we have the rights to** (own, generated, or properly licensed). Record the source/license in `docs/assets.md`. Do not copy Age of Empires or other commercial game assets.

## Read first

1. `docs/architecture.md` — current shape of the system (source of truth).
2. `docs/decisions/` — ADRs: why things are the way they are. Do not re-litigate an accepted ADR; write a new one that supersedes it.
3. `CONTRIBUTING.md` — branching, commits, PR rules.

## Non-negotiable rules

- **Never commit or push to `main`.** Every change goes through a branch and a PR. Humans merge; agents do not run `gh pr merge`.
- **One task = one branch = one worktree = one PR.** Create it with `scripts/wt.sh new <type>/<short-desc>`. Never switch branches inside a shared checkout.
- **Branch names:** `<type>/<kebab-desc>` where type is `feat|fix|docs|chore|refactor|test|perf|ci|build|hotfix`.
- **PR titles use Conventional Commits** (`feat: add login`) — they become the squash-commit message on `main`.
- **Never commit secrets.** No `.env`, keys, tokens, or credentials in code, docs, logs or tests. Use `.env.example` for variable names only.
- **Stay in scope.** Touch only files the task needs. No drive-by reformatting, renames or dependency bumps — open a separate PR.
- **Small PRs.** Aim for < 400 changed lines and one concern. Split otherwise.
- **Rebase, don't merge:** before opening a PR run `git fetch origin && git rebase origin/main`.
- **Never force-push** a shared branch. `--force-with-lease` is allowed only on your own task branch.
- **If unsure or blocked, stop and ask** (comment on the issue/PR) instead of guessing or working around a guardrail.

## Keeping context clean

- Docs are the shared memory. If you learn something a future agent needs (a gotcha, a command, a decision), put it in `docs/` or the relevant ADR **in the same PR**.
- Don't create status/TODO/scratch files in the repo. Progress belongs in the PR description and issue; scratch work stays outside the repo (or in gitignored `.scratch/`).
- Avoid editing hot-spot files other tasks also touch (lockfiles, route/registry files, shared config) unless your task requires it; if you must, keep the edit minimal and rebase right before the PR.
- Architectural choice (new dependency, new service, data model, API shape)? Add an ADR in `docs/decisions/` using `0000-template.md`.
- Keep `AGENTS.md` under ~100 lines. Add a rule only if removing it would make an agent do the wrong thing.

## Commands

| Task | Command |
| --- | --- |
| Setup (hooks) | `scripts/setup.sh` |
| Install deps | `npm install` (run in each new worktree) |
| Run (dev server, http://localhost:5173) | `npm run dev` |
| Test | `npm test` |
| Typecheck | `npm run typecheck` |
| Production build | `npm run build` |

Run test + typecheck before opening a PR. CI must be green (`ci` check) before review.

## Definition of done

- Branch rebased on latest `origin/main`, CI green.
- PR uses the template: what/why, how it was tested, risks, whether it was agent-authored.
- Docs/ADR updated if behavior, setup or architecture changed.
- No secrets, no debug leftovers, no unrelated changes.
