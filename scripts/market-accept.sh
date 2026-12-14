#!/usr/bin/env bash
# Explicit operator invocation from a clean checkout. Never print credentials.
set -Eeuo pipefail
umask 077
[[ "${1:-}" == --public ]] || { echo 'Requires --public to publish the guest storefront'; exit 2; }
cd "$(dirname "$0")/.."
p=gen-lang-client-0840393886
r=asia-southeast1
svc=onestopshop
g(){ gcloud --quiet --project="$p" "$@"; }
run(){ g run "$@" --region="$r"; }
describe(){ run services describe "$svc" --format=json; }
live(){ describe | jq -er '.status.traffic[]|select(.percent==100)|.revisionName'; }
traffic(){ run services update-traffic "$svc" --to-revisions="$1=100" >/dev/null; }
rev=$(git rev-parse HEAD)
[[ $rev == "$(git rev-parse origin/main)" ]]
git diff --quiet HEAD --
[[ "$(g projects describe "$p" --format='value(projectNumber)')" == 393591625742 ]]
old=$(live)
url=$(describe | jq -er '.status.url')
[[ $url =~ ^https://onestopshop-[a-z0-9-]+\.a\.run\.app$ || $url == https://onestopshop-393591625742.asia-southeast1.run.app ]]
echo "Project $p, $old → $rev"
stage=$(mktemp -d)
tag=mp-${rev:0:12}
npm ci --no-audit --no-fund
npm run build
node --test tests/release.test.mjs tests/marketAccept.test.mjs
OSS_STAGE="$stage" node scripts/publish104.mjs --check
prior=$(describe | jq -r '.status.latestCreatedRevisionName')
if ! run deploy "$svc" --source="$stage" --no-traffic --tag="$tag" --update-labels="commit-sha=$rev" --update-env-vars="APP_URL=$url,ALLOW_SIMULATED_PAYMENTS=false"; then
  failed=$(describe | jq -r '.status.latestCreatedRevisionName')
  if [[ $failed != "$prior" && $failed =~ ^onestopshop-[a-z0-9-]+$ ]]; then
    echo "Startup diagnostics for $failed"
    g logging read "resource.type=cloud_run_revision AND resource.labels.revision_name=$failed AND (logName:stderr OR severity>=ERROR)" --freshness=1h --limit=60 --format='value(textPayload)' |
      grep -Ei 'Error:|EACCES|MODULE_NOT_FOUND|ENOENT|EADDRINUSE|Cannot find module|Permission denied' | cut -c1-200 | head -12 || true
  fi
  exit 1
fi
state=$(describe)
candidate=$(jq -er --arg t "$tag" '.status.traffic[]|select(.tag==$t)|.revisionName' <<<"$state")
preview=$(jq -er --arg t "$tag" '.status.traffic[]|select(.tag==$t)|.url' <<<"$state")
node scripts/market-accept.mjs "$preview" private
[[ $(live) == "$old" ]]
# Apply and verify Firebase rules before switching. The helper restores rules
# on failure and records the previous versions in a private backup.
export MARKET_OLD="$old" MARKET_REVISION="$candidate" CLOUD_URL="$url" MARKET_CANDIDATE="$preview"
node scripts/finish-layantara.mjs
