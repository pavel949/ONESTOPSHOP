# Destination configuration

Use the admin destination editor at `/?tab=destination-config`. Each public Firestore document at `destinations/{id}` owns its visa definitions, payment methods, regional directory and optional versioned policy. Only admins can write. Keep credentials, account numbers, private contacts and confidential partner terms out of this document.

## Phuket

- Existing visa records supply categories, duration, requirements, renewal terms and indicative USD fees. The policy points to Thai e-Visa. Seed values are examples pending official verification.
- Short-term rentals start in review with no numeric minimum. A licence requirement, restriction or prohibition needs an HTTPS reference and notes. The public FAQ reflects the selected policy. This is informational and does not authorize a property or enforce booking restrictions.
- Local currency is THB. Display preferences put THB and USD first among active registry currencies. The visitor keeps their selection. The USD ledger, exchange rates, payment recipients and enabled gateways are unchanged.
- Regional partners are directory entries. Seed entries are illustrative. Adding one does not approve a supplier, grant access or change a payout. Empty lists stay empty.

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
