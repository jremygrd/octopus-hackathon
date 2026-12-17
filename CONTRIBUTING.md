# Contributing

Many people (and agents) will push in a short time. The rules below keep `main` always working and
keep everyone's context clean. Rationale: [ADR 0001](docs/decisions/0001-trunk-based-workflow.md).

## Quick start

```sh
git clone https://github.com/jremygrd/octopus-hackathon && cd octopus-hackathon
scripts/setup.sh                        # installs git hooks (guards against commits to main / secrets)
scripts/wt.sh new feat/my-feature       # new worktree + branch from latest origin/main
cd ../octopus-hackathon.worktrees/feat-my-feature
# ...work, commit often...
git fetch origin && git rebase origin/main
git push -u origin HEAD
gh pr create --fill                     # then fill in the PR template
```

Clean up after merge: `scripts/wt.sh rm feat/my-feature`.

## Branching model: trunk-based

- `main` is the only long-lived branch. It is protected: PR required, CI (`ci`) green, 1 approval, squash-merge only, linear history, no force-push.
- Work on **short-lived branches** (hours, at most ~1 day) cut from `origin/main`: `<type>/<kebab-desc>`
  (`feat`, `fix`, `docs`, `chore`, `refactor`, `test`, `perf`, `ci`, `build`, `hotfix`).
- Unfinished work that must merge early goes behind a flag/config switch so `main` stays demo-ready.
- Demo freeze: tag the release (`git tag demo-1`) instead of creating a long-lived release branch.
- Branches are auto-deleted on merge. Don't reuse a branch after it merged.

## Commits and PRs

- PR **title** = Conventional Commit (`feat: …`, `fix(api): …`). It becomes the squash commit on `main`, so intermediate commit messages are free-form.
- Keep PRs small and single-purpose; link the issue (`Closes #12`).
- Use the PR template: what/why, how tested, risk, agent-authored or not.
- Review SLA during the event: aim for < 30 min. Reviewers check intent + risk, CI checks the rest.
- Resolve all review threads before merging. The author does not merge their own PR if a second person is available.

## Working with agents

- Each agent/session gets its own worktree and branch (`scripts/wt.sh new …`). Never run two agents in one checkout.
- Agents follow [AGENTS.md](AGENTS.md). They open PRs; humans merge.
- Mark agent-authored PRs in the template and review them like any other change — especially dependency, config and auth changes.
- Shared knowledge goes in `docs/` (see [docs/agent-workflow.md](docs/agent-workflow.md)), never in chat only.

## Secrets

Never commit secrets. Use `.env` locally (gitignored) and document variable **names** in `.env.example`.
If a secret leaks: rotate it immediately, then tell the owner — deleting the commit is not enough.
CI runs gitleaks on every PR.

## Admin setup (one-time, repo owner)

Branch rulesets and merge settings need admin rights: run `scripts/setup-github.sh` once (see the script header).
