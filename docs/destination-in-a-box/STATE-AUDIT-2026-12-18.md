# Destination in a Box — state audit (2026-12-18)

Read-only audit of `pavel949/ONESTOPSHOP` against the attached 2.1 set ([master plan](./master-plan-2.1.md), [architecture](./architecture-2.1.md), [roadmap](./roadmap-2.1.md), [acceptance](./acceptance-2.1.md)) and the [design and voice pack](./design-and-voice.md). Baseline `main` = `c73316e` (merge of #58); CI for #57 and #58 green on all eight jobs. No production data, Little Hotelier, secrets, payments or communications were read or changed. Nothing is deployed.

Status words follow Acceptance 2.1: PASS needs an observed result on an exact SHA; evidence marked *synthetic* is CI/emulator/fixture evidence only and does not prove real supplier data.

## 1. What landed before this audit

| PR | Content | State |
|---|---|---|
| #52–#55, #51, #56 | R1 intake fixes (status-less rows stay for review, price-only rows do not renew availability), publication/request guards in rules (pending/withdrawn suppliers, destination binding, staff-only property requests), PII pre-check before AI, Layantara terms and markup as operator data in `commercialTerms/layantara` (no built-in 20 % fallback; no terms means “price on request”), CI split into independent jobs | merged, CI green |
| #57 | Design and voice pack as source of truth, design guard (`npm run test:design`) and browser a11y test, radius tokens, one focus ring, contrast fix, skip link, SPA focus management, page titles `Страница · Место \| myUNO`, empty translations filled | merged, CI green |
| #58 | One verb for the date-check action on every card («Проверить даты» / «Check dates») | merged, CI green |
| #62 | Terms readiness in admin Connections panel, import script with safeguards, P0 register recheck | open, this audit |
| #59 | Destination registry: `public` flag, IANA `timeZone`, Thai VAT default removed, markets helper, rules + emulator test | open, this audit |
| #60 | gzip/Brotli for HTML/API, sitemap cache, lazy resort images, console denied-view notice | open, this audit |

## 2. Acceptance matrix (T01–T20)

| ID | Status | Evidence / reason |
|---|---|---|
| T01 Repository and baseline | PASS | repo `pavel949/ONESTOPSHOP`, main `c73316e`; verticals, routes, CI and Layantara model listed in §3–§4; minimal diff plan = the P0/P1 items below |
| T02 Canonical objects | PASS (synthetic) | `src/domain/unitRegistry.ts`, `unitListing.ts`, `src/services/propertyStructure.ts`; `tests/unitConcurrency.test.ts`, `tests/unitImportScale.test.ts` (10 000 units), `tests/catalog68/71/83` |
| T03 Repeat and concurrency | PASS (synthetic) | rules-backed unique keys and journals; `tests/crmConcurrency.test.ts`, `tests/unitConcurrency.test.ts`, `tests/supplierImport.test.ts` |
| T04 Intake | PASS (synthetic) | `CatalogIntake.tsx`, `catalogIntake.ts`, `RentalIntake.tsx`, `AdminUnitImport.tsx`; `tests/catalog85.test.ts`, `tests/import87.test.ts`, `tests/intakeRecovery.integration.ts`. Free-form availability text stays manual by design |
| T05 Supplier and admin | PASS (synthetic) | `SupplierImport.tsx`, `SupplierPublications.tsx`, `tests/newSupplier.test.ts`, `tests/supplierPublication.test.ts`, `tests/adminSupply.browser.mjs` |
| T06 Publication gate | PASS (synthetic) | request-only offer allowed; pending/withdrawn blocked in rules; `tests/supplierPublication.test.ts`, `tests/supplierStatus` paths |
| T07 Price | PASS (synthetic) | Layantara per-night rates, min stay, window; markup as terms; no terms → on request; `tests/layantara.test.ts`, `tests/layantaraTerms.test.ts`, `tests/checkoutPrice.test.ts`. Children, fees and cancellation are **not** in either sheet → still unknown (see §7) |
| T08 Availability | PASS (synthetic) | stale/unknown never shown as available; price-only imports do not renew `syncedAt`; `tests/stayAvailability.test.ts`, `tests/supplierAvailability.test.ts` |
| T09 Last resource | PARTIAL | category capacity and shared seats covered (`tests/resortCapacity.test.ts`, `tests/slots71`, `physicalCalendar78`); **two conflicting offers on one physical unit are not blocked by a shared allocation guard** — only rules-level unit concurrency exists |
| T10 Card types | PASS (synthetic) | Layantara, condo, new build (Sudara), transfer, vehicle, boat cards exist with CTA after #58; sale = consultation |
| T11 Request → CRM → trip | PASS (synthetic) | atomic purchase + deal write, transfer linked/standalone, idempotent submit; `tests/requestJourney.cjs`, `tests/resortHandoff.test.ts`, `tests/tripContinuity.test.ts`. My Trip only joins resort, airport and transfer items (P2) |
| T12 Operations | PASS (synthetic) | owner per request, queues, evidence on confirm; `tests/crmRequests.test.ts`, `tests/opsRealtime.test.ts`, `tests/resolutionReminders.test.ts` |
| T13 Commerce | PASS (synthetic) | net/markup, commission ledger, manual settlement; `tests/commissionLedger.test.ts`, `tests/unitEconomics.test.ts`, `tests/directReportIntegrity.test.ts` |
| T14 UX and regressions | PASS (synthetic) | `npm run test:e2e` (smoke, lifestyle, cjs acceptance, 390 px), `tests/designA11y.browser.cjs`, RU/EN localization audit in CI |
| T15 Security | PASS (synthetic) | rules suite, storage rules, negative API tests (`tests/direct.test.ts`, `tests/crmOwnership.test.ts`); heuristics are not a full PII classifier |
| T16 CI | PASS | eight CI jobs green on #57 and #58; no schema migration in this scope |
| T17 Pilot readiness | BLOCKED | real suppliers, Layantara categories/units/rights, seller/finance/legal terms and the operator are not confirmed by the owner |
| T18 Live publication | BLOCKED | not deployed by decision (§7) |
| T19 Real pilot | BLOCKED | depends on T17–T18 |
| T20 Replicability | PARTIAL | data-driven pieces exist (#55 terms, #59 destination registry); a second managed hotel still needs code-level wiring (§5) |

**Release verdict: NOT VERIFIED → candidate for approved release after T17 is unblocked.** Owner decisions in §7.

## 3. Domain map (verified by code)

| Domain | Guest entry | Request path | Staff console | Status model | Tests |
|---|---|---|---|---|---|
| Managed resort (Layantara) | `stays`, `Layantara.tsx`, `ResortListing.tsx` | `server/layantara.ts` → `resortInbox.ts` | Resort desk, CRM | quote requested → offered → accepted → confirmed; enquiry 4-state | `resort*.test.ts`, `layantara*.test.ts` |
| Condos / rentals | `stays`, `RealEstateHub.tsx` | `createDirect` / enquiries | Direct desk, CRM/Orders | direct requested…completed/refunded | `realEstate`, `stay*`, `direct*` |
| Resale / land | `investments` | purchase writes `investmentInquiries` + `deals` atomically | Developers & Deals | inquiry → contract → handover | `realEstate`, `projectJourney` |
| New builds | `investments` | same + `BuyerDealRoom` | Developers & Deals | offplan → handover_ready | `realEstate`, `sudaraKit` |
| Experiences, boats, dining | `experiences` | `directOrders`, `serviceTickets`, enquiries | Direct desk, supplier partner | independent per item | `experience*`, `serviceCheckout`, `trips90` |
| Transfers, vehicles, flowers | `services` | `DirectServiceOrderForm` → `createDirect` | Direct desk | pending → assigned → completed | `airportTransfer`, `flower*`, `fleet62` |
| Situations / SOS | `situations`, `/phuket/sos` | enquiries; emergency requests | CRM Cases, Emergency response team | new → dispatched → resolved | `situations65`, `emergencySource` |
| Partner portal | `become-partner` | partner account + publication | Partner CRM, moderation | pending → approved → suspended | `partner*` |
| My Trip | My Hub trips | per-booking/ticket records; bundle commits in one batch | none (per-queue) | each item independent | `bundle83`, `tripContinuity` |
| Lifestyle editorial | `/lifestyle/phuket` | none | Guide editor | draft → review → published | `editorialWorkflow`, `lifestyle*` |

## 4. Frontend ↔ backend wiring

Static audit of navigation targets, Firestore readers vs writers, `/api` clients vs handlers, demo/mock data and unfinished controls: **0 defects verified** (tab targets vs `VALID_TABS`/normalisation in `App.tsx`, 13 reader/writer pairs traced, direct/ledger/Layantara endpoints present, seed catalog only under `import.meta.env.DEV && VITE_CATALOG_PREVIEW`, no TODO/coming-soon/empty handlers). This is a static result; the browser evidence is the CI e2e job.

## 5. Scalability and replicability

Fixed in #59: public destination selector no longer hard-filters `id === 'phuket'` (`src/domain/markets.ts`, `public` flag); IANA `timeZone` per destination drives staff clocks (empty = UTC); Thai VAT 7 % fallback removed.

Still destination-specific in code (must be handled before a second destination is public):

| Area | Evidence | Minimal next step |
|---|---|---|
| Public selector, guides, SOS, edition gates | `App.tsx` city-specific branches (`src/App.tsx:1902,2320,3504`), SOS routes `/phuket/sos`, `src/domain/phuketReferences.ts` | Move gates to destination settings |
| ~1 680 literal `phuket` occurrences in 148 files | locales, seeds, media aliases, guides — mostly data; names must come from config | Namespace locale copy per destination |
| Payment rails are global | PromptPay/THB bank details, USD settlement (`server/paymentConfig.ts`, `server.ts:304`) | Per-destination rails record |
| Second managed hotel | `commercialTerms/{id}` writes allow-listed to `transfers_phuket` and `layantara` (`firestore.rules:2868`); Layantara sheets, tabs, `/api/layantara/*` and `layantaraStays` are hardcoded | Generic supplier-source adapter (R4) |
| Rate schedule fallback | `server/layantaraModel.ts:245` still has a built-in dated 2026–27 period list when terms carry no periods | Owner to decide; remove fallback after periods are saved |

## 6. Performance

Measured build: 83 JS chunks, 6.83 MB raw; initial closure 5 chunks (entry + 4 preloads) ≈ 2.07 MB raw / 605 kB gzip; CSS 32 kB gzip. Route-level lazy chunks already exist (`App.tsx:202–232`, `main.tsx`); `@google/genai` is server-only; `read-excel-file` is dynamic.

Fixed in #60: HTML/API gzip/Brotli, sitemap cache (5 min, was DB reads per request), lazy resort card images, console denied-view notice.

Remaining backlog, in order: (1) split the 832 kB `App` entry and fetch only the active destination instead of all approved listings (`firestoreService.ts:540`); (2) lazy-load Google Maps only when a map opens; (3) responsive `srcset` and WebP/AVIF for the 320–386 kB gallery images (32 Layantara JPEGs); (4) longer cache for immutable `/bang/...` images; (5) move optional investment/admin panels out of the guest bundle.

## 7. Dashboards / UI findings (open)

- My Trip is labelled and filtered as a Phuket resort + transfer view (`MyPhuketTrip.tsx:24–45`); other bookings live in My Hub. P2: rename or extend filters.
- Linked transfer keeps only `linkedBookingId`; parent-stay state is not enforced (P2).
- `BusinessResults.tsx` has hard-coded Russian labels in an owner-only console (P2: wrap in `t()`).
- Advertising controls in the guide editor stage ads with no reader/billing path (P2: label as staging).

## 8. Blockers and owner decisions

1. **P0 register open** in `docs/OneStopShop-AI-Studio-Implementation.md` (anonymous 403, rules, P0-04…P0-14).
2. `commercialTerms/layantara` and `commercialTerms/transfers_phuket` are **not saved in production**; after any release every Layantara and transfer price shows “on request”. Owner must save terms in the CRM.
3. Real Layantara categories/units, rights to photos, children, mandatory fees and cancellation terms are not in the source sheets (T17).
4. Markup percentage: guest price = net + 20 % ≈ 8 % above Layantara’s own public rate — commercial decision.
5. Deploy: not done. AI Studio is the only release channel (owner decision); the GitHub release workflow is not used.
6. CI workflow edits (wiring `test:design:browser` / axe into `ci.yml`) need a token with `workflows` permission; the current GitHub App cannot push `.github/workflows`.
7. PR #49 closed (Dockerfile for the `onestopshopnow` Cloud Build placeholder; deploy goes through AI Studio). PRs #42 and #45 closed as superseded by main. Still open as drafts and awaiting the owner's decision: #47 (unified marketplace shell, 12 commits), #38 (Catalogue Hub contract, 48 commits), #37 (Layantara villa galleries + 30% markup, conflicts with the approved 20%), #40 (442 Layantara villa photos). #37/#40 contain gallery assets that are not on main; only the assets and descriptions are reusable, not the pricing change.

## 9. Method

Three independent read-only agents (wiring/dead links, domain/dashboards, replicability/performance) plus coordinator greps, typecheck, `test:domain` (387 tests), `test:server` (78 tests), emulator rules test, `test:design`, `npm run build`. Commands: `npm run lint && npm run test:domain && npm run test:server && npm run test:design && npm run build`; emulator: `npx -y firebase-tools@14 emulators:exec --only firestore --project demo-onestop "node --import tsx --test tests/destinationRegistry.rules.test.mjs"`.
