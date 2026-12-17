# Canonical inventory hardening — implementation and acceptance (17 December 2026)

This branch is a **work-in-progress candidate, not a production release**. It builds on the inventory audit and preserves historical documents and payment/booking identity. No production writes or rule deploys were made.

## Implemented
- Versioned discriminated canonical commercial offer with source/parent/destination scoped identity, currencies and integer minor amounts, rate basis and distinct request/venue-pay semantics; source-aware adapters for legacy USD physical/layout offers and THB seller offers. Explicit new write currency, no conversion of old payment history.
- Catalog vertical/subcategory/attribute validation, discrete capacities, source-specific pricing and partner scope checks on moderation/import, property offer validation at studio/listing/bulk boundaries, exact nested minimum-stay and tenancy checks in rules. Incompatible or fabricated defaults rejected.
- Physical address checks and index staging for studio resale writes, protection against implicit physical/phase/building retirement in studio, parent/building/phase/layout link checks. Canonical seller approval requires existing matching physical resource. Projection suppresses layout duplicates when physical rows exist.
- Read-only legacy migration assessment replacing unsafe automatic migration; existing approved migrated property is the only normal replacement for legacy public inventory. Old documents remain untouched.
- Blueprint reconciliation with TypeScript: eight top-level models now report zero missing/extra/required-field deviations in the mechanical comparison. Added documented child models.
- Supply quality findings include pending inventory, unknown/inactive taxonomy, and commercial contract issues. Scope remains separate from coverage.
- Read-only authenticated inventory audit helper, explicitly bound to Firebase applet project and database; output is private, outside repository. No raw payloads saved by helper.

## Live read evidence
At 13:30 ICT (06:30 UTC) public REST queries against the configured named Firestore database succeeded for all six root listing collections scoped to approved documents: properties, stays, investmentProperties, catalogOfferings, serviceProviders, charters. **Each returned zero documents**. Active catalog verticals, readable destinations and platform registries also returned zero. Developer response had no server readTime and is not independently certified. See public-scope.json for per-query details. This is not proof that the complete database is empty: draft, rejected and private documents were not readable. Authenticated ADC audit was attempted but the environment could not establish default credentials (network interface discovery denied). No Firebase changes made.

To run an authenticated check from an authorized environment with read-only Firestore IAM access:
```sh
node scripts/audit-firebase-inventory.mjs --read-only \
  --project gen-lang-client-0840393886 \
  --database ai-studio-phuketonestopabr-9a165891-a3a0-4714-909a-fa8da1e5fe9c \
  --output /secure/private/inventory-audit.json
```
Use a private directory. Report may contain private document identifiers. Do not commit it, provide credentials in chat, or use a write-capable script to perform this check. This is a paged scan, not an atomic snapshot during concurrent writes; reconcile a point-in-time export before migration.

## Acceptance and known gaps
- `npm run lint`: passed before final documentation edits; `npm run build`: passed, with existing large-bundle warnings. Domain suite: 388/388 including 22 new canonical/audit cases. Additional impacted domain subset: 120/120.
- Initial full Firestore emulator run: 164/188 passed, with failures including invalid fixtures/taxonomy, missing test data and the 1000-expression budget; this is **not** final acceptance. Targeted inventory suites: 126/127 passed; one valid multi-offer studio creation still exceeds the 1,000-expression evaluation budget after multiple optimizations. A further focused run confirmed 10/11, same failing case. New direct-SDK nested amount, currency, reference and exact minimum negative cases passed within the property rules group (9/9). No deployment unless all required tests pass.
- Local compiled rules size check needs javac, unavailable on this JRE-only environment. CI must enforce rule size.
- Canonical adapters are views, not a rewrite of every persisted model or checkout path. Remaining release-critical work: server-only authoritatively indexed physical identity across direct SDK writes; controlled rehoming/deletion for referenced records; complete typed sidecar/availability and quote pricing models for specialist verticals, canonical offer/resource references across booking/checkout and locks, legacy price provenance, projection rebuild from authoritative availability, full private-data reconciliation and end-to-end release/CI. Explicitly preserve versioned historical commercial terms. Never backfill missing facts from demo or assumed values.
- Do not merge or deploy this candidate with failing tests or unresolved P0s. The full live inventory certification requires authorized complete records and a reconciliation report.

## Finding-level status
| Finding | Disposition in this candidate |
|---|---|
| INV-01 | Partial: source-aware currency and typed money present; checkout and source FX provenance remain. |
| INV-02 | Blocked: nested validators implemented; valid studio creation over rules budget. |
| INV-03 | Partial: studio index and identity guards; authoritative direct-write enforcement remains. |
| INV-04 | Partial: reference checks and studio removal guard; trusted atomic rehoming/retirement remains. |
| INV-05 | Partial: category and partner checks; full specialist and direct SDK publication gates remain. |
| INV-06 | Top-level mechanical blueprint drift resolved for eight entities; nested coverage not exhaustive. |
| INV-07 | Partial: physical vs layout dedup; complete rebuild and stale projection reconciliation remain. |
| INV-08 | Open: full per-resource availability/state model and reservations reconciliation. |
| INV-09 | Unsafe auto-migration disabled; verified production migration still pending. |
| INV-10 | Partial: canonical offer view; persisted supplier/profile split remains. |
| INV-11 | Open: versioned typed specialist registries with authoritative relations. |
| INV-12 | Partial: scoped canonical offer ref; lock/booking resource migration remains. |
| INV-13 | Partial: categorical price/capacity and request semantics; persisted quote/venue-pay, checkout integration remain. |
| INV-14 | Partial: mode/coordinate rules, taxonomy validation; geographic IDs and structured durations remain. |
| INV-15 | Partial: quality/report expanded; private inventory verification and readiness denominator remain. |
| INV-16 | Existing editorial boundary preserved; full reference-versus-offer acceptance test not run. |
