# Non-property registry wiring audit

Base: main after #124. No production data, rules, price or contract changes.

| Persisted reference | Consumer | Result |
| --- | --- | --- |
| platformRegistries/taxonomies.serviceCategories | Service creation in Cabinet and Services Marketplace; CSV import and resume | Same allowed stable commerce IDs and bilingual labels. Explicitly empty stays empty; missing field uses the existing base list; unavailable server read is not represented as stored. A fresh transaction rechecks new service listings. Pending existing services can still update prices. |
| catalogVerticals/{id} | Quick catalog service/experience, public experience/dining, supplier CSV, supplier email inbox | Existing active-section selection kept. Direct catalog create now checks the exact current subcategory before writing. CSV already verified active section/subcategory. The existing no-subcategory contract uses Featured. Email drafts can wait in inactive sections (#124 unchanged); publication still refuses inactive. |
| platformRegistries/storefrontLabels | Offer types, experience subcategory labels and vertical display | Existing saved bilingual captions read without changing stable offer/route IDs. |
| destinations/{id}.neighborhoods | Quick service/tour, marketplace experience, fleet pickup/marina | Configured neighborhoods suggested; venue/marina/airport free text remains valid. An explicitly empty curated list no longer invents district suggestions. |
| platformRegistries/currencies | Display selector and conversions | Explicit stored [] or all-disabled does not reopen default FX choices. USD remains the accounting-base display only when no configured display currency is active. Existing rates, storage and payment rails untouched. |
| platformRegistries/commissions | Existing booking/service/charter fee resolution | Existing calculation logic and defaults unchanged; fallback source is identified in the admin editor and writes from unavailable registry state are blocked. |
| platformRegistries/catalogStructure | Reference route hierarchy | Existing fixed commerce routing IDs/aliases and settlement grouping remain code contracts; not arbitrary live route definitions. Stored labels are read for display. |

Unsupported legacy service IDs remain in the admin registry and are reported, not deleted or published. New supported categories may use existing commerce IDs only; genuinely new provider types require a coordinated type/rules/settlement migration (catalogue verticals support new sections instead). Existing approved records and route identity stay intact. Direct malicious writes remain subject to current Firestore rules; the new per-registry availability checks apply to the official client transaction paths and do not replace those rules. Property class/amenity, complex and district editor wiring is handled independently.

Currency, commission and taxonomy registry reads are separately verified; one registry failure does not turn successful data reads into fallbacks. Missing base values retain legacy compatibility, and failed reads are marked unverified.
