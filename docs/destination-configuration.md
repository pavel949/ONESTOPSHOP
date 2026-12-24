# Destination configuration

Use the admin destination editor at `/?tab=destination-config`. Each public Firestore document at `destinations/{id}` owns its visa definitions, payment methods, regional directory and optional versioned policy. Only admins can write. Keep credentials, account numbers, private contacts and confidential partner terms out of this document.

## Phuket

- Existing visa records supply categories, duration, requirements, renewal terms and indicative USD fees. The policy points to Thai e-Visa. Seed values are examples pending official verification.
- Short-term rentals start in review with no numeric minimum. A licence requirement, restriction or prohibition needs an HTTPS reference and notes. The public FAQ reflects the selected policy. This is informational and does not authorize a property or enforce booking restrictions.
- Local currency is THB. Display preferences put THB and USD first among active registry currencies. The visitor keeps their selection. The USD ledger, exchange rates, payment recipients and enabled gateways are unchanged.
- Regional partners are directory entries. Seed entries are illustrative. Adding one does not approve a supplier, grant access or change a payout. Empty lists stay empty.

## Partner and payment entries are public

`destinations/{id}` is listable by anyone, so each partner entry stores only `id, name, category, slaResponseMin` and each payment entry only `id, name, type, provider, settlementTime`. There is no escrow payment type: the platform collects as an agent and does not hold escrow (`publicPartner`, `publicPaymentMethod` in `src/domain/destinationPolicy.ts`). Commission, payout and contract terms belong in `commercialTerms`. Writes must carry `entrySchema: 2`. Older editors, which copied commission rates into the document, do not send it and are refused. A per-entry key check in the rules was measured and rejected: over 30 partners and 15 payment methods it exceeds Firestore's 1,000-expression limit.

Existing documents are cleaned with `scripts/scrubDestinationTerms.ts`: plan first, then `--apply` with `SCRUB_DESTINATIONS_APPLY=yes`. It also drops payment entries of type `escrow`. It backs up the original entries to a private local file and prints key names and entry ids, never values.

Deploy order: rules first, then the client, then the scrub. The old rules reject the new `entrySchema` field, so a client deployed before the rules cannot save destinations.

## Public listing, clock and tax

- `public: true` lists a destination in the public selector. Phuket stays public even on documents without the field (legacy). Any other destination stays hidden until staff check the box in the editor (`src/domain/markets.ts`).
- `timeZone` is an IANA name (for example `Asia/Bangkok`). Staff deadlines, shifts and day labels use it; an empty value means UTC. Both fields are validated by `validateDestination`, by `firestore.rules` (type, length 64, IANA-shaped pattern) and by the emulator test `tests/destinationRegistry.rules.test.mjs`.
- A missing tax entry stays "Tax review required" (0%). The previous Thai VAT 7% fallback was removed so no destination inherits Thai tax by default.

## Limits for a second destination

The destination document is data, but the following are still wired for Phuket in code and must be handled before a second destination is publicly listed: vertical-specific entry points (guides library, SOS routes under `/phuket/`, My Trip filters), the Phuket-first locale/hero copy, and global payment rails (PromptPay, THB bank details, USD settlement). These are tracked in `docs/destination-in-a-box/STATE-AUDIT-2026-12-18.md`; do not list a second destination publicly until they are checked.

## Rollout

Deploy the compatible Firestore rules before enabling edits with the new client. Legacy documents need no bulk migration. The reader resolves defaults by destination ID. Saving in the editor persists version 1. Older clients that replace documents may discard the policy, so retire older editors before making changes. A rollback should retain the additive rules and back up destination documents.

For a new region create a unique ID and enter local data. Do not copy Thai assumptions into other locations. Confirm local legal sources and commercial terms before publication. Check the destination editor and public FAQ after reloading.

## Verification

Run with project dependencies, Firebase CLI, Java and Chromium on a clean emulator per command.

```sh
npm run lint && npm run test:domain && npm run build
firebase emulators:exec --config firebase.acceptance.json --only firestore --project demo-onestop 'node --import tsx --test tests/admin51.test.mjs'
firebase emulators:exec --config firebase.direct-test.json --only auth,firestore --project demo-onestop 'node tests/destinationMobile.mjs'
```
