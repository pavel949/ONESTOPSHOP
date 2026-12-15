# Phuket transfer estimate configuration

P1-09 supports one operator tariff register per service revision. Supply a JSON array through the server-only environment variable `TRANSFER_TARIFFS_JSON` backed by Secret Manager. Keep the file outside the checkout. Never put it in a VITE variable, browser payload or log. No live register was installed in this change.

Each row must include every field below.

| Field | Required value |
|---|---|
| zone | Integer 0–12 in the existing order in src/domain/airportTransfer.ts |
| van | Boolean. False selects a sedan |
| from, through | Inclusive Phuket pickup dates in YYYY-MM-DD form |
| net | Positive integer THB for a single trip, or null for manual quotation |
| nightNet | Positive integer THB for trips to HKT from 22:00 through 05:59, or null for manual quotation |
| maxBags | Nonnegative integer confirmed for the vehicle, or null for unknown capacity |

Validate the private file before binding a revision. Run for each applicable date boundary, substituting a real calendar date.

```sh
node --import tsx scripts/check-transfer-tariffs.ts YYYY-MM-DD < "$PRIVATE_TARIFF_FILE"
```

The command reports counts only. Compare daytime, overnight and luggage coverage with the supplier contract. Zero active prices returns a failing status. An incomplete register may be intentional for a request-only service.

When the variable is absent, existing fixed estimates continue. When present, it replaces the fixed table completely. Invalid rows or overlapping intervals for a vehicle and zone disable automatic estimates. Missing dates, uncovered routes, unavailable prices and excess luggage require manual quotes. The 16+ selection always needs manual review. Unknown capacity with declared bags displays an operator confirmation notice.

Each leg uses its own local date and direction. The 50% markup (rounded up to a whole baht) applies once to the net fare and the existing child-seat supplement range. An estimate never authorizes charging, supplier confirmation or dispatch. To roll back, restore the prior reviewed revision and verify both directions. Removing the binding reactivates fixed estimates.
