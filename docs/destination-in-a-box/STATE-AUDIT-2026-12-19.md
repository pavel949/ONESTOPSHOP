# State audit — 19 December 2026

Scope: how reviews work, home-page seed content, data-model integrity, UX/navigation coherence and contrast fixes after the owner's review of the live home page (390 px, RU).

## 1. How reviews work today (before this change)

| Piece | Where | Behaviour |
|---|---|---|
| Storage | `reviews/{id}` | Id `rev_<referenceType>_<referenceId>_<uid>`, max 120 chars. |
| Shape | `firestore.rules` `isValidReview` (≈1583) | Exactly `id, userId, authorName, targetType, targetId, targetTitle, destinationId, referenceType, referenceId, rating, comment, createdAtText, createdAt, updatedAt`. `targetType ∈ property/service/experience`, `referenceType ∈ booking/service_ticket`, rating 1–5, comment 3–1000 chars. |
| Who writes | Client `createVerifiedReview` (`src/services/firestoreService.ts`) | Verified user only; the rules bind the review to a real booking or service ticket and to the canonical id, so one review per order. No moderation queue; the review appears immediately. |
| Who reads | `fetchReviews()` → App state `reviews` | `allow list: if true` (public). |
| Where shown | `ExperiencesAndCatalog.tsx` (offer detail ★ avg), `ServicesMarketplace.tsx` (provider ★), `RealEstateHub.tsx` (project ★ list) | Home cards showed no rating at all. |
| Edits/deletes | none for users | Only the admin SDK can change or remove a review. |

Gaps found:

1. **No ratings on home cards.** Ratings were computed for projects in `App.tsx` (`market`) but never rendered; offerings had none.
2. **No way to review a catalogue offer bought outside a booking** is fine, but the reference must exist — good for trust, bad for seeding: sample reviews cannot pass the client rules, so they must come from the admin script.
3. Reviews are not paginated on the client (`getAllPages`), acceptable at current volume, a cost issue later.

## 2. Seed content (new)

`src/data/seedShowcase.ts` holds 50 Phuket offers, 3 service verticals and a review generator.

| Home rail | Vertical(s) | Offers |
|---|---|---|
| Чем заняться (experiences) | `sea_programs` (5), `tours_excursions` (5), `wellness_nature` (2), `food_culture` (6), `shows_events` (5) | 23 |
| Услуги (services) | `arrival_concierge` (6), `auto_rental` (6), `fast_track` (5), `flowers` (5), `property_care` (5) | 27 |

Every niche of the home page therefore has at least five approved, priced offers:

| Niche | Covered by | Cards available |
|---|---|---|
| yachts | sea_programs | 5 |
| tours | tours_excursions + wellness_nature | 7 |
| restaurants | food_culture | 6 |
| shows | shows_events | 5 |
| transfers | arrival_concierge | 6 |
| car-rental | auto_rental | 6 |
| fast-track | fast_track | 5 |
| flowers | flowers | 5 |
| cleaning | property_care | 5 |

Rules followed for every offer: canonical `catalogOfferings` shape (`isValidCatalogOffering` key set), `destinationId: phuket`, `approvalStatus: approved`, `ownerId: seed_showcase`, price in the USD base (`priceAmount`, converted from the THB "from" price), and a site-relative image from `/public` (`/demo/*.webp`, `/bang/...`) that passes the public-image regex used by the rails. Each document also carries `sample: true`, which the client rules never see (admin writes) and which lets the operator find and replace the rows.

Reviews: 3–5 per offer (150 in total) in the real review shape plus `sample: true`. Authors are first-name sample guests, comments are neutral RU text, ratings 4–5. Project reviews are generated for up to 12 approved Phuket projects **that already exist** in the target database, so no review points at a missing listing.

### Why the live rails were empty before

The old dev-only seeder (`seedProductionCatalog`, DEV + `VITE_CATALOG_PREVIEW`) wrote `local://…` image URIs for offerings and `https://catalog-preview.invalid/…` for projects. The rails only accept `https://` or `/…` images (`recommendationShelf`, `Discover`), so all seeded rows were invisible in production and the home page fell back to hardcoded demo cards with invented prices (750 ฿ transfer, 950 ฿ Yaris…). Those fallbacks now show category cards without prices.

## 3. Applying seeds

```bash
# plan only (counts per vertical, nothing written)
npx tsx scripts/seedShowcase.ts

# Cloud Shell, production
export GOOGLE_APPLICATION_CREDENTIALS=/path/serviceAccount.json
GCLOUD_PROJECT=<project-id> npx tsx scripts/seedShowcase.ts            # review the plan
GCLOUD_PROJECT=<project-id> SEED_SHOWCASE_APPLY=yes npx tsx scripts/seedShowcase.ts --apply
```

The script is idempotent (existing ids are skipped), never overwrites partner rows, refuses demo projects in production mode and requires `SEED_SHOWCASE_APPLY=yes`. `--replace` overwrites only rows that carry `sample: true`. The plan lists legacy `local://` rows that still need manual clean-up.

## 4. Integrity audit (new script)

`scripts/auditIntegrity.mjs` is read-only. Run it against the emulator or in Cloud Shell (`--project <id>`). It checks:

- ids valid and unique across `catalogOfferings`, `properties`, `stays`, `charters`, `serviceProviders`;
- offers: vertical exists, approval status valid, approved rows have a price, a public image and an owner;
- listings: approval status and destination registry;
- unit types/units point at their parent project;
- reviews: target exists and its type matches the vertical group, rating range, verified reviews point at an existing booking/ticket;
- bookings: status, listing exists, owner matches the listing owner;
- service tickets: provider exists, related booking exists;
- invoices: status, user and payee match the booking, amount never exceeds the booking total;
- `commercialTerms` ids inside the rules allowlist.

Emulator run after seeding: 0 errors, 50 warnings — all "destination phuket not registered" because the emulator has no `destinations` documents; production registers it.

## 5. Data-model and UX coherence checks

- All 49 Firestore collections used from client and server code have a `match` block in `firestore.rules`.
- 13 tabs in `VALID_TABS`; every tab has a render block and is reachable from navigation or URL (`?tab=`). Unknown tabs fall back to `home`.
- Reviews, ratings and the catalog share one key: `targetType:targetId` / listing id. The new `ratingIndex` helper uses the same key as the detail pages.
- Remaining gaps (not changed here): rentals rail shows only projects that are in the rental registry or partners list, so it can be below five cards until more complexes are published; `MyPhuketTrip` is still Phuket-only; T09 allocation guard between two offers on one unit; admin fallback via `ADMIN_EMAILS`.

## 6. Contrast and form fields (owner review)

| Token | Before | After | Why |
|---|---|---|---|
| `--color-line` (card/chip outlines) | `#E2E8E5` (≈1.2:1) | `#CBD5D2` | Boxes and chips were invisible on white |
| `--color-line-soft` (new) | — | `#E4EAE7` | For decorative dividers only |
| `--color-field-line` (new) | — | `#788A85` (≈3:1) | WCAG 1.4.11 for form control boundaries |
| `--color-muted` | already `#596966` (4.6:1) | unchanged | Text contrast was fixed earlier |
| `--color-subtle` | `#6B7680` (4.6:1) | unchanged, now also the placeholder colour | |

All inputs, selects and textareas now get a 1 px `#788A85` outline, white background and a 1 px inner shadow from a zero-specificity base rule, so components can still override (e.g. `bg-mist`). Focus switches the outline to brand. The bottom tab bar no longer overlaps content: `main` has `padding-bottom: calc(84px + env(safe-area-inset-bottom))` on mobile.

## 7. Copy changes (owner review)

| Now | After | Where |
|---|---|---|
| Lifestyle / SOS (header) | Журнал / Экстренно | header |
| Поиск по каталогу | Вилла, яхта, трансфер, услуга | hero search |
| Подобрать проживание | Выбрать даты | hero CTA |
| У меня уже есть бронь | У меня уже есть бронирование | hero |
| Курорты и комплексы для аренды / Сравните виллы… | Курорты и комплексы / Виллы и апартаменты на ваши даты | HomeRail |
| Готовые квартиры — выбор по датам | Квартиры, свободные на ваши даты | HomeRail |
| Two CTAs «Расчёт на ваши даты» + «Проверить даты →» | price label + «Даты →» | HomeRail |
| Популярные впечатления / Востребованные услуги | Чем заняться на Пхукете / Услуги на Пхукете | Discover |
| Demo prices in category cards | no prices, «Каталог раздела» | Discover |
| Бесплатная консультация и тур | Подберём квартиру и покажем на месте | HomePurchase |
| Журнал Lifestyle · Пхукет | Журнал о Пхукете · Пхукет | DestinationDiscovery |
| Bangtao · Kamala · Rawai | Банг-Тао · Камала · Раваи | DestinationDiscovery |
| С чего начать? Подобрать варианты | Подобрать район | VisitPlanner |
| Создано на Пхукете… / Built in Phuket… | Сделано на Пхукете. Местная команда рядом. / Made in Phuket. A local team nearby. | aboutCopy |

## 8. Tests

`tests/seedShowcase.test.ts` (emulator, `test:rules`) checks: every offer matches the rules key set, ≥5 offers per niche, every offer has ≥3 reviews in the exact review shape, the seeder is idempotent, and an anonymous visitor (real rules) gets ≥5 cards in both rails from `recommendationShelf`, at most two per vertical, each with a rating.
