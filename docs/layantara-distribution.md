# Layantara distribution desk

## Operating model

The public project URL is /?tab=stays&project=layantara-villa-resort&lang=en. Access CRM → Контакты → Layantara for the private desk. Partner net data and guest records belong only in the authenticated server environment. Never put a net spreadsheet, service account credential or guest export in the web bundle, git or build-time VITE settings.

The supplied December partner presentation identifies 39 villas, 94 bedrooms and eight categories. Its estimate of 188 guests assumes double occupancy and is not an approved capacity per villa. The partner desk and public presentation describe on-request sales. Do not collect payment or confirm before written resort acceptance. The public card is dated 17 October 2026. The original Google Sheets sharing email identifies the active workbook. Duplicates and the Google Calendar mirror are not authoritative.

## Activation

1. Enable Sheets API for the runtime project. Give a dedicated read-only identity Viewer access to Reyaa’s original reservations_improved workbook only. Use a Sheets-scoped application default identity or inject the dedicated reader JSON via a Secret Manager binding named LAYANTARA_SHEETS_CREDENTIALS. The Firebase ledger continues to use separate existing credentials. Set LAYANTARA_ENABLED=true server-side.
2. With that identity, run npm run layantara:sync. The read-only check prints counts, never raw rows. Confirm the calendar dates, active villa codes, closures, statuses, column labels and AA to A13 mapping. Keep the calendar start cell aligned to local today. Dates beyond the sheet’s 60-day window require manual confirmation.
3. After authorizing CRM ingestion set LAYANTARA_CRM_SYNC=true. Run npm run layantara:sync -- --apply to import. Schedule the same command every 15 minutes on a trusted job runner using the same server environment if web workers can scale to zero. A running worker starts the import at launch and every 15 minutes. The database lease prevents concurrent jobs. Manual refresh is also available to admins. Check the last success and missing booking count. Missing rows are retained for review, not silently cancelled.
4. CRM guest activity is keyed by reservation ID. Review missing identities, shared contacts, status changes, cancellations and conflicting names. Resolve conflicts manually. No passport numbers, diet or medical records, notes, file URLs, payment proofs, guest marketing consent or outreach are imported. Restrict production access and define retention with the resort.
5. Enter private rows in the CRM desk, one per line without headers. Columns are category ID or villa code, inclusive start, exclusive end, net THB per night, minimum stay nights, maximum stay nights. Use ISO dates and at most two decimal places. Save replaces the schedule with optimistic version checks. Villa-specific prices take precedence. Overlapping rules at equal precedence are rejected. Missing net coverage, long stays and unsupported dates are on request. No reference net amounts were seeded. Do not use expired or unapproved rate cards.
6. Compare the public result with the agreed price before enabling distribution. Verify a new hold or changed rate between search and request returns 409. Requests create a booking inquiry only, without an inventory hold or a write to the resort sheet. The resort must confirm occupancy, extras, discounts and final terms. Availability is checked as a continuous interval for each villa, checkout excluded. Guests see availability on demand with a 60-second refresh and a fresh source read on request.

## Evidence and testing

Use npm run test:domain, npm run lint and npm run build. Run tests/layantara.integration.ts with the Firestore emulator at 127.0.0.1 and demo-layantara. No live customer data is required. Recheck the official public rate and seasonal boundaries on renewal. Treat the Claude artifact images as temporary references, and use licensed stable portal assets.
