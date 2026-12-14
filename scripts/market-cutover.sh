#!/usr/bin/env bash
set -Eeuo pipefail
p=gen-lang-client-0840393886
svc=onestopshop
r=asia-southeast1
old=${MARKET_OLD:?}
candidate=${MARKET_REVISION:?}
url=${CLOUD_URL:?}
g(){ gcloud --quiet --project="$p" "$@"; }
run(){ g run "$@" --region="$r"; }
describe(){ run services describe "$svc" --format=json; }
live(){ describe | jq -er '.status.traffic[]|select(.percent==100)|.revisionName'; }
traffic(){ run services update-traffic "$svc" --to-revisions="$1=100" >/dev/null; }
added=false
rollback(){
  trap - ERR
  set +e
  if $added; then run services remove-iam-policy-binding "$svc" --member=allUsers --role=roles/run.invoker >/dev/null; fi
  if [[ $(live) == "$candidate" ]]; then traffic "$old"; fi
  echo 'Public verification failed. Check revision and IAM in Cloud Run.' >&2
  exit 1
}
[[ $(live) == "$old" ]]
trap rollback ERR
traffic "$candidate"
node scripts/market-accept.mjs "$url" private
policy=$(run services get-iam-policy "$svc" --format=json)
if ! jq -e 'any(.bindings[]?; .role=="roles/run.invoker" and (.members|index("allUsers"))!=null and (.condition==null))' <<<"$policy" >/dev/null; then
  run services add-iam-policy-binding "$svc" --member=allUsers --role=roles/run.invoker --condition=None >/dev/null
  added=true
fi
for attempt in {1..10}; do
  if node scripts/market-accept.mjs "$url" public && [[ $(live) == "$candidate" ]]; then
    trap - ERR
    echo "Verified $candidate · $url"
    exit 0
  fi
  sleep 6
done
rollback
