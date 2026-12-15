# Lifestyle candidate: independent local acceptance

Baseline: draft PR #43 head `8eaf163af998717bb5fd266eec086e2d7779436f`. This evidence covers the candidate working tree; the coordinator records the final PR head and exact-head CI separately. Local tests do not establish production readiness.

## Passed

`tests/lifestylePrivacy.test.ts`: 1/1 passed using the repository's unchanged `firestore.rules`. Guests, delegated authors and admins cannot directly read/list/write the new server-owned Lifestyle drafts, revisions or published projection using the client SDK. Public access goes through the explicit server projection.

`tests/e2e/lifestyle-cms.mts`: complete local run exited 0. Real Firebase Auth emulator accounts and real Firestore emulator documents were used. At **360, 390 and 1440 px**, the test logs in as a delegated author, edits an existing synthetic draft in the actual editorial UI, saves, reloads the editor and verifies both the field and Firestore persisted content. A separate delegated publisher logs in and opens the actual preview. It verifies no publication before approval, append-only revisions and audit history, stale revision `409`, unauthenticated `401`, outsider `403`, author publish `403`, and Phuket-only grant denial for Bali. It publishes and archives synthetic documents via authenticated HTTP and checks the public projection omits private actor/history fields.

The same run creates the four reviewed preview stories in both RU and EN through the guarded `scripts/seedLifestyleIssue.ts` workflow: **8 localized documents**, two underlying stories for Phuket and two for Bali. HTTP checks cover published destination isolation, direct RU/EN article URLs, server-rendered title, canonical and Article schema, and unknown article `404` with `noindex`.

Public browser checks at all three widths cover real seeded article search, browser Back/Forward with the query preserved, the return-to-results link, direct article navigation, page reload, horizontal overflow and island isolation. External network requests are blocked in browser contexts. No credentials or tokens are logged.

`tests/e2e/lifestyle.browser.test.ts`: legacy suite passed (1 passed, 1 production-only test skipped) with its own Vite preview server and `VITE_CATALOG_PREVIEW=true`. It verifies the pre-existing published guide search, keyboard activation, browser Back, deep links, destination separation and old modal bookmarks at 360 and 1440 px. The skipped production-only route checks are covered separately by the real emulator HTTP checks above; this does not mean a live production check ran.

The final screenshot run also exited 0 after the audience/category controls were added. The 360 px reader and publisher-preview screenshots were visually inspected: text renders normally, controls wrap within the viewport, and sources and return links remain readable.

## Reproduction

Build first (`npm run build`), then run:

```sh
npx -y firebase-tools@14 emulators:exec --config firebase.direct-test.json --only firestore,auth --project demo-onestop "node --import tsx --test tests/lifestylePrivacy.test.ts && node --import tsx tests/e2e/lifestyle-cms.mts"
```

Install a Playwright browser first. `CHROMIUM_PATH` optionally selects an existing executable. This cloud sandbox required the official Chromium Headless Shell 140 (Playwright browser build 1187) because its system Chromium launcher points at a missing binary and full Chromium cannot create its singleton Unix socket. It also required a temporary Fontconfig configuration pointing at `/usr/share/fonts/truetype/dejavu` with a writable cache. Without that environment fix, even a standalone `<p>Test</p>` rendered with zero height; that failed attempt is not UI acceptance. No repository or production configuration was changed for the workaround.

Review screenshots are written outside the repository to `/tmp/lifestyle-editorial-{360,390,1440}.png` and `/tmp/lifestyle-reader-{360,390,1440}.png`.

## Data and remaining gates

All accounts use synthetic `@example.test` addresses in `demo-onestop`. The CMS fixtures explicitly describe themselves as synthetic and are archived by the test. The preview seed uses emulator-only admin records to support both islands, without changing any real grant or granting delegated Bali access. No live Firestore, billing, subscriptions, email delivery, advertising network, YouTube account, production branch or deployment was touched.

Before promotion: coordinator must attach exact-final-head CI results, rebuild release fingerprint after final staging, review the final deployment origin/canonical configuration, approve the production data/import plan and media rights, and execute the release handoff. The emulator seed must never be used for a live project. The test begins with a complete synthetic draft created through the API; its browser flow proves login/edit/save/reload/preview, not every field of creating a blank material.

## Coordinator verification

Final TypeScript check and production build passed. Build source fingerprint: `17d8c601fde11341063cf9447fe1c97311f4a8f6feb681448feac9e0cfac11cc`. The built release/SEO/marketplace/recovery suite passed **14/14**; CMS and Lifestyle SSR tests passed **8/8**. Legacy browser acceptance passed **1**, with its production-only test skipped (production HTTP article SSR is exercised by the emulator runner).

The first candidate CI exposed an eager SSR template read that broke API-only startup without `dist/index.html`. The final correction restores lazy loading and adds a regression test that registration does not read the template. Final exact-head CI must confirm the full acceptance suite; the earlier red run is not green evidence.
