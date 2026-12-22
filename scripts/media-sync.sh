#!/usr/bin/env bash
# Stage only explicitly approved paths. Never creates buckets, changes IAM or deletes remote objects.
set -euo pipefail
cd "$(dirname "$0")/.."
: "${APPROVED_MEDIA_FILE:?Set APPROVED_MEDIA_FILE to the reviewed list of bang/... paths}"
project="$(node --input-type=module -e 'import fs from "node:fs"; console.log(JSON.parse(fs.readFileSync("firebase-applet-config.json","utf8")).projectId)')"
bucket="gs://$project-media"
if [[ "$#" == 0 ]]; then
  stage="$(mktemp -d)"
  trap 'rm -rf "$stage"' EXIT
  node scripts/media-stage.mjs "$APPROVED_MEDIA_FILE" "$stage/approved"
  echo "Dry-run only. No Cloud Storage changes. Target: $bucket/bang"
  exit 0
fi
[[ "$#" == 1 && "$1" == "--apply-approved" ]] || exit 2
stage="$(mktemp -d)"
trap 'rm -rf "$stage"' EXIT
node scripts/media-stage.mjs "$APPROVED_MEDIA_FILE" "$stage/approved"
# Verify the actual bucket belongs to the intended project before sending files.
num="$(gcloud projects describe "$project" --format='value(projectNumber)')"
[[ "$num" =~ ^[0-9]+$ ]] || exit 1
gcloud storage buckets describe "$bucket" --project "$project" --raw --format=json |
  node --input-type=module -e '
    import fs from "node:fs";
    const b=JSON.parse(fs.readFileSync(0,"utf8"));
    if (String(b.projectNumber)!==process.argv[1] || b.iamConfiguration?.uniformBucketLevelAccess?.enabled!==true) {
      throw Error("Storage project or access model mismatch");
    }
  ' "$num"
node -e "require.resolve('sharp')" >/dev/null 2>&1 || { echo 'Install the documented Sharp version before syncing.' >&2; exit 1; }
node scripts/media-variants.mjs "$stage/approved" "$stage/bang"
gcloud storage rsync "$stage/bang" "$bucket/bang" --project "$project" --recursive --checksums-only \
  --cache-control="public, max-age=86400, stale-while-revalidate=604800"
echo "Synced approved media. No public access was granted by this command."
