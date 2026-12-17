# AGENTS.md

Canonical instructions for every AI coding agent (and human) working in this repo.
Claude Code reads this through `CLAUDE.md`. Keep this file short; put detail in `docs/`.

## Project

**Surge**: an isometric, Age-of-Empires-style real-time strategy game built for the Octopus hackathon.
Browser game: Three.js client (`client/`) + SpacetimeDB TypeScript module (`server/`), all in Docker
([ADR 0002](docs/decisions/0002-threejs-client-spacetimedb-server.md)). Content/balance in `content/*.json`.
The module is the authoritative simulation; the client only renders and calls reducers.

Game-specific rules:
- **Keep simulation and rendering separate.** Game logic (units, resources, pathfinding, combat, tick/update) must not depend on the renderer, so it stays testable and agents can work on it in parallel with art/UI.
- **Data-driven content.** Units, buildings, techs and balance values live in data files (JSON/YAML/etc.), not hard-coded, so many people can tune content without touching engine code.
- **Binary assets** (sprites, tilesets, audio, scenes/prefabs/maps) don't merge. One owner per asset/scene at a time; say so in the issue. Get approval before committing large or generated binaries unless the user already requested their inclusion.
- **Only use assets we have the rights to** (own, generated, or properly licensed). Record the source/license in `docs/assets.md`. Do not copy Age of Empires or other commercial game assets.

## Large files and PR artifacts

When adding or replacing a large file, including videos and music, **store the original in Git LFS and publish a reviewable copy in the PR’s Artifacts tab**.

1. **Track the original.** From the repo root, check `git check-attr filter -- "$file"`.
   If the filter is not `lfs`, run `git lfs track --filename "$file"`. Stage the file and any `.gitattributes` changes together.
   Confirm the staged pointer with `git show ":$file" | git lfs pointer --check --stdin`.
2. **Upload before pushing the branch.** After committing and rebasing, run `git lfs fsck --pointers origin/main..HEAD` and `git lfs push origin HEAD`.
   The [custom pre-push hook](.githooks/pre-push) does not upload LFS objects.
3. **Prepare the preview.** Attach the video directly when possible. For music, make an MP4 with a still image and the audio.
   If needed, compress only the preview. Keep generated previews outside Git.
4. **Publish on the PR.** Use the [GitHub CLI extension](https://github.com/github/gh-pr-artifact) and a distinct, stable name per file.
   Run `gh pr-artifact publish "$pr" --name "$name" --body "$description" --attach "$preview"` after opening the PR and after each media update.
   Verify the attachment and commit with `gh pr-artifact view "$pr" "$number"`. Link the artifact in the PR description.
   If publication fails, report it and keep the original in LFS.

## Read first

1. `docs/architecture.md` — current shape of the system (source of truth).
2. `docs/decisions/` — ADRs: why things are the way they are. Do not re-litigate an accepted ADR; write a new one that supersedes it.
3. `CONTRIBUTING.md` — branching, commits, PR rules.

## Non-negotiable rules

- **Never commit or push to `main`.** Every change goes through a branch and a PR. Humans merge; agents do not run `gh pr merge`.
- **One task = one branch = one worktree = one PR.** Create it with `scripts/wt.sh new <type>/<short-desc>`. Never switch branches inside a shared checkout.
- **Branch names:** `<type>/<kebab-desc>` where type is `feat|fix|docs|chore|refactor|test|perf|ci|build|hotfix`.
  Exception: `surge-<name>` environment branches ([ADR 0004](docs/decisions/0004-per-person-environment-branches.md)); pushing them deploys.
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

Needs Docker and Node 22+.

| Task | Command |
| --- | --- |
| Setup (hooks + deps) | `scripts/setup.sh` |
| Run (all in Docker) | `docker compose up --build` → http://localhost:8080 |
| Run (client hot reload) | `docker compose up -d --build spacetimedb publisher && npm --prefix client run dev` → http://localhost:5173 |
| Test | `npm --prefix server test` |
| Lint / typecheck | `npm --prefix server run typecheck && npm --prefix client run typecheck` |
| Regenerate client bindings (after any table/reducer change) | `scripts/gen-bindings.sh`, then commit `client/src/module_bindings/` |
| Deploy | automatic on push to `main` / `surge-louis` / `surge-jeremy` (`infra/environments.tsv`); manual/infra: `docs/deploy.md` |

Run test + lint before opening a PR. CI must be green (`ci` check) before review.

## Definition of done

- Branch rebased on latest `origin/main`, CI green.
- PR uses the template: what/why, how it was tested, risks, whether it was agent-authored.
- Docs/ADR updated if behavior, setup or architecture changed.
- No secrets, no debug leftovers, no unrelated changes.
