#!/usr/bin/env bash
# Creates or updates the AWS stack (infra/stack.yml). Run by a human with admin-ish AWS credentials,
# once at the start and again whenever infra/stack.yml changes. App deploys go through scripts/deploy.sh.
#   AWS_PROFILE=… scripts/infra.sh
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
STACK="${STACK:-octopus-hackathon}"
export AWS_REGION="${AWS_REGION:-eu-west-3}"
DOMAIN="${DOMAIN:-surge.unergie.com}"   # DOMAIN= (empty) to skip the custom domain
ZONE="${ZONE:-unergie.com}"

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

cert_arn="" zone_id=""
if [[ -n "$DOMAIN" ]]; then
  zone_id="$(aws route53 list-hosted-zones-by-name --dns-name "$ZONE." \
    --query "HostedZones[?Name=='$ZONE.' && Config.PrivateZone==\`false\`].Id | [0]" --output text)"
  zone_id="${zone_id#/hostedzone/}"
  # CloudFront only accepts certificates from us-east-1. Waits until DNS validation succeeds.
  aws cloudformation deploy --region us-east-1 --stack-name "$STACK-cert" --template-file infra/cert.yml \
    --no-fail-on-empty-changeset --tags project=octopus-hackathon \
    --parameter-overrides "DomainName=$DOMAIN" "HostedZoneId=$zone_id"
  cert_arn="$(aws cloudformation describe-stacks --region us-east-1 --stack-name "$STACK-cert" \
    --query "Stacks[0].Outputs[?OutputKey=='CertificateArn'].OutputValue" --output text)"
fi

aws cloudformation deploy \
  --stack-name "$STACK" \
  --template-file infra/stack.yml \
  --capabilities CAPABILITY_NAMED_IAM \
  --no-fail-on-empty-changeset \
  --tags project=octopus-hackathon \
  --parameter-overrides "CloudFrontPrefixListId=$prefix_list" "GitHubOidcProviderArn=$oidc" \
    "DomainName=$DOMAIN" "HostedZoneId=$zone_id" "CertificateArn=$cert_arn"

aws cloudformation describe-stacks --stack-name "$STACK" \
  --query 'Stacks[0].Outputs[].[OutputKey,OutputValue]' --output table
