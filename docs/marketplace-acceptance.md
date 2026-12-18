# Marketplace acceptance register

[План запуска и реестр исполнения](launch-plan.md) · UX, привлечение партнёров, публикация и коммерческий старт.

## Supply and demand onboarding after `e8d0d52` · 16 December 2026

[Audit, screenshots, supplier playbook, metrics and next launch gates](onboarding.md). This section tracks development readiness. Public capacity, provider response and commercial conversion require pilot data.

| Launch work | Verified locally | Still open |
|---|---|---|
| S02–S05 · acquisition, application and review | 16 specialties under four application paths. Links support six languages. `supplier81.mjs` exercised validation, duplicate prevention and retry. `partner61.mjs` passed CRM assignment with follow-up, review, provider role, pending service, explicit agreement link, moderation, guest visibility and search filters. `supplyIntent.browser.mjs` covered revisions, explicit draft recovery and account changes. | Review partner terms and onboarding with Thai operators. Preview links depend on preview access. |
| S06 onward · first listing and agreement | `partnerWorkspace.test.ts` covers all 16 routes and guards. `partner61.mjs --operator` exercised application, approval, experience draft, review, public visibility, and car and yacht resubmission. `partnerActivation.browser.mjs` checked queue filters, manual transfers and stale data at 320, 390 and 1440 px. | Manually verify each real supplier, permission, contract and first bookable offer. No automatic grant from an invite. First publication time remains unknown. |
| Guest entry and enquiry | `onboarding.browser.mjs` ran against isolated Auth and Firestore. Checked anonymous plan, return, budget in monthly search, yacht entry, admin links and Thai flower catalog. `market60.mjs` covered public browsing, filtering and partner navigation across eight widths. `portfolioEntry.cjs` passed at 320, 390 and 1440 px. | Real device and popup behavior, copy review and verified first replies in each region. |
| Explicit guest send | `requestSignIn.browser.mjs` replayed five enquiry flows with React and synthetic Auth and CRM responses, including cancellation and identity reset. | Provider delivery and native checkout still need separate acceptance. A request remains unconfirmed. |
| Data and revenue | 188 Firestore tests passed with the runtime budget guard. Fresh admin, partner status and booking cases covered link authorization, stale recipients, suspension and an unchanged 18/82 split on a 100 USD test invoice. | Platform-managed charter payments require the default rate. Custom overrides can block settlement, and the panel warns the operator. Validate real payment, refund and payout channels before launch. |
| U21 · funnel | Analytics tests check allowed fields and first-choice cohorts. Dashboard smoke covered CRM, dispatch, commission and refunds. | Same-session submissions give a directional measure. Reconcile against verified business records. |

TypeScript, release build, `npm run test:studio` (775 tests), `npm run test:onboarding:ui` and `node scripts/accept-local.mjs` passed. The release checks also passed 16 metadata and release tests, `homeRails.cjs` and `mobileTop.cjs`. The local release check made 160 requests at concurrency eight. The tested source fingerprint was `9c190f3ab030cc26bff18f678cd81f24dc0de6c63bc41226f556e215068c1281`. The standalone rules estimate was 234,849 bytes before the safety allowance. A local check cannot guarantee Firebase publication. No live deploy, permission change, invitation, payment or booking was made.

## Admin and four remaining development scenarios after `49be492` · 16 December 2026

[Admin walkthrough, operating model and screenshots](admin-panel-audit.md) · [Updated development scorecard](studio-nine.md). The four revised scores reflect demonstrated recovery paths. Customer conversion, deployed permissions, real inventory and staff sign-off are separate gates.

| Area | Evidence on synthetic data | Remaining live acceptance |
|---|---|---|
| Experience proposals | Two accounts in Chromium at 360 px. The supplier changed the route and child price. Guest returned to the same thread, dismissed confirmation, then accepted only the current USD 235.50 quote. Transaction validates the parties, expiry, capacity and current agreement. | Verify real supplier deadlines and stock before confirming a reservation. Existing free-text requests remain manual. |
| Partner publication | Agreement-specific pause and resume with a reason, private audit log and revision check. Emulator policy rejects new linked requests and publication. Accepted work, prior fees and unrelated entries remain intact. A 68-character agreement ID fits the mobile dialog. | Reconcile existing links, permissions and unlinked offers with actual contracts. Published cards remain visible during a pause. |
| CRM and shifts | Admin changed the responsible person, action and local deadline with a single history entry. A non-housing booking is accessible from the enquiry. Layantara manager and CRM move together, including an internal notification. Closing an ordinary case does not submit a draft. | Verify real staff grants, shift acceptance and external delivery. The existing 30-message limit and the separate sales assignment remain. |
| Source quality | Private versioned evidence per listing, destination and use. Verified save, reload, duplicate protection, review history, revocation and changed listing state. The combined admin test completed with a clean emulator shutdown on rerun. | Operations must check the actual references and permission dates. The tool flags stale or missing evidence for review and does not change publication. |
| Finance and queues | Booking reviews count all local verticals. Payout and refund periods remain distinct. Partial credits use their own UTC event month. Unverified totals are hidden. | Match the source ledger, real receipts and regional access before launch. |

Local build `ab44895d4475` passed `npm run check:studio` with groups of 166, 362, 74 and 135 tests (737 executions, possible overlap) and 160 loopback requests. The Firestore suite passed 188 tests with the expression-budget check. Local compiler output was 233,917 bytes. Applying the repository's 1.015 factor gives an estimated 237,426 bytes, below the 245,000 budget but within its warning band. This estimate does not prove deployment. The admin Chromium test traversed 18 standard sections at two widths and verified an order link, Escape, confirmation focus and shift persistence. These targeted browser tests ran separately from the rest of the journey command. The seven regional CRM counters, offline recovery and idle access revocation passed on `demo-subscriptions125` with 267 records in each of five queues. Separate emulator checks passed all 50 direct-order, role, Layantara and recovery scenarios. The 22 Vite browser tests passed. The separate production-only Lifestyle metadata check passed with a locally built server. The full `test:e2e` runner passed the additional shop routes, marketplace choices, housing layouts, 12-route phone and desktop matrix, resort lookup timeout and manual retry.

## Studio validation after `0c77299` · 16 December 2026

[Current scorecard, operator instructions and remaining acceptance](studio-nine.md) supersede the older snapshot for these scenarios. This is local development evidence. Preserve the broader release gates below.

Run `49713913339` on the previous main stopped when the emulator Listen transport returned an oversized message during the inventory scan before moderation. The same failure reproduced locally. `tests/unitConcurrency.test.ts` uses distinct clients for importer and reviewer. Only after that specific SDK event and an offline preflight error can the test reconnect once. It verifies the submission remains pending, uses the original reviewed version and adds a fresh concurrency case so five full races still have to pass. Duplicate units, permissions, version conflicts, missing links and repeat import counts retain their assertions. The isolated rerun exercised this recovery and passed all 14 checks. The full rules group then passed 185 of 185 checks in 21 suites, including the original race without recovery. Production authorization and transaction semantics are unchanged by this test adjustment.

The local production build `da31a397bdc2` passed `check:studio` with 714 test executions and 160 loopback requests. The full Vite browser run passed 22 checks plus the route, marketplace, housing and resort follow-ups. The separate local production-server check passed the remaining Lifestyle metadata scenario. After correcting registry-backed shop routing, four focused browser scenarios passed again. The separate `tests/market60.mjs` emulator run passed empty and published catalogues, all four partner entry points, eight widths, saved items, recommendations, custom experience reloading, service and experience drill-down, and return position. A registry ID is preserved during initial loading. Only active groups belonging to the current marketplace supply custom shop labels.

| Scope | Evidence | Remaining boundary |
|---|---|---|
| U01–U05, U11–U12, O04–O06 | `resortHandoff`, `serviceCheckout` and `legacyServiceSettlement` check stale terms, group quote invalidation, manual handoff and multi-day rental protection. The mobile and desktop run covered navigation to all primary sections, filters, shared links, transfer drafts and manual resort retry. | Reconcile live villa stock and quote changes with the resort. Check real fees and supplier response times. |
| U06–U08, O06 | `guestConversation.mjs` verifies restaurant replies, private buyer criteria, two resale threads, withdrawal and restoration. `assignmentChannels.mjs` tests both seller channels under one project. The owner offer produces one enquiry, one deal, one investment lead and no booking or invoice. | No live assignment was supplied. Verify owner authority, outstanding payments, consent, transfer restrictions and fees per listing. |
| U15, U20, O09 | Public emergency links, property search recovery and mobile layouts exercised in Chromium, WebKit and Firefox at 320, 390, 768 and 1440 CSS pixels. No live calls. | Confirm routes, number ownership and handoff on real devices. |
| S01–S14 | 40 isolated supplier tests, including lifecycle, import and publication. Rejection feedback, ownership transfer and scope of withdrawal are distinct operations. | Full account suspension and historic authorization evidence remain open. |
| O01–O03, O10–O11 | 32 CRM and concurrent-edit tests, 57 direct order and settlement tests, 79 reservation, payment simulation, ledger and recovery tests, 89 Firestore rule checks. | Validate staff shifts, external delivery and bank reconciliation separately. |

## Destination architecture and assisted sales

See [the product scorecard and owner acceptance plan](product-architecture-9.md) for the changes based on revision `2b26358`. This iteration keeps four consumer entry points, a separate purchase journey and the existing catalog IDs. Commercial acceptance remains open.

| Evidence | Verified locally | Still required |
|---|---|---|
| U01–U03, U06–U08 · fulfillment | The managed apartment and resort paths distinguish request-only inventory, review price changes and separate an enquiry from a confirmed booking. `tests/guestConversation.mjs` exercises a restaurant conversation, private buyer criteria and two separate resale viewing threads without invoices. | Real provider reconciliation, contact resolution, ownership of each request and public release checks |
| U04, U10–U12, U15, U20 · browse | `tests/architecture9.cjs` checks buyer context on reload, back navigation, both resale searches, assignment isolation, public assistance and mobile navigation at 320, 390, 768 and 1440 CSS pixels. `tests/managedJourney.cjs` covers rental dates and return to filtered results. | Native-device checks and measured completion with customers |
| S01–S14 · supply | Partner permission collection is an existing business process. Technical checks distinguish accounts by destination and activity, separate staff notes and validate linked suppliers before new commitments. | Inspect historic links and notes, verify unlisting and invitation scope with each role |
| O01–O11 · finance and CRM | Isolated receipts, reversals, mixed baskets and fractional fees are covered. Direct partner, offline and sale events are distinguished. | Full reconciliation, response deadlines, real payment rails and external delivery |

## Active scope — AI Studio, concierge-assisted operation

This section governs development priority and acceptance. The historical 14 P0 and 20 P1 rows below retain evidence and broader requirements. Do not count them as 34 current launch defects. The rows here are acceptance criteria, all pending a consolidated end-to-end run. Record failures by route and revision. Deferral is not completion.

### P0 — data integrity and fulfilment

| Gate | Evidence required in AI Studio or isolated emulators | Original references |
|---|---|---|
| A0-1 Catalogue | Publish, edit and withdraw an offer as permitted staff. Search, cards, detail and deep links agree on IDs, publication, unit, parent project, category, currency and price unit. Dual rent/sale uses one property with separate terms. Distinguish loading, empty and error. | P0-10, P0-12, P1-11 |
| A0-2 Requests and CRM | Submit twice including retry after lost response. One request, one linked client and commercial opportunity, with source, supplier, selected options, dates, party, currency, quote and conversation preserved after reload. Distinct requests remain distinct. Operator receives an in-app alert and can find unassigned requests. | P0-05, P0-06, P0-07, P1-16 |
| A0-3 Booking | Recheck known inventory, terms and price before confirmation. A changed quote requires guest review. Unverified external availability stays on request. Test competing confirmations, cancellation and date release for platform-managed inventory. Never label a request as paid or booked. | P0-04, P0-08, P0-09, P1-01–03 |
| A0-4 Operator and supplier | Assign/reassign a manager and supplier, record manual contact, supplier acceptance or refusal, alternative and expiry. Send offer, capture guest decision, confirm only after allocation and applicable terms, then fulfil or cancel. Verify timestamps, actor, outcome and consistent guest, CRM and admin history. Block invalid transitions and duplicate confirmations. | P0-06, P0-09, P1-04–10, P1-18 |
| A0-5 Finance | Test with fixtures. Reconcile supplier net, markup, agreed gross, currency, adjustments, amount due, earned commission and reversal per order. Separate quoted, confirmed, collected and earned amounts. No income on inquiry or duplicate events. Check totals by customer, vertical, supplier, service and unit. | P0-08, P0-11, P0-12, P1-15 |
| A0-6 Permissions | Guest, assigned operator, unrelated supplier and admin must see only authorized records and actions. Verify denied reads and writes, including direct URLs. Keep internal costs and private notes out of guest responses. | P0-03, P0-13 |

### P1 — usable workflows

| Gate | Evidence required | Original references |
|---|---|---|
| A1-1 Discovery | From home and direct URL, open each dedicated storefront. Verify search, category filters, clear, matching counts, back navigation, scroll and restored selection. | P1-02, P1-13 |
| A1-2 Details and forms | Verify relevant photos, units, inclusions, conditions, dates, cancellation, price basis and a clear request action. Preserve safe draft fields through sign-in. Validate required data before handoff. | P1-01–12 |
| A1-3 Operations | Filter inbox by owner, supplier, due date and status. Surface overdue, failed and unassigned requests. Verify manual follow-up, guest reply, dispute and cancellation history. | P1-16–18 |
| A1-4 Presentation | Mobile and desktop. Check readable labels, keyboard, no clipped controls, language and currency continuity through the guest journey. Suppress duplicate or unrelated upsells. | P1-13–15, P1-19–20 |
| A1-5 Reporting | Filter by period and vertical, drill from totals to the source order and CRM client. Show missing cost separately from zero. Compare like currencies or record the conversion rate and date. | P1-15, P1-16 |

### Integrated candidate after 97497ec — local evidence

The evidence below covers specific acceptance paths. Full AI Studio preview and supplier acceptance remain unverified. Keep each parent gate partial until the remaining scenarios pass.

| Gate | Implemented and checked locally | Outstanding evidence |
|---|---|---|
| A0-1 | Federated search uses a single eligible unit for capacity and nightly price. Sold investments, rejected properties and exhausted units are excluded. Managed request-only stays omit a numeric price. | Publish, edit, withdraw and inspect stale detail links as staff in preview. |
| A0-2 | Intake now handles a first snapshot containing follow-ups. Replay cannot mark a read notification unread. Emulator recovery tests cover six commercial types, one contact, distinct opportunities, concurrent retry and history. | Verify actual preview listener, manager delivery and replies after reconnect. |
| A0-3 | Property orders keep property identity when catalogue IDs collide. Firestore tests cover withdrawal, holds, capacity, cancellation and stale resort actions. | Competing external updates and operator amendment through guest readback. |
| A0-4 | Commercial CRM stores manual supplier, reply outcome, conditions and expiry with revision history. No automatic guest confirmation. | Operator-to-guest offer acceptance, refusal, expiry and fulfilment for each vertical. |
| A0-5 | Duplicate accounting links flagged across reporting periods. Receipts remain separate from commissions and missing costs. | Reconcile actual preview transactions, reversals and currency conversions per channel. |
| A0-6 | Disabled and deleted accounts denied by authenticated API. Guest denied internal opportunity read. Message notification previews omit private text. | Verify all delegated supplier roles and server identity permissions in preview. |
| A1-1 | Search and reset tested on phone and desktop, including deep links, Back, Layantara, rentals and sales. | Full destination and scroll restoration matrix. |
| A1-2 | Shared stay controls validate dates and party. Mobile quote test verifies both transfer legs at 40% markup (980 + 6300 = 7280 THB). | Safe sign-in restoration for all request types. |
| A1-3 | Operator filters by manager and supplier outcome with expiry and history. | Follow-up queue through escalation, dispute and closure. |
| A1-4 | Shared storefront search clear button, Escape and focus. Flower and yacht mobile checks, home and guides at eight widths. | Other languages, currency handoff and physical-device review. |
| A1-5 | Supplier breakdown, customer order filtering, receipts and missing-cost filter in Unit Economics. | Cross-check source orders and CRM customer links in preview. |

Preview dependencies — sync the matching Firestore rules for the CRM handoff field before testing writes. Server intake requires the Firebase Admin runtime and access to the intended database. Revocation checks require firebaseauth.users.get. Git sync alone changes none of these settings. Production remains separate.

Local run — npm run check:studio (163 search, 354 domain, 72 server, 28 focused tests and 160 loopback requests). Ten additional emulator tests across CRM, session, property inventory, intake, Layantara and delivery. Browser suite passed 21 with one production-only metadata test skipped. Follow-up storefront scripts passed. Browser run preceded the last request-only rental search change, which has unit coverage.

### Guest UX follow-up after db42626

| Scope | Evidence and limits |
|---|---|
| UX-01, 02, 06, 08, 12 | RequestReceipt links saved enquiries to their exact thread. Direct experience bookings without a conversation link to trips. Guest threads distinguish enquiry and booking state. The two-account restaurant test follows the link, confirms as manager and verifies the guest follow-up after reload. Guide flower and restaurant tests compare URLs with written IDs. Other verticals require individual confirmation. |
| UX-03, 11 | Compact retry notice, separate missing and empty sale data, reference projects and emergency contacts. Profile omits the secondary mobile grid. Test network isolation separately from an empty account. |
| UX-04, 07 | Guest message layout, short reference, protected scheduled chats, localized table protocol and common request titles. Free text is preserved. Other generated content still needs locale review. |
| UX-05, 09, 10 | Shared responsive storefront controls and compact cards with vertical details. Outbound links include context where available. External chat replies are not synchronized. |

Local checks included 18 mobile request journeys and 21 browser smoke tests (production metadata skipped). The separate route matrix once observed no visible tours heading at 1440px during navigation. An unchanged repeat passed all 24 cases. Monitor for recurrence. The legacy enquiries76 selector targets a filter instead of a card. Use guideConversation for current guide forms. Public deployment was not tested.

### Acceptance run

Run `npm run check:studio` as a baseline. For each vertical exercise a successful manual response and a refusal or change with synthetic data. Record environment, revision, role, route, sanitized record IDs, expected vs observed totals and guest readback. Use pass, failed, blocked or untested per scenario. A local test alone does not prove AI Studio preview acceptance.

- Stays and Layantara — project, unit/category, dates, guests, nightly breakdown and policy. Example net THB 10,000 + 20% = THB 12,000, platform THB 2,000.
- Transfer — terminal, route, direction, flight if known, local time, passengers, baggage, seats and meeting point. Example net THB 500 + 40% = THB 700, platform THB 200. Both percentages are on net.
- Yacht, tour, event — vessel or program, departure, party, ticket type where applicable and extras.
- Restaurant, flowers — party and preferred time or bouquet, substitutions, delivery window and address.
- Vehicles, other services — pickup and return, driver requirements or service scope, location and agreed estimate.
- Real estate — project, unit, primary/secondary/assignment, consultation or viewing and lead outcome. Never create a stay or recognize a sale from an enquiry.
- Special situations — verified emergency contacts and safe escalation, minimal personal data. Do not delay urgent assistance behind checkout.

### Deferred work

Manual supplier confirmation recorded by an authorized operator is acceptable. Defer restaurant table optimization and queue automation, inventory ERP, automatic dispatch, ticket scanning, supplier APIs, OCR pipelines and automated campaigns. Preserve current stock checks, existing integrations and protections. If direct booking is offered, its inventory and authorization checks remain mandatory.

Stage B before public launch covers Cloud Run and public routing, deployed Firebase policies, live Reyaa sync, actual notifications and supplier reconciliation, real payment processing and refunds, monitoring, backup, restore and rollback (P0-01–14 live portions). Keep these separate from Studio development. No public release authorized by this checklist.

## Stage A — AI Studio development

Run `npm ci` then `npm run check:studio` with Node 22+ before syncing main. This checks types, builds the app, runs search, domain, server, transfer and flower suites and probes the built client/server on loopback. No cloud login, production deployment or data writes are required. Browser and emulator journeys remain separate CI checks. Compare the synced commit and verify the preview with its own Firebase configuration.

- P0-10 — mobile Chromium with Auth and Firestore emulators distinguishes an empty region from an interrupted catalogue connection and recovers on Retry. The test now targets the current status message.
- P1-08 — reject expired or impossible delivery days with no cutoff configured. Combine flower type and occasion. Supplier inventory and proof of delivery remain open.
- P1-09 — recheck Phuket pickup and return time at each step and return to scheduling if expired. Net × 1.40 applies to both legs, night rates and child seats. Missing Chalong van fare remains request-only. Live operator confirmation remains open.
- Other partial items below retain their functional scope. Complete the relevant admin, customer, order and CRM journeys before claiming acceptance.

### Stage A follow-up · 16 December

- P0-09 / P0-12 / P1-08 — direct orders and availability checks now compare bouquet quantities and ingredient limits against managed stock. Missing records remain unmanaged. Non-slot checks do not reserve inventory. Supplier fulfilment remains open.
- P1-09 — before moving to the enquiry, recheck each available transfer estimate, including baggage and overnight status. Changed or failed quotes require review. Offline requests carry no price commitment. This does not settle the fare or dispatch a driver.
- P1-20 — suppress duplicate offers for the guest’s linked non-cancelled transfer tickets. Unlinked requests, attribution and other pairs remain open.
- Local evidence — 602 tests across search, domain, server, flower and transfer suites. Chromium request journeys passed at 320, 390 and 430 CSS pixels, including the changed-fare case at 320. Synthetic loopback check completed 160 requests. No external bookings or settlements. Parent statuses unchanged.

## Stage B — public launch

Keep P0-01, live revision checks, deployed rules, real availability, dispatch, payment settlement and recovery evidence as launch requirements. A private Cloud Run 403 does not prevent Stage A. Git sync does not publish rules, secrets or scheduled jobs. Existing release controls and Layantara import remain separate.

## Release decision after 9d099ba · storefront audit

**Hold public release.** Historical assessment against the broader roadmap. Of 14 P0 items, 4 are blocked (01, 04, 11, 14), 3 passed locally and await live evidence (05–07), and 7 are partial (02, 03, 08–10, 12, 13). All 20 P1 items remain partial. This includes external operations and commercial acceptance beyond the storefront UI. No item was closed on a screenshot or a demo result alone.

| Plan area | Evidence from this pass | Required before full acceptance |
|---|---|---|
| Navigation and search | 12 direct pages at 360px RU and 1440px EN. Seven mobile photo routes, reload and Back. Search menu at 320/390/1440. Admin-edited and translated search labels matched in tests. | Deep scroll and return after login, browser history on devices, all six language journeys. |
| Filters and housing | Housing panels at seven widths. Layantara now times out to request-only after 12s and recovers on retry. Emulator checks exact holds and party limits. | Live Reyaa reconciliation, policy overrides, category inventory and price parity. |
| Yachts, tours and dining | Mobile emulator checks included yacht party limits, restaurant request for four at 19:30, confirmation and cancellation. Show VIP session for two reached CRM with no premature invoice. Ticket class limits now affect eligible sessions. | Real supplier seats, table assignment, charter contract, live holds and settlement. |
| Vehicles, flowers, transfers, specialists | Verified vehicle time URL restore, bouquet preferences and immutable calculated transfer details with separate driver notes. Legal and transfers opened at both widths. | Vehicle inspection and settlement, florist stock and delivery proof, signed fare register, professional assignment and delivery. |
| Admin, CRM and finance | 79 Firebase emulator cases passed including request idempotency, privacy, claims, commissions, receipts, refunds and review authorization. Fixed local test server port collision. CLI could not persist local config on exit. A focused eight-case repeat with writable XDG_CONFIG_HOME exited cleanly. | Production roles, readback, notifications, live business totals, payment webhooks, backup and recovery drill. |
| Launch | Public Cloud Run probes from this environment returned 403 on /, /api/release, /healthz/ and /phuket/experiences/yachts, 404 on /healthz. No IAM changes. Prior main CI failed at home/mobile tests. Corrected the stale nine-chip assertion to verify ten exact destinations. Local mobileTop and homeRails rerun. | Verify current GitHub CI, approval and release, anonymous/public versus private routes, source hash and deployed rules. |

Local checks include build, typecheck, 160 search, 354 domain and 72 server tests. Counts across suites may overlap. npm run test:e2e now also runs shopRoutes, marketChoices, housingPanels, shopMatrix and resortLookupTimeout. These five ran separately against the preview. tests/showHandoff.mjs requires the isolated firebase.direct-test.json Auth and Firestore emulators. P1-11/12 project sales and source ingestion, P1-17 emergency operations, and P1-18 dispute handling were not re-certified in this pass.


[Implementation specification](OneStopShop-AI-Studio-Implementation.md) · Continuation from main `81d1ca118b9fa2152ff23dc75fce068184107a7d`. This register travels with the candidate. No production data, credentials, traffic or active rules were changed.

## Owner repeat customers and volume

- Filter by earnings, repeat customers, supplier debt, review or missing financial posting. Repeat customers have at least two positive recognized orders under the same customer ID inside the selected cohort. The average excludes anonymous and non-positive orders.
- 17 focused tests and 2 Firestore emulator checks passed, including 5,001 distinct booking keys and regional isolation. Production volume and latency remain unverified.

## Local candidate · owner economics and property distribution

- Owner-only Business Results → Экономика заказов joins bookings, service tickets, direct orders and posted sale deals to the financial report. Filter by amount in USD, month, model, vertical and search. Rank groups by customer, offering, unit or payment channel and inspect orders. Existing CRM, customers, costs and reconciliation screens remain the write paths. No second ledger. Order enrichment pages by document ID in one read-only snapshot with a shared 20,000 source-document ceiling. Above it, only financial rows remain. Unlinked expenses stay separate. Commission is accrued income, not cash or net profit. Unknown prices are excluded from averages.
- Mixed rentals and sales share an identity. Check explicit channels, unit prices, withdrawn offers, HTTPS covers and owner re-review. Rental detail routing, retry, nightly metrics, admin history and CRM collision handling updated.
- Local evidence across iterations: 343 domain, 158 search, 34 booking, 184 rules, 7 owner/resort integration and 20 browser smoke checks passed. Browser checks covered eight widths with test data, including filtered order drill-down. No production parity implied.
- Open: deploy and verify rules and indexes, live availability and payment reconciliation per vertical, historical identity cleanup, volume above the shared cap, unallocated expenses and cancellation coverage. Earlier entries below record prior runs.


**Decision: hold public release.** Four unauthenticated probes to the numeric Cloud Run service returned 403 from the audit network. No live revision, calendar freshness, external message receipt or payment readiness is certified. Local pass denotes the named test scope only. Partial includes work still possible without credentials. Blocked identifies missing operational access, authoritative data or an external decision.

## Current P0/P1 regression pass

TypeScript and production build passed. Local runs passed 340 domain, 157 search, 18 focused, 14 release/SEO and four resort emulator cases. The 18-case preview browser suite passed. Separately verified the expanded baggage journey and an English/Russian eight-width keyboard scenario. Counts overlap. No external provider, live tariff or production traffic was exercised.

[Operator tariff setup and preflight](transfer-tariffs.md) describes the optional private configuration. A synthetic dated file passed on its covered date and returned nonzero outside its window. No supplier file has been bound.

## Previous homepage and marketplace follow-up

- Reviewed English homepage renders at 390 and 1440 px. Plain utility text, different section heading scales, inconsistent district spellings and mixed guide interactions made destinations hard to predict. The home sections now share the Golos Text section scale (22/28 px). Quick picks and district controls use 14 px semibold labels with 44 px minimum targets. Canonical names preserve stored IDs and do not rename businesses.
- Safety, Explore Phuket, district cards, practical guides and local rules use the same dialog. SOS and WhatsApp remain direct actions. The former generic help heading now names the free Phuket guides. Service shortcuts remain in the directory.
- Ten of 19 district articles have structured bilingual editions. Six relocation and living playbooks include searchable sections, tab-session checklists and links to Stays and specific services. Published overrides and withdrawals take priority. Remaining legacy Russian resources, other languages and supplier descriptions still require editorial review.
- Local evidence from this iteration includes 339 domain, 157 search, 15 focused, 14 release/SEO, 4 resort emulator and 18 Chromium preview cases passing. Suites overlap. The guide publishing scenario passed in the emulator including draft recovery, subscription, 19 photos, residence links and conflicts. After final edits the targeted Chromium journey passed at 360 and 1440 px including the Kamala transfer handoff. Offline availability fixtures cannot establish live inventory. Production build succeeded with a bundle size warning.

## Launch gates

| ID | State | Evidence and next action |
|---|---|---|
| P0-01 | Blocked | GET /, /api/release, /healthz/ and /phuket/experiences/yachts returned 403. Operator to compare authorized candidate, intended public domain, ingress, proxy and IAM. Keep admin authorization intact. |
| P0-02 | Partial | Release probe now checks 25 HTML paths, source identity, JavaScript and admin denial. Reject different JS entries across routes, HTML masquerading as JS, stale HTML and inconsistent readiness. Operator to compare deployed SHA, source fingerprint and traffic. |
| P0-03 | Partial | Property update and booking create checks reordered with all original predicates retained. Local Firestore and Storage suites passed. The baseline hit the 1,000-expression limit. Conditional checks now gate expensive validators. Denied writes still include evaluation diagnostics. Optimize and verify failure reasons, compiled size, named DB, bucket and deployed versions before release. |
| P0-04 | Blocked | Local calendar and tariff tests cover holidays, checkout and holds. Resort manager to verify source permissions, scheduler and current samples against Reyaa. |
| P0-05 | Local pass / live blocked | Emulator creates a linked request, rejects stale submissions and supports withdrawal. Run controlled guest request against designated live test inventory and clean up. |
| P0-06 | Local pass / live blocked | Resort integration and delivery tests cover CRM trail, deduplication, private costs and manager controls. Confirm live assignment, operator readback and guest reply. |
| P0-07 | Local pass / live blocked | Independent per-channel cooldowns, lease fencing, suppression after enquiry deletion and notification body cleanup. Simulated email 503, concurrent retry, no duplicate Telegram, guest access denied. Verify real sender bindings and receipts. Provider acceptance alone is not delivery. |
| P0-08 | Partial | Booking, ledger and Stripe emulator races cover inventory, cancellation, idempotency and replay. Rehearse staging concurrency and external-channel overlap. No remote sheet lock. |
| P0-09 | Partial | Recheck dated occupancy and reject excess party, changed selections and invalid charter quantity. Exercise a real supplier change during acceptance. |
| P0-10 | Partial | Rules and catalogue checks include demo isolation, withdrawal and stale cache. Audit every supplier deep link and financial entry point in staging. |
| P0-11 | Blocked | Settlement and configured card rail reported separately. Set REQUIRE_CARD_READY=1 on the market-accept.mjs CLI to require both. Webhook and refund simulations passed. Live provider approval and controlled settlement still required. |
| P0-12 | Partial | Supplier tariff data removed from public transfer module. Unknown fare stays on request. Operations must supply inventory, approved capacity and fulfillment ownership by vertical. |
| P0-13 | Partial | Emulator role tests, private quote and retry isolation. New resort notices omit contact and free-text previews. Legacy queue bodies clear on lease. Existing delivered copies need separate review. Audit production logs, exported data, tokens, all tenant boundaries and explicit denials without evaluation errors. |
| P0-14 | Blocked | No production restore or rollback performed. Operations to record backup versions, alert route, timed isolated restore and rollback rehearsal. |

## Product register

| ID | State | Delivered or verified | Remaining work |
|---|---|---|---|
| P1-01 | Partial | Dated category and villa capacity CSV with preview, source, revision and history. Shared partyFit on server and fit indicators in results. Multi-villa requests collect explicit allocation and check adults, children and dated limits per villa. Unknown capacity requires review. | Obtain verified policy rows, implement age bands and extra beds. Staff editor and mobile party split implemented. Test staff changes against approved rows. |
| P1-02 | Partial | Home and rental searches tested, party sent to availability API, guest-specific results, outside-calendar and quote-only messaging. | Nearest priced alternative within seven days for eligible Layantara short stays implemented. Remaining work includes full map/count parity, other properties, destination edge cases and live inventory comparison. |
| P1-03 | Partial | Existing shared stay controls, date transfer and inventory flows tested. | 33 overrides and recurring New Year/leap-day conflicts covered locally. Verify policies, amendments, live overrides, FX and complete sign-in recovery across accommodation types. |
| P1-04 | Partial | Ambiguous numeric and conflicting yacht rates rejected. Unpriced and removed routes guarded, single private trip enforcement, dedicated yacht route and preserved search case. | Optional services now support quote requests. Complete marina pricing, contracts, calendar reconciliation and supplier confirmation. |
| P1-05 | Partial | Family pricing accessible across experience paths. Group pricing and missing child rate tests. | Dated departure selection and stale checks implemented for enquiries. Request-only performance classes now recheck price and party limits before CRM submission. Operator inventory, seat allocation, issuance and replay-safe redemption remain open. |
| P1-06 | Partial | Seating preferences included in restaurant enquiry. Exact party/time filters tested. Managers can close dated shifts with server checks for active reservations. | Full shifts now offer a revalidated waitlist enquiry. Table planning, automated promotion and provider confirmation remain. |
| P1-07 | Partial | Paired local pickup and return dates and times. Late return routed to supplier quote. | Optional grace and hourly THB late-return estimate implemented. Full tariff settlement, inspections, driver documents and deposits. |
| P1-08 | Partial | Flower occasion, substitution consent and photo preference. | Local supplier cutoff enforced when configured. Verify actual stock, private photo delivery and proof of receipt. |
| P1-09 | Partial | Rate-limited POST /api/transfers/estimate returns public THB ranges only. Form falls back to enquiry on lookup failure. Bag count and independent quote for reverse leg with request fallback. 13 zones, overnight, seats, invalid inputs and missing tariff covered. | Dated private register and baggage checks implemented. Supply verified tariffs and capacities, confirm overnight terms and implement final acceptance pricing, dispatch and driver confirmation. Historic net values remain in internal documentation and repository history. |
| P1-10 | Partial | Service preferences captured in order/enquiry paths. | Versioned quote comparison, acceptance, expiry, provider matching and protected documents. |
| P1-11 | Partial | Eligibility filters remove ambiguous and unavailable units. Inquiry checks live unit mode and price. Editing restores canonical record. | Reconcile Sudara units, media rights, construction reports and availability with approved sources. |
| P1-12 | Partial | Developer source change preview, redirect restrictions and stale refresh controls. | Admin CSV/TSV preview supports applying reviewed USD changes to unsaved developer-only drafts with one-step undo. Automatic ingestion, OCR, import quarantine, scheduled monitoring and reversible publication. |
| P1-13 | Partial | Browser checks cover menus, deep-link categories and routing. | Complete all footer, Back and localized CTA permutations. |
| P1-14 | Partial | Added English/Russian resort admin capacity and tariff strings. | Complete untranslated supplier/admin, SEO and transactional text audit and professional review in six languages. |
| P1-15 | Partial | Locale-aware resort THB amount and explicit quote-only fallback. | Cross-currency checkout, receipt and rate timestamp reconciliation across all verticals. |
| P1-16 | Partial | Manager-visible delivery state and authorized retry. CRM queue and privacy emulation. Recheck consent, region, account and revision at delivery. | Live receipts, two-way external messaging, assignment and consent automation, admin publish/rollback coverage. |
| P1-17 | Partial | Official Phuket contacts prioritized, unsupported availability promises removed. | Five numbers checked against Thai Tourist Police directory on 14 December 2026. Verify on-call escalation and maintain review dates. |
| P1-18 | Partial | Blocked stale agreement acceptance after escalation, separated agreement from financial refund. Assigned coordinator can set next update time. Overdue queue and deadline validation covered by focused tests. | Mobile submission passed. Verify idle delivery, legacy deadlines, failed refunds and provider readback. |
| P1-19 | Partial | Phone and desktop Chromium checks and specialist navigation. | Home utilities and guide dialog passed keyboard and overflow probes at eight widths in English and Russian. Screen reader, hardware and remaining card coverage pending. |
| P1-20 | Partial | Confirmed guest can explicitly open an editable arrival transfer draft. One-time session data expires in 60 seconds. No booking is placed. | Suppress already purchased transfers, consent-safe attribution and other cross-sell pairs. |

## Operations notes

- Capacity policy rows are entered in Layantara management as `categoryOrVillaCode,startDate,exclusiveEndDate,totalPeople,adultLimit,childLimit,source`. Dates use YYYY-MM-DD. Use reviewed supplier evidence. Saving replaces the set. Export the prior values first. Never load synthetic tests into the live calendar.
- Capacity history and outbox fields are additive. No destructive migration. Keep the Sheets connector read-only. Retain the previous app and rules revisions together. A downgrade may stop enforcing the new capacity policy. Suspend affected confirmations during rollback and reconcile pending requests before resuming.
- Client now requires the transfer estimate API. Publish API and client together. During outage a transfer request is an enquiry only. Keep demo payments disabled. The public sales site is not approved for checkout by this register.

## Access and regression pass

Built source `55315c1ad7127c9a4e813d9559bb0d4b344b7a3b385cc3092716229c5c890581`. Keep public release on hold.

- P0-01/02. Both Cloud Run hostnames returned 403 at /, /healthz/ and /api/release. The workspace could read GitHub CI logs but received 403 listing Actions variables. No authorized Firebase CLI account or gcloud CLI was available. In authenticated Cloud Shell run `bash scripts/cloud-access-check.sh` from this checkout. Read-only diagnostic syntax and mock output tested. No live policy or traffic changes.
- P0-04/12. Google Sheets connector verified 39 active codes after AA to A13 normalization, 60 consecutive dates starting 2026-12-14, expected booking headers, eight matching categories and 56 positive rate cells. This checks source structure only. Compare occupied nights and turnover against the deployed API and verify scheduler executions and server identity.
- P0-06 and P1-16. Recovery revalidates source enquiry, identity, destination, stage and assignee. P1-03 adds tab-local 15-minute Layantara sign-in recovery with explicit review. Live OAuth and operator receipt remain unverified.
- P1-06/07. Waitlist requests and vehicle late-return estimates require supplier confirmation. P1-11/12 separates sale modes and adds conflict quarantine and immutable staging snapshots. Test live persistence and publication rollback.
- P1-18. [Private reminder job](resolution-reminder-job.md) built and unit tested. Deploy and verify scheduled execution before claiming idle delivery.
- Prior GitHub run 49293057209 failed search and catalogue tests. Updated selector dependencies, history and All-mode expectations. TypeScript and production build passed. Local passes by suite, with possible overlap, were search 157, domain 339, server 72, catalog53 16, units53 5, ops53 7, slots and resort 5, focused 27, release and SEO 14, Chromium 17. Cached Firebase CLI used for individual emulator suites after npm cache write failed. Full hosted CI and production acceptance remain separate.

## Previous candidate evidence

Candidate fingerprint `4e32650a5dc76c39d62080cb09b9b919cd46efd28d28ebba1c2942d76128fabf`. No live authorization, payment, supplier update or public rollout performed.

| Scope | Local evidence | Still required |
|---|---|---|
| P0-03/13 | 184 rules and 33 booking tests passed. Zero expression-limit diagnostics. CI budget check rejects prior warning log and command failures. | Generic denial diagnostics, deployed rule size and authorization audit |
| P0-04/06/08 and P1-16 | Concurrent import initially failed with a closed transaction. Same-reservation writes now run in sequence per worker. Transactions reject stale sync leases. Four focused emulator cases passed. The full rerun passed all 74 ledger, payment, slot, stay, resort and retention checks. Server recovers verified manager assignment without overwriting manual assignments. | Multi-worker live validation, scheduler, role assignment and receipts |
| P1-01/19 | Dated per-category and villa exception editor with preview and draft undo. Mobile browser allocated 4 adults across V1 and V7 and removed one villa. Four search pages checked for overflow and visible search at eight widths. | Staff editor browser acceptance, hardware, screen reader and full card checks |
| P0-09 and P1-05/08 | Tour selection checks current registry and requires confirmation for scheduled trips. Flower cutoff applies in destination time and is checked on reservation and financial paths. | Supplier data, ticket inventory, redemption and fulfillment |
| P1-11 | Sudara price and terms freshness, comparison and assignment guidance. | Source reconciliation and rights |
| P1-18 | Resolution Center emulator and 360px submission passed, including concurrent deadline workers producing one private reminder. | Warm-server polling and staff-list catchup cannot guarantee exact delivery during scale-to-zero. No legacy backfill. |

Additional checks passed including TypeScript, production build, 105 focused tests, 14 release/SEO/recovery tests and 17 Chromium fixture tests. The browser run used isolated local APIs and preceded the server-only sync correction. Separate [authentication assessment](firebase-authentication.md) documents proposed email links, with no provider changes.

## Prior candidate evidence

Build fingerprint `0a4b0e75e60bc570fd098825b5ffc8685a9013abff14e478f212b49d6972e040`. Public release remains on hold. No Cloud Run traffic or active rules changed by these checks.

- P0-01/02. The public numeric service returned HTTP 403 for /api/release. Acceptance scripts check K_REVISION before and after probing routes and check the 100% traffic target. Validate IAM and intended public ingress in the operator project before cutover. No local gcloud available.
- P0-03/13. Booking suite 33 passed without expression-limit log lines after the previous 12. Emulator reloaded the property rule edits during this run. Verify compiled bytes and rejection causes on staging before approval.
- Final isolated rules, unitConcurrency, catalogAccess, resortDelivery and layantara.integration selection passed 126 tests with zero expression-limit log lines. Generic evaluation errors on some rejected writes remain open.
- P0-07. Brevo and Telegram acknowledgements now require provider IDs. Stored privately with bounded retry timing. Check actual recipient delivery externally.
- P1-02/04/09/12/17. Recheck alternate dates before requesting. Yacht extras require a supplier quote. Transfer return fare is calculated independently. Inventory editor rejects unsafe rows and only updates selected draft units. No persisted rollback or live provider claims.
- TypeScript and production build passed. 94 focused domain tests, 14 release/SEO/recovery tests and 17 Chromium fixture tests passed. Chromium included THB 980 outbound plus THB 6,300 overnight return and THB 7,280 in the enquiry. Preview preceded the property editor prop correction and final release metadata. The admin import UI still requires browser acceptance.

## Earlier evidence at b84a133

Production build source fingerprint `0ebe3e63a936607c24e896568e01e3bc76c814acaf665ec2ed11cc86bb4f5be8`. TypeScript and build passed after correcting component prop types. Release tests initially detected the stale local bundle and all four passed against the rebuild. Large chunk warning remains.

- Chromium fixture suite passed 17 tests. Airport transfer form checked for horizontal overflow, visible primary action of at least 44 px height at all eight specified widths and keyboard return toggle. No hardware or screen reader verification. Browser bundle preceded two type-only prop annotations.
- tests/slots71.test.ts passed on isolated Firestore and Auth emulators. Covered closed shift exclusion, protection of existing reservations, pooled delivery and CRM consistency. The emulator logged transaction lock contention during the race.
- Focused selection below plus diningShifts and resolutionDeadline passed 87 tests. Booking emulator passed 33 with 12 log lines indicating expression limits. No budget improvement claimed. Ledger/Stripe/stay/retention/resort selection passed 73.
- P0-14 operator procedure. Keep evidence outside Git. Use the field layout in tests/recoveryEvidence.test.mjs. Export a verified backup and record ID, UTC completion and count. Restore only into an isolated project, compare counts and check protected records under representative roles. Rehearse revision rollback to 100% in staging, verify readback, trigger an alert and verify the next scheduler success. Record residual risks and owner. Run `node scripts/recovery-evidence.mjs /path/to/redacted-record.json`. This checks consistency only. Synthetic evidence test passed. No actual recovery, remote IAM, production alerts or provider callbacks verified.
- Booking.com room-search fields and Trip.com rental guidance informed the occupancy and timestamp review. Real Estate Agent comparison guidance informed inventory reconciliation. No partner data was sourced through these tools. Approved inventory, local capacity evidence and verified rates remain authoritative.

## Previous pass evidence (e2f5e38)



Source fingerprint for the compiled candidate: `9b58ac40ce0bf854eef34ef14be4becd39f7944beda8e7ee725b5b42c9db2bb5`. Use the repository runtime, installed dependencies, Java and Firebase emulator tools. Run isolated suites sequentially where ports collide. Do not point tests at production. Counts are per run, not a deduplicated total.

| Check | Result | Scope |
|---|---|---|
| npm run lint, npm run build, git diff --check | Local pass | TypeScript, production bundle and whitespace. Large chunk advisory remains. |
| tests/e2e/smoke.test.ts | 16 passed | Chromium using a local Vite fixture build with local API stubs. Includes phone/desktop navigation, guest/date Back and reload, Layantara lookup and single-use transfer draft. Real providers were not contacted. |
| tests/bookings51.test.mjs | 33 passed | Firestore/Auth, demo-bookings51. Hotel, condo, villa and resort inventory including concurrency, cancellation and reuse. See expression warnings above. |
| Firestore suite listed by test:rules | 184 passed | Emulator during integration. Ran across the property predicate reorder. Repeat on staging before publishing rules. |
| tests/storage.test.ts | 3 passed | Local storage rules runtime |
| ledger, stripe, stayAvailability, layantara.integration, resortDelivery, retention | 73 passed | Firestore/Auth emulators. Includes synthetic outbox failure, unauthorized retry and recovery. |
| Focused domain suites | 79 passed | Exact selection below |
| tests/release.test.mjs and tests/marketAccept.test.mjs | 4 passed | Simulated readiness, stale builds, anonymous admin denial and deep links |
| Compiled dist/server.cjs | Local pass | Connected to demo Firestore/Auth. checkMarket returned storefront true, 14 HTML routes, settlement false and cardConfigured false. POST estimate returned THB 980 for zone 0 van with five guests at 13:00, HTTP 400 for nine, null price for daytime Chalong van. A prior attempt with unreachable emulator ports could not start because startLedger awaits Firestore. |

```bash
npm run lint
npm run build
node --test tests/release.test.mjs tests/marketAccept.test.mjs
node --import tsx --test tests/{resortCapacity,airportTransfer,fulfilment71,layantara,projectShowcase,heroSearch,search,vehicleRental,vehicleTerms,tourPrograms,flowerSelection,diningSearch,yachtOptions,storefrontSearch,shortStaySearch103,developerSources,localMarkets69,storefront,crmMarketing,guideCoverage83}.test.ts
npm run test:rules
npm run test:storage
npx firebase-tools@14 emulators:exec --only firestore,auth --project demo-bookings51 'node --import tsx --test tests/bookings51.test.mjs'
npx firebase-tools@14 emulators:exec --only firestore,auth --project demo-onestop 'node --import tsx --test --test-concurrency=1 tests/{ledger.test,stripe.test,stayAvailability.test,layantara.integration,resortDelivery.test,retention.test}.ts'
npm run test:e2e
```

The commands are repository equivalents for reruns. This run used isolated custom emulator ports, cached CLI and Chromium against a loopback preview. The browser transfer fixture invokes the server calculation in the test runner. The separate compiled endpoint check verifies actual HTTP behavior.

### Traceability to acceptance cases

- A01–A05: browser lookup, date preservation and capacity tests. Allocation added in continuation. Full browser split and alias/region matrix pending.
- A06–A10: rate, inventory, transfer and ledger suites. Real supplier races and distributed holds are unverified.
- A11–A14: resort integration and outbox checks. External confirmation, reference reconciliation and cancellation need controlled supplier acceptance.
- A15–A20: outage labels, mixed cart, yacht navigation, property routing, admin settings and stale catalogue checks. Full language matrix and admin rollback drill remain open.
- A21–A24: synthetic import and consent checks, assistance and settlement guards. No live emergency dispatch or rollback drill.

Next engineering priorities are eliminating rule-budget denials, browser verification of villa allocations, closing specialist fulfillment gaps and automating safe source reconciliation. Live sign-off belongs to the release operator, resort, finance and provider owners.

### Managed stay enquiries — local verification

- CRM inbox and linked deal views derive unit, arrival, departure, nights and party from the existing enquiry. No extra booking, deal or inventory hold is created by this display change.
- TypeScript and production build passed. Firestore emulator on loopback passed 32 CRM tests. Re-ran all 15 newCrm cases with a synthetic D201 enquiry, three guests, two nights. Admin retrieval, guest reply, unrelated-user denial, retry and closure passed. This covers the service and rules, not a signed-in production browser submission.
- P0-01 and P0-02 remain open. Anonymous requests from the test environment to the numeric Cloud Run root and the alternate service URL with tab=stays&apt=D201 returned HTTP 403. Verify the intended public origin and deployed fingerprint before claiming live delivery. Production rules, manager notifications and supplier calendars remain unverified.

### AI Studio preparation — cross-marketplace regression

Scope is local. Public release is deferred. The implementation plan contains 14 P0 and 20 P1 entries. The evidence below advances individual criteria only.

| Register | Local result | Outstanding evidence |
|---|---|---|
| P0-06, P1-16 | Six commercial enquiry kinds now use the same intake eligibility as sales, restricted to new requests. Firestore emulator replay across a 100-document page boundary plus concurrent registration produced one contact, six assigned deals, six history entries, six notifications and six delivery tasks. | Live listener, verified manager identity, operator UI and external delivery. |
| P0-07 | Server startup checks the last 24 hours for missed new enquiries and runs a delivery queue pass. Existing markers prevent duplicate intake. Layantara's dedicated booking flow, private assistance and partner applications stay separate. | Older requests require reconciliation. Startup does not guarantee periodic delivery. No real email or Telegram sent in tests. |
| P1-02, P1-03 | On-request apartments check residence pool amenities. Pool selection is stored in the URL. Resort suggestions respect restrictive ownership filters. | Real inventory and supplier confirmation. |
| P1-15, P1-16 | Finance tests covered deposits, stored rates, zero commissions, duplicate receipts and unit economics. Unquoted enquiries start with zero deal amount and do not post revenue. | Real settlements, currency reconciliation and sign-off. |

Local counts: domain 346, server 72, search 158, CRM and notification tests 36, finance 36. Total 648 passed, zero failed or skipped, 608 distinct test names after removing elapsed times. Suites overlap. TypeScript and production build passed with a bundle size warning. No assertion of full marketplace or translation coverage.

Browser regression passed on Chromium at 320, 390, 768 and 1440 px with the remote catalogue simulated offline. Covered D201 gallery, pool selection, request dates, guest count, WhatsApp URL, reload and return to the residence. No external request was sent.

### Residence browsing and administrator calendar

- P1-02 / P1-19. Managed apartments group by canonical residence. B245 and 230 belong to THE BASE Cherngtalay (Sansiri). Multiple types are alternatives. Layantara is both a villa and hotel result. Project counts include managed apartments or villa roster plus eligible published unit summaries, matching known codes within a linked project. Rent and sale are independent totals. They do not guarantee availability for requested dates. Missing remote data is marked separately. Unknown or inconsistent codes still require reconciliation.
- P1-16. Administrator shortcut to the owner calendar. On-request units with no calendar show an explicit missing integration state. The read-only Layantara grid uses the existing calendar API in satang and refreshes every minute. It cannot distinguish blocked nights from sold nights. Linked platform units retain their existing booking drilldown and display configured nightly rates before stay-level discounts.
- Local acceptance. 183 catalogue, project and filter tests including emulator checks plus 6 host schedule tests passed. Guest flow in Chromium at 320, 390, 768 and 1440 px with remote catalogue unavailable. Administrator calendar component fixture at 390 and 1440 px verified 54 rows, B245 search, villa selection, rates and 503 handling. No authenticated production admin session, live supplier or apartment calendar verification. Build passed with the existing size warning.

### Managed inventory and compact home navigation

- Local checks: mobileTop.cjs (320, 390, 430, 768, 1440 CSS pixels, language and currency), managedCalendar.cjs (mock API, 15 apartments and 39 villas), managedJourney.cjs (guest selection and request form).
- managedStock.test.ts requires the Firestore emulator for transaction checks. Admin changes use a shared revision and history. Local date ranges exclude checkout. Removing a local block preserves partner occupancy.
- Apartment guest rates and villa net rates are separate. Short villa stays apply the existing 20% markup. Apartments without a complete rate remain on request.
- Pending production acceptance: deploy matching client and server, verify authenticated admin writes and public reads, compare with live partner occupancy. External apartment feeds have not been supplied.

### Managed calendar P0/P1 follow-up

- P0 scoped staff access and independent rights implemented. Emulator checks include cross-project denial, permission escalation, revocation before save, stale undo. Production access acceptance pending. No accounts provisioned.
- P0 apartment occupancy import implemented for complete interval replacements. Source feeds and automatic refresh remain open. Apartments stay request-only.
- P1 weekly villa revenue, RevPAR, commission and direct contribution require linked booking amounts and recorded costs. Daily comparison starts after deployment of the sync job. No backfill or apartment financial coverage claimed.
- P1 weekly tasks, local events, completion, inventory history and latest-revision undo implemented. No automatic staff assignments or event feed. Forecast uses Open-Meteo with a separate TMD link. Verify commercial provider terms and live API before launch.
- Local evidence: 45 tests across managedStock, layantara, HostSchedule and complexAudit124 including Firestore emulator. Chromium managedCalendar fixture at 320/390/768/1440. Production build and type check. No production writes.

## Mobile navigation and Layantara booking follow-up

- Local production build and TypeScript checks passed. Search suite passed 158 tests. The targeted resort, inventory and integration run passed 64 tests.
- Chromium mobile emulation at 320, 390 and 430 CSS pixels covered the homepage and two- and three-bedroom selection. tests/mobileResortJourney.cjs supplies synthetic search results, checks viewport width and verifies that WhatsApp is reachable with the selected villa and total. No message is sent. Back navigation restored horizontal offsets in the tested rails. Vertical position can shift as content loads.
- The nightly partner grid covers stays of 1–29 nights. Rate periods in `commercialTerms/layantara` (staff admin) optionally replace the verified schedule with a list of {from, until, column} windows; `until` is exclusive and the column must be one of the seven Daily Net Rates labels. Gaps require a quote. Use explicit long-stay net rates for 30–365 nights. The public markup is the staff-set `markupPercent` in the same document; without saved terms all prices are on request. See docs/layantara-terms.md.
- Production acceptance remains open. Direct source checks found 39 active villas and 56 positive rate cells. The Cloud Run calendar returned HTTP 403. Verify live dates and totals against the sheets, then confirm authenticated request, CRM record and manager notification before sign-off.

## Booking UX follow-up

- Local build and TypeScript checked. tests/requestJourney.cjs runs offline Chromium at 320, 390 and 430 CSS pixels. It checks yacht and excursion request drafts, restaurant date entry, transfer steps and back navigation, rental pickup and airport flight details. No external message is sent. The 18 combinations passed.
- Search suite 158 passed. Transfer, vehicle, trip, supplier and tour tests 22 passed. Resort and inventory suite 64 passed. CRM suite including intake recovery 33 passed using local Firestore emulation where required. These suites overlap in scope.
- Additional checks covered mobile Layantara selection with fixture prices and the managed apartment journey. Service requests use the existing enquiry record and preserve specialist preferences in its message. Dates and guests are supplied as structured fields where available. A submitted request does not guarantee a reservation.
- Still open for production acceptance. Verify Google sign-in with real accounts, live availability and supplier terms, actual CRM delivery and external notification receipts. Test device keyboards, checkout and payment with configured providers. Draft continuity across full reloads, uniform review and sticky controls on every vertical, and unified cross-vertical history remain partial. The test suite does not certify those journeys.

## AI Studio handoff — review, recovery and order history

- Sync GitHub main into AI Studio, then run the preview. This change requires no new credentials, collections, rules or index migrations. Sync alone does not publish the production backend.
- Open a Phuket transfer, choose route, date and passengers, then reload the same tab. Restore the schedule and verify a fresh quote. Enter the address again. Restore never submits. The 30-minute session draft excludes contacts, flight numbers, free text, address and prices. Reopen the same listing or form to restore its dated selection. Closing a tab or changing devices is outside scope.
- Shared review applies to enquiry paths in guide cards, services and experiences. Existing Layantara, payment and supplier confirmation screens keep their own checks. Production acceptance still requires authenticated delivery, real pricing and notification evidence.
- Under Orders, search the combined index or filter by type. It links to the underlying visible bookings, service tickets, buyer direct orders, messages, purchase enquiries and active assistance. No duplicate orders are written. Results cover records loaded for the account and destination, not a global accounting export.
- Local evidence includes a production build, TypeScript, 158 search tests, 33 CRM tests, 13 release/SEO/market acceptance tests, 18 mobile scenarios including transfer reload, and an isolated order index browser check. The GitHub workflow reruns draft, mobile and order index checks. No remote CI or live deployment result is implied.

## Search and Lifestyle integration after PR 44

- PR 44 merged as bc645d4. The category dialog supports keyboard dismissal and all-market text search. Desktop tabs and mobile choices keep separate in-memory queries. Recent submitted phrases are limited to five per destination in the current browser tab. Special situations and input with numbers or @ are excluded.
- The home search reads the public Lifestyle feed only after a visitor starts searching. Suggestions use destination, locale, publication status and text relevance. A matching magazine search link remains when the feed is offline.
- Rental URLs preserve district selection in stayAreas, alongside stayTypes and beds. tests/searchMenu.cjs verifies mobile and desktop, restoration in a new tab, Back, spelling suggestions, recent searches, keyboard focus and exclusion of unpublished or wrong-island articles with fixture data.
- Preview browser suite passed 21 cases. The production metadata case is separate. The compiled offline test passed at 320, 390 and 1440 px. Live availability still needs Cloud Run access. An unauthenticated calendar POST returned HTTP 403. This does not prove that the calendar is empty.

## Mobile storefronts · category navigation and filters

Local Chromium, preview catalogue, no live orders or payments. The table distinguishes verified examples from platform-wide acceptance.

| Scope | Evidence | Remaining acceptance |
|---|---|---|
| UX-01/02/03, UX-11 | tests/shopRoutes.cjs checks photo entry, removal of root grid, reload and Back for flowers, cars, bikes, yachts, tours, shows and gastronomy at 390px. Header navigation checked separately by smoke.test.ts. | Check all supplier-defined category IDs and translations. Cars and bikes share car-rental with shop=cars or shop=bikes. Gastronomy covers activities and remains separate from restaurants. |
| UX-04/05 | URL tests plus manual reload of rentalDays=7, gear=auto, party, crew and fuel. Parent entry records scroll. | Verify exact scroll restoration with remote media, long paginated lists, device Back, nested booking dialogs and every filter combination. |
| UX-06/12 | Mobile filter dialog opens/closes on seven photo routes. tests/housingPanels.cjs covers stays and investments at 320, 360, 390, 430, 768, 1024, 1440. | Physical iOS and Android, keyboard and screen-reader pass on every vertical pending. |
| UX-07/08/09 | Flower examples separated from catalogue count and labelled estimates. Fixed off_rentalbike_phuket image. Restaurant directory distinguished from live tables. | Reconcile supplier prices, inventory, photos, matching counts and request-only flags in production. |
| UX-10 | Hero destination suggestions, Russian and English aliases, tests/heroSearch.test.ts and tests/searchMenu.cjs. | Broader multilingual relevance and zero-result recovery need production evidence. |
| P1 | Two-column bouquet examples, vehicle duration estimates, party sizes, programme dates, agenda strip, yacht terms when present, transfer filter, compare saved visible listings, tab-local recent interactions. | Actual florist slots and fulfilment tracking, event sessions and ticket inventory, restaurant table inventory, vehicle pickup/return times, universal comparison and conversion analytics across all product types are not certified. |

Run VITE_CATALOG_PREVIEW=true npx vite --port 5283 then set E2E_BASE_URL=http://localhost:5283 and CHROMIUM_PATH to the installed browser and run node tests/shopRoutes.cjs and node tests/housingPanels.cjs. Standard suites are npm run test:search, npm run test:domain and npm run test:e2e. The production metadata test requires E2E_PRODUCTION. No database migration.

### Storefront follow-up · booking inputs and owner reporting

- Flowers: facets use actual tags and composition. Customers can request a photo and prior approval of substitutions. The request summary carries these preferences. Supplier fulfilment and delivery tracking remain open.
- Cars: pickup and return times use the destination clock. Incomplete times and late returns suppress the fixed estimate and require review. The selected times survive reload. No supplier acceptance or payment was performed.
- Dining and events: authorised table times come from slots that fit the party. Show sessions come from published departures and ticket limits and prefill a request. Live availability, seat allocation and venue confirmations require provider acceptance.
- Owner signals: storefront sessions count a visit once and count same-storefront enquiries or order submissions once per session. These are client events, not payment evidence. Historical events without the new field are excluded. Only known storefront identifiers are accepted. Production data capture and authenticated dashboard review remain pending.
- Local evidence: npm run lint and build, 159 search, 354 domain, 72 server tests, 17 focused test cases across flowerSelection, diningSearch, tourPrograms and vehicleRental. Counts can overlap. Seven shopRoutes cases and two targeted browser smoke tests passed. Run tests/marketChoices.cjs with the same local preview and Chromium variables as shopRoutes.cjs for flower preferences and vehicle times. No outbound order was submitted.

### 16 December 2026 · Follow-up verification

Priority counts unchanged. The following checks cover parts of open items.

- P0 release — check 25 storefront paths against the tagged revision before rule changes and against live traffic after promotion. Check release identity, assets and configured payment capabilities. Local build, lint, publish check and 16 release-related tests passed. Live rollback remains untested.
- P0 access — both Cloud Run origins returned HTTP 403 on /, /api/release, /healthz/, /readyz and /phuket/experiences/yachts. Run scripts/cloud-access-check.sh in authenticated Cloud Shell to compare anonymous and authenticated requests and inspect import status. IAM, live rules, current inventory and public release remain unverified.
- P1 stays — Chromium simulated timeout, manual retry and 422 calendar coverage. Live Reyaa calendar still needs verification.
- P1-07 vehicles — preserve pickup/return details and provisional late fees through handoff. Five vehicle tests passed.
- P1 experiences — server reads before handoff reject stale terms, unpublished yachts and overlapping multi-day locks. Auth/Firestore emulator journeys covered yacht changes, show handoff and restaurant CRM confirmation/cancellation. Final transaction still required to reserve. External supplier acceptance outstanding.
- Regression suites passed locally (160 search, 354 domain, 72 server). No production orders placed.

## Phuket storefronts · local verification after ef6a95f

[Four mobile screens at 390 px](marketplace-mobile-local.jpg) use an intentionally offline catalogue API. Availability and product counts in this fixture are not production evidence.

- P0 01–03, 06–07 — partial. The local Firebase journeys covered flowers and dining enquiries, CRM table request without invoice, reply and guest follow-up. Separate emulator coverage includes Layantara retry and pricing safeguards. Verify every supplier quote, fee and availability source before relying on live totals.
- P0 04–05, 08 — partial. Run `node tests/localMarketScreens.cjs` after building with Chromium installed. Checked four tabs at 320/390/768/1440, services and experiences empty search, navigation to flowers/tours and browser back. Deep scroll and every combination of filter, restored date and destination remain outside this matrix.
- P1 09–15 — one collections row, expandable category browser, search-first stays, situation recovery and local thematic groups. Groups use visible catalogue rows only. No invented popularity, weather suitability or same-day availability.
- P1 16–21 — partial. Shared discovery rails, concierge copy, filter analytics without raw preferences. Full card consolidation, vertical-specific CTAs, personalised alternatives, attribution and conversion reporting still need acceptance. The older visual99 script expects three unrelated recommendations even on empty searches and is not an acceptance test for this change.
- P2 remains a separate stage. Production, supplier APIs, live payments and notification delivery are excluded.

## Stage A · partner intake and commercial reliability

- [Mobile view before and after](partner-entry-mobile.jpg). 390 px offline build. The first screen now explains requirements for a managed portfolio. The warning in the screenshot is the intentional disconnected catalogue state.
- S01–S04. Admin coverage groups loaded records by destination, area and category. Approval and number of owner accounts are not availability or independent supplier counts. The CRM queues group pending applications only. Verify reassignment, owner permissions, edited deals and external prospect consent separately.
- S05. A new application and enquiry share an atomic batch. Test duplicate submission and moderation in tests/admin51.test.mjs. Management companies use the property_owner contract and a portfolio marker. No extra publishing rights. No legacy backfill or guarantee against a client bypassing normal submission. Review previously unlinked applications before launch.
- U01/U08. The 75-second Layantara response expiry is a browser safeguard only. Check source revision and live villa allocation separately.
- U02/U03. AirportTransfer checks the fare separately from child seats. Confirm passenger count, per-trip quote and request content in each vertical before sign-off.
- Local runs: 635 checks in check:studio, portfolioEntry.cjs at 320/390/1440, localMarketScreens.cjs at 320/390/768/1440 and visitorFilters.cjs at 360/1440. These fixtures do not cover external OAuth, live prices or real supplier commitments.
- partner61.mjs passed on Auth and Firestore emulators. Pending listing hidden, agreement linked, approved listing visible, team and billing filters and reset verified.

## Portfolio and supplier follow-up · local pilot

- S01. Admin coverage ignores seed IDs and separates linked records whose agreements are missing, inactive or inconsistent. Counts reflect loaded data. No automatic withdrawal or verification of independent fallback suppliers.
- S04/S07. Mobile partner entry in Russian and Thai checked at 320, 390 and 1440 px. [Thai local screenshot](partner-thai.jpg). Translation needs native review. Supplier CSV uses whole USD, including Thai numeric input. This is separate from accommodation rates in THB.
- S07. Auth and Firestore emulator run with unitImportEmulator.test.mjs and supplierImport.test.ts passed all four tests. Physical inventory batches of 100, 1,000 and 10,000 persisted, with interrupted 1,000-row import retried. Multi-company isolation, delegated roles and real external calendar reconciliation remain open.
- S05/O01. partner61.mjs on the mobile emulator harness checked assignment from the queue, persisted contact, one opportunity with owner, action and deadline, review, service creation, agreement, publication and filters. No evidence yet for simultaneous claims by two managers or real notifications.
- U01/O02. Dining availability and financial reconciliation have domain coverage. A real restaurant reservation and payout reconciliation require separate acceptance. Full check:studio suite passed 640 checks including local HTTP smoke as an additional step.
