# Layantara markup and rate periods

The guest markup and the rate periods for Layantara are operator data, not code. Staff edit them in the admin: Commercial CRM → Layantara · bookings and rates → "Layantara markup and rate periods (staff only)". The editor writes one document, `commercialTerms/layantara`, with fields `terms` and `updatedAt`. Firestore rules let only admins read or write it. The server reads it with the admin SDK through `loadLayantaraTerms` (cached for 60 seconds) and validates it with `readLayantaraTerms` in `src/domain/layantaraTerms.ts` before every quote.

| Field | Meaning |
|---|---|
| supplier, source, verifiedAt | Who supplies the rates, where they come from, and the date they were last confirmed (YYYY-MM-DD) |
| markupPercent | Whole-percent platform markup on the partner net. Guest price = round(net × (100 + markup) / 100), rounded per night |
| ratePeriods | Optional list of `{from, until, column}`. `until` is exclusive and `column` is one of the seven labels of the partner sheet "Daily Net Rates" (November / March, High Base, February, EDC, Peak, Shoulder, Green). Periods never overlap and replace the built-in verified schedule in full; nights they do not cover are quoted on request. Null keeps the built-in schedule |

The markup applies to every Layantara price path: public search, nearby dates, the guest's booking request, the staff review and reprice steps, the staff offer, and the villa calendar. A quote is stored with its `markupPercent`. If the markup changes before staff issue an offer, the offer is refused with `quote_changed` and staff must review the price again.

Guests receive only the final price. The net, the markup and the supplier never leave the server. The public calendar shows a guest price per night and `null` when no markup is saved.

**Missing or invalid terms mean every Layantara price is shown on request.** There is no built-in markup any more. Before deploying this change, fill the terms in the admin (or load a reviewed JSON file through the editor's "Load from a JSON file"), save, and check one search with dates. The existing commercial question from the source check of 18 December 2026 (net + 20% is about 8% above Layantara's own public rate) is now a one-field decision in this editor.

`LAYANTARA_RATE_PERIODS` is no longer read. Remove it from the service configuration after the periods are saved in the admin.

A price never authorizes charging, supplier confirmation or dispatch.
