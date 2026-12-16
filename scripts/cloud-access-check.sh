#!/usr/bin/env bash
# Read-only diagnostic. Never print a token, environment variables or IAM member list.
set -euo pipefail
project=gen-lang-client-0840393886
region=asia-southeast1
service=onestopshop
g(){ gcloud --quiet --project="$project" "$@"; }
state=$(g run services describe "$service" --region="$region" --format=json)
url=$(jq -er '.status.url' <<<"$state")
[[ $url =~ ^https://onestopshop-([a-z0-9]+-as\.a|393591625742\.asia-southeast1)\.run\.app$ ]] || { echo 'Unexpected service URL. Check project.' >&2; exit 1; }
jq '{url:.status.url,ingress:.metadata.annotations["run.googleapis.com/ingress"],defaultUrlDisabled:.metadata.annotations["run.googleapis.com/default-url-disabled"],invokerCheckDisabled:.metadata.annotations["run.googleapis.com/invoker-iam-disabled"],traffic:[.status.traffic[]|{revisionName,percent,tag}]}' <<<"$state"
if ! g run services get-iam-policy "$service" --region="$region" --format=json |
  jq '{unconditionalPublicInvoker:any(.bindings[]?; .role=="roles/run.invoker" and .condition==null and (.members|index("allUsers"))!=null)}'; then
  echo 'Service IAM policy unavailable. Continuing with reachability checks.' >&2
fi
# Only pass the token by stdin to the exact Cloud Run origin validated above.
anonymous=unknown
authenticated=unknown
for path in /api/release / /healthz/ /readyz /phuket/experiences/yachts /api/admin/readiness; do
  status=$(curl -q --max-time 15 -sS -o /dev/null -w '%{http_code}' "$url$path") || status=network_error
  printf 'anonymous %s %s\n' "$path" "$status"
  if [[ "$path" == /api/release ]]; then anonymous=$status; fi
done
for path in /api/release /healthz/ /readyz; do
  status=$(g auth print-identity-token | sed 's/^/X-Serverless-Authorization: Bearer /' |
    curl -q --max-time 15 -sS -H @- -o /dev/null -w '%{http_code}' "$url$path") || status=unavailable
  printf 'authenticated %s %s\n' "$path" "$status"
  if [[ "$path" == /api/release ]]; then authenticated=$status; fi
done
case "$anonymous/$authenticated" in
  403/200|401/200) echo 'Public access denied. Authenticated invocation reached the API. Check the intended public entry point and invoker policy.' ;;
  200/*) echo 'Release API reachable. Confirm the active revision, client, rules and readiness before release.' ;;
  */403|*/401) echo 'Authenticated request denied too. Check caller access, ingress and the default URL policy.' ;;
  *) echo 'Release identity could not be verified. Check the status codes and routing.' ;;
esac
g run jobs executions list --job=layantara-import --region="$region" --limit=3 --format='table(metadata.name,status.completionTime,status.succeededCount,status.failedCount)'
g scheduler jobs list --location="$region" --format=json |
  jq '[.[]|select(.httpTarget.uri // "" | contains("layantara-import"))|{name,state,schedule,lastAttemptTime,lastCode:.status.code}]'
