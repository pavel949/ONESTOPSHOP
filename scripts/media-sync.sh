#!/usr/bin/env bash
# Publish public/bang to a public Cloud Storage bucket that serves as the media origin.
# Usage: MEDIA_BUCKET=<project>-media [PROJECT=<gcp-project>] [LOCATION=asia-southeast1] scripts/media-sync.sh
# Idempotent: creates the bucket once, then uploads only changed files (checksum compare).
set -euo pipefail
: "${MEDIA_BUCKET:?Set MEDIA_BUCKET, e.g. myproject-media}"
LOCATION="${LOCATION:-asia-southeast1}"
BUCKET="gs://${MEDIA_BUCKET}"
PROJECT_FLAG=()
[[ -n "${PROJECT:-}" ]] && PROJECT_FLAG=(--project "$PROJECT")

if ! gcloud storage buckets describe "$BUCKET" "${PROJECT_FLAG[@]}" >/dev/null 2>&1; then
  # Dedicated bucket: uniform access, public read of media only. Never reuse the Firebase Storage bucket,
  # which holds private uploads governed by storage.rules.
  gcloud storage buckets create "$BUCKET" "${PROJECT_FLAG[@]}" --location="$LOCATION" \
    --uniform-bucket-level-access --public-access-prevention=inherited
  gcloud storage buckets add-iam-policy-binding "$BUCKET" --member=allUsers --role=roles/storage.objectViewer
fi

# Stage originals plus w480/w960 copies for srcset. sharp is installed without touching package.json.
node -e "require.resolve('sharp')" 2>/dev/null || npm install --no-save --no-audit --no-fund sharp@0.34
node scripts/media-variants.mjs public/bang .media-out/bang

# Filenames are not content-hashed, so cache for a day and allow a week of stale-while-revalidate.
# Replace a photo under a new name when it must change immediately everywhere.
gcloud storage rsync .media-out/bang "$BUCKET/bang" --recursive --checksums-only \
  --cache-control="public, max-age=86400, stale-while-revalidate=604800" \
  --exclude='.*\.(md|json)$'

echo "Media origin: https://storage.googleapis.com/${MEDIA_BUCKET}"
echo "Verify:  curl -sI https://storage.googleapis.com/${MEDIA_BUCKET}/bang/layantara/hero.jpg | head -1"
