# Deploy

Public environments on AWS (`unergie-prod`, eu-west-3), all on one EC2 host. Why: [ADR 0003](decisions/0003-single-ec2-docker-host-behind-cloudfront.md), [ADR 0004](decisions/0004-per-person-environment-branches.md).

| Branch | URL | Host dir / compose project |
| --- | --- | --- |
| `main` | https://surge.unergie.com | `/opt/octopus` |
| `surge-louis` | https://surge-louis.unergie.com | `/opt/surge-louis` |
| `surge-jeremy` | https://surge-jeremy.unergie.com | `/opt/surge-jeremy` |

Source of truth: `infra/environments.tsv`.

```
player ─HTTPS/WSS─▶ CloudFront ─HTTP :80─▶ EC2 (docker compose: web/nginx → spacetimedb)
GitHub Actions (main) ─OIDC─▶ ECR push + SSM "docker compose pull && up"
```

## Normal flow

Merge a PR to `main` → the `deploy` workflow ships it to surge.unergie.com (≈5 min).
Push to `surge-louis` / `surge-jeremy` → same thing for that environment. The URL is printed in the workflow summary.

Add an environment: a line in `infra/environments.tsv`, the branch in `.github/workflows/deploy.yml` and `ci.yml`,
then `scripts/infra.sh`, then push the branch.

Publishing uses `--delete-data=never`. Client changes can require a refresh. An incompatible storage migration stops publication and preserves the existing database.

## First setup / infra changes (human, AWS admin credentials)

```sh
aws login                                   # MFA session: the account's Force_MFA policy blocks ECR pushes otherwise
scripts/infra.sh                            # creates/updates all stacks, prints the URLs
BRANCH=main scripts/deploy.sh               # manual rollout of one environment (normally CI does it)
```

If the stack is recreated in another account, update `AWS_ROLE_ARN` in `.github/workflows/deploy.yml`.

## Operate

| Need | Command |
| --- | --- |
| Shell on the host | `aws ssm start-session --target <InstanceId>` (needs the Session Manager plugin) |
| Logs | on the host: `cd /opt/<project> && docker compose -p <project> logs -f` |
| Redeploy current main | GitHub → Actions → deploy → Run workflow |
| Roll back | re-run the deploy workflow of an older commit, or on the host set `TAG=` in `/opt/<project>/.env` and `docker compose -p <project> up -d` |
| Wipe one environment's game | on the host: `docker compose -p <project> down -v && docker compose -p <project> up -d` (also drops its server keys) |
| Delete everything | delete the `octopus-hackathon-env-*` stacks, then `octopus-hackathon`, then the `octopus-hackathon-cert*` stacks (us-east-1) |

## Deployment disk space

Before pulling images on `main` or `surge-jeremy`, the workflow checks the twelve latest successful deployments of that branch. It keeps the two newest distinct releases and removes older local Docker image tags without force, skipping images referenced by containers. The registry, containers and volumes are untouched by this step. If GitHub history is unavailable the deploy proceeds without this cleanup.

## Gotchas

- The `deploy` job must not use a GitHub `environment:`: it changes the OIDC subject the AWS role trusts.
- This repo uses GitHub's immutable OIDC subject (`repo:owner@id/name@id:…`). The role trusts both formats;
  if the repo is moved or renamed, update `REPO` / `REPO_IMMUTABLE` in `scripts/infra.sh`.
- Images are built for `linux/amd64` (the host is x86). On an Apple Silicon laptop the build is emulated and slower.
- Only `/v1/identity/websocket-token` and `/v1/database/*/subscribe` are public; to use the SpacetimeDB CLI
  against the live DB, open an SSM session and use `http://localhost:3000` on the host.
