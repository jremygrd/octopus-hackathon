# 0003. Host the game on one EC2 Docker host behind CloudFront, deployed on every merge

- Status: proposed (extended by [0004](0004-per-person-environment-branches.md))
- Date: 2026-12-17
- Deciders: @jremygrd

## Context

Hackathon: one public environment, no staging, cheap and fast to change. SpacetimeDB is stateful (data dir
+ signing keys on disk) and clients need HTTPS + websockets. AWS account: `unergie-prod` (500812117174), eu-west-3.

## Decision

- **One CloudFormation stack** (`infra/stack.yml`, applied with `scripts/infra.sh`): VPC with one public subnet,
  one `t3.small` Amazon Linux 2023 host running the same `docker-compose.yml` as local dev, 3 ECR repos,
  an Elastic IP, a CloudFront distribution and a GitHub OIDC deploy role.
- **CloudFront is the only way in:** HTTPS on `*.cloudfront.net` (no domain/certificate to manage), websockets
  forwarded to nginx on port 80. The host's security group only accepts CloudFront's origin-facing IP ranges.
  No SSH: use SSM Session Manager.
- **Continuous deployment:** every push to `main` runs `.github/workflows/deploy.yml` → `scripts/deploy.sh`:
  build amd64 images, push to ECR tagged with the commit, `docker compose pull/up` on the host through SSM,
  wait for the module publish to succeed.

## Alternatives considered

- ECS Fargate + EFS: no host to patch, but slower deploys and EFS for SpacetimeDB's commit log is a gamble.
- ALB + ACM certificate: needs a domain we control; CloudFront gives HTTPS for free and ~nothing to run.
- CloudFront VPC origin with a private host: no public IP, but needs NAT or VPC endpoints (cost, more parts).
- SpacetimeDB Maincloud: not on our AWS account.

## Consequences

- ~25 €/month (t3.small + EBS + EIP + light CloudFront). Delete with `aws cloudformation delete-stack --stack-name octopus-hackathon`.
- Single host = single point of failure; game data lives on its EBS volume (no backup). Acceptable for a demo.
- CloudFront → host traffic is plain HTTP over the internet (player tokens included). Acceptable for a demo,
  not for real users: move to a VPC origin or TLS on the origin before that.
- Infra changes are applied by a human (`scripts/infra.sh`); the deploy role can only push images and run the rollout.
