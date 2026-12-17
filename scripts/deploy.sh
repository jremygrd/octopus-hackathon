#!/usr/bin/env bash
# Builds the three images (linux/amd64), pushes them to ECR and rolls them out on the EC2 host via SSM,
# into the environment of the branch (infra/environments.tsv). Used by .github/workflows/deploy.yml on every
# push to a deploy branch; also works from a laptop with an MFA session (aws login).
#   BRANCH=surge-louis scripts/deploy.sh   # BRANCH defaults to the CI/current branch, TAG to the current commit
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
# CI checks out LFS pointers. Fetch only the playable track, leaving source media out.
if [[ -f client/public/audio/neon-runaway.mp3 ]] && [[ $(wc -c < client/public/audio/neon-runaway.mp3) -lt 1024 ]]; then
  git lfs pull --include="client/public/audio/neon-runaway.mp3"
  test "$(wc -c < client/public/audio/neon-runaway.mp3)" -gt 1024
fi
STACK="${STACK:-octopus-hackathon}"
export AWS_REGION="${AWS_REGION:-eu-west-3}"
export TAG="${TAG:-$(git rev-parse --short=12 HEAD)}"
BRANCH="${BRANCH:-${GITHUB_REF_NAME:-$(git rev-parse --abbrev-ref HEAD)}}"

read -r project web_port stdb_port domain < <(grep -v '^#' infra/environments.tsv |
  awk -F'\t' -v b="$BRANCH" '$1 == b { print $2, $3, $4, $5 }') || true
if [[ -z "${project:-}" ]]; then
  echo "✘ No environment for branch '$BRANCH' in infra/environments.tsv" >&2
  exit 1
fi
url="https://$domain"

output() {
  aws cloudformation describe-stacks --stack-name "$STACK" \
    --query "Stacks[0].Outputs[?OutputKey=='$1'].OutputValue" --output text
}
export REGISTRY; REGISTRY="$(output Registry)"
instance="$(output InstanceId)"
registry_host="${REGISTRY%%/*}"

echo "→ Build & push $REGISTRY/{spacetimedb,publisher,web}:$TAG"
aws ecr get-login-password | docker login --username AWS --password-stdin "$registry_host" >/dev/null
docker buildx bake -f docker-compose.yml --set '*.platform=linux/amd64' --push

echo "→ Roll out $BRANCH → $project on $instance (:$web_port)"
compose_b64="$(base64 < docker-compose.yml | tr -d '\n')"
# On the shared host, reclaim only superseded branch-specific local image
# cache before pulling. Keep two successful releases for immediate rollback.
old_tags=""
if [[ ( "$BRANCH" == main || "$BRANCH" == surge-jeremy ) && -n "${GITHUB_REPOSITORY:-}" ]]; then
  old_tags="$(curl -fsS --max-time 10 \
    "https://api.github.com/repos/$GITHUB_REPOSITORY/actions/workflows/deploy.yml/runs?branch=$BRANCH&status=success&per_page=12" |
    python3 -I -c '
import json, re, sys
branch, current = sys.argv[1:]
tags = [run["head_sha"][:12] for run in json.load(sys.stdin)["workflow_runs"]
        if run["head_branch"] == branch and run["conclusion"] == "success"
        and re.fullmatch("[0-9a-f]{40}", run["head_sha"])]
print(" ".join(t for t in list(dict.fromkeys(tags))[2:] if t != current))
' "$BRANCH" "$TAG")" || old_tags=""
fi
params="$(python3 -I -c '
import json, sys
compose, registry, host, tag, region, project, web_port, stdb_port, old_tags = sys.argv[1:]
dc = f"docker compose -p {project}"
print(json.dumps({"commands": [
  "set -eu",
  *[f"if [ -z \"$(docker ps -aq --filter ancestor={registry}/{service}:{old} || echo unknown)\" ]; then docker image rm {registry}/{service}:{old} >/dev/null 2>&1 || true; fi"
    for old in old_tags.split() for service in ("web", "publisher", "spacetimedb")],
  f"mkdir -p /opt/{project} && cd /opt/{project}",
  f"echo {compose} | base64 -d > docker-compose.yml",
  f"printf \"REGISTRY={registry}\\nTAG={tag}\\nWEB_PORT={web_port}\\nSTDB_PORT={stdb_port}\\n\" > .env",
  f"aws ecr get-login-password --region {region} | docker login --username AWS --password-stdin {host}",
  f"{dc} pull -q",
  f"{dc} up -d --no-build --remove-orphans",
  f"{dc} wait publisher",
  f"{dc} logs --no-color --tail 5 publisher",
  "docker image prune -af --filter until=72h >/dev/null 2>&1 || true",  # may clash with another environment deploy
]}))' "$compose_b64" "$REGISTRY" "$registry_host" "$TAG" "$AWS_REGION" "$project" "$web_port" "$stdb_port" "$old_tags")"

cmd_id="$(aws ssm send-command --instance-ids "$instance" --document-name AWS-RunShellScript \
  --comment "deploy $BRANCH $TAG" --parameters "$params" --timeout-seconds 900 \
  --query Command.CommandId --output text)"

for _ in $(seq 1 120); do
  sleep 5
  status="$(aws ssm get-command-invocation --command-id "$cmd_id" --instance-id "$instance" \
    --query Status --output text 2>/dev/null || echo Pending)"
  case "$status" in Pending | InProgress | Delayed) continue ;; *) break ;; esac
done

aws ssm get-command-invocation --command-id "$cmd_id" --instance-id "$instance" \
  --query '[StandardOutputContent,StandardErrorContent]' --output text | tail -40
if [[ "$status" != "Success" ]]; then
  echo "✘ Rollout $status" >&2
  exit 1
fi
echo "✔ $TAG live on $url"
