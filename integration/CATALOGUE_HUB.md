# Supplier catalogue hub — integration contract v1

Scope: one master catalogue record per supplier service, multiple tariffs and separate channel permissions. The private working register is configured at runtime, never committed. Do not commit actual supplier terms, internal URLs, mailbox data, secrets or customer records.

`catalogue-intake.mjs` is a pure planning/validation module, not an authenticated API or a production writer. Run `node --test integration/catalogue-intake.test.mjs`. The server must authenticate the service principal, validate the whole payload and allowed values, compute a canonical digest itself, resolve category rules from a trusted registry, verify per-field source provenance, price validity/season/expiry, actual geocoding and permissions, and look up version and publication state inside a transaction. A URL shape is not a Google Maps verification. Never accept a client-controlled review, safety, commercial status, rights, category rules, or version as authorization. Approval eligibility is a review hint only; no automatic publishing.

## Private register contract
- Suppliers, offers, tariffs, commercial terms, locations, materials, requests, journal and channel sync state are joined by immutable IDs, not by names or row positions.
- Separate actual service venue/meeting point from registered office, mobile service area and private guest address. Fixed sites require confirmed exact address, Google Maps link, verified place ID or coordinates and source/date; conflict stays blocked. Mobile and online service modes do not receive fabricated pins.
- Preserve original THB and pricing unit, seasonal tariff, tax and deposit; commission or net price, explicit no commission, recipient, method, timing, settlement and refund rules. Missing data stays unknown. Never treat proposed terms as accepted.
- Use only channel-approved media; private Gmail links/contracts/net terms never appear on public cards.
- Stage one private draft per immutable supplier/offer ID and version, keep original evidence and last-known-good published revision. Same version and digest is no-op, same version with different digest conflict, stale versions rejected.
- Separate rights and version approval for each channel. Public listing and payments must use existing platform controls. No new order, customer or payment writer.
- Sync has separate channel status/ID, retry and error record; report confirmed receipt only after reread. One failing channel cannot cause publication in another.

## Acceptance before activation
1. Run contract tests and native CI; map exact current domain schemas, category policies and auth/RLS.
2. Build authenticated private ingress with least-privilege credential; no public sheets or client-side token. Allowlisted tab fields, secure service account read and no raw mailbox or secret payload in logs.
3. Test a synthetic batch in isolated environment: incomplete drafts private; conflict/duplicate/stale/retry; missing address, location conflict, mobile; THB preservation, explicit zero fee, multiple variants; private data leakage; unauthorized user and cross-supplier attempts; revoked/expired rights; publication of one reviewed channel cannot publish the other.
4. Read back both staged cards, compare stable IDs, prices and source revision. Existing reservations/finance unaffected. Reconcile and record errors. No main merge or production activation from this draft alone.

## One Stop Shop adapter
Reuse src/domain/supplierImport.ts and src/services/supplierPublication.ts; do not force partial intake into public catalogue collections. Current importer requires USD and positive integer values; adapt currency/units explicitly without inventing FX or changing existing checkout semantics. Stage privately until valid mapping and owner/destination/category exist. Respect catalogOfferings and serviceProviders lifecycle and Firestore rules. If a service has multiple tariffs, use existing tariff model or a reviewed extension, not duplicate suppliers. Reuse server transaction and existing moderation; use Firestore/Auth emulator regression, test no public reads or writes for staged drafts. No Firebase deployment in this PR.

### Isolated supplier traversal
The test-only OSS sync cursor is bound to a digest of the supplier-scoped input rows (supplier, offers, tariffs, terms, locations and materials), not only declared offer versions. Source edits without a version increment invalidate the cursor; the caller must restart idempotently. Derived synchronization rows are excluded. Raw source values never appear in the cursor or response. This does not make Sheets transactional, verify evidence, enable production credentials or authorize publication.
