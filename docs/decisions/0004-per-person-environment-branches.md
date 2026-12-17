# 0004. Per-person environments deployed from long-lived `surge-<name>` branches

- Status: proposed
- Date: 2026-12-17
- Deciders: @jremygrd

## Context

Louis and Jérémy want their own public instance of the game to try changes before they reach
`main` (surge.unergie.com), each with its own URL and data. ADR 0001 says `main` is the only long-lived branch.

## Decision

- `infra/environments.tsv` lists the public environments: branch, compose project, host ports, domain.
  Today: `main` → surge.unergie.com, `surge-louis` → surge-louis.unergie.com, `surge-jeremy` → surge-jeremy.unergie.com.
- **Exception to ADR 0001:** `surge-<name>` branches are long-lived *environment* branches. A push to one deploys
  its environment (same `deploy` workflow, same checks in `ci`). They are not merged as-is: work still reaches `main`
  through normal `<type>/<desc>` PRs. Reset them from `main` when they drift (`git push origin main:surge-louis --force-with-lease`, by their owner).
- All environments share the one EC2 host (now `t3.medium`): one docker compose project per environment,
  each with its own SpacetimeDB data, on its own port. Each extra environment has its own CloudFront
  distribution, certificate and DNS record (`infra/env.yml`).

## Alternatives considered

- One full stack per environment: isolated, but ×3 cost and slower to create.
- Preview per pull request: better hygiene, more moving parts than a hackathon needs.

## Consequences

- ~40 €/month in total. One host = one failure domain for all environments; a runaway environment can starve the others.
- Adding an environment = one line in `environments.tsv` + the branch in `deploy.yml`/`ci.yml` + `scripts/infra.sh`.
- The deploy role trusts each listed branch: anyone who can push `surge-*` can deploy that environment.
