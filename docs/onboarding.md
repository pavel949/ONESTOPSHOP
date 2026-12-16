# Getting Phuket suppliers and customers to their first useful result

This review starts at `e8d0d52`. The implementation targets OneStopShop in AI Studio with local Auth, Firestore and browser checks. No live suppliers, guest records, charges, outbound messages or production permissions were used. The usability observations come from inspecting the product and replaying tasks. We have no measured conversion uplift or representative time-to-completion sample.

## 1. What was slowing people down

| Journey at baseline | Evidence in the application | Change and remaining boundary |
|---|---|---|
| A Thai flower shop, villa manager or boat operator receives a generic application | `BecomePartnerPortal` used four paths, a common long form and generic terms. Broad marketplace links could lose the actual specialty. The public home had menu and footer routes. | A visible home entry and targeted links cover 16 specialties. A short checklist sets expectations before contact fields. Operators still verify the agreement. |
| An approved supplier opens the workspace | `App.tsx` selected a role. `Consoles` gave different trades the same property-first launch actions. | A selected, approved agreement now informs the first action. The workspace checks the user, destination and role again. It preserves existing drafts and never assigns an offer just because the same person applied. |
| An operator approves a supplier but cannot tell what is still missing | `AdminPlatformGrowthPanels` listed agreements. The assignment transaction did not cover fleet records. | The activation queue distinguishes review, missing supply, unlinked offers, pending moderation, corrections and approved listings. Approved cars and yachts can now be linked. |
| A guest planning a move has to provide identifying details and sign in | The old quiz required a name and email, then saved a profile. `handleQuizComplete` consumed role and a guessed visa type. | Start without an account. Optional details now change the plan. A monthly USD limit reaches the monthly filter. The planner does not select a visa. Profile and workspace updates are an explicit choice for signed-in users. |
| A guest writes an enquiry, then signs in | Some matching forms were keyed by authentication state. Signing in could destroy a form. | Preserve an in-progress request through the requested popup. Ask for review and an explicit send. Show the relevant conversation after success. Standard payment and bundle checkout retain their own authentication gates. |
| The founder sees visits and applications without knowing where people stopped | Aggregate marketplace signals lacked a paired first-choice, authentication and submission view. | The existing metrics screen separates supply and demand sessions. Operations still verifies commercial outcomes against the CRM, bookings, agreements and ledger. |

### Screens from the audit

| Starting point | New experience |
|---|---|
| [Home before](onboarding-evidence/before-home.jpg) | [Home with optional planner](onboarding-evidence/after-home.jpg) · [Goal selection](onboarding-evidence/after-goals.jpg) · [Example plan](onboarding-evidence/after-plan.jpg) |
| [Partner entry before](onboarding-evidence/before-supply.jpg) · [Original form](onboarding-evidence/before-form.jpg) | [Yacht entry](onboarding-evidence/after-supply.jpg) · [Preparation checklist at 320 px](onboarding-evidence/after-form.jpg) |
| [Desktop before](onboarding-evidence/before-desktop.jpg) | [Desktop partner intake](onboarding-evidence/after-desktop.jpg) |
| Operator tools | [Mobile invitation](onboarding-evidence/after-invite.jpg) · [Desktop guest link and queue](onboarding-evidence/after-operator.jpg) |

Screenshots use loopback URLs and synthetic records. The changes preserve the public four-market navigation, the separate buyer channel and existing styles. The planner is dismissible, supports keyboard cancellation and uses labelled controls. Smaller viewport checks cover wrapping and horizontal overflow. A physical-device screen-reader and native-language usability review is still needed.

## 2. Operating the platform now

**Start with a specific need in a specific area.** For example, recruit a transfer provider covering early airport pickups before promoting that route. Use the local team as the fallback if the customer wants an option that is not in the verified catalog.

### Operator

1. Select the destination. In **Admin → Partner CRM → Create a partner or guest link**, choose the audience, specialty or landing page and language. Open **Preview** to check the exact page and use **Copy link**. If clipboard access is blocked, select the URL manually.
2. For a partner, send the prepared link through an agreed channel. For a visitor, share a catalog link. Links use the current origin, so private previews still require access. Generating one grants no role and sends nothing.
3. Work the oldest pending applications first. Confirm the business, local contact, authorization to list, service area, commission basis, payment recipient, availability owner, cancellation terms and who answers customer requests. Keep private verification materials out of public listing text.
4. If an offer exists, match the actual agreement, region, owner and listing. Review transfers separately. An agreement can cover several offers. Never recreate an offer just to attach a second acquisition source.
5. Use **No listings**, **Review unlinked**, **Awaiting moderation** and **Needs correction** to work through blockers. A supplier can need more than one action. Verify the customer-facing card, price, availability claim and routing with a controlled test before promoting inventory.
6. Follow the actual enquiry in CRM. Assign a person, due time and next action. Confirm terms with the supplier before promising a reservation. Check paid and fulfilled orders against the ledger.

### Partner

The public link carries destination, language, category and specialty. A partner can change the specialty before applying. The checklist and outline are specific to that work. The same organization and capability can serve several specialties. Sign in when ready to submit, review, and submit once. Signed-in partners can explicitly save a tab-local draft for up to 24 hours. Shared-device users should discard it or sign out. No cross-device resumption is implied.

| Entry choices | Prepare before submission | First work after review |
|---|---|---|
| Stays, managed portfolios | Authority, property or complex, units, terms, calendar responsibility | Start a property record, identify units, check nightly eligibility, publish after review. Keep missing calendar coverage on request. |
| Property sales, developers | Authority to market, tenure, project, price and available stock | Use the owner workspace. Use one physical unit for rent and sale. Put assignments inside the relevant new development. A buyer lead does not reserve accommodation. |
| Experiences, tours, restaurants, events, wellness | Options, opening times, duration, guests, inclusions, exclusions | Start an experience and select the matching configured category. Confirm the requested slot with the operator. |
| Yachts | Boat, pier, routes, capacity, fuel and terms | Open the fleet editor. Approve a vessel before linking it to an experience agreement. |
| Cars, bikes | Model, pickup, insurance, deposit, licence and terms | Cars use the fleet editor. Bikes start under vehicle rental services. Do not classify every vehicle as a charter. |
| Transfers | Route, vehicle, meet point, passenger limits, supplements | Begin with the transfer service category and verify the quote. |
| Flowers | Bouquet sizes, pricing, delivery zones, lead times | Use the configured flower catalog when present. Verify substitutions and delivery before confirming the order. |
| Other services, professional assistance | Scope, exclusions, coverage, hours, languages and escalation | Start a service. Link verified specialists into relevant help scenarios. Keep emergency numbers available before commercial actions. |

Existing `SupplierImport` handles supported service and catalog rows from CSV or pasted data. It does not bulk-import every property, project or live availability calendar. Use the existing property and fleet tools for those records.

### Guest or buyer

The default path remains search → catalog → offer → category-specific action. A first-time visitor can choose **Help me choose** instead. Arrival leads to stays and transport, activities to tours and dining, living here to monthly housing and practical services, and buying to developments, secondary sales, projects and developers. The detailed option uses selected needs to prioritize tasks. Family and banking links open assistance categories. The visitor still selects the actual guest count, dates and provider.

A plan can be reopened on home during the current visit. Changing identity or destination resets it. A submitted enquiry, an approved supplier, a published offer and a confirmed booking are four separate outcomes. No analytics event, plan interaction or WhatsApp click creates a booking.

## 3. Data and infrastructure

- **Public entry.** `src/domain/invite.ts`, `marketHubs.ts`, `supplyIntent.ts` and `visit.ts` reuse canonical routes. Invitations use allowlisted public fields and never copy an operator URL. Language choices are English, Russian, Thai, simplified Chinese, French and German.
- **Identity.** Firebase Auth remains the account authority. The new lanes map to existing partner roles. The specialized label on the portfolio summary is a display and setup hint. It carries no permission. `partnerDraft.ts` scopes explicit partner drafts to the current account. `RequestSignIn.tsx` retains guest requests in memory only.
- **Agreements.** Existing partner accounts, paired applications and CRM records remain authoritative. `partnerWorkspace.ts` chooses guidance. `partnerActivation.ts` reads properties, providers, catalog offers and charters. It excludes known demos and separates mismatched records. Approval and first listing creation are distinct milestones. Current timestamps cannot measure the first moment an offer was public.
- **Integrity.** The existing admin transaction and Firestore rules check category, region, identity and approval for a first charter link. An owner change requires explicit operator review. Existing bookings retain their prior terms. Stale recipient and suspended-agreement requests are rejected. The property validator now fits the expression budget on the sample dataset.
- **Revenue.** The operator dashboard distinguishes commercial results from browser sessions. Standard charter settlement was checked locally. For platform-managed car and yacht payments, keep custom commission overrides blank. A custom rate can prevent manual bank or invoice settlement. Use direct supplier terms only when the agreed payment policy supports that route. Keep private negotiated economics out of guest-readable records.
- **Measurement.** `onboardingSignals.ts` allows broad intent, step and destination, plus an approved specialty for suppliers. It excludes free text, contact details, listing IDs and budgets. `server/marketSignals.ts` groups the first explicit choice per destination, side and browser session. Later sign-in, resume, validation issues and submission are counted once per session. A subsequent submission can belong to another choice on that side. Use this funnel to identify friction. It cannot attribute a submission to a particular offer.

## 4. Next operating gates

| Priority | Owner and action | Evidence to move forward |
|---|---|---|
| P0 before recruiting outside the preview | Founder and operator choose supported zones, fulfillment hours, backup contact, review owner and languages per category. Verify the public origin, authorized sign-in domains, current Firebase rules, notification delivery and consent wording. | One invited partner and one guest on separate devices can open the link, submit, receive the reply and return. A different user cannot read the application or thread. |
| P0 before taking money | Finance validates payment recipient, refunds, currency, supplier payout and overrides by category. Keep unsupported platform charter overrides off. | One reconciled fixture per payment policy and a cancellation. For custom platform charter rates require a private per-invoice split and reviewed settlement, reversal and payout paths. |
| P1 during the Phuket pilot | Operations recruits supply by unmet local searches. Label each offer as confirmed, on request or unavailable. For every promoted category check a named supplier, escalation coverage and a test enquiry. | A guest sees the actual available choice or a truthful request path. The intended operator receives and answers each request. |
| P1 after a baseline | Product measures time from application to first approved offer, time to first reply, abandoned sign-ins and fulfilled orders per activated supplier. | Add server-side publication and reply timestamps before reporting those intervals. Compare cohorts by area, specialty and language with minimum sample sizes. |
| P2 after volume justifies it | Engineering adds revocable campaign links, consented cross-device draft recovery, authenticated supplier feeds, deduplicated upserts and retry queues. | Replays update the same records. Stale feeds degrade to on-request. Duplicate submissions, unauthorized transitions and conflicting terms are rejected. |

Track supply by area and category through application, approval, approved linked offer and first fulfilled order. Track demand through first useful choice, enquiry or order, first reply, confirmation and fulfillment. Use completed orders and settled commission to decide whether to buy traffic. Keep an explicit zero-denominator state when a segment has no eligible traffic.

## 5. Local verification

Run `npm run check:studio` for TypeScript, the release build, regressions and the local production bundle check. Run `npm run test:studio:journeys` with Chromium and Firebase emulators for the supported browser scenarios. `tests/onboarding.browser.mjs` requires fresh isolated demo Auth and Firestore instances. Set `ONBOARD_SHOTS` to a temporary output directory for screenshots. The [acceptance register](marketplace-acceptance.md) records the specific checks executed.
