# Catalogue media outside the repository

**Why.** Google AI Studio refused to publish: the project holds about 250 MB. The repository's own
files are 136 MB, of which `public/bang/**` (catalogue photos and the Layantara video) is 79 MB and
`docs/commercial-launch-audit/evidence/**` (audit screenshots) is 24 MB. The Vite build copies
`public/` into `dist/` again, so the photos are counted twice.

**How it works.** Paths do not change. `/bang/homes/sudara-1.webp` stays in the code, in seed JSON
and in Firestore. `server/mediaRedirect.ts` serves a local copy if one exists and otherwise answers
`301` to `MEDIA_BASE_URL` + the same path. Without `MEDIA_BASE_URL` nothing changes.

## Steps

1. **Bucket** (Google Cloud Shell, signed in as the project owner):

   ```
   gcloud storage buckets create gs://onestopshop-media \
     --project=gen-lang-client-0840393886 --location=asia-southeast1 \
     --uniform-bucket-level-access --no-public-access-prevention
   gcloud storage buckets add-iam-policy-binding gs://onestopshop-media \
     --member=allUsers --role=roles/storage.objectViewer
   ```

   The bucket is separate from the Firebase Storage bucket on purpose: it holds only public
   catalogue media, so it can never expose KYC documents or attachments.

2. **Upload and check** (from a clone of this repository, in Cloud Shell):

   ```
   node scripts/mediaSync.mjs upload --bucket onestopshop-media
   node scripts/mediaSync.mjs verify --base https://storage.googleapis.com/onestopshop-media
   ```

   `verify` checks all files listed in `media-manifest.json` (587 files, 78.7 MB) by size.
   Upload never deletes anything from the bucket.

3. **Turn it on.** AI Studio, Settings, Secrets:
   `MEDIA_BASE_URL=https://storage.googleapis.com/onestopshop-media`.

4. **Remove from the repository** (separate PR, only after `verify` passes): delete `public/bang/`
   and `docs/commercial-launch-audit/evidence/`, and switch the checks that read
   `public/bang` files (`tests/complexAudit124.test.ts`, `scripts/bang-preview.mjs`) to
   `media-manifest.json`. Git history keeps every file.

## Adding new photos

Put files under `public/bang/...` locally, run `media:manifest`, `media:upload`, `media:verify`,
commit only the manifest. Object cache lifetime is one day (`public, max-age=86400`), so a replaced
photo with the same name shows within a day; give changed photos a new name to show at once.
