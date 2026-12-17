# Deploy

One public environment on AWS (`unergie-prod`, eu-west-3). Why it looks like this: [ADR 0003](decisions/0003-single-ec2-docker-host-behind-cloudfront.md).

```
player ─HTTPS/WSS─▶ CloudFront ─HTTP :80─▶ EC2 (docker compose: web/nginx → spacetimedb)
GitHub Actions (main) ─OIDC─▶ ECR push + SSM "docker compose pull && up"
```

## Normal flow

Merge a PR to `main` → the `deploy` workflow ships it (≈5 min). The URL is the `Url` output of the stack
and is printed at the end of the workflow summary.

A breaking schema change in `server/` **wipes the game data** on publish (`--delete-data=on-conflict`).

## First setup / infra changes (human, AWS admin credentials)

```sh
aws sso login --profile <prod-profile>      # or any credentials for account 500812117174
AWS_PROFILE=<prod-profile> scripts/infra.sh # creates/updates the CloudFormation stack, prints outputs
AWS_PROFILE=<prod-profile> scripts/deploy.sh # first rollout (afterwards CI does it)
```

If the stack is recreated in another account, update `AWS_ROLE_ARN` in `.github/workflows/deploy.yml`.

## Operate

| Need | Command |
| --- | --- |
| Shell on the host | `aws ssm start-session --target <InstanceId>` (needs the Session Manager plugin) |
| Logs | on the host: `cd /opt/octopus && docker compose logs -f` |
| Redeploy current main | GitHub → Actions → deploy → Run workflow |
| Roll back | re-run the deploy workflow of an older commit, or on the host set `TAG=` in `/opt/octopus/.env` and `docker compose up -d` |
| Wipe the game | on the host: `docker compose down -v && docker compose up -d` (also drops server keys: every player gets a new identity) |
| Delete everything | `aws cloudformation delete-stack --stack-name octopus-hackathon` |

## Gotchas

- The `deploy` job must not use a GitHub `environment:`: it changes the OIDC subject the AWS role trusts.
- This repo uses GitHub's immutable OIDC subject (`repo:owner@id/name@id:…`). The role trusts both formats;
  if the repo is moved or renamed, update `GitHubRepo` / `GitHubRepoImmutable` in `infra/stack.yml`.
- Images are built for `linux/amd64` (the host is x86). On an Apple Silicon laptop the build is emulated and slower.
- Only `/v1/identity/websocket-token` and `/v1/database/*/subscribe` are public; to use the SpacetimeDB CLI
  against the live DB, open an SSM session and use `http://localhost:3000` on the host.
