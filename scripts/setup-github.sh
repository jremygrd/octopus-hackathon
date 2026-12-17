#!/usr/bin/env bash
# One-time GitHub configuration: repo merge settings + a ruleset protecting the default branch.
# Needs ADMIN rights on the repo (run as the repo owner) and `gh` authenticated.
# Private repos on a free personal plan can't enforce rulesets: needs GitHub Pro/Team, or make the repo public.
#
#   scripts/setup-github.sh [--dry-run]
#   REQUIRED_APPROVALS=0 scripts/setup-github.sh   # e.g. solo hacking
set -euo pipefail

repo="${REPO:-$(gh repo view --json nameWithOwner -q .nameWithOwner)}"
approvals="${REQUIRED_APPROVALS:-1}"
dry=false; [[ "${1:-}" == "--dry-run" ]] && dry=true

ruleset="$(cat <<JSON
{
  "name": "protect-main",
  "target": "branch",
  "enforcement": "active",
  "conditions": { "ref_name": { "include": ["~DEFAULT_BRANCH"], "exclude": [] } },
  "bypass_actors": [
    { "actor_id": 5, "actor_type": "RepositoryRole", "bypass_mode": "pull_request" }
  ],
  "rules": [
    { "type": "deletion" },
    { "type": "non_fast_forward" },
    { "type": "required_linear_history" },
    {
      "type": "pull_request",
      "parameters": {
        "required_approving_review_count": ${approvals},
        "dismiss_stale_reviews_on_push": true,
        "require_code_owner_review": false,
        "require_last_push_approval": false,
        "required_review_thread_resolution": true,
        "allowed_merge_methods": ["squash"]
      }
    },
    {
      "type": "required_status_checks",
      "parameters": {
        "strict_required_status_checks_policy": false,
        "required_status_checks": [ { "context": "ci" } ]
      }
    }
  ]
}
JSON
)"

if $dry; then echo "Repo: $repo"; echo "$ruleset"; exit 0; fi

echo "→ Repo merge settings ($repo)"
gh api -X PATCH "repos/$repo" \
  -F allow_squash_merge=true -F allow_merge_commit=false -F allow_rebase_merge=false \
  -F delete_branch_on_merge=true -F allow_auto_merge=true -F allow_update_branch=true \
  -f squash_merge_commit_title=PR_TITLE -f squash_merge_commit_message=PR_BODY >/dev/null

echo "→ Ruleset 'protect-main'"
existing="$(gh api "repos/$repo/rulesets" -q '.[] | select(.name=="protect-main") | .id' || true)"
if [[ -n "$existing" ]]; then
  echo "$ruleset" | gh api -X PUT "repos/$repo/rulesets/$existing" --input - >/dev/null
  echo "  updated ruleset $existing"
else
  echo "$ruleset" | gh api -X POST "repos/$repo/rulesets" --input - >/dev/null
  echo "  created"
fi
echo "✔ Done. Admins can still bypass via PR (emergencies only)."
