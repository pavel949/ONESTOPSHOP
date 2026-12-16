# myUNO public identity and trust audit

## Baseline

Revision `57def20` contained **70 literal matches across 29 files** in application sources. This is a pre-change inventory. Recheck the candidate revision before releasing it. A matching string can be a calendar signature, historic source identifier or localization key. The count alone cannot measure visible branding.

Use this command at the root on the revision being reviewed. Exclude tests and historical records when evaluating customer copy.

```sh
git grep -niE 'one[ -]?stop[ -]?(shop|abroad)' -- src server server.ts index.html public
```

| Area | Where the old name appeared at baseline | Review action |
|---|---|---|
| Browser and crawler identity | `index.html`, `src/domain/pageMeta.ts`, `server/prerender.ts`, `src/App.tsx` | Compare the anonymous response and the rendered page. Review titles, descriptions, social previews, structured data, 404s, fallback headings, contact subjects, copyright and both wordmarks. |
| Editorial and safety | `server/guideSeo.ts`, `server/lifestyleSeo.ts`, `src/components/Lifestyle.tsx`, `src/data/lifestyleIssue.ts`, `src/components/Safety.tsx` | Keep the current publisher and author labels consistent with visible credits. Historical editorial names must still resolve to an organization rather than a fictitious person. |
| Partner and staff interfaces | `src/components/BecomePartnerPortal.tsx`, `StaffCalendar.tsx`, `src/preview/bang.tsx` | Check the partner form and navigation labels. The preview is a separate rendering surface. |
| Customer documents | `src/components/Consoles.tsx`, `CrmProfileHub.tsx`, `CustomerSlots.tsx`, `GuestVoucher.tsx` | Check new voucher headings and receipts. Preserve transaction references and historical records. |
| Resort messages | `src/components/ResortRequest.tsx`, `server/resortFlow.ts`, `server/resortInbox.ts` | Check new customer messages and operator notifications separately from persisted editor, campaign and CRM source labels. |
| Translation dictionaries | `src/locales/{de,fr,th,zh}.json` | Keep the spelling myUNO unchanged in every language. Validate rendered values and compatibility with prior keys. |
| Payment, calendar and integration boundaries | `server.ts`, `server/ledger.ts`, `server/calendarExport.ts`, `server/channelCalendar.ts`, `src/domain/ical.ts`, `server/developerSources.ts` | Merchant and processor strings require a dedicated payment review. Preserve calendar identity, feedback-loop detection, historic UIDs and integration identifiers. A public brand change supplies no authority to change a merchant or legal identity. |

## Changes and deliberate exceptions

The customer-facing guide, magazine, safety, partner and operator labels, preview headings, new voucher and receipt headings, notification templates and new team messages now use myUNO. French, German, Thai and Simplified Chinese dictionaries include the shared hosting and property submission prompts. This does not certify every translation or dynamic supplier description.

`src/domain/lifestyle.ts` maps the previous in-house editorial byline to the current publisher on display. The reader, anonymous article markup and JSON-LD use the same credit. Existing article data and real contributors retain their original identities.

The same source scan found **12 remaining matches across 8 files** in the working tree. One is the byline compatibility check above. The remaining matches belong to the following surfaces.

- **Payments.** The QR merchant name in `server.ts` and Stripe product label in `server/ledger.ts` may still appear in payment flows. Confirm the merchant identity, consumer disclosure and payment provider configuration before changing them. Check real merchant surfaces before launching paid checkout.
- **Calendar and integrations.** `server/calendarExport.ts`, `server/channelCalendar.ts` and `src/domain/ical.ts` depend on the legacy calendar product and event identifiers to recognize feedback loops. `server/developerSources.ts` retains its existing HTTP user agent.
- **CRM and history.** `server/resortInbox.ts` retains editor matching, source attribution and tags. Those values can still appear in internal reports. No migration of saved customer conversations, issued documents, analytics history or supplier content is part of this change.
- **Project infrastructure.** Repository, deployment and billing identifiers, existing domains and historical documentation remain unchanged.

## Customer routes and sources

- `src/domain/invite.ts` and `marketHubs.ts` build actual catalog URLs. Use the monthly rental option for long stays. Property purchases use the investments market.
- `src/domain/resortSearch.ts` defines the Layantara identifier. The resort uses the Phuket stays tab, projects view and the exact `layantara-villa-resort` project ID. Opening a resort is independent of live availability.
- `src/components/TeamContact.tsx` and `src/utils/contactRouting.ts` provide public contact actions. Respect the public email configuration. For an owner seeking property management, use a localized enquiry through the team. The management-company application is for a supplier who wants to list managed units.
- `src/components/Safety.tsx` provides the localized Phuket safety URL. `src/domain/resolution.ts` opens the resolution center through an application event.
- No dedicated public platform terms, privacy or cancellation notice was found at the baseline. Product-level rules and saved cancellation conditions are specific to offers or orders. Do not substitute them for general legal policies. Confirm public legal operator details and provide applicable reviewed policies before launch.

## Editorial and release gates

The founder's [LinkedIn profile](https://www.linkedin.com/in/pavelignatiev/) identifies Pavel Ignatev through Ignatev Estate and Layantara in Phuket. It does not establish a government appointment or approve the complete career timeline. Keep unapproved credentials and the public role out of visible content, crawler HTML, metadata and person markup.

Verify Olga's preferred role, Reyaa's preferred spelling and title, individual biographies, contact channels and image rights. Retain short team summaries on the team page while individual profiles await approval. Validate every translated URL, canonical, social card, sitemap entry and commercial link on the deployment candidate. A build does not establish public availability, booking capability, payment acceptance or external indexing.

## Review evidence

![Proposed myUNO lockup in Golos Text](myuno-evidence/myuno-logo.svg)

The open U, wave and sun use the product's lagoon and warm accent colours. The wordmark uses the bundled [Golos Text](../src/fonts/LICENSE). The [standalone mark](../public/myuno.svg) is the favicon. The tagline is **Make life abroad feel local.** The header uses only the compact lockup. See [mobile About in English](myuno-evidence/about-en-390.jpg), [mobile About in Russian](myuno-evidence/about-ru-390.jpg), [desktop About](myuno-evidence/about-en-1440.jpg), [Pavel](myuno-evidence/about-pavel-ignatev-en-390.jpg), [owner intake](myuno-evidence/owner-en-390.jpg) and [management intake](myuno-evidence/managed-en-390.jpg).

### Information architecture

Five public paths share a single versioned copy model and common server-rendered markup. Add `?lang=en` or `?lang=ru` to each. Other interface locales fall back to English for these articles. Only actual EN and RU articles have language alternates. Founder and organization identities have stable linked-data IDs. The founder's visible profile and LinkedIn link match the Person record. Verification-dependent biographies, appointments and portraits are excluded. The story and mission live inside About. Shorter profiles resolve to anchors on Team.

| URL | Reader question |
|---|---|
| `/about` | Why was myUNO created in Phuket and what can I do here? |
| `/how-it-works` | What does a request mean and what should I check before paying? |
| `/about/team` | Who handles the resort, residential operations and property investment? |
| `/about/pavel-ignatev` | Who founded myUNO and where can I check his public professional profile? |
| `/about/trust` | Who hosts my stay, who operates the property and how do I get help? |

The answers, clear headings, internal links, visible bylines, localized page metadata and machine-readable relationships help search engines and answer systems interpret the site. No search placement, indexation or AI citation is guaranteed.

### Supply and host responsibilities

1. An owner or manager follows their own link from About or How it works. Managers use the existing property-owner capability with the management marker. Sales and developer applicants see their own preparation lists. No new permission or parallel partner store is required.
2. A reviewed applicant can submit property details through the existing studio. Each separately rented unit has its own code, rates and calendar. Bulk entry currently supports up to 20 at a time. The larger-portfolio link requests staff assistance.
3. The agreement and supplier remain associated with the listing. Guest-facing myUNO hosting and enquiry access are separate. New property questions created in this UI do not assign the supplier as the thread recipient. Supplier operational booking privileges and previous threads retain their existing behavior.
4. The existing CRM intake handles the first message. Property follow-up alerts without a supplier recipient use the verified operator lookup. Live notifications depend on the server listener, Firebase Admin configuration and a verified, enabled operator. The UI is not a server-side prohibition against other clients explicitly creating targeted enquiries under the existing rules.

### Local checks

Run each emulator command in a fresh demo process with no real users or orders. The official Firebase agent skill was unavailable here. These checks used the Firebase CLI, the project's own tests and local Chromium.

```sh
npm run lint
npm run build
npm run test:studio
node --import tsx --test tests/stayHost.test.ts tests/guestThread.test.ts tests/complexAudit124.test.ts tests/locale.test.ts tests/partnerPath.test.ts
node --test tests/release.test.mjs tests/seo.test.mjs tests/marketAccept.test.mjs tests/recoveryEvidence.test.mjs
node scripts/accept-local.mjs
export CHROMIUM_PATH=/usr/bin/chromium
node tests/about.browser.cjs
node tests/homeRails.cjs
node tests/mobileTop.cjs
firebase emulators:exec --config firebase.direct-test.json --only firestore,auth --project demo-onestop "node --import tsx --test tests/rules.test.ts"
firebase emulators:exec --config firebase.direct-test.json --only firestore,auth --project demo-onestop "node tests/owner62.mjs --management"
firebase emulators:exec --config firebase.direct-test.json --only firestore,auth --project demo-onestop "node tests/owner62.mjs"
```

- Typecheck and production build passed. Vite still warns about large chunks and modules imported both statically and dynamically.
- Studio reported 778 passes. Focused client checks reported 38 passes and release/SEO checks 17 passes. Groups overlap. Anonymous requests to the built server returned one heading and the page graph at all ten localized paths, with HTTP 200 for the icon. The concurrency probe completed 160 requests.
- Chromium checked the five information pages in both languages at 320, 360, 390, 430 and 1440 CSS pixels. It checked Back, Forward, direct loads, reload, locale changes, focus, redirects, canonical links, attribution and partner routes. Homepage tests also passed at 768. These are local browser checks with the live APIs disabled.
- The Firestore rules suite passed 89 tests against the latest main test file. Both mobile property flows passed all nine logged checkpoints, including publication of two rental units, calendar separation, the myUNO host, a signed-in guest question and read attempts against the same new thread. Guest and administrator received HTTP 200. The submitting supplier received HTTP 403. Actual user identity, live e-mail, SMS, WhatsApp delivery, payment and a production sale were not exercised.

### Before rollout

Review the proposed branding and editorial gates above. Configure the canonical HTTPS origin in `APP_URL`, check that the published database readers can build the sitemap and serve the server bundle behind the public URL, confirm `VITE_CONTACT_EMAIL` if email is offered, verify the operator account and check a real test enquiry with permission. Confirm live localized URLs, share previews, robots and sitemap on that origin before requesting indexing. Preserve earlier identifier and merchant exceptions. This branch does not deploy, merge or change Firebase rules.
