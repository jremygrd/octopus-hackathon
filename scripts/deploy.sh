#!/usr/bin/env bash
# Builds the three images (linux/amd64), pushes them to ECR and rolls them out on the EC2 host via SSM.
# Used by .github/workflows/deploy.yml on every push to main; also works from a laptop with AWS credentials.
#   scripts/deploy.sh            # TAG defaults to the current commit
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
STACK="${STACK:-octopus-hackathon}"
export AWS_REGION="${AWS_REGION:-eu-west-3}"
export TAG="${TAG:-$(git rev-parse --short=12 HEAD)}"

output() {
  aws cloudformation describe-stacks --stack-name "$STACK" \
    --query "Stacks[0].Outputs[?OutputKey=='$1'].OutputValue" --output text
}
export REGISTRY; REGISTRY="$(output Registry)"
instance="$(output InstanceId)"
url="$(output Url)"
registry_host="${REGISTRY%%/*}"

echo "→ Build & push $REGISTRY/{spacetimedb,publisher,web}:$TAG"
aws ecr get-login-password | docker login --username AWS --password-stdin "$registry_host" >/dev/null
docker buildx bake -f docker-compose.yml --set '*.platform=linux/amd64' --push

echo "→ Roll out on $instance"
compose_b64="$(base64 < docker-compose.yml | tr -d '\n')"
params="$(python3 -I -c '
import json, sys
compose, registry, host, tag, region = sys.argv[1:]
print(json.dumps({"commands": [
  "set -eu",
  "mkdir -p /opt/octopus && cd /opt/octopus",
  f"echo {compose} | base64 -d > docker-compose.yml",
  f"printf \"REGISTRY={registry}\\nTAG={tag}\\nWEB_PORT=80\\n\" > .env",
  f"aws ecr get-login-password --region {region} | docker login --username AWS --password-stdin {host}",
  "docker compose pull -q",
  "docker compose up -d --no-build --remove-orphans",
  "docker compose wait publisher",
  "docker compose logs --no-color --tail 5 publisher",
  "docker image prune -af --filter until=72h >/dev/null",
]}))' "$compose_b64" "$REGISTRY" "$registry_host" "$TAG" "$AWS_REGION")"

cmd_id="$(aws ssm send-command --instance-ids "$instance" --document-name AWS-RunShellScript \
  --comment "deploy $TAG" --parameters "$params" --timeout-seconds 900 \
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
