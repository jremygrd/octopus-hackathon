#!/usr/bin/env bash
# Creates or updates the AWS stack (infra/stack.yml). Run by a human with admin-ish AWS credentials,
# once at the start and again whenever infra/stack.yml changes. App deploys go through scripts/deploy.sh.
#   AWS_PROFILE=… scripts/infra.sh
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
STACK="${STACK:-octopus-hackathon}"
export AWS_REGION="${AWS_REGION:-eu-west-3}"

prefix_list="$(aws ec2 describe-managed-prefix-lists \
  --filters Name=prefix-list-name,Values=com.amazonaws.global.cloudfront.origin-facing \
  --query 'PrefixLists[0].PrefixListId' --output text)"

# Reuse the account's GitHub OIDC provider if it already exists (only one is allowed per account).
oidc="$(aws iam list-open-id-connect-providers --output text --query 'OpenIDConnectProviderList[].Arn' |
  tr '\t' '\n' | grep 'token.actions.githubusercontent.com$' || true)"

aws cloudformation deploy \
  --stack-name "$STACK" \
  --template-file infra/stack.yml \
  --capabilities CAPABILITY_NAMED_IAM \
  --no-fail-on-empty-changeset \
  --tags project=octopus-hackathon \
  --parameter-overrides "CloudFrontPrefixListId=$prefix_list" "GitHubOidcProviderArn=$oidc"

aws cloudformation describe-stacks --stack-name "$STACK" \
  --query 'Stacks[0].Outputs[].[OutputKey,OutputValue]' --output table
