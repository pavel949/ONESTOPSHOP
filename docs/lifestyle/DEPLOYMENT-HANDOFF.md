# Lifestyle deployment handoff — Pavel performs Git merges and AI Studio sync

No merge, deployment, production connection, Firebase rule change or live publication is performed by this work. The exact final #44 head and its complete CI result must be pinned in the PR description; a successful earlier head is not evidence for later changes.

## Reviewed ancestry and fresh-main check

- #43 head: `8eaf163af998717bb5fd266eec086e2d7779436f`, originally based on `5090c7ccfa348c5fc0bd2baf3cada3e241035555`.
- Native #43 CI #255: success, run `49545225294`.
- Fresh main observed during this continuation: `2211c52b052a08db7192a0dffca782bb75b12c71`.
- GitHub compare `8eaf163...main` reports diverged, 2 main-only and 2 #43-only commits. Shared ancestor is `5090c7c...`.
- Main-only changes include App, Discover, EmergencySosModal, FirstScreenConcierge, HomeOffers, new HomeRail, IslandLibrary, MarketplaceGrid, index.css and home/mobile tests. Direct overlap with #43 is `src/App.tsx` and `src/components/IslandLibrary.tsx`. Mergeable metadata is advisory; these files and the new CSS/home rail need integration acceptance.

## Personal Git order: consolidated #44, with #43 → #44 as an alternative

PR #44 is now targeted at `main` so native CI tests the full #43+#44 stack against the fresh main without any branch merge or deployment by this agent. The candidate branch still descends from the reviewed #43 head. GitHub confirmed the test merge is clean against main `2211c52...`; this is a computed PR test ref, not a performed merge. The final CI must cover the latest head/base pair, not the historical #44-on-#43 run. Native CI also explicitly runs the fresh-main `tests/homeRails.cjs` and `tests/mobileTop.cjs` against its built test-merge checkout; both scripts are localhost-only. They are intentionally required from main and do not exist in the old stacked base.

Preferred equivalent: Pavel reviews and personally merges the consolidated #44 once its final CI, issue scope and integration checks are approved. Its diff contains #43 as well as #44. Do not subsequently merge the same old #43 stack blindly; confirm GitHub's state and mark #43 superseded if necessary. This gives a single tested integration decision and keeps Git merging under Pavel's control.

If Pavel prefers two steps:

1. Refresh main again and review #43 against it. Resolve any overlap personally and run the complete checks on the resulting integration code. Check 360/390/1440, homepage rails/concierge/selectors, guide search/history/modal and `/phuket/guides/:id` direct URLs.
2. Merge #43 first. A merge commit preserving the reviewed branch ancestry is the simplest stacked path. This document does not authorize or execute that merge.
3. Keep #44 targeted at the resulting main. Confirm its diff now contains only #44 CMS/media/issues changes. If #43 was squash/rebase merged, Pavel must rebuild the stack using only the #44-only commits after `8eaf163...`; do not blindly merge duplicate #43 changes. Record the new exact head/base and rerun all CI/browser checks.
4. Merge #44 only after the scope and exact-head integration checks are approved. A base/head rewrite invalidates the prior merge-readiness snapshot. AI Studio sync remains a separate personal action after the Git decision.

## First issue proposed for explicit editorial approval

Four text-only editorial candidates, two per island, with RU/EN versions: Phuket family-day ideas; Phuket car-free route checklist; Bali family-day ideas; Jimbaran dinner checklist. Exact source-to-claim limits are in MEDIA-RELEASE.md. Old Town was removed from the Phuket family seed; the viewpoint citation is historical. No first-hand visit, current availability, universal safety or independent venue assessment is claimed.

This scope is a proposal, not publisher approval. There are no rights-cleared production photos, PDFs or verified videos in the issue. The original slugs are retained for compatibility. A real editor/publisher must review the RU/EN wording, volatile details and catalogue links on the release date. No emulator seed should be run on a real project.

## Staging and Firebase prerequisites

- Staging must be explicitly authorised and demonstrably isolated: a separate approved Firebase project/database/storage target, hostname and synthetic users; never the production project behind the public web config. Until that exists, use only `demo-onestop` local emulators.
- Keep `LIFESTYLE_CMS_ENABLED` absent/false until the release decision. Existing verified-email, email-bound and expiring Phuket author/publisher grants remain unchanged. Bali dual control needs two separately eligible existing admins; no role widening or admin creation is included.
- Client rules default-deny the new collections. Server APIs enforce roles and projection. No deployed rule migration is required for this closed implementation. A future Storage promotion pipeline needs its own version and emulator evidence before any rule deployment.
- `LIFESTYLE_MEDIA_MODE=emulator` requires a loopback emulator and matching demo project. It cannot enable production uploads. Private process-local quarantine has no durable retention, trusted scanner, PDF sanitiser, image re-encode/EXIF removal or public promotion. Rights approval does not change `unscanned` or `productionEligible=false`. Uploaded files cannot be published. Durable private storage plus trusted scan/sanitisation and immutable public promotion remain blockers for real uploaded-photo/PDF operation.
- Videos are YouTube URLs plus transcript only. Advertising is labelled metadata and internal approval/pause/archive, with no public serving or billing. Notification tests return `delivered=false`; real subscriptions and sending remain off.

## AI Studio handoff and rollback

After Pavel's approved merges, pin the actual main SHA and resulting source fingerprint. Verify APP_URL/canonical origin, Google auth/domain configuration, server Admin SDK project/database target and closed write flags in the authorised staging environment. Run the complete native CI and the real editorial flow again: blank draft, source entry, reload, private photo quarantine/preview, truthful upload-publication block, text-only review by another actor, publish, issue pin/archive, guest projection and unknown routes.

Only after the separate production release decision should Pavel sync that reviewed main into AI Studio and deploy. Import approved text through the author/review/publisher API with an audited plan and backup; never copy synthetic accounts/admin records or emulator storage. Recheck guest pages, canonical/sitemap, private history isolation and legacy/mobile behaviour after deployment. No uploaded binary can be promoted by this candidate.

Rollback: first close the CMS write gate; restore the last known-good deployment SHA through the existing deployment process. Preserve new drafts/revisions/audit records rather than deleting them. If withdrawal is required, archive through an authorised publisher before closing the write gate while that reviewed backend is available, or use a separately approved operator recovery plan after it is closed; do not casually reopen writes. account for any old code unable to read new collections. Use a reviewed backup for data restoration, with an explicit operator decision. There is no billing/network/subscription rollback to perform because none was activated.

## Integration validation already performed

The computed GitHub test-merge for head91c5/main2211 was read into a detached test checkout. This was a checkout of GitHub's existing CI ref, not a local merge. The build fingerprint `0c77013199d3f21a88256828304664eb94bdea6c32afcedc55c6ac02d0a00fce` matched native CI. Both existing fresh-main HomeRail/mobile scripts passed locally. Two old generic smoke selectors were updated to the current guide/SOS path, preserving keyboard, focus, 44px and eight-width assertions, and passed on old/new application layouts. Final-head native CI still must cover the complete updated suite; see the PR's pinned matrix/results.
