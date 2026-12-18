# Studio: Phuket pilot, one trip

This increment keeps the existing catalogue, canonical market URLs, authentication, publication and payment policies. It changes the entry into the Phuket storefront, the signed-in guest view and the existing administrator's supply intake; it is not a PMS, an automatic confirmation service, a cart rewrite, an import of live supplier data, or a change to who can authorize a payout.

## Guest workflow

1. Use **Find a stay** on the Phuket home page. The photo-led Phuket entry opens the existing housing search directly at the dates and guests; extra filters expand on demand. The rest of the marketplace and links are still available. **I already have a booking** opens the existing standalone airport transfer flow; no outside stay data is requested.
2. From **My trip**, see own Layantara housing requests, confirmed stays and airport requests as compact cards with a date, status and next action. Mobile account navigation opens separately. An upcoming confirmed Layantara stay can prefill the date, known group size and the resort name in the transfer wizard; the guest can edit or unlink it. Never infer a flight number, pickup time, luggage or extra orders. The operator still confirms the service.
3. Review the itinerary and estimate above the contact fields, with route details and optional preferences available on demand. On explicit submission, recheck the fare, use the current user's valid linked booking if the request was prepared for it, and store the enquiry through the existing CRM path. The returned request links to its conversation and to **My trip**. A provisional or external stay does not get an invented booking ID or attachment. The user's existing enquiries and confirmed status are sourced from Firestore, so they remain after reload; the private booking ID does not go in a public URL.
4. In **Sources and permissions → Offer triage**, review indicative readiness. A triage badge cannot publish an offer or enable instant booking. Keep net rates and operational terms in private records; use the existing draft import deliberately and its existing approval before publication. No supplier data are imported by this change.

## Verification and release

- Fast tests: `node --import tsx --test tests/tripContinuity.test.ts tests/arrivalTransfer.test.ts tests/airportTransfer.test.ts tests/supplyAudit.test.ts`.
- Phone browser entry and search/history: `npm run test:e2e` (install the repository's Playwright Chromium).
- Signed-in guest: run `node --import tsx tests/studioTrip.browser.mjs` inside the dedicated `firebase.direct-test.json` Auth/Firestore emulators using `demo-onestop`. The HKT fare is mocked while the actual login, Firestore create rule, trip link, reload and conversation are verified. The scenario sends no external message or payment.
- Supply privacy and operator workflow: use the emulator suite for `tests/adminSupply.browser.mjs` and run TypeScript and localization checks.
- Deploy only an exact green integration commit via the existing Studio/Cloud Run release procedure. No manual synchronization or production writes as a substitute for an approved release. Smoke test the live revision, canonical routes and authenticated guest entry without placing real orders. In case of failure retain the previously verified revision. Confirm production service/revision and rules separately; a green PR is not a deployment.
