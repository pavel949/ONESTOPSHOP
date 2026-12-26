# myUNO Phuket platform audit — CTO synthesis

**Date:** 25 December 2026  
**Repository:** `/home/ubuntu/onestopshop`  
**Assessment basis:** six specialist repository reviews supplied for this audit.  
**Decision:** The platform is a substantial, locally testable Phuket marketplace foundation. It should not be treated as commercially go-ready until external payment acceptance, supplier delivery and acknowledgement, request expiry, bounded operational queues, and production-readiness controls are closed.

## Verification against the code (25 December 2026)

Each claim below was checked in the source. Where it differs from the text further down, this section is right.

| Claim | Verdict | What the code does |
|---|---|---|
| Notifications always return as unread | Wrong | `read: false` is only a default; the stored value overrides it. The real gap was an outage emptying the list, now fixed. |
| Alerts with the bell disabled never complete | Wrong | `bell: false` starts the alert with the bell already marked done. |
| Guests must sign in to send a request | Mostly wrong | Requests go through `GuestRequest` with a name and phone. Only orders need an account, and sign-in is a popup that keeps the form. |
| Double click opens duplicate Stripe checkouts | Wrong | Stripe calls carry `checkout_<session>` as the idempotency key. A repeated quote session has no invoice and takes no money. |
| Direct supplier requests cannot expire | Wrong | `expireDirectRequests` runs every minute when `DIRECT_REQUEST_HOLD_MINUTES` is set. |
| Production does not fail closed | Wrong | Payment and ledger writes return 503 until the ledger, its flag and the signing secret are ready. |
| Hold cursor is lost on restart | Harmless | The sweep starts again from the oldest hold. |
| Analytics hides filters and storage errors | By design | Search text is left out for privacy. |
| Overdue external calendars are invisible | Partly | The queue marked them; nobody was told. The operator now gets one reminder. |
| Stay matcher ignores Patong, Kata, Rawai | Confirmed, fixed | The district is named and passed to the manager. |
| A suggested villa opens the resort, not the villa | Confirmed, fixed | The chosen villa type opens. |
| Contact dialog has no focus management | Confirmed, fixed | It is a real modal dialog now. |
| Listings can go live without a photo or price | Confirmed, reduced | Publishing now names what is missing before the operator confirms. |
| Admin listeners read whole collections; `App.tsx` is too large | Confirmed, later | Page the queues before they reach about 1,000 records. Split `App.tsx` as routes are touched, not as a project. |

## Executive summary

myUNO already implements a broad Phuket marketplace for accommodation, services, tours and experiences, mobility, yachts, flowers, dining, transfers, partner supply, CRM, fulfilment, safety, and operations. The strongest evidence is in deterministic search and pricing rules, destination-scoped discovery, URL and history preservation, transaction-protected inventory locks, server-side payment/order binding, publication moderation, physical-unit identity, refund controls, and broad emulator/browser coverage.

The largest risk is the distance between a locally coherent product and a dependable live marketplace. Several surfaces intentionally expose request-only, quote-only, or directory-only inventory. External-calendar requests have a stored SLA value but no visible expiry, escalation, or alternate-offer loop. Supplier requests use durable recovery patterns, but notification acknowledgement and operator-visible delivery state are not consistently proven. Real Stripe/provider calls, bank transfers, deployed rules/indexes, and target-environment readiness were not confirmed by the supplied launch evidence. Supplier payout remains manually queued.

The guest funnel also has avoidable conversion risk. Unauthenticated guests reach booking submission and then encounter sign-in gating. The natural-language stay matcher advertises Phuket-wide discovery while its explicit area vocabulary covers only Bangtao, Nai Yang, and Layan. A villa recommendation can navigate through a generic callback rather than the selected property. Trust copy is less concrete than the underlying moderation and safety controls.

The platform has a scale risk across both clients and data. `src/App.tsx` is a 4,203-line orchestration boundary with about 85 state variables, 18 effects, and many route branches. Admin realtime listeners and several server/admin reads load entire operational collections or large capped ranges. Process-local rate limits and cursors do not provide fleet-wide controls. Analytics is lossy and lacks operational event coverage, aggregation, retention, and ingestion health.

The practical direction is to preserve the existing domain rules and transaction safeguards while adding explicit capability contracts, a canonical reservation and inventory model, typed route and journey state, server-side queue projections, transactional outbox delivery, durable work claims, production readiness gates, and a measured 90-day delivery sequence. The commercial release gate should be based on observed staging evidence, not on the presence of client flows alone.

## Platform scope and user/system map

### Product scope

The repository covers these marketplace surfaces:

- **Stays:** condos, villas, resorts, hotels, projects, units, rate cards, nightly inventory, instant-book and request-only paths.
- **Services:** flowers, transfers, local services, mobility, cars, dining and other supplier offerings.
- **Experiences:** tours, scheduled programs, charters and yachts, including request windows and capacity-sensitive paths.
- **Marketplace mechanics:** federated search, destination scoping, bilingual search, URL-restored filters, saved trips, bundle checkout, cross-sell, quotes, direct orders, fulfilment and refunds.
- **Supply operations:** partner applications, property and unit intake, moderation, publication withdrawal/resubmission, external calendar ownership, supplier availability, CRM, notifications and support cases.
- **Commercial and safety operations:** payment sessions, Stripe webhook handling, invoices, ledger, manual transfer/payout paths, SOS routing, emergency information and audit records.

### User and system map

| Actor | Main goal | Current system surfaces | Current boundary or uncertainty |
|---|---|---|---|
| Tourist/guest | Discover, compare, save, book or request | Home concierge, federated search, marketplace pages, PDPs, filters, bundle, checkout, account, SOS | Guest checkout is not implemented in the inspected path; sign-in is required at booking submission. |
| Property owner or hotel/resort operator | Publish inventory and manage availability/rates | Property Studio, unit registry, rate/calendar tools, supplier workspace, publication review | Multi-staff property roles are not implemented as a first-class membership model. |
| Service/tour/charter supplier | Receive and fulfil requests or confirm availability | Direct order forms, supplier availability, inbox/CRM, fulfilment and refund paths | Delivery acknowledgement and SLA closure are not consistently evidenced across supplier lanes. |
| Partner/manager | Manage assigned inventory and handoffs | Partner application, agreement/track/destination matching, listing linking, notifications | Approval does not require a durable KYC/contract/operational-readiness evidence set. |
| Moderator/content operator | Review, approve, withdraw and restore supply | Supplier publications, listing desk, property studio, trash/restore | Several creation paths can accept weak or placeholder publication data. |
| Reservations/operations staff | Work bookings, invoices, enquiries, emergencies and cases | Realtime queues, CRM, notification inbox, resolution center, owner alerts | Many queues are whole-collection or broad in-memory reads; prioritization and active windows are incomplete. |
| Finance/support | Reconcile payments, refunds, payouts and exceptions | Ledger, Stripe review, invoices, refund proof, manual bank transfer | Real external settlement and target-environment readiness were not confirmed by the supplied launch review. |
| Platform services | Enforce state and protect data | Express routes, Firestore rules, transactions, inventory locks, storage, realtime, analytics | One process composes many domains; rate limits and some worker cursors are process-local. |

### Implemented capability versus missing or uncertain capability

| Area | Implemented in the evidence | Missing, incomplete, or uncertain |
|---|---|---|
| Discovery | Destination-scoped federated search, bilingual matching, URL filters, marketplace taxonomy, live publication checks | Stay matcher area coverage is narrow; recommendation navigation is not always item-specific. |
| Accommodation | Date totals, minimum stays, advance notice, rate-card rules, unit inventory, live refresh, instant/request distinctions | Exact coverage and correctness across all advertised Phuket districts is not established. |
| Services and tours | Request/no-prepayment copy, sold-out and no-match states, date/time validation, quote-only paths, settlement checks | Many results are request, quote, or directory surfaces rather than confirmed availability. |
| Checkout and payments | Idempotent bundle primitives, server-side order binding, Stripe raw-body boundary, duplicate-event handling, refund proof | Payment session creation lacks caller idempotency; live Stripe, bank transfer, payout and deployed-environment acceptance are unconfirmed. |
| Supply | Property Studio, unit identity/version checks, publication transitions, partner linking, rate/calendar models | KYC/contract evidence, handoff checklist, staff delegation and uniform readiness gates are missing. |
| Operations | CRM, alerts, inboxes, resolution events, retries, leases and safety routing | Notification read state is broken in the listener; queues are not bounded; analytics and SLA dashboards are incomplete. |
| Platform quality | TypeScript/lint, design checks, rules and emulator tests, browser/mobile journeys | Focused App/route contract tests, large-data tests, production bundle budgets and external integration acceptance are incomplete. |

## Strengths to preserve

1. **Server-side integrity is stronger than the UI alone.** Payment and settlement paths re-read authoritative listing, owner, destination, order, invoice, quantity, price and commission data. Inventory locks use deterministic resource/slot identifiers and transactional checks.
2. **The accommodation model is meaningful.** Unit-scoped rates, end-exclusive stays, preparation buffers, stable unit IDs, version checks and physical-unit reconciliation provide a sound base for condos, villas, resorts and hotel room categories.
3. **Search and navigation have a real foundation.** Destination scoping, bilingual search, centralized category routing, URL-restored filters, history and scroll preservation are already present and tested.
4. **Supply publication is safer than a simple CRUD catalog.** Supplier edits use stale-snapshot protection. Public visibility derives from approval state. Publication transitions and trash/restore behavior are tested.
5. **Safety and privacy boundaries are explicit.** Firestore rules use default deny, field allowlists, role checks and destination/ownership constraints. SOS UX distinguishes official emergency numbers from myUNO coordination.
6. **Operational workflows exist.** CRM intake is idempotent, owner alerts have event keys and retries, resolution cases have immutable events and notes, and Stripe review paths protect against unrelated refunds.
7. **The test suite is broad.** Domain, rules, emulator, concurrency, payment, calendar, storage, responsive, accessibility and browser journeys are represented. `npm run lint` and the design test pass according to the supplied reviews.
8. **Reusable foundations are available.** `UnifiedMarketCard`, `MarketplacePageHeader`, `MobileFilters`, `CatalogState`, `ErrorBoundary`, `useMarketResults`, `tripContinuity`, inventory locks, publication transitions and order-binding verification can support the next architecture rather than being discarded.

## Critical risks

### P0 — commercial and control-plane blockers

- **External commercial readiness is unproven.** The launch evidence did not confirm real Stripe/provider calls, bank transfers, independent reconciliation, deployed rules/indexes or target-environment readiness. A locally passing checkout is not enough to open paid traffic.
- **Supplier fulfilment can remain unacknowledged.** Direct service requests can be recorded while supplier delivery remains delayed or unavailable. Request delivery needs transactional outbox records, retries, acknowledgement deadlines, escalation and dead-letter handling.
- **External-calendar request state has no visible closure loop.** `partnerConfirmationSlaHours` is stored and displayed, but no visible sweeper, timeout transition or alternate-offer policy was evidenced.
- **Notification acknowledgement is not trustworthy.** The realtime listener maps every notification to `read: false`, overriding persisted state. This directly affects CRM, finance and safety triage.
- **Operational queues do not scale safely.** Whole-collection listeners and unbounded or broadly capped reads create read cost, latency, browser memory and prioritization risk as Phuket supply grows.

### P1 — high conversion, trust and engineering risks

- Guest booking is sign-in gated at submission without a prominent early explanation or guaranteed draft preservation.
- Stay matching advertises Phuket-wide intent while explicit areas cover only three named areas. This can mislead guests in Kata, Rawai, Patong, Kamala, Old Town and other districts.
- Some listing creation paths allow placeholder media, incomplete descriptive fields and admin approval without a shared publication-readiness contract.
- `src/App.tsx` combines shell, routing, URL reconciliation, loading, auth, realtime, catalog, analytics, SEO and route rendering. This raises regression and release cost.
- Payment session creation does not accept a caller idempotency key. A timeout or double click can create duplicate open checkout sessions.
- In-process rate limiting is not fleet-wide and in-process hold cursors are lost on restart.
- Partner approval and listing linking do not establish verified authority, contract acceptance, owner acknowledgement, operating readiness or staff-level delegation.
- Availability semantics differ across instant-book, request-to-confirm, quote-required and directory-only results. The distinction is not consistently carried from card to receipt.

### P2 — important quality and scale improvements

- Generic `Suspense` fallbacks can render `null`, and the global error boundary primarily asks users to reload.
- Dialog implementations vary and the shared contact dialog lacks a complete labelled/focus-managed modal contract.
- Journey continuity is split between URL/history, a 20-entry in-memory snapshot map, stay IDs and bundle storage.
- Marketplace copy includes raw strings and the storefront editor is limited to RU/EN while the interface has six locales.
- Large Firebase/vendor chunks have no explicit CI budgets.
- Analytics writes one document per event, drops query/filter fields, returns success when persistence fails and lacks operational state-transition coverage.
- Uploads lack visible server-side malware inspection, checksum/deduplication, retention and orphan cleanup controls.
- Listing withdrawal uses `rejected` for several meanings and lacks structured reason codes and revision diffs.

## Findings by product and system area

### Guest journey

**Implemented.** Guests can search by destination, use bilingual query matching, restore filters from URLs, inspect cards and details, save items, build a trip bundle, receive date-specific totals, see availability caveats, and use responsive/browser-tested flows. Services and experiences expose no-match, reset, sold-out, request-only and quote-only states. Accommodation includes live unit refresh and instant/request distinctions.

**Risk.** The highest-intent path can end at sign-in. The app should either support email/OTP guest checkout with a claimable order or show the account requirement beside the first booking CTA and preserve the complete draft through authentication. The policy must be consistent across stays, services and tours.

**Risk.** The matcher is not a reliable Phuket-wide concierge. Its area taxonomy covers Bangtao, Nai Yang and Layan, and its candidate model is separate from the approved property/unit projection. Candidate IDs should be stable and navigation should open the selected property/unit with existing dates and party state.

**Risk.** Trust evidence is generic. The homepage should expose the same approved/managed, review provenance, live/request availability, payment recipient, cancellation/deposit and escalation definitions used on cards, PDPs and checkout.

**Risk.** Empty-state recovery is uneven. A standard contract should show active constraints, one-click reset, adjacent districts or flexible dates, and a context-preserving support handoff.

### Supply and partners

**Implemented.** Partner intake captures company/contact, destination, track, coverage, inventory count and calendar preference. Admin approval can link selected listings. Property Studio supports multi-step scope, projects, units, rates, calendars and media. Unit identity and version checks protect duplicate assignment and stale writes. Supplier edits require withdrawal/review and publication transitions protect stale snapshots.

**Gap.** Approval is not the same as operational readiness. Add evidence tiers, document types, reviewer, timestamps, expiry, contract/commission acceptance, owner acknowledgement, activation gate and revocation. Record a handoff event for each listing/property with actor, scope, expected owner, backup contact and notification delivery.

**Gap.** Multi-staff hotel/resort management is not first-class. Add property or portfolio memberships with scoped capabilities, effective dates and revocation. Keep partner agreement separate from individual staff identity.

**Gap.** Several creation functions accept weak payloads, including `local://` media IDs and incomplete title, area, description, availability or inventory semantics. A shared publication-readiness schema must be applied in UI, service writes, moderation and rules. An approved no-photo state should be explicit rather than represented by a placeholder.

**Gap.** Rate changes lack an inspected immutable version or effective-date record. Add append-only rate-change events or effective-dated versions with actor, source, currency, scope, reason and partner notification. Snapshot the rate/calendar revision used at request and confirmation.

### Services and tours

**Implemented.** The marketplace spans services, flowers, dining, transfers, mobility, cars, yachts and tours. The code contains availability and closure checks, quote revalidation, inventory locks, fulfilment ownership checks, invoice bindings, refund proofs and direct-order paths.

**Gap.** Availability meaning is fragmented. Introduce a shared `MarketplaceCapability` or `AvailabilityStatus` contract with values such as `instant_book`, `request_to_confirm`, `quote_required`, `directory_only` and `unavailable`. Propagate it from search card to detail, cart, checkout, receipt and operator queue.

**Gap.** A single canonical `RentalQuote` is not evidenced across cars, mobility and yachts. Contract tests should prove that duration, per-person rules, route THB conversion, deposit/return terms, lock IDs, payment session, invoice, fulfilment and payout use the same authoritative quote.

**Gap.** Tour programs and dining cards can remain visible for filtered dates or parties without confirmed capacity/price. Remove guarantee-like wording from directory surfaces and require an operator confirmation token for request-only programs.

**Gap.** Cross-sell continuity is narrowly keyed to Layantara and Phuket airport-transfer identifiers. Replace these identifiers with stay capability metadata containing property, arrival/departure, guests, destination and consent.

### Frontend architecture

**Implemented.** The frontend has a clear domain/service split, lazy loading, stale-result guards, retry backoff, destination scoping, route/history handling, semantic CSS tokens, focus-visible styling, reduced motion, touch targets and shared marketplace cards.

**Risk.** `App.tsx` is the main coupling boundary. Split it into `AppShell`, public marketplace routing, account/workspace routing and admin routing. Move URL parsing, validation, serialization, history, focus, scroll and SEO into a typed route controller. Add route-specific providers or reducers for marketplace, account and operations state.

**Risk.** Filter and disclosure behavior is duplicated. Create a small `src/components/ui` layer with `Dialog`, `Sheet`, `Menu`, `Disclosure`, `Field`, `Status`, `EmptyState`, `LoadingState`, `ErrorState` and `StickyActionBar`. Unify `Facet`, `RentalFilters`, `MobileFilters`, `HousingFilterPanel`, `DiningFacets` and `OfferType` behind typed facets.

**Risk.** Lazy surfaces can fail silently. Use shared async section boundaries with reserved layout space, `aria-live` status, retry, error state and preserved URL/search context. Add chunk-failure and degraded-network tests.

**Risk.** Dialogs need one accessibility contract. Use `showModal` or an equivalent focus trap, labelled title, initial focus, Escape/backdrop policy, scroll lock and focus restoration. Migrate contact, booking and publish dialogs.

**Risk.** Locale governance is incomplete. Move visible copy, loading, error, staff and supplier instructions to typed keys. Add a missing-key and raw-JSX-string check. Run rendered-flow tests in all six supported locales.

### Backend, data and scalability

**Implemented.** Firestore rules use default deny and extensive validation. Payment webhook signatures, event deduplication, order binding and refund proofs are present. Inventory and calendar paths use transactions, deterministic IDs and conflict tests. Express has security headers, body limits, liveness/readiness endpoints and generic failure responses.

**Risk.** One Express process wires authentication, validation, Firestore operations, external calls, jobs, webhooks, SSR and static serving. Add shared middleware for schemas, authorization scope, idempotency, correlation IDs and error mapping. Separate workers and webhook/job processes where operationally useful.

**Risk.** Query patterns include whole-collection listeners, large hard caps and broad in-memory aggregation. Define query contracts with destination/tenant predicates, cursor pagination, explicit sort order and completeness metadata. Create active-window queue projections and materialized counters rather than transferring full history to browsers.

**Risk.** Rate limits are stored in an in-process `Map`. Move coarse limits to a shared store or edge/WAF. Keep local limits only as a secondary fast path with bounded key cardinality.

**Risk.** Production ledger readiness is optional. Fail closed at production startup when settlement is required. Make readiness verify ledger metadata, credentials, signing secret, Stripe configuration, rules and database identity before traffic is admitted.

**Risk.** Upload lifecycle is incomplete. Use server-issued upload sessions tied to an immutable purpose, verify magic bytes/size/checksum, scan asynchronously, record object generation, support retention/legal hold and run orphan cleanup.

**Risk.** Booking, calendar, supplier block and payment state machines are individually guarded but not unified. Define a canonical reservation state machine and run adversarial tests combining hold, external calendar update, iCal refresh, webhook ordering, cancellation and lock cleanup.

### Operations and dashboards

**Implemented.** CRM intake, owner alerts, resolution cases, safety routing, payment review, fulfilment, audit records and realtime recovery exist. Alerts have deduplication, leases, channel receipts and retries. Resolution workflows preserve events, notes and evidence.

**Defect.** Notification snapshots overwrite stored `read` values with `false`. Preserve the persisted value, expose read-write sync state, retry failures and preserve the last authoritative snapshot during transient listener errors.

**Risk.** Admin queues and CRM overview subscribe to all records for several collections. Replace them with indexed, paged active-work queries and separate archive/history views. Add queue counts, virtualized lists, SLA filters, overdue views and destination/owner scoping.

**Risk.** Resolution `list` reads all cases and case event/note histories. Return summary rows first and page histories by timestamp with a maximum window.

**Risk.** Alert completion conflates desired `bell` configuration with delivery receipt. Model `bellWanted` and `bellDelivered`, and make terminal state depend on all configured channels.

**Risk.** Analytics is not a management system. Add versioned operational events for booking states, partner confirmation SLA, payment/refund outcomes, supplier notification, SOS acknowledgement, queue age and case resolution. Aggregate by day, destination and surface, define retention/export, and alert on ingestion failure.

**Risk.** Hold sweeps and settlement work use small pages and process-local cursors. Use durable ordered claims, leases, checkpoints and explicit limits. Measure backlog age and recovery time.

## Reuse assessment

### Reuse immediately

- Keep `UnifiedMarketCard`, `MarketplacePageHeader`, `TeamHelperStrip`, `MobileFilters`, `CatalogState`, `ErrorBoundary`, `useMarketResults`, `tripContinuity`, `inventory.ts`, `supplierPublication.ts`, `unitListings.ts`, `partnerActivation.ts`, `HostSchedule`, `hostRates.ts`, `orderBindings.ts`, fulfilment and refund-proof modules.
- Extend `partnerInventory()` with readiness evidence, SLA age, owner acknowledgement and staff assignment instead of building a second partner queue.
- Use `stageInventoryLocks()` and stable `inventoryResourceId()` identities for rooms, villas, vehicles, boats, seats and sessions.
- Use publication optimistic concurrency as the base for explicit `draft`, `needs_changes`, `withdrawn`, `archived` and `expired` states.
- Reuse the existing server-only outbox, alert, retry and receipt patterns for supplier notification and analytics ingestion.
- Reuse cursor conventions already present in ledger, guest messages, owner orders and CMS paths.

### Refactor before extending

- Extract a typed route-state controller from `App.tsx` before adding more marketplace tabs or destinations.
- Create shared modal, sheet, menu, filter, status, empty, loading and error primitives before adding new verticals.
- Replace hard-coded trip continuity IDs with capability metadata.
- Create one availability/capability contract and one canonical rental quote object before adding more request or rental types.
- Create one canonical inventory resource and reservation state model before expanding into hourly sessions, seats, tables, boats and vehicles.

### Do not infer from reusable code

The presence of a client flow, a stored SLA field, a retry helper or a passing emulator test does not prove live supplier acknowledgement, external payment settlement, deployed-index readiness, durable expiry processing or operator-visible completion. Those require staging and production-like acceptance evidence.

## Prioritized action list

| Priority | Owner area | Action | Rationale | Acceptance signal |
|---|---|---|---|---|
| P0 | Commerce/Platform | Run staging acceptance for Stripe, delayed methods, duplicate webhooks, full/partial refunds, disputes, bank transfer and payout reconciliation. | Payment and settlement readiness is not evidenced. | Signed test report; readiness fails when required credentials/configuration are absent; reconciliation alerts are visible. |
| P0 | Supply/Operations | Implement request state machine with `requestedAt`, `expiresAt`, acknowledgement, decision, escalation owner, expired and alternate-offer states. | External-calendar requests can remain ambiguous and risk stale inventory. | Automated expiry/escalation tests pass across timezone boundaries; overdue queue is visible. |
| P0 | Platform/Integrations | Add transactional outbox, retry, acknowledgement, dead-letter and operator-visible delivery state for supplier requests. | A recorded request is not proof that a supplier saw it. | Every request has delivery attempts, receipt or explicit pending/failed state; backlog age alerts fire. |
| P0 | Operations/Frontend | Fix notification read mapping and channel completion semantics. | Staff acknowledgement and alert status are currently unreliable. | Reconnect preserves read values; bell-disabled/email-success alerts become terminally sent. |
| P0 | Data/Operations | Replace whole-collection operational listeners with bounded, indexed, cursor-paged active queues. | Current reads will grow with total history and operator count. | Load test at representative large volumes meets latency/read budgets; archive views remain available. |
| P1 | Guest product | Choose guest checkout or an account-required policy with preserved draft state across sign-in. | Removes high-intent abandonment and inconsistent support handling. | Browser tests cover anonymous stay/service/tour submission, sign-in, resume and final order. |
| P1 | Search/Accommodation | Feed StayMatcher from approved property/unit projections, stable IDs and shared navigation state. | Prevents narrow or misleading Phuket-wide matching. | Tests cover Kata, Rawai, Patong and other uncovered areas; selected villa opens the selected property/unit. |
| P1 | Supply/Moderation | Introduce shared publication-readiness schema and block incomplete/placeholder approval across every vertical. | Protects trust and reduces manual moderation. | Creation-path matrix proves invalid media, missing rates, ownership or inventory cannot publish. |
| P1 | Architecture | Split `App.tsx`; introduce typed route schema/controller and scoped data/cache providers. | Reduces route-state regression and release coupling. | Round-trip route tests, Back/Forward tests and route-module component tests pass. |
| P1 | Commerce/Inventory | Introduce shared capability status and canonical `RentalQuote`; unify settlement validation. | Prevents expectation and price divergence across services, tours, cars and yachts. | Contract tests prove same capability, quote, lock, invoice and payout inputs end-to-end. |
| P1 | Security/Platform | Move rate limits and worker cursors to shared/durable controls; fail closed for production ledger readiness. | Process-local controls weaken under scaling and restart. | Multi-instance tests enforce global limits; restart recovery resumes work without duplicate or starvation. |
| P2 | Design/Frontend | Build shared UI primitives and migrate dialogs, filters, loading/error/empty states. | Reduces repeated accessibility and responsive defects. | Automated focus, keyboard, screen-reader and responsive tests pass for representative routes. |
| P2 | Localization | Enforce typed message keys and rendered six-locale coverage. | Prevents mixed-language checkout, supplier and receipt instructions. | CI rejects new raw user-visible strings and missing locale keys. |
| P2 | Observability | Add structured logs, correlation IDs, metrics, traces, operational events, retention and dashboards. | Supports incident response and product decisions. | Dashboards show funnel, SLA age, notification delivery, payment/refund, SOS and resolution metrics. |
| P2 | Storage/Data | Add upload scanning, object generation checks, retention/legal hold and orphan cleanup. | Limits sensitive-data exposure and storage drift. | Malicious-file, revocation, retention and orphan-cleanup tests pass. |
| P2 | Performance | Add route/vendor bundle budgets and real-user Web Vitals by destination/device. | Prevents mobile performance regression as verticals expand. | CI blocks budget regressions; LCP/INP/CLS are visible for marketplace routes. |

## Recommended target architecture

### 1. Route and client composition

Use a thin `AppShell` for session, language, currency, destination and shared chrome. Mount separate route modules for public marketplace, account, partner workspace and operations. A typed route schema should own parse, validate, serialize, history, scroll, focus and SEO behavior. Local presentation state should derive from the route contract rather than mirror it.

Use scoped providers or query/cache modules for catalog, account, partner and operations data. Cache keys must include destination, user and role where relevant. Mutations should invalidate affected keys instead of reloading the entire workspace.

### 2. Domain contracts

Create shared contracts for:

- `MarketplaceCapability` and `AvailabilityStatus`.
- `InventoryResource` with resource type, capacity, granularity, timezone, source of truth, synchronization mode, hold/expiry and request-versus-instant policy.
- `ReservationState` with request, hold, confirmed, expired, cancelled, fulfilled, refunded and manual-review transitions.
- `JourneyContext` with destination, source, item/unit IDs, dates, party, filters and return anchor.
- `PublicationReadiness` with evidence, ownership/contract status, media, rates, inventory, cancellation and availability policy.
- `PartnerOnboarding` with verification tier, documents, expiry, reviewer, acceptance, acknowledgement and activation gates.
- `SupplierDelivery` with outbox event, attempts, channel receipts, acknowledgement deadline, escalation and dead-letter state.

These contracts should be shared by UI, server validators, Firestore repositories, operations queues and acceptance tests.

### 3. Server and worker boundaries

Retain Express as the API boundary during the first 90 days, but centralize middleware for authentication, authorization scope, schema validation, correlation IDs, idempotency and error mapping. Separate public browsing, checkout/webhooks, supply operations and workers through explicit modules and independently scalable processes when load requires it.

Workers should process outbox delivery, request expiry, hold sweeps, reconciliation, notification retries and orphan cleanup. Use durable leases, ordered cursors and idempotent event keys. Production readiness should be a hard deployment invariant for payment and ledger paths.

### 4. Data and queue projections

Keep Firestore as the transactional source for the existing workflows, but stop sending full history to clients. Add destination/partner/owner/status/time-window predicates, composite indexes, cursor pagination and materialized counters. Build active-work projections for bookings, enquiries, supplier confirmations, notifications, payments, SOS and resolution cases. Keep historical detail behind paged drill-down.

Use append-only events for rate changes, publication decisions, partner handoffs, supplier delivery and money state. Preserve authoritative snapshots on orders and confirmations so later changes do not rewrite historical meaning.

### 5. Observability and governance

Emit structured server events with correlation ID, order/invoice/listing/resource ID, destination, actor class, state transition, retry outcome and external event ID. Redact personal and payment data. Add metrics for query latency/read counts, transaction retries, queue age, request expiry, supplier acknowledgement, payment/refund outcomes, notification delivery, hold age, reconciliation backlog and Web Vitals.

## 90-day sequence

### Days 0–15: release control and correctness

- Freeze new vertical expansion.
- Run staging payment and payout acceptance against the named Firebase database and Stripe test account.
- Fix notification read persistence and alert channel completion.
- Add correlation IDs and durable diagnostic IDs to payment, supplier request and queue failures.
- Define the capability, reservation, inventory, journey and publication-readiness contracts.
- Publish a launch checklist with explicit implemented, pending and environment-dependent items.

### Days 16–30: close P0 operational loops

- Implement external-calendar expiry, escalation and alternate-offer states.
- Implement transactional supplier outbox, retries, acknowledgements and dead letters.
- Replace whole-collection queue listeners with bounded active-window queries and cursors.
- Add overdue, unassigned, failed-delivery and manual-review dashboards.
- Add idempotency middleware for payment session creation and identical retry tests.
- Fail production readiness when ledger, Stripe, rules, indexes or signing configuration is incomplete.

### Days 31–60: protect conversion and supply quality

- Decide and implement guest checkout or an explicit account-required draft-preservation flow.
- Rebuild StayMatcher from approved property/unit projections and shared navigation helpers.
- Add shared publication-readiness validation to all listing creation and approval paths.
- Add partner evidence, contract acceptance, owner acknowledgement and activation gates.
- Add capability status to cards, details, cart, checkout and receipts.
- Add the canonical rental quote and end-to-end contract tests.

### Days 61–75: reduce frontend and data coupling

- Extract typed route state from `App.tsx`.
- Split public, account, partner and operations route modules.
- Add shared Dialog/Sheet/Menu/Filter/AsyncSection primitives.
- Move raw visible strings to typed locale keys.
- Add production bundle budgets and route-level dynamic imports.
- Add query/cache boundaries and scoped mutation invalidation.

### Days 76–90: prove scale and operate by metrics

- Run load tests for catalog, search, availability, realtime queues, resolution history and bundles.
- Run adversarial booking/calendar/payment/cancellation tests across inventory types.
- Run notification, supplier, hold-sweep and restart recovery tests.
- Publish dashboards for funnel, confirmation SLA, delivery age, payment/refund, queue age, alert acknowledgement, SOS and resolution.
- Run a go/no-go review using measured acceptance signals, not code presence.

## KPI and observability plan

| Domain | KPI | Event/measurement | Initial operating use |
|---|---|---|---|
| Guest funnel | Search-to-detail, detail-to-submit, submit-to-confirm, sign-in abandonment | `journey_step` with route, destination, capability and auth state | Identify the account wall, matcher misses and slow routes. |
| Search quality | Zero-result rate, reset rate, support handoff rate, matcher coverage by district | Search query/result events with active constraints and district | Expand taxonomy and improve recovery copy. |
| Supply | Listings approved with complete readiness evidence, rejection reasons, time to go-live | Publication revision/readiness events | Find weak intake and moderation bottlenecks. |
| Confirmation | Request acknowledgement rate, overdue age, expiry rate, alternate-offer acceptance | Supplier delivery and reservation transition events | Staff partner SLAs and protect guest expectations. |
| Payments | Session duplication, payment success/failure, webhook lag, refund proof time, payout backlog | Payment session, webhook, ledger and refund events | Detect money-state divergence before support reports. |
| Inventory | Lock conflicts, stale holds, orphan locks, external-calendar conflicts | Lock, reservation, calendar and reconciliation events | Prevent overbooking and measure recovery. |
| Operations | Queue age, unassigned count, notification unread accuracy, case time to resolution | Queue projection, alert receipt and resolution events | Prioritize active work and verify controls. |
| Platform | p95 query/API latency, Firestore reads, transaction retries, 429s, error rate | Structured request/query metrics | Control cost and capacity by destination and route. |
| Performance | LCP, INP, CLS, JS transfer size, chunk budget violations | Web Vitals and build reports | Protect mobile conversion. |
| Safety | SOS acknowledgement, dispatch handoff, stale open cases | SOS state transitions and alert receipts | Ensure safety work is visible and closed. |

Every critical event should carry an idempotency/event key, correlation ID, destination, actor class and authoritative entity IDs. Metrics should distinguish recorded, acknowledged, confirmed, transferred and failed states.

## Test and quality strategy

### Release gates

- TypeScript/lint, design guard, locale completeness and raw-string checks.
- Firestore rules compilation, access-call/size checks and deployed-index drift validation.
- Production readiness contract for ledger, Stripe, signing secret, database ID, rules and indexes.
- Bundle-size and chunk-boundary budgets.

### Contract and unit tests

- Route parse/serialize round trips, invalid values, deep links, Back/Forward, destination and role changes.
- Capability, reservation, inventory, publication-readiness and partner activation transitions.
- Canonical rental quote and rate-version behavior.
- Notification read state, channel receipts, outbox retries and terminal outcomes.
- Query completeness beyond current hard caps, including cursor stability during inserts/updates.

### Emulator and concurrency tests

- Last-seat, last-unit, flower stock, table, vehicle, boat and bundle races.
- External calendar decisions, supplier blocks, iCal refresh, payment webhook ordering, cancellation and lock cleanup.
- Concurrent identical and conflicting payment-session requests.
- Durable hold sweeps and notification workers across restart and multiple workers.
- Multi-staff authorization, offboarding and cross-property isolation.

### Browser and accessibility tests

- Anonymous guest discovery through receipt/account history for stays, services, flowers, dining, tours, yachts, cars and transfers.
- Guest sign-in/resume or guest-checkout policy across all verticals.
- Matcher coverage in major Phuket areas and exact selected-item navigation.
- Shared dialog, sheet, menu, filter, empty, loading and error primitives at 390px, tablet and desktop widths.
- Initial focus, focus trap, Escape, backdrop, focus restoration, screen-reader labels, result counts, availability announcements and disabled-action explanations.
- Network, lazy chunk failure, offline retry, stale selection, cross-tab continuity and bundle-conflict recovery.
- Rendered-flow localization in all six interface locales.

### Load and operational tests

- Catalog and search at more than 200 listings.
- Inventory at more than 500 locks.
- Bookings and operational queues above 1,000 records, plus realistic CRM/resolution histories.
- Realtime reconnects, queue pagination, virtualization and read-count budgets.
- Supplier delivery backlog, channel outage, dead-letter recovery and operator visibility.
- Analytics persistence failure, retention/aggregation correctness and event ingestion health.

## Evidence table

The findings below are grounded in the supplied specialist reviews. Paths are repository evidence locations; line ranges are retained where provided.

| Topic | Evidence paths |
|---|---|
| Stay matcher scope and navigation | `src/components/StayMatcher.tsx:22-60,120-195`; `src/domain/stayMatch.ts:10-24`; `src/domain/stayCandidates.ts:1-120` |
| Guest sign-in gate | `src/components/RentalCheckout.tsx:62-65,95-108,128-133`; `src/components/RealEstateHub.tsx:189-218` |
| Trust copy and catalog presentation | `src/components/HomeTrust.tsx:7-22`; `src/components/MarketplaceTrustAndPromos.tsx`; `src/domain/catalogPresentation.ts:49-67` |
| Lazy loading and error recovery | `src/App.tsx:3139-3154,3210-3218,3411,3973-3975`; `src/components/ErrorBoundary.tsx:18-60` |
| Dialog accessibility | `src/components/MarketplacePageHeader.tsx:11-99,128-221`; `src/components/ServicesMarketplace.tsx:1898-1912,2191-2201`; `src/components/ExperiencesAndCatalog.tsx:1841-1852` |
| Journey continuity | `src/components/RealEstateHub.tsx:851-897,905-928`; `src/components/TripBundleDrawer.tsx:395-404`; `src/App.tsx:2088-2195`; `src/components/MarketResults.tsx:4-69` |
| Partner approval and activation | `src/services/firestoreService.ts:3923-4136`; `src/components/BecomePartnerPortal.tsx:713-833`; `src/domain/partnerActivation.ts:24-109` |
| External calendar confirmation | `src/components/AdminPropertyStudioModal.tsx:358-360`; `src/services/firestoreService.ts:2897-2937,3338-3420,4206-4231`; `firestore.rules:2611-2618` |
| Listing readiness | `src/services/firestoreService.ts:1513-1683`; `src/components/ListingDesk.tsx:110-117`; `firestore.rules:1745-1876` |
| Operational queue reads | `src/services/realtime.ts:170-207`; `src/services/firestoreService.ts:627-710`; `src/services/firestoreService.ts:533-553` |
| Inventory and rate limits | `src/services/inventory.ts:28-123`; `src/domain/HostSchedule.ts:31-93`; `src/components/SupplierAvailability.tsx:54-112`; `src/domain/hostRates.ts:5-44`; `src/components/PortfolioRates.tsx:18-234` |
| Publication lifecycle | `src/services/supplierPublication.ts:23-116`; `src/components/SupplierPublications.tsx:118-211`; `tests/listingTrash.test.ts:49-104` |
| Commercial readiness | `docs/commercial-launch-audit/34-NEXT-ACCEPTANCE.md:16-30`; `docs/commercial-launch-audit/43-PAYMENT-RECIPIENT.md:3,18`; `server/ledger.ts:999-1140` |
| Direct supplier delivery | `docs/commercial-launch-audit/51-ACCEPTANCE.md:3,7`; `docs/commercial-launch-audit/52-P0.md:3`; `src/components/DirectServiceOrderForm.tsx:163-175`; `server/directOrder.ts:30-31,212-236` |
| Tour/dining availability semantics | `src/domain/tourPrograms.ts:33-42,52-84`; `server/marketAvailability.ts:59-63`; `src/components/ExperiencesAndCatalog.tsx:602-610`; `src/domain/diningSearch.ts:1-3` |
| Frontend coupling | `src/App.tsx:376-858,2470-4195`; `src/App.tsx:316-373,989-1044,2088-2267` |
| Frontend component/design governance | `DESIGN.md:7-13`; `docs/destination-in-a-box/design-and-voice.md:194-205`; `src/components/Facet.tsx:5-104`; `src/components/UnifiedMarketCard.tsx:5-178` |
| Backend boundary and query scale | `server.ts:90-218,859-928`; `server.ts:436-536,539-595`; `server/security.ts:108-171`; `firestore.indexes.json` |
| Storage lifecycle | `src/services/uploads.ts:49-87`; `storage.rules:15-31`; `server/lifestyleMedia.ts:118-142` |
| Rules and booking consistency | `firestore.rules:1-180`; `firestore.rules` booking/inventory sections; `tests/rules.test.ts`; `server/physicalCalendar.ts`; `tests/calendarSync65.test.ts` |
| Notification read-state defect | `src/services/realtime.ts:198-205`; `src/components/NotificationInbox.tsx:25-39,63-72` |
| CRM/resolution scale | `src/components/CrmOverview.tsx:32-56`; `src/components/CrmCases.tsx:43-66,226-244`; `server/resolution.ts:216-246,275-285` |
| Alert completion semantics | `server/ownerAlerts.ts:35-46,70-101,148-165` |
| Analytics limitations | `server/analytics.ts:5-8,18-19,75-97`; `src/utils/analytics.ts:6-49` |
| Settlement sweep scale | `server/ledger.ts:309-315,322-363,432-543,554-585` |

## Final CTO position

myUNO should continue from its current foundation rather than be rebuilt. The repository already contains the domain rules, safety boundaries and operational patterns needed for a serious Phuket marketplace. The next release must shift effort from adding catalog breadth to proving commercial and operational closure: every request needs an owner and deadline, every money state needs external evidence, every queue needs bounded reads and visible age, and every guest-facing capability needs an honest status label. Once those controls pass staging and load acceptance, the platform can expand its condo, villa, resort, hotel, service and tour coverage with materially lower operational risk.
