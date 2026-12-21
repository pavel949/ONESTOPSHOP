#!/usr/bin/env bash
# Prepare a dedicated delivery bucket. Plan by default. No public IAM changes or uploads.
set -euo pipefail
cd "$(dirname "$0")/.."
project="$(node --input-type=module -e 'import fs from "node:fs"; console.log(JSON.parse(fs.readFileSync("firebase-applet-config.json","utf8")).projectId)')"
[[ "$project" =~ ^[a-z][a-z0-9-]{4,28}[a-z0-9]$ ]] || { echo "Invalid Firebase project" >&2; exit 1; }
bucket="$project-media"
location="asia-southeast1"
case "$#" in
  0) printf 'Plan only: gs://%s, %s, STANDARD, uniform access, public access prevention enforced at creation.\n' "$bucket" "$location"; exit 0 ;;
  1) [[ "$1" == "--create-empty" ]] || exit 2 ;;
  *) exit 2 ;;
esac
num="$(gcloud projects describe "$project" --format='value(projectNumber)')"
[[ "$num" =~ ^[0-9]+$ ]] || { echo "Could not verify project ownership" >&2; exit 1; }
buckets="$(gcloud storage buckets list --project "$project" --format='value(name)')"
if ! grep -Fxq "$bucket" <<< "$buckets"; then
  gcloud storage buckets create "gs://$bucket" --project "$project" --location "$location" \
    --default-storage-class=STANDARD --uniform-bucket-level-access --public-access-prevention
fi
gcloud storage buckets describe "gs://$bucket" --project "$project" --raw --format=json |
  node --input-type=module -e '
    import fs from "node:fs";
    const [name, num, location] = process.argv.slice(1);
    const b = JSON.parse(fs.readFileSync(0,"utf8"));
    if (b.name !== name || String(b.projectNumber) !== num || b.location?.toLowerCase() !== location ||
        b.storageClass !== "STANDARD" || b.iamConfiguration?.uniformBucketLevelAccess?.enabled !== true) {
      throw Error("Bucket does not match the expected project, region, storage class and access model");
    }
    console.log("Verified " + b.name + "; public access prevention: " + b.iamConfiguration.publicAccessPrevention);
  ' "$bucket" "$num" "$location"
