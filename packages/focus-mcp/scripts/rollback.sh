#!/usr/bin/env bash
set -euo pipefail

test -n "$LIVE_ORIGIN"
public="${LIVE_ORIGIN%/}/mcp"
git ls-files --error-unmatch -- "$TARGET" >/dev/null
test "$(jq -er .endpoint "$TARGET")" = "$public"
url=$(jq -er .deploymentUrl "$TARGET")
check=(node packages/focus-mcp/scripts/check-rollback.mjs)
vercel=(pnpm dlx vercel@50.3.0)
scope=(--yes --token "$VERCEL_TOKEN" --scope servrox-solutions)
"${check[@]}" --receipt "$TARGET" --endpoint "$url/mcp"

if [[ -z "$ZIP_SHA256" && -z "$CANDIDATE" ]]; then
  "${vercel[@]}" rollback "$url" "${scope[@]}"
  "${check[@]}" --receipt "$TARGET" --endpoint "$public"
  exit 0
fi

[[ "$ZIP_SHA256" =~ ^[0-9a-f]{64}$ ]]
git ls-files --error-unmatch -- "$CANDIDATE" >/dev/null
test "$(jq -er .endpoint "$CANDIDATE")" = "$public"
candidate_id=$(jq -er .deploymentId "$CANDIDATE")
test "$(jq -er .deploymentId "$TARGET")" != "$candidate_id"
temp=$(mktemp -d)
trap 'rm -rf -- "$temp"' EXIT
"${check[@]}" --receipt "$CANDIDATE" --endpoint "$public" --observation "$temp/before.json"

# A failed or timed-out rollback can still have moved the alias. Restore the verified candidate
# after every rehearsal attempt, including when the restored target failed its Reader checks.
rollback_status=0
"${vercel[@]}" rollback "$url" "${scope[@]}" &&
  "${check[@]}" --receipt "$TARGET" --endpoint "$public" --candidate "$temp/before.json" \
    --zipSha256 "$ZIP_SHA256" --output "$temp/proof.json" || rollback_status=$?
"${vercel[@]}" promote "$candidate_id" "${scope[@]}"
"${check[@]}" --receipt "$CANDIDATE" --endpoint "$public"
if (( rollback_status != 0 )); then exit "$rollback_status"; fi
mv "$temp/proof.json" focus-mcp-rollback.json
