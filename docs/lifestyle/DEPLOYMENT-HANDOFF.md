# Lifestyle deployment handoff — Pavel performs Git merges and AI Studio sync

No merge, deployment, production connection, Firebase rule change or live publication is performed by this work. The exact final #44 head and its complete CI result must be pinned in the PR description; a successful earlier head is not evidence for later changes.

## Current integration hold and one Git decision

Main was rechecked as `61d6d957d52b31c3319157760e0f7a1023b947c9`. PR #44 previously tested head `4472d156225749b84dbdf14bcce60dbbbd2330ab` successfully against main `0d503c77d98367ec84730a6cd362717146eb813e` in native CI #264/run49562200025. That old success does not certify the new combination.

This continuation merges main61d into the isolated #44 candidate only. Both conflicting workflow steps are retained: Lifestyle acceptance and main's scheduling/mobile/order-history regressions. All existing rules and CRM assertions remain intact. A separate deterministic test proves and fixes application watchdog churn during SDK-owned recovery; it does not prove the cause of the large gRPC frame in main CI #266/run49581350210. That run passed acceptance but failed one of184 Firestore rule tests in newCrm's live queues. Complete new-head native CI and repeated browser/CMS acceptance are required before any readiness claim.

Preferred safe equivalent to #43 → #44: Pavel personally merges consolidated #44 once, after reviewing the exact final head/base matrix pinned in its PR description. #44 contains #43. Do not separately merge the old #43/#42 branches afterwards. If main changes again, integrate and recheck the new combination first. No Git merge into main or deployment is performed by this agent.

Open-PR audit and exclusions are recorded in [INTEGRATION-AUDIT.md](INTEGRATION-AUDIT.md). No branch was closed or deleted. No unrelated PR is included merely to make a checklist green.

AI Studio was independently observed by the coordinator pointing at `pavel949/ONESTOPSHOP main` and reporting GitHub sync. No preview SHA was visible; sign-in and unsaved environment form were untouched. GitHub green and sync status do not establish the running deployment SHA or live readiness. Pavel's Git merge is one decision; the separate AI Studio environment/preview/deployment check remains mandatory.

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
