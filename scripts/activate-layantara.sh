#!/usr/bin/env bash
# Run from a released main checkout in Google Cloud Shell.
set -euo pipefail
project=gen-lang-client-0840393886
reader=layantara-sheets@$project.iam.gserviceaccount.com
cloud() { gcloud --project="$project" "$@"; }
[[ $(cloud projects describe "$project" --format='value(projectNumber)') == 393591625742 ]]
cloud services enable sheets.googleapis.com iamcredentials.googleapis.com
cloud iam service-accounts describe "$reader" >/dev/null 2>&1 ||
  cloud iam service-accounts create layantara-sheets --display-name='Layantara read-only Sheets connector'
echo "Reader (share both files as Viewer before activation): $reader"
[[ ${1:-} == --activate ]] || exit 0
version=$(node scripts/release.mjs | awk '/OneStopShop source/{print $NF}')
[[ $version =~ ^[a-f0-9]{64}$ ]]
# Cloud Run validates this header without interfering with Firebase auth.
private_request() {
  local token
  token=$(gcloud auth print-identity-token) || return 1
  [[ -n $token ]] || return 1
  printf 'X-Serverless-Authorization: Bearer %s\n' "$token" | curl -H @- -fsS "$@"
}
matches=()
while read -r service region url; do
  [[ $service == onestopshop && $url =~ ^https://[a-z0-9.-]+\.run\.app$ ]] || continue
  if private_request --max-time 12 "$url/api/release" | jq -e --arg v "$version" '.sourceId==$v' >/dev/null; then
    matches+=("$service $region $url")
  fi
done < <(cloud run services list --format='value(metadata.name,metadata.labels."cloud.googleapis.com/location",status.url)')
[[ ${#matches[@]} == 1 ]] || { echo 'Exactly one matching deployed portal required'; exit 1; }
read -r service region url <<<"${matches[0]}"
runtime=$(cloud run services describe "$service" --region="$region" --format='value(spec.template.spec.serviceAccountName)')
[[ $runtime == "oss-runtime@$project.iam.gserviceaccount.com" ]]
cloud iam service-accounts add-iam-policy-binding "$reader" --member="serviceAccount:$runtime" --role=roles/iam.serviceAccountTokenCreator >/dev/null
update() { cloud run services update "$service" --region="$region" --update-env-vars="$1" --quiet; }
update "LAYANTARA_READER=$reader,LAYANTARA_ENABLED=true,LAYANTARA_CRM_SYNC=false"
check() {
  private_request --max-time 25 -X POST "$url/api/layantara/calendar" -H 'Content-Type: application/json' -d '{}' |
    jq -e '(.units|length)==39 and (.dates|length)>0 and any(.units[].nights[]; type=="number" and .>0)' >/dev/null
}
for pause in 0 5 10 20; do
  sleep "$pause"
  if check; then break; fi
done
check || { echo 'Availability or prices unverified. CRM remains off. Save the Layantara markup and rate periods in the CRM first (docs/layantara-terms.md): without them every price is on request.'; exit 1; }
update LAYANTARA_CRM_SYNC=true
check
echo "Calendar verified. Check CRM sync status at $url"
