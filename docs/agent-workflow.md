# Agent workflow

How to run several agents on this repo without them stepping on each other.

## Lifecycle of a task

1. **Scope** — one GitHub issue (or a clear one-paragraph brief). Name the files/areas in scope and the acceptance criteria.
2. **Isolate** — `scripts/wt.sh new <type>/<desc>` → new worktree + branch from latest `origin/main`. Start the agent *inside that worktree*.
3. **Work** — small commits. Agent reads `AGENTS.md`, `docs/architecture.md` and relevant ADRs first.
4. **Verify** — run the commands from `AGENTS.md#commands` (test + lint). Rebase on `origin/main`.
5. **Hand off** — push, open a PR with the template. The PR description is the handoff note: what changed, why, how verified, what's left, open questions.
6. **Review & merge** — a human reviews and squash-merges. Then `scripts/wt.sh rm <type>/<desc>`.

## Parallelism rules

- Split work by **area/file ownership**, not by "layer of the same file". Two agents editing the same file = conflict; sequence them or merge one first.
- Agree on interfaces (types, API contracts, schema) in an ADR or a tiny PR **before** parallel implementation.
- Hot-spot files (lockfiles, registries, shared config): one task owns them at a time. Say so in the issue.
- Long-running agent? Re-fetch and rebase on `origin/main` at least every hour.

## Context hygiene

- Give an agent *only* what it needs: the issue, `AGENTS.md`, the relevant docs. Don't paste whole chat histories or unrelated logs.
- Durable knowledge → `docs/` (same PR). Ephemeral knowledge → PR description. Nothing important lives only in a chat.
- Don't commit scratch notes, plans, or "progress" files. Use gitignored `.scratch/` locally.
- When an agent session gets long or confused, stop it, write the state into the PR description, and start a fresh session on the same branch.

## Safety checklist for reviewers of agent PRs

- [ ] Diff matches the stated scope; no unrelated files.
- [ ] No secrets, tokens, `.env`, or credentials; no new network calls you didn't expect.
- [ ] New dependencies are justified (and an ADR exists if significant).
- [ ] Tests/lint run and pass; claims in the PR are verifiable.
- [ ] No weakened guardrails (CI config, hooks, permissions, CODEOWNERS) unless that is the task.
