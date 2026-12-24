# Publishing, quarantine media, issues and advertising acceptance

The clean local run completed with **exit 0** on the frozen sources listed below. `tests/lifestyleIssues.test.ts` passed **4/4**, including its real Firestore emulator workflow; no tests were skipped. `tests/e2e/lifestyle-publishing.mts` passed the complete browser workflow at **360, 390 and 1440 px**.

## What was actually exercised

- An author signs in through Firebase Auth emulator, creates a material from the blank editorial UI, fills its required fields and sources, saves through the real authenticated server API, reloads and opens the persisted material.
- The author uploads an embedded synthetic **1×1 PNG** through the file input and real binary quarantine API. The test verifies the returned private bytes match the uploaded bytes, the browser decodes the protected preview, and the attachment survives an editor reload. Rights confirmation is mandatory. Missing rights/license, a false JPEG containing PNG bytes, video upload, oversized files, outsiders and delegated Bali access are rejected.
- The **100-file** and **100 MB** island quotas were checked using isolated emulator quota fixtures. Each denied upload returned `413` without creating media metadata. The original quota document was restored in `finally` before valid uploads began; no concurrent suite modified it.
- A different publisher approves the uploaded asset's rights for staging and sees its protected article preview. Publication still returns **409** with an explicit unscanned-media explanation. The public article remains absent. The author removes that private attachment and resubmits; the different publisher then publishes the text-only article.
- An author creates an Island Pulse issue, includes and pins the published article, saves and reloads, and submits it for review. A different publisher publishes, reloads the pinned selection and archives it. The public issue projection contains the pin but excludes notification test mode; the archived issue disappears from the public feed. Unauthorized issue access and author self-publication are rejected. An administrator may do every step alone.
- The issue notification-test endpoint returns **`testOnly: true` and `delivered: false`**. Checked mail, delivery-job, payment and subscription collections remain unchanged.
- A deterministic regression holds an issue `PUT` request, switches the parent editor to Advertising, then releases the successful issue response. That late response must leave the ad editor blank and must not add the issue to advertising rows. This covers the genuine late-save cross-mode state defect found during review.
- The author creates clearly named synthetic advertising metadata with the **Реклама** label, dates, a limit of **250**, and a deliberately nonexistent Google Storage creative URL. The URL is metadata only. Save/reload, review, independent publisher approval, pause, reload and archive all pass. Guest/outsider access and author approval are rejected. Public HTML/API responses do not expose the creative/title. The browser makes no request to the creative, target, advertising network, billing or send endpoint.

All browser contexts block requests outside the local Vite/Auth/Firestore ports. Actors use synthetic `@example.test` accounts in **demo-onestop**. The test uses actual Firebase/server persistence and authenticated HTTP requests, not localStorage as a content store. No live Firebase project, account, subscription, delivery service, advertising network, billing configuration or production branch was changed.

The unchanged-collection assertions cover `mail`, `crmInboxJobs`, `paymentSessions`, `subscriptions`, `crmSubscriptions`, `lifestyleSubscriptions` and `islandPulseSubscriptions`. They supplement the endpoint's explicit non-delivery response; they are not a claim that a production delivery service was tested.

## Reproduce locally

Build first, install a Playwright browser, then run:

```sh
npx -y firebase-tools@14 emulators:exec --config firebase.direct-test.json --only firestore,auth --project demo-onestop "node --import tsx --test tests/lifestyleIssues.test.ts && node --import tsx tests/e2e/lifestyle-publishing.mts"
```

This cloud environment used the Fontconfig and Headless Shell workaround described in `ACCEPTANCE.md`: `FONTCONFIG_FILE=/tmp/lifestyle-fonts.conf` and `CHROMIUM_PATH=/home/agent/.cache/ms-playwright/chromium_headless_shell-1187/chrome-linux/headless_shell`. The repository dependencies and production configuration were not changed for that workaround.

Strict label checks initially exposed a Playwright `getByLabel(..., exact:true)` nuance with populated wrapped textareas/selects. An isolated plain-HTML reproduction showed that semantic textbox naming remained correct. The editor now has explicit field labels; the issue selector uses its exact semantic `combobox` name. No persistence assertion was weakened.

## Frozen sources tested

| File | SHA-256 |
| --- | --- |
| `tests/e2e/lifestyle-publishing.mts` | `2ff4d10ab51546fc5ae195a3ab13a288a74782d1729491a3fae7be2113ea7328` |
| `src/components/LifestyleIssueDesk.tsx` | `9968d10ee7dac030d9dac6f55cae0a1bd89d0eb0e92a5ed0564fa5798629c560` |
| `src/components/LifestyleEditorialDesk.tsx` | `a6235ae4ceeb0ce634d9cf60b5a8e258d6dda23a81ec27017da3be2fcca770a8` |
| `src/components/LifestyleMediaDesk.tsx` | `cbd986411fd3271a23bc18b96129c3349a60702a2188a480ab80420c28064df8` |
| `server/lifestyleMedia.ts` | `a66eb56f5f89ef091ced12e36593bdd1674feb683d6efaf9429afe4cfc02f6a2` |
| `server/lifestyleIssues.ts` | `a84e30ebb0434135dd5f80d81f9dbbb89147b2db0a9f61a0451fac84884bf02f` |

Screenshots outside the repository:

- `/tmp/lifestyle-upload-blocked-{360,390,1440}.png`
- `/tmp/lifestyle-issue-pinned-{360,390,1440}.png`
- `/tmp/lifestyle-ad-approved-{360,390,1440}.png`

The 360 px versions were visually inspected: controls and text fit, pin state is visible, advertising is labelled, and the publication block is explicit.

## CI and remaining release gates

Read-only verification confirmed that native CI run [49551158303](https://github.com/pavel949/ONESTOPSHOP/actions/runs/49551158303) passed both **build** and **acceptance** for baseline head `f73202d526fccbd733ca90a4a1caf755f7510dd1`. That baseline predates this media/issues/advertising extension. The coordinator must record CI for the final candidate head and rebuild its release fingerprint after final staging.

Uploaded media remains **emulator-only, private and unscanned**. Binary files live in private temporary quarantine and are not production-durable assets. Staging rights approval does not make them safe or publicly deliverable. Trusted scanning, durable approved storage, public delivery and a separate production release decision remain closed gates. No public-photo publication, real email, advertising delivery, billing activation or production deployment is claimed by this acceptance.

## Subsequent record-selection regression

A later independent review found a material stale-selection problem: saving issue/advertisement A and choosing B could apply response A to B's form identity. The first minimal invalidation fix also cancelled the initial access/article load; the combined suite caught this real regression. The final implementation separates context/load and selection epochs. The deterministic browser case holds A's save, selects a new B, releases A and verifies B remains selected, B saves under a different ID and A's content is unchanged. A delayed history response is similarly discarded after selection changes. Earlier successful runs did not cover this case. Final combined verification and exact-head CI are recorded by the coordinator separately.

## Final combined coordinator run

After the selection/context epoch fix and the private-media editor presentation hardening, `npm run test:lifestyle` completed with exit **0** in a clean local emulator run. It ran 14 CMS/SSR/media tests, five Firestore/privacy/issue tests with no skips, then both full browser scripts at 360/390/1440. The delayed A-save → new B scenario passed at each width: B saved under its own ID and A's content was unchanged; delayed history and parent mode-switch responses were discarded. The expanded default-deny privacy test covers media, quotas, issues, published issues, slugs and advertisements as well as article drafts/revisions.

Exact final local source fingerprint: `2009b541b3cf7f3626053e435d555b3a62d15c54f7358de40991ceab6cfe0b51`. Final checked hashes: EditorialDesk `1e763208ae82204e0b249fc3957661c6c07bbfbdc4a1f29e92753b7f868d5ac4`; IssueDesk `470ee7418ae3fc199bd7b001ca9eba6cd0380e73e5f40abd97d0ca22186bda58`; publishing test `6f5df94a0a71e4ef7bcf85c58a7b96de13e6e00a4028324df9239adba70eda03`. Private asset URLs are hidden from the editorial form; immutable uploaded metadata is readonly and publication refusal is explained in Russian.

Final TypeScript/build checks passed, as did 14/14 built release/SEO/marketplace/recovery checks. Native CI on the consolidated final #44 head against fresh main is a separate required gate; its exact head, base and test-merge SHA/results are pinned in the PR description. The local source fingerprint above describes the candidate branch without main's later HomeRail changes; native CI must build and verify the combined test-merge tree and run its HomeRail/mobile tests.

The test subsequently received only bounded 20-second start-gate waits (with timers cleared), without changing success behaviour or assertions; TypeScript and diff checks passed. Its final SHA-256 is `47fd2c112be832ad9aa390dc80107d7bf779025c517df9d8fe87bfa03aee678e`. Native CI must run this final bounded version; the local full run above used the preceding `6f5df94a...` test.

## Fresh-main integration evidence

A separate detached checkout read GitHub's computed merge `92c44d125ca29797ebc755ea5162004181a54f79` (head `91c5ff1...` with main `2211c52...`); no branch merge was performed. Its application source fingerprint was `0c77013199d3f21a88256828304664eb94bdea6c32afcedc55c6ac02d0a00fce`, matching native CI #261's build output. Existing main `homeRails.cjs` and `mobileTop.cjs` both passed across five viewport widths each, offline/localhost only.

The unchanged full generic smoke on this integration application passed 19 cases and found two obsolete guide selectors (one production-only case skipped): main had replaced the top Safety action with SOS. The smoke update requires one guide and one emergency action, retains both 44px bounds, eight viewport widths in RU/EN and exact focus restoration, and exercises SOS → emergency instructions → 1669 when the legacy direct Safety action is absent. The two corrected cases passed against both the old stacked application and the fresh-main integration application. Final native CI must rerun the entire smoke suite and both fresh-main scripts on the updated head; targeted local results do not replace that gate.

CI #261 attempt 1 separately passed acceptance and 183/184 rules cases, then a CRM-listener test failed after a logged gRPC RESOURCE_EXHAUSTED message-size error (101761222 vs 17825792 bytes). The relevant CRM test, rules, lockfile, backoff helper and realtime source blobs were unchanged from the successful core baseline and main. One failed-job retry ran without source/rule/timeout changes and passed the rules step; this observation does not prove a root cause. The final PR records complete latest-head results and preserves this failed history.
