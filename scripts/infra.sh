#!/usr/bin/env bash
# Creates or updates the AWS infrastructure. Run by a human with AWS admin credentials *and an MFA session*
# (aws login), once at the start and whenever infra/* changes. App deploys go through scripts/deploy.sh.
#   AWS_PROFILE=… scripts/infra.sh
# Stacks: octopus-hackathon (host, ECR, deploy role, main environment) in eu-west-3,
#         octopus-hackathon-env-<name> per extra environment (CloudFront + DNS) in eu-west-3,
#         octopus-hackathon-cert[-<name>] (TLS certificates, must be in us-east-1).
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
STACK="${STACK:-octopus-hackathon}"
export AWS_REGION="${AWS_REGION:-eu-west-3}"
ZONE="${ZONE:-unergie.com}"
# Passed explicitly: `cloudformation deploy` keeps the previous value of any parameter left out, not the template default.
INSTANCE_TYPE="${INSTANCE_TYPE:-t3.medium}"

envs() { grep -v '^#' infra/environments.tsv | grep -v '^\s*$'; }

zone_id="$(aws route53 list-hosted-zones-by-name --dns-name "$ZONE." \
  --query "HostedZones[?Name=='$ZONE.' && Config.PrivateZone==\`false\`].Id | [0]" --output text)"
zone_id="${zone_id#/hostedzone/}"

# TLS certificate for a domain, in us-east-1 (CloudFront requirement). Waits for DNS validation.
cert() { # <stack-name> <domain>
  aws cloudformation deploy --region us-east-1 --stack-name "$1" --template-file infra/cert.yml \
    --no-fail-on-empty-changeset --tags project=octopus-hackathon \
    --parameter-overrides "DomainName=$2" "HostedZoneId=$zone_id" >&2
  aws cloudformation describe-stacks --region us-east-1 --stack-name "$1" \
    --query "Stacks[0].Outputs[?OutputKey=='CertificateArn'].OutputValue" --output text
}

# ---------- main stack (first line of environments.tsv) ----------
read -r _ _ _ _ main_domain < <(envs | head -1)
# GitHub OIDC subjects allowed to deploy: one per branch, in both formats. This repo uses GitHub's immutable
# subject (gh api repos/$REPO/actions/oidc/customization/sub); update REPO_IMMUTABLE if the repo moves.
REPO="${REPO:-jremygrd/octopus-hackathon}"
REPO_IMMUTABLE="${REPO_IMMUTABLE:-jremygrd@73878811/octopus-hackathon@1500443336}"
subjects="$(envs | cut -f1 | while read -r b; do
  printf 'repo:%s:ref:refs/heads/%s\nrepo:%s:ref:refs/heads/%s\n' "$REPO" "$b" "$REPO_IMMUTABLE" "$b"
done | paste -sd, -)"

prefix_list="$(aws ec2 describe-managed-prefix-lists \
  --filters Name=prefix-list-name,Values=com.amazonaws.global.cloudfront.origin-facing \
  --query 'PrefixLists[0].PrefixListId' --output text)"

# Reuse the account's GitHub OIDC provider if one exists outside this stack (only one is allowed per account).
# If this stack already manages it, keep passing an empty value, or CloudFormation would delete it.
managed="$(aws cloudformation describe-stack-resources --stack-name "$STACK" --logical-resource-id GitHubOidc \
  --query 'StackResources[0].PhysicalResourceId' --output text 2>/dev/null || true)"
oidc=""
if [[ -z "$managed" || "$managed" == "None" ]]; then
  oidc="$(aws iam list-open-id-connect-providers --output text --query 'OpenIDConnectProviderList[].Arn' |
    tr '\t' '\n' | grep 'token.actions.githubusercontent.com$' || true)"
fi

main_cert="$(cert "$STACK-cert" "$main_domain")"
aws cloudformation deploy \
  --stack-name "$STACK" \
  --template-file infra/stack.yml \
  --capabilities CAPABILITY_NAMED_IAM \
  --no-fail-on-empty-changeset \
  --tags project=octopus-hackathon \
  --parameter-overrides "CloudFrontPrefixListId=$prefix_list" "GitHubOidcProviderArn=$oidc" \
    "DomainName=$main_domain" "HostedZoneId=$zone_id" "CertificateArn=$main_cert" "DeploySubjects=$subjects" \
    "InstanceType=$INSTANCE_TYPE"

origin="$(aws cloudformation describe-stacks --stack-name "$STACK" \
  --query "Stacks[0].Outputs[?OutputKey=='OriginDomain'].OutputValue" --output text)"

# ---------- extra environments ----------
envs | tail -n +2 | while read -r branch _project web_port _stdb_port domain; do
  name="${branch#surge-}"
  echo "→ environment $branch ($domain → :$web_port)" >&2
  env_cert="$(cert "$STACK-cert-$name" "$domain")"
  aws cloudformation deploy --stack-name "$STACK-env-$name" --template-file infra/env.yml \
    --no-fail-on-empty-changeset --tags project=octopus-hackathon \
    --parameter-overrides "DomainName=$domain" "HostedZoneId=$zone_id" "CertificateArn=$env_cert" \
      "OriginDomain=$origin" "OriginPort=$web_port"
done

aws cloudformation describe-stacks --stack-name "$STACK" \
  --query 'Stacks[0].Outputs[].[OutputKey,OutputValue]' --output table
envs | cut -f5 | sed 's#^#  https://#'
