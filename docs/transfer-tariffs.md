# Phuket transfer terms

Transfer prices are operator data, not code. Staff edit them in the admin: Services → Transfers → "Transfer tariffs (staff only)". The editor writes one document, `commercialTerms/transfers_phuket`, with fields `terms` and `updatedAt`. Firestore rules let only admins read or write it. The server reads it with the admin SDK through `loadTransferTerms` (cached for 60 seconds) and validates it with `readTransferTerms` in `src/domain/transferTerms.ts` before every quote.

| Field | Meaning |
|---|---|
| supplier, source, verifiedAt | Who supplies the service, where the nets come from, and the date they were last confirmed (YYYY-MM-DD) |
| markupPercent | Whole-percent platform markup on the net. Guest price = ceil(net × (100 + markup) / 100) |
| zones | 13 rows in the order of `routes` in `src/domain/airportTransfer.ts`, each `{sedan, van}`; null = price on request |
| nightNet | `{sedan, van}` for returns to HKT from 22:00 through 05:59; null = on request |
| childSeatNet | `{min, max}` net per seat, or null (a quote with seats then shows "on request") |
| tariffs | Optional dated register with rows `{zone, van, from, through, net, nightNet, maxBags}`. When present it replaces the zone table in full; dates it does not cover are quoted on request |

Guests receive only the final price. The net, the markup and the supplier never leave the server.

**Missing or invalid terms mean every transfer is quoted on request.** There are no built-in fares any more. Before deploying this change, fill the terms in the admin (or load a reviewed JSON file through the editor's "Load from a JSON file"), save, and check one quote in each direction.

Check a file before loading it. The command prints counts only:

```sh
node --import tsx scripts/check-transfer-tariffs.ts YYYY-MM-DD < terms.json
```

`TRANSFER_TARIFFS_JSON` is no longer read. Remove it from the service configuration after the terms are saved in the admin.

An estimate never authorizes charging, supplier confirmation or dispatch.
