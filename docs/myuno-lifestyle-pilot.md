# myUNO Lifestyle · Phuket edition

[Blueprint and original audit](myuno-lifestyle-review.md) · [Mobile edition](lifestyle-edition/mobile.jpg) · [Desktop edition](lifestyle-edition/desktop.jpg) · [Editorial desk](lifestyle-edition/editor.png)

The default marketplace homepage stays search-led. The **Lifestyle** link opens the Phuket edition directly. The editorial team can run an independent pilot and make a homepage decision after measuring repeat use and booking starts.

## Check the edition in Google AI Studio

1. In the existing project, open **Settings → GitHub** and verify `pavel949/ONESTOPSHOP` and `main`. Save a copy of any Studio-only edits before pulling. Review conflicts file by file. [Google's Build guide](https://aistudio.google.com/docs/aistudio-build-mode) explains two-way sync.
2. Pull the GitHub changes. Check that the editor includes `src/components/LifestyleReader.tsx` and the file `tests/studioRefresh.mjs`. A repository merge alone does not prove the preview workspace is current.
3. Restart the preview server once after the Vite configuration changes. When `DISABLE_HMR=true`, live updates stay off and native file events invalidate modules on the next manual refresh. `node --test tests/studioRefresh.mjs` checks that behaviour.
4. From the preview homepage, use **Lifestyle**. The Phuket edition opens at `/lifestyle/phuket?lang=en` or `/lifestyle/phuket?lang=ru` on the app origin. The editor URL stays separate. The account menu and footer also open that edition. **Browse all guides** opens its guide library. Legacy `?read=` bookmarks still work.
5. Confirm the edition heading, sections, saved items and a full reload. An empty CMS shows bundled guides. A fetch failure offers retry. The illustrated design gallery uses sample content and does not publish articles or change the default homepage.

## Review the reader experience

| Screen | What to check |
|---|---|
| [Home](lifestyle-edition/home.jpg) | One header with a visible Lifestyle link and emergency access. The home magazine block distinguishes published stories from guide suggestions. |
| [Phuket](lifestyle-edition/mobile.jpg) | A dated lead, short reads, quick plans and five sections. **Phuket Today** requires a lead checked on the current Phuket day. |
| [Browse](lifestyle-edition/section.jpg) | Today & Weekend, Eat & Drink, Things to Do, Neighbourhoods and Living Here each have a URL. Use the sliders for area, format, plan and audience. |
| [Search](lifestyle-edition/search.jpg) | Counts distinguish stories, places, related catalogues and practical help. They describe the matching pages loaded. A catalogue link says nothing about inventory. |
| [Story](lifestyle-edition/story.jpg) | Author, last check, sources, corrections and optional event, cost, map, credit, disclosure and transcript. Save on this device, copy a clean URL or switch to a published translation. |
| [Empty feed](lifestyle-edition/empty.jpg) | Twenty bilingual guides draw on existing area records, checklists and four new outing guides. The cards never claim a live event, opening time or vacancy. |
| [Offline feed](lifestyle-edition/offline.jpg) | An interrupted request has a retry control. Bundled guides still work when the article API fails. The app shell and assets must be available. |

Screenshots show the local app with synthetic publishing records or bundled guides. The home capture deliberately blocks live inventory. The screenshot dates and examples do not establish actual publication, availability or rights approval.

### Paths to try on the review build

- `/lifestyle/phuket?lang=en` and `/lifestyle/phuket?lang=ru`. The old `/lifestyle` entry opens the same edition.
- `/lifestyle/phuket/category/areas?lang=en`, `/lifestyle/phuket?when=family&lang=en` and `/lifestyle/phuket?lang=en&saved=1`.
- `/lifestyle/phuket?lang=en&read=phuket-old-town-walk#lifestyle-library` opens a full guide. Legacy photo collections and checklists remain linked.
- `/lifestyle/phuket/archive?lang=en` includes past events labelled as ended. Archived or expired publications are excluded.
- An approved story gets a stable `/lifestyle/phuket/articles/{slug}?lang=en` URL. A translated story may use another slug. Published language alternatives come from the CMS.

## Publish a story

1. Sign in with an authorized editor account. Open **Admin → Lifestyle editorial desk**, or use `/lifestyle/editorial?destination=phuket&lang=en`. Russian staff can use `lang=ru`. The older guide library is separate.
2. Select a guide, news item, event, review, itinerary, shortlist, interview, video or feature. Start with a working title. Save privately and resume from the queue.
3. Choose the section, area and audience. Answer one real reader question in the summary. In the body, put `## ` before a section heading and separate paragraphs with a blank line. Explain at least one practical limitation.
4. Set the author and verification date. Cite the original source. Supply event times and venue where relevant, media rights and captions, transcripts for video, visit evidence for a review and a visible disclosure for a hosted or commercial relationship. Private evidence and editorial feedback stay outside public content.
5. Assign an owner and next review date. Tag safety, health, legal and immigration material correctly. Set its next review before submission. A due review on tagged sensitive content removes it from the public feed. This relies on accurate tagging and date entry. Use expiry for time-limited advice.
6. Select up to two relevant next steps. Use **Property** for buyers, **Owners** and **Management companies** for rental supply and **List a property for sale** for sales supply. Inspect the preview. The live catalogue remains responsible for prices, availability, requests and host identity.
7. An administrator publishes directly from the form, alone. Hired authors submit for review, and a different publisher or admin must approve the exact revision or return it with feedback. Check the public URL anonymously. Updates require another review. A new article can go live at a scheduled time. A timed replacement of an existing public revision is blocked to preserve the current version.
8. Create the translation from the approved source and verify the translated copy separately. For corrections, add a dated public correction, review again and check the article, home, search and any linked **Island Pulse** issue.

The production image opens saving (`LIFESTYLE_CMS_ENABLED=true` in `Dockerfile`); set `false` on the service to close it. Administration → connections shows the state as «Журнал». An independent publisher is required for hired authors, not for an administrator. Existing admin roles and current Phuket editor grants are used. The feature creates no additional accounts or access rules. Public content is projected from the published revision, never from an incomplete draft.

## Data and commercial boundaries

- The existing Firestore path `lifestyleBooks/{destination}` owns drafts, revision events, slugs, published projections and issues. The public feed and server-rendered category use the same section rules before pagination. Filtered URLs stay out of the index. The article, sitemap and language links resolve from published content.
- Reader saves are browser-local, limited to 100 keys per destination, and displayed for the selected language. The server still controls visibility. Clearing browser data clears the list.
- The reader uses the existing marketplace route helpers. An article can carry valid stay dates, guest count or experience date and party size into the appropriate catalogue. The final booking form checks all commercial terms. No editorial action reserves inventory.
- The editorial event allowlist covers edition views, reads, saves, maps, catalogue and supply clicks. It omits raw queries and text, limits references to opaque identifiers and skips sensitive article events and browser privacy opt-outs. This instrumentation alone cannot establish completed-order revenue.

## Verification

All runs used local builds, isolated test data or Firebase emulators. Suites overlap. The official Firebase agent skills were unavailable in this session. No live Firebase setup or production verification took place.

| Check | Evidence |
|---|---|
| `npm run lint`, `npm run build` | TypeScript and production build passed, including source consistency. Existing bundle-size and mixed-import warnings remain. Final source digest `2646b2407b0772ae8346cc3c9f5de276bf0ec8f069c06584228dc0d517044502`. |
| `npm run test:studio` | Before the follow-up inbox fix, 778 passing across five suites, zero skipped. |
| `node --import tsx --test tests/edition.test.ts tests/editionSearchResults.test.ts tests/editorialWorkflow.test.ts tests/lifestyleGuides.test.ts` | 16 passing, covering routing, privacy, time zones, search, guide data, staff queues and itinerary transfer. |
| `node --import tsx --test tests/lifestyleCms.test.ts tests/lifestyleSeo.test.ts tests/lifestyleMedia.test.ts tests/lifestylePrivacy.test.ts tests/lifestyleIssues.test.ts` | 28 passing, zero skipped. Auth and Firestore emulators, including a section match behind 208 newer records, publication boundaries and quarantine. |
| `node --import tsx tests/e2e/lifestyle-cms.mts`, `node --import tsx tests/e2e/lifestyle-publishing.mts` | Passed on Chromium and Firebase emulators at 360, 390 and 1440 px. Exercised private draft recovery, feedback, independent approval, concurrent edits, denial, media and issue lifecycle. |
| `npm run test:lifestyle:browser` | Fixture-backed compiled app at 320, 390, 768 and 1440 px. Covered URL entry, story navigation, Back, language changes, saved stories, search, empty feed, API failure and retry, family filtering, trip handoff, sales and yacht links. The lead headline appears before y=360 at 390 px. |
| `node tests/mobileTop.cjs`, `node tests/searchMenu.cjs`, `node tests/homeRails.cjs` | Header, homepage and search scenarios passed. Single-row header measured 56, 64 or 68 px across nine viewports. |
| `node --import tsx --test --test-name-pattern='Phuket knowledge search\|home and guide controls' tests/e2e/smoke.test.ts` | Two targeted smoke scenarios passed on the loopback review build. English and Russian keyboard, guide, SOS, rental and transfer checks. |
| `node --test tests/release.test.mjs tests/seo.test.mjs tests/marketAccept.test.mjs tests/recoveryEvidence.test.mjs`, `node scripts/accept-local.mjs` | 17 passing checks and 160 local HTTP requests. |

**PR regression follow-up.** The earlier branch failed the private buyer brief and rental recipient checks. The client now rejects a supplier-addressed private brief before creating an enquiry. The rental test verifies that a listing supplier can neither read nor reply to the myUNO guest thread. Separate clean Firestore emulator runs of `node --import tsx --test tests/admin51.test.mjs` and `node --import tsx --test tests/newCrm.test.ts` passed 21 and 15 tests respectively. Typecheck, build, release checks and the local HTTP probe were repeated after that change. Firestore rules stayed unchanged.

Use `npm run test:lifestyle` for the grouped editorial checks on a machine with Firebase CLI, Java and Chromium. The commands above were run separately with the emulator configuration and the system Chromium executable. The browser-only command expects an existing build.

## Hands-on work before making Lifestyle the homepage

- Confirm the intended server, `APP_URL`, Firebase project, staff roles and `LIFESTYLE_CMS_ENABLED=true` in a controlled environment. A static preview alone cannot publish stories. No production toggles or permissions changed in this work.
- Use approved hosted HTTPS assets and supported video links. Private upload quarantine runs on the emulator only. Production file scanning, rights approval and delivery still need an operational pipeline. Island Pulse is readable on site. Notification testing does not send a newsletter.
- Commission and check real stories in both languages. Verify relevant local contact channels, map destinations, opening times, access, weather alternatives and source rights. Check at least one owner and management-company application from a real story through intake.
- Run the [four-week editorial pilot](myuno-lifestyle-review.md#7-publishing-that-can-be-sustained), with a second reviewer, coverage during absences and a corrections owner. Measure seven-day return, successful searches, saved plans, booking starts, submitted enquiries, confirmed orders and approved supply. Review sparse-filter Firestore reads before scaling.
- Compare the editorial-first route with the existing homepage only after the pilot. Agree on booking and enquiry guardrails before assigning traffic. No traffic switch or live audience measurement was made.
