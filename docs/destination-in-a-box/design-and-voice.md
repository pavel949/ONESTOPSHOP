# myUNO — design and voice

**Single source of truth for UI, UX, microcopy and localization of the myUNO platform.**
Version 1.1, 2026-12-18. **The platform brand is myUNO.** "Destination in a Box" is the name of the program and the plan, never a customer-facing product name. This document supersedes the outdated root `DESIGN.md` (now a pointer). It is part of the Destination in a Box program pack (`docs/destination-in-a-box/`): the UX rules in `2.1-start.md`, `admin-data-plan.md` and `docs/destination-in-a-box-roadmap.ru.md` are governed here for visual design, microcopy and localization.

**Scope:** every guest surface (marketplaces, stays, resort, services, buy, help/SOS, magazine), the partner portal, the staff/CRM consoles, emails and WhatsApp templates, in Russian and English, with the translation catalogs (fr, de, th, zh) built on the same glossary.

**Rule of the house:** code holds types, validation and formulas; values are data. The same holds for design: **one token, one name, one component, one verb.** If a screen needs something not in this document, add it here first, then to `src/index.css` `@theme`, then use it.

**Contents**

| | |
|---|---|
| §0 How to use this document | §7 Primitives and components |
| §1 Product principles and flows | §8 Micro-interactions and motion |
| **§2 Marketplaces: structure, rules and interaction** | **§9 Tone of voice and localization** |
| §3 Brand | §10 Accessibility |
| §4 Design tokens (color, type, radius, elevation, spacing, z-index) | §11 Governance and automated checks |
| §5 Layout and responsive rules | §12 Fix list (prioritized) |
| §6 Iconography and imagery | Appendix A: audit findings, Appendix B: screenshots |

---

## 0. How to use this document

1. Before building or changing any screen, find the flow in §1 and the component in §7.
2. Use only token classes (`bg-brand`, `text-ink`, `rounded-card`). No hex values, no `bg-[#...]`, no raw Tailwind palette (`teal-900`, `slate-600`, `rose-500`…).
3. Use the copy tables in §9. A new user-visible string needs an entry (or an existing one reused) and both languages.
4. Run the design checks in §11 before a PR. CI must fail on the forbidden patterns.

Known deviations from this document are listed in the audit appendix (A) and are migrated in the order of §12.

---

## 1. Product principles and flows

### 1.1 Principles

| # | Principle | What it means on screen |
|---|---|---|
| P1 | **A trip, not a catalogue.** | Every card leads to one next step: dates, then a request, then a trackable trip. |
| P2 | **Request ≠ payment ≠ confirmation.** | The guest request action never looks like paying or booking. Only "Confirmed" means confirmed. |
| P3 | **Facts before promises.** | No price without a dated source; no "instant" without a verified calendar; otherwise "On request". |
| P4 | **One object, one card, one status.** | The same villa, transfer or service looks and reads the same on home, search, detail, My Trip and the CRM. |
| P5 | **Calm, warm, precise.** | Generous white space, soft surfaces, strong typography. No dark trading-terminal styling, no bounce, no noise. |
| P6 | **Mobile is the main device.** | 390 px first. Every flow works with one thumb, 44 px targets, bottom-anchored actions. |
| P7 | **The staff side is a working tool.** | Density is allowed there, but the same tokens, verbs and status colors apply. |

### 1.2 Guest flow: Discover → Request → Track

```
Home / market tab
   │  search capsule (query · dates · guests)  or  category chip
   ▼
Results (marketplace grid, list/card)
   │  card: photo → name → place/specs → price or "On request" → action
   ▼
Detail (stay / villa / service / project / guide)
   │  sticky price/request card (desktop right, mobile bottom)
   │  choose dates & guests → availability result
   ▼
Request review (dates, guests, price snapshot or "On request", contact)
   │  sign-in gate only here, never earlier
   ▼
"Request sent" confirmation (what happens next, when, where to track)
   ▼
My Trip / Trip Bundle (one card per request, independent statuses)
   │  housing status and transfer status are separate
   ▼
CRM → operator → supplier → guest (messages, handoff, confirmation)
```

Mandatory checkpoints:
- **No data:** price shows "On request", dates show "Choose dates"; never a made-up price or availability.
- **Unauthenticated:** browsing is open; the request button says "Sign in to request" (one gate, one place).
- **After submit:** show *Request sent*, not *Booked*. The status chip is `Requested`.
- **After reload:** My Trip shows the same request with the same status (link by request id).
- **Offline / failed fetch:** a retry block with a readable reason, never a blank screen.

### 1.3 Partner flow

Become a partner → choose track (property owner / local services / experiences & yachts) → application → review status in the partner workspace → publish draft → moderation → live. Partner screens use the same card grammar and status vocabulary, with "Draft", "In review", "Published", "Paused".

### 1.4 Staff flow (CRM)

Queue (new requests) → open request → read guest/supplier facts → check price revision and terms → message guest/supplier → offer → confirm → close. One owner per request. Staff-only data (nets, markups, supplier contacts) never renders in a guest component, and guest components never read staff documents.

### 1.5 SOS and safety

SOS is always one tap from the header (red, persistent). The SOS page has no decorative imagery, states what to do in the first line, and shows a phone / WhatsApp button per emergency type. Numbers and hours are data.

### 1.6 Navigation architecture (summary)

Detailed rules for marketplaces are in §2.9; primitives are in §7.12.

| Surface | Desktop (≥1024) | Tablet (768–1023) | Mobile (<768) |
|---|---|---|---|
| Global header | 64 px, white, sticky: logo · market menus (5) · Lifestyle · SOS · help · bag · language · currency · Menu | same | 56 px: logo · Lifestyle · SOS · "RU · USD" · menu |
| Market switcher | Header menus with the active item underlined | same | Menu drawer |
| Back link | Named destination ("← Все услуги") | same | same |
| Page actions | Header row, right | inline | sticky bottom bar (L4 only) |
| Detail pages | Sticky right column card | right column | bottom sheet + sticky CTA bar |
| Bottom tab bar | none | none | 5 tabs on browse and detail screens only |
| Footer | Grouped columns, 12-col grid | 2 columns | 2 columns, collapsible groups |

Rules: one primary header, never a second utility toolbar on public pages; a screen never has two sticky bars (the bottom bar hides on keyboard and on scroll-down, returns on scroll-up).

---

## 2. Marketplaces: structure, rules and interaction

This section defines how every marketplace is organised and how it behaves. It is written from three points of view and each rule has to pass all three.

### 2.1 Three lenses, one rule set

| Lens | Question the person asks | What the screen must deliver | What the code must guarantee |
|---|---|---|---|
| **User** | "Where am I, what can I do here, and what happens if I click?" | A clear title, one search, visible filters, a count, honest prices, one obvious next step | State survives back/forward, reload and share by link |
| **Designer** | "Is it consistent, calm and readable?" | One skeleton per level, one card anatomy, one accent colour per action, 44 px targets, generous spacing | Tokens only (no ad-hoc values), states designed for every level |
| **CTO** | "Will it stay consistent as we add markets?" | A level model that is the same for every market | One registry, one component per level, URL as the single state, instrumented events, tests per level |

**The five-second test (use before shipping any market page).** A first-time visitor, in five seconds, can answer: (1) *Where am I?* — H1 names the market and the destination ("Аренда жилья", pin "Пхукет"); (2) *What can I search?* — one search field with labelled parts (Где · Даты · Гости); (3) *How can I narrow it?* — quick chips plus one "Фильтры" control; (4) *How much is there?* — one count line; (5) *What do I click next?* — every card has the same visible action. If any answer is missing, the page fails.

**Non-negotiable rule for all markets.** Every market has the same levels, the same URL contract, the same card skeleton and the same request vocabulary. A difference is allowed only in the *content* of a level (facets, card fields, price model), never in its *structure*.

### 2.2 The level model (L0 – L5)

| Level | Name | Example | URL | Purpose (one job) | Entry from | Exit to |
|---|---|---|---|---|---|---|
| **L0** | Global | Home | `/?dest=phuket&tab=home` | Choose a market and start a search | Logo, every page | Any market (L1) |
| **L1** | Market | Stays, Experiences, Services, Buy, Help & SOS | `?tab=stays` `?tab=experiences` `?tab=services` `?tab=buy` `?tab=help` | Browse everything in the market; search and filter | L0, header menu, drawer | Listing (L3), collection (L2) |
| **L2** | Collection | "Projects" view, "Transfer" category, "New developments" | `?tab=stays&view=projects`, `?tab=services&svc=transfer`, `?tab=buy&inv=new_builds` | A pre-filtered slice of L1 with its own heading | L1 chips, tabs, sections | L3 |
| **L3** | Listing / item | Stay card, yacht card, transfer card, project card | same URL plus item id (`&project=…`, `&apt=…`) | Understand one item and act | Card click, link | L4, request (L5) |
| **L4** | Detail | Layantara villa, apartment H608, a transfer, a project | `&project=layantara-villa-resort`, `&apt=H608` | Decide: dates, price, conditions, host | L3 | L5 |
| **L5** | Request | Request review, sign-in gate, "Request sent" | dialog / sheet over L4 | Submit one request and understand what happens | L4 CTA | My Trip |

Rules:
- A level never skips upward: L3 opens from L1 or L2 only; L4 opens from L3 or a direct link; L5 opens from L4 only.
- Every level has exactly one H1. L1 and L2 H1 = market or collection name; L3 = item name; L4 = item name plus id; L5 = the action ("Отправить запрос").
- Every level above L0 has a named back link (see §2.9) and a visible position in the header.
- The same item can be reached from L0 rails, L1 grid and L2 collections; it must look identical everywhere.

### 2.3 URL contract (state is in the URL)

The URL is the only source of view state. No hidden local state for filters, sort, view or dates.

| Key | Values | Used at | Rule |
|---|---|---|---|
| `dest` | `phuket`, future destinations | all | Always present |
| `lang` | `ru`, `en`, `fr`, `de`, `th`, `zh` | all | First-class; preserved on every link |
| `tab` | `home`, `stays`, `experiences`, `services`, `buy`, `help`, `sos` (plus staff tabs) | all | **The market id.** `charters` is an alias of `experiences` (keep it, document it) |
| `view` | `listings`, `projects`, `featured` | L1 | Default `listings` |
| `q` | free text, ≤ 80 chars | L1 | Debounced, trimmed, case-insensitive |
| `dates`, `guests` | ISO dates, integer | L1–L5 | Absent = no dates chosen ("Выбрать даты") |
| `svc`, `exp`, `inv`, `reMode`, `sit`, `topic` | category ids | L2 | Validated against a list; invalid → `all` |
| `team`, `bill`, `carcap` | filter values | L1 services | Same pattern as any facet |
| `sort` | `featured` (default), `price_asc`, `price_desc` | L1 | One control, one label ("Сортировка") |
| `project`, `apt` | item id | L3/L4 | Opens the item; unknown id → 404-style empty state, never a blank page |
| `role` | `tourist`, `expat`, staff roles | all | Staff views are gated server-side too |

Rules: unknown or invalid values fall back silently to the default; `history.replaceState` for filter changes (no history spam), `pushState` only for level changes (L1→L4); browser Back must return to the exact previous state, including filters; the page must render the same result after a hard reload.

### 2.4 Page skeleton for L1 and L2 (same order everywhere)

```
┌ Header (64 / 56 px, sticky) ─────────────────────────────────┐
│ logo · [market menus] · Lifestyle · SOS · help · bag · lang · currency · Menu │
└──────────────────────────────────────────────────────────────┘
  Back link (named, L2 and above only)
  H1  + destination pin                      right: secondary actions (Избранное, Команда)
  Search block:  [ Где / query ] [ Даты ] [ Гости ] [ Найти ]      ← one block, max 4 parts
  Quick chips (categories, ≤ 8)                    [ Фильтры  ·  N ] ← one filter control
  Result header: count line  ·  view switch (optional)  ·  sort        ← one row
  Results: grid (1 col < 640 · 2 col 640–1023 · 3 col ≥ 1024, 24 px gap)
  Empty / loading / error state in the grid slot
  Help block (one): "Хотите помочь с выбором?" → WhatsApp
```

Rules: maximum **two** rows above the results (search + chips/filter row); the count line sits on the result header row, never as a floating caption; one help block at the end of the page; nothing sticky except the header and (on L4) the price card.

### 2.5 Search, filters and results

**Filter model (the same for every market).** A filter is a *facet* with: id, label, type (`multi` | `single` | `range`), options with counts, URL key, clear action. Quick chips are shortcuts to one facet value. The full filter set lives behind one "Фильтры" control.

| Type | Use | Control |
|---|---|---|
| Quick chips | 5–8 most used categories, one tap | `Chip` row, scrolls on mobile, `aria-pressed` |
| Facet (multi) | District, property type, features | Dropdown with checkboxes (desktop), sheet with checkboxes (mobile) |
| Facet (single) | Bedrooms (min), guests | `Select` |
| Facet (range) | Price up to | Number input with currency |
| View switch | "Всё жильё / Комплексы" | Segmented control (max 2–3 options) |
| Sort | "Рекомендуем", "Дешевле", "Дороже" | `Select` (desktop), bottom sheet (mobile) |

Rules:
- **One filter component.** Six components exist today (`Facet`, `RentalFilters`, `MobileFilters`, `HousingFilterPanel`, `DiningFacets`, `OfferType`). Replace them with `FilterBar`, `FilterSheet` and `Facet` (§7).
- The "Фильтры" control shows the active count (`Фильтры · 3`) and turns brand-coloured when > 0.
- Every applied filter appears as a removable chip under the result header, with "Сбросить всё".
- Options show counts; zero-count options are hidden (or disabled with a reason, never silently dropped).
- Mobile: "Фильтры" opens a bottom sheet with sticky "Применить" / "Сбросить" footer; results update only after "Применить" (or live with a debounce, never both patterns).
- Applying a filter never loses the other filters, sort or search text.
- Search and filters are combined with AND; the result header states the count and the active filters in words ("15 объектов · 2 фильтра").
- No result: one message, one action to clear filters or dates (§9.8 empty state), never a blank grid.
- Loading: skeleton cards in the grid shape, the count line shows a placeholder.
- Never show more than **two** controls for the same concept (today: "Куда" in the form and "Район" in filters on the transfer page; merge them).

### 2.6 Result cards (one anatomy for all markets)

```
[ photo 4:3 · 1 badge · favourite (top-right) · 1/13 counter ]
Eyebrow:  District · Type · Rating          (12 px, muted, 1 line)
Title:    max 2 lines, text-card            (17 px, 600)
Meta:     ≤ 2 lines, dot-separated          (bedrooms · m² · guests · distance)
Price:    "Цена по запросу" or "от 7 280 ฿ / ночь"  (one line, mono if numeric)
Action:   footer row, full width, "Проверить даты →"   (one verb per card type)
```

| Card type | Extra fields allowed | CTA (RU) | CTA (EN) |
|---|---|---|---|
| Stay / unit | bedrooms, guests, distance, host | `Проверить даты` | `Check dates` |
| Resort / project | villas/units count, villa types | `Проверить даты` | `Check dates` |
| Experience | duration, group size | `Проверить даты` | `Check dates` |
| Service | one-line price note | `Проверить даты` | `Check dates` |
| Resale / new build | area, tenure | `Посмотреть →` | `View →` |

Rules:
- **No paragraphs in cards.** Experiences and Services cards carry 4–5 lines of description today; move it to the detail page. Meta line is at most 2 lines.
- The same card shows the same information on L0 rails, L1 grid, L2 collections and search results. Rails use the same card, smaller (`md`).
- Price always comes from the same formatter: "от 7 280 ฿ / ночь", "Цена по запросу" (RU) — never "Наличие по запросу" on one card and "Цена по запросу" on another.
- Eyebrow contains place, type and rating only. Host name ("Ваш хост · myUNO") belongs to the meta or detail page, not the eyebrow.
- The photo has one badge maximum, a fixed 4:3 ratio, `alt` text, lazy loading and a 40 % dark scrim only when text is overlaid.
- Desktop: image arrows and "1/13" counter are visible on hover and focus only. Mobile: swipe, dots, no arrows.
- Hover raises the card (`shadow-raised`, image scale 1.03); focus shows the ring on the whole card; disabled/draft items never render.

### 2.7 Buttons in marketplaces

| Rule | Detail |
|---|---|
| One primary per view | `primary` (brand fill) for the one main action (Найти, Проверить даты, Отправить запрос); everything else is `secondary`, `ghost` or a text link |
| Same verb, same place | Card CTA is the same on every card of a level; header CTA ("Найти") appears only in the search block |
| Size | `md` 44 px everywhere; `sm` 36 px only in desktop dense rows; `lg` 52 px for the mobile sticky CTA |
| Icon + label | Icon before the label, 16–20 px; icon-only buttons need `aria-label` (28 of many buttons have one today) |
| States | default, hover, focus-visible, pressed (`scale .98`), disabled (`opacity 50`), loading (spinner replaces the leading icon, `aria-busy`) |
| Wording | Verb + object, sentence case, no trailing period ("Проверить даты", "Забронировать" only after confirmation) |
| Destructive | `danger` fill, confirmation dialog with the object named ("Отменить запрос на 12–18 дек.?") |
| No local button class | 40 files define their own `const button = '…'`; all use the `Button` primitive (§7.1) |
| Minimum | Never a bare "Отправить", "ОК", "Далее" without an object |

### 2.8 Icons in marketplaces

- **One family:** Lucide (already used in 78 files). No inline SVG for UI meaning, no emoji (16 emoji are in UI strings today, remove them).
- **One stroke:** `strokeWidth 1.5` (today 1.4 / 1.6 / 1.7 / 1.75; 1.75 is used 54 times), rounded line caps, 16 × 16 grid.
- **Three sizes only:** 16 (inline with text, chips), 20 (buttons, list rows), 24 (navigation, empty states). Today sizes 14–19 are ad hoc (40 × 16, 14 × 18, 13 × 19).
- Icons never carry meaning alone: icon + label, or icon + `aria-label` + `title` for icon-only buttons (favourite heart, share, close).
- Chevron: `ChevronDown` marks a menu or select, `ChevronRight` marks a link to another level, `ArrowLeft`/`ArrowRight` mark back/next. Do not use chevrons for decoration.
- Market icon per market: one icon per market (home, stays, experiences, services, buy, help), the same in the header, chips, cards and drawer.
- Icon colour: `ink` on light, `brand` for selected/active, `muted` for secondary; never decorative rainbow icons.

### 2.9 Navigation system

| Part | Desktop | Tablet | Mobile |
|---|---|---|---|
| Header | 64 px, sticky: logo · market menus (5) · Lifestyle · SOS · help · bag · language · currency · Menu | same, logo text short | 56 px: logo · Lifestyle · SOS · "RU · USD" · menu |
| Market switcher | Menu items with chevrons (`Аренда жилья`, `Впечатления`, `Услуги`, `Покупка недвижимости`, `Помощь и безопасность`) with the active item underlined | same | same, inside the drawer |
| Back link | `← Все услуги` (named destination, not "Назад") | same | same |
| Breadcrumb | L2+: `Услуги / Трансферы` (desktop only) | shown | back link only |
| Bottom bar | none | none | 5 tabs on browse and detail screens only: Home · Search · Favorites · Messages · Profile |
| SOS | red text in header, always visible | same | icon in header |
| Landmarks | `<header>`, `<nav aria-label>` × 3, `<main>`, `<footer>`; **skip link** to main as the first tab stop | same | same |

Rules:
- **One navigation model per screen.** Today the home uses a 6-tab bar (`Все · Жильё · Впечатления · Услуги · Покупка · Помощь 24/7`, `role=tab`) and the market pages use header dropdowns; the two must become one: header menus are the only market switcher on every page, the home tab bar is removed or becomes the same menu in a compact form.
- `tab=buy` and `tab=help` currently render the home page (`VALID_TABS` has no `buy`/`help`); make them real routes with their own H1, or remove the tabs.
- Every back link names its destination ("Все услуги", "Все комплексы", "← Все категории" is not enough: "Все категории" is fine, "← Назад" is not). Four styles exist today; use one.
- Dropdown menus need `aria-haspopup="menu"`, `aria-expanded`, Esc to close, focus trap, return focus to the trigger. Today `aria-haspopup` appears once and `aria-expanded` four times in the header.
- The active market is shown three ways: underline in the header, H1 on the page, selected chip where relevant; never colour alone.
- Browser back/forward follows history order; opening a detail pushes one entry; closing a sheet returns to the same scroll position.
- The mobile menu drawer is the single place for: language, currency, account, My Trip, staff links, help, and the market list (groups: Недвижимость, Путешествие и переезд, Партнёрам, О myUNO, Помощь и контакты).
- Container width: `max-w-[1360px]` with 16 px padding (< 640) and 32 px (≥ 640); today the main uses 1360 but six places use 1280.

### 2.10 States every level must define

| State | Where | Rule |
|---|---|---|
| Loading | Grid, header count, card images | Skeleton cards in grid shape; count placeholder; no spinners on the page |
| Empty (no results) | After search/filter | Message, what was searched, clear filters, help link |
| Empty (nothing yet) | L2 with no items | What this is, why empty, one action |
| Error | Fetch failure | Plain reason, "Попробовать снова", help link, no codes |
| Stale price | L3/L4 | "По запросу" + note "Цена проверяется"; never an old number |
| Partial data | Missing photo, price or date | Placeholder block; card remains clickable; missing fields are hidden, never "undefined" |
| Very many results | L1 | Max 24 cards per page + "Показать ещё"; count line states total |
| One result | L1 | Same layout; no "only one" special case |
| Offline | All | Banner "Нет подключения"; cached cards remain, actions queue |

### 2.11 Mobile rules for marketplaces

- Search block collapses to a single row: query + "Даты · Гости" button + icon button "Найти".
- Chips scroll horizontally with snap; "Фильтры" stays pinned at the end of the row.
- Result header: count on the left, "Сортировка" icon-button on the right, sticky under the header while scrolling.
- Grid is one column; cards use the same anatomy with a 4:3 image; CTA full-width at the bottom of the card.
- Detail (L4): bottom sticky bar with price + primary CTA, hides on scroll-down, returns on scroll-up, respects `safe-area-inset-bottom`.
- Filter sheet: full height, sticky footer with "Применить (12)" / "Сбросить", max one scroll area.
- Target ≥ 44 × 44 px and ≥ 8 px apart (25 pairs are closer than 8 px on the transfer page today).

### 2.12 Governance for adding or changing a market (CTO view)

1. **One registry.** `src/domain/markets.ts` describes every market: id, title (RU/EN), icon, facets, card type, detail route, default sort, empty copy, analytics name. A new market = a registry entry + one card component. Nothing else is copied.
2. **One component per level.** `MarketShell`, `MarketHeader`, `SearchBlock`, `FilterBar`, `FilterSheet`, `ResultGrid`, `ListingCard`, `DetailShell`, `RequestSheet`. Markets compose them; they never fork them. Today `ServicesMarketplace.tsx` has 2,590 lines and `ExperiencesAndCatalog.tsx` has 2,637.
3. **URL is the contract.** Adding a filter = adding a key to the facet definition, validated in one place (`marketParams`).
4. **Events.** Each interaction emits one event with `market, level, action, params`: `market_view`, `search_submit`, `filter_apply`, `sort_change`, `card_open`, `detail_view`, `request_open`, `request_send`. No event without a purpose; no personal data in events.
5. **Tests per level (browser):** open level, apply a filter, change sort, open card, back preserves state, reload preserves state, empty state, error state, keyboard-only path, axe clean. A market without these tests cannot ship.
6. **Budgets:** first 24 cards load in < 2.5 s on 3G fast; lazy images; total JS for a market page < 250 KB gzip; no layout shift on images (fixed ratio).
7. **Deprecation:** the URL keys in §2.3 are a public contract; renaming needs a redirect and one release of aliases (`charters` → `experiences` is the example).

### 2.13 Current-state gaps found in this audit (2026-12-18)

| Gap | Where | Impact |
|---|---|---|
| Two navigation models: 6-tab bar on home (`role=tab`) and 5 header dropdowns on market pages | home, header | User cannot predict where the next click goes |
| `tab=buy` and `tab=help` render the home page (`VALID_TABS` lacks them) | App.tsx | Tabs that do nothing |
| Back links in four styles: «Все типы», «Все категории ›», «Все услуги», «← Назад» | Stays, Experiences, Services, apartment | Back does not say where it goes |
| Two count formats: «Найдено: 11» / «15 объектов по запросу · 39 вилл Layantara» | Experiences/Services vs Stays | Users read a different sentence at the same place |
| Two sort labels («Сортировка» vs «Сортировка списка») and two defaults (`recommended` vs `featured`) | Experiences/Stays vs Services | Same control, two names |
| Cards carry 4–5 line descriptions in Experiences/Services; Stays cards carry 1 line | ExperiencesAndCatalog, ServicesMarketplace | Uneven density, slower scanning |
| Five CTA verbs for one action: «Запросить наличие», «Проверить даты», «Проверить наличие», «Уточнить условия», «Уточнить даты и цену» | cards and detail pages | Users cannot tell whether it is the same action |
| «Наличие по запросу» (Stays) vs «Цена по запросу» (other cards) | Stays | Price wording differs by card |
| Transfer page shows 7 selects (language, currency, direction, terminal, area, area again, sort) plus price filter and a checkbox | ServicesMarketplace | Cognitive overload; two controls for the same area |
| Projects view (`view=projects`) has 3 unlabeled selects, no count, no cards | Stays | A level without a design |
| Six filter components (`Facet`, `RentalFilters`, `MobileFilters`, `HousingFilterPanel`, `DiningFacets`, `OfferType`) | components | Behaviour drifts per market |
| Icons: one family but stroke 1.4–1.75, sizes 14–19 px, 16 emoji in UI strings | components | Visual noise; inconsistent meaning |
| Buttons: 40 local class constants, `rounded-lg` (24) vs `rounded-xl` (58), `bg-brand` (29) vs `bg-teal-900` (15) | components | Same button looks different on each page |
| Container 1360 px in `<main>` but 1280 px in six places | App.tsx and components | Content edges jump between pages |
| No skip link; only 1 `aria-haspopup` and 4 `aria-expanded` in the header | App.tsx | Keyboard and screen-reader users cannot reach menus reliably |
| Bottom bar (Home · Search · Favorites · Messages · Profile) appears on some screens, not others | BottomNav | Navigation model changes mid-flow |

Fix order: navigation model (§2.9, items 7–8 in §12), then result header and cards (§2.6, items 8–9), then filters (§2.5, item 22), then icons, buttons and container (§2.7, §2.8, items 23–24).

---

## 3. Brand

- **Name:** `myUNO` (lowercase "my", capitals "UNO"). Always this spelling in every language. The old names "One-Stop Abroad", "OneStopShop" and "myUNO Lifestyle" appear only in historical records, integration identifiers and the payment merchant name (see `docs/myuno-brand-audit.md`).
- **Wordmark:** logo + "myUNO" in Onest 700, tracking −0.02em, `text-ink`.
- **Tagline:** "Make life abroad feel local." (footer and share cards).
- **Headline pattern:** `<Destination> — <what you get> & <trust element>` (e.g. "Phuket — stays, yachts, local services & 24/7 support").
- **Voice in one line:** a calm local host who knows the island, never a salesperson.

---

## 4. Design tokens

Source of truth: `@theme` in `src/index.css`. A token exists only there.

### 4.1 Color

| Token | Value | Contrast on white | Use |
|---|---|---|---|
| `ink` | `#172321` | 16.2 : 1 | Primary text, headings, dark buttons |
| `body` | `#424950` | 9.1 : 1 | Long-form body |
| `muted` | `#596966` | 5.8 : 1 | Secondary text, captions, labels |
| `subtle` | `#8A929A` | 3.2 : 1 | **Only** ≥ 18 px text, icons, dividers and disabled text. Never body copy or placeholders alone |
| `mist` | `#F7F8F6` | — | Page canvas under white cards |
| `wash` | `#EFF2EE` | — | Subtle fills, input backgrounds, chips |
| `line` | `#CBD5D2` (was `#E2E8E5`, 1.2 : 1) | ≈1.4 : 1 | Card, chip and divider outlines |
| `line-soft` | `#E4EAE7` | ≈1.2 : 1 | Decorative dividers only |
| `field-line` | `#788A85` | ≈3 : 1 | Form control outlines (WCAG 1.4.11) |
| `brand` / `brand-hover` | `#075E59` / `#064D49` | 7.6 : 1 | Primary actions, links, focus ring, selected state |
| `teal-50` | `#EAF5F2` | — | Brand tint background |
| `confirmed` / `confirmed-50` | `#16734A` / `#ECF7F2` | 5.9 : 1 | Success, confirmed status |
| `ochre` / `ochre-50` | `#946000` / `#FDF6E9` | 5.3 : 1 | Notices, "on request", SLA, warnings |
| `danger` / `danger-50` | `#C53030` / `#FDECEC` | 5.5 : 1 | Errors, SOS, destructive actions |
| `gold` | `#C89B3C` | 2.6 : 1 | **Decorative only** (featured badge edge, VIP accents). Text in gold uses `ochre` |
| `info` / `info-50` | `#1D5FA8` / `#EEF4FC` | 6.5 : 1 | Informational notices, links in documents |
| `sand` | `#E9E4DA` | — | Editorial and photo backdrops (lifestyle, stories) |

**New tokens to add** (currently literal hex values): `danger-50 #FDECEC`, `confirmed-50 #ECF7F2`, `ochre-50 #FDF6E9`, `info #1D5FA8`, `info-50 #EEF4FC`, `sand #E9E4DA`, `ink-soft #14171A` (shadow base).

**Status color map** (one meaning per color):

| Meaning | Color | Surface |
|---|---|---|
| Neutral / draft | `wash` bg, `muted` text | — |
| Requested / in progress | `ochre-50` bg, `ochre` text, `ochre` dot | — |
| Confirmed / success | `confirmed-50` bg, `confirmed` text | — |
| Declined / cancelled / error | `danger-50` bg, `danger` text | — |
| Info / tip | `info-50` bg, `info` text | — |
| On request (price) | `ochre-50` bg, `ochre` text, no icon | — |
| Featured / VIP | `gold` border or dot only | — |

**Forbidden:** raw Tailwind palette classes (`teal-*`, `slate-*`, `stone-*`, `gray-*`, `rose-*`, `emerald-*`, `red-*`, `amber-*`), hex literals in components, `opacity` tricks on text for de-emphasis (use `muted`/`subtle`).

Mapping for migration: `teal-900/800/950` → `brand`/`brand-hover`/`ink`; `emerald-500` → `confirmed`; `rose-500`, `red-700/800` → `danger`; `amber-50/900` → `ochre-50`/`ochre`; `slate-600/900`, `stone-*` → `muted`/`ink`/`line`/`wash`.

### 4.2 Typography

Fonts: `Onest` (headings and UI, one family for Latin + Cyrillic), `JetBrains Mono` (codes, prices in tables), `Cormorant Garamond` (editorial display only, **hero cards and guides**, never UI controls or buttons).

| Utility | Size (mobile → desktop) | Weight | Use |
|---|---|---|---|
| `text-display` | 30 → 52 | 800 | Editorial hero only (resort hero, story covers) |
| `text-page` | 28 → 36 | 700 | Page H1 on market pages |
| `text-section` | 22 → 28 | 700 | Section H2 |
| `text-panel` | 20 | 700 | Card group titles, sheet titles |
| `text-card` | 17 | 600 | Card titles (max 2 lines) |
| `text-subhead` | 14 | 600 | Small titles, table heads |
| `text-eyebrow` | 12 | 600, uppercase, +0.06em | Overlines: district, category, step |
| `text-sm` / `text-base` | 14 / 16 | 400–500 | Body |
| `text-xs` | 12 | 400–500 | Captions, metadata (minimum size) |

Rules: one H1 per page; heading levels never skip (h1 → h2 → h3). Line height: headings 1.1–1.2, body 1.5. Long text max 72 characters (prose width `max-w-prose`). Prices, codes, IDs and rates use `font-mono` with `tabular-nums`. Never `text-[Npx]` (remove the 16 existing uses of 11/13 px; minimum is 12 px). RU text is on average 15–25 % longer than EN: never fix widths that only fit EN, test both languages on the shortest and longest label.

### 4.3 Radius

Three tiers, nothing else. **Status 2026-12-18:** the tokens `--radius-ctl`, `--radius-card` and `--radius-sheet` now exist in `src/index.css` `@theme`; existing `rounded-md/lg/xl/2xl/3xl` uses are counted in the design baseline and migrate as files are touched (fix list item 10).

| Token | Value | Use |
|---|---|---|
| `rounded-ctl` | 10 px | Buttons, inputs, selects, chips, small badges |
| `rounded-card` | 16 px | Cards, panels, popovers, images in cards |
| `rounded-sheet` | 24 px | Bottom sheets, dialogs, hero cards, the search capsule |
| `rounded-full` | pill | Only filter chips, segmented controls and avatars |

Remove `rounded-md`, `rounded-lg`, `rounded-xl`, `rounded-3xl` from new code (they map to 6/8/12/24 px and currently create five competing radii; `rounded-xl` alone appears in 186 files).

### 4.4 Elevation (shadows)

| Token | Value | Use |
|---|---|---|
| `shadow-card` | `0 1px 2px rgba(20,23,26,.04), 0 4px 16px rgba(20,23,26,.04)` | Resting card (plus `1px` `line` border) |
| `shadow-raised` | `0 8px 28px rgba(20,23,26,.09)` | Hover card, popover |
| `shadow-float` | `0 12px 36px rgba(20,23,26,.10)` | Sticky price card, bottom bar, header on scroll |
| `shadow-sheet` | `0 -8px 32px rgba(20,23,26,.12)` | Bottom sheet |
| `shadow-inset-brand` | `inset 0 -3px 0 var(--color-brand)` | Active tab underline |

Never stack more than one shadow on one element. Never `shadow-lg`/`shadow-xl` from the default scale.

### 4.5 Spacing scale

4 px base: `1 2 3 4 5 6 8 10 12 16` (= 4 … 64 px). Page padding: 16 px (< 768), 24 px (768–1279), 32 px (≥ 1280). Card padding: 16 px (compact), 20–24 px (standard). Section vertical rhythm: 48 px mobile, 64–80 px desktop. Gaps: 8 (tight), 12 (list rows), 16 (grid mobile), 24 (grid desktop). Use `gap-*` in grids and flex, not margins on children.

### 4.6 z-index scale

| Token | Value | Use |
|---|---|---|
| `z-content` | 0 | Normal flow |
| `z-sticky` | 10 | In-page sticky elements |
| `z-header` | 20 | Global header |
| `z-bottombar` | 30 | Bottom bar, FAB |
| `z-scrim` | 40 | Overlay scrim |
| `z-sheet` | 50 | Sheets, dialogs, menu |
| `z-emergency` | 100 | SOS banner and emergency toast (only these) |

Raw `z-[100]`/`z-50` in components is forbidden.

---

## 5. Layout and responsive rules

- **Container:** `max-w-[1360px] mx-auto` with page padding (§4.5). Today `<main>` is 1360 px but six places use 1280 px; use 1360 everywhere. Never `max-w-5xl/6xl` for page content (reserved for reading views: forms, articles `max-w-3xl`).
- **Breakpoints (Tailwind defaults, used as a contract):** `sm 640` (type scale up, two-column micro-layouts), `md 768` (layout switch: 2 columns, header shows text), `lg 1024` (3–4 column grids, sticky right column), `xl 1280` (container max). Do not use `2xl`.
- **Reference widths for acceptance:** 360, 390 (design width), 768, 1280, 1440. Screenshots of each PR at 390 and 1440 in RU and EN.
- **Grids:** listings `grid-cols-1 sm:grid-cols-2 lg:grid-cols-3` (never 4+ on 1280 for cards with prices); stats `grid-cols-2 md:grid-cols-4`; forms single column up to 640 px, two columns ≥ 768 for short paired fields only (from/to, check-in/out).
- **Horizontal rails** (featured, categories): scroll-snap, no hidden overflow, visible scrollbar-free but keyboard-reachable, with "All →" link on the section header.
- **No horizontal page scroll** at any width (audit: currently 0 px, keep it that way; add to CI).
- **Sticky behaviour:** header sticky always; bottom CTA sticky only on detail screens; hide on scroll-down after 24 px, show on scroll-up.
- **Safe areas:** bottom bars use `pb-[max(0.5rem,env(safe-area-inset-bottom))]`.

---

## 6. Iconography and imagery

- **Icons:** one family, Lucide (1.5 px stroke, sizes 16/20/24). Rules for marketplaces: §2.8. One family per screen set; no emoji or hand-drawn SVG for UI meaning. Icons that accompany a label are `aria-hidden`; icon-only buttons need `aria-label`.
- **Images:** 4:3 for listing cards, 16:9 for heroes, 1:1 for services and avatars. Alt text is content (who/what/where), empty alt for decorative. Lazy-load below the fold; fixed aspect boxes to prevent layout shift. Photos of real, identifiable places only; no stock imagery of unrelated destinations.
- **Overlays:** at most **one** badge on a photo (top-left), scrim gradient `linear-gradient(transparent 40%, rgba(20,23,26,.55))` under text over photos; text on photo is always white with a scrim, never white on light imagery.

---

## 7. Primitives and components

Common states for **every** interactive component: `default · hover · focus-visible · active · disabled · loading · error · empty`. Focus is always `outline: 2px solid var(--color-brand); outline-offset: 2px` (on dark surfaces add `box-shadow: 0 0 0 3px #fff`). Remove all other focus styles (audit found 3 px ink and 3 px `#08776F` variants).

### 7.1 Button

| Variant | Rest | Hover | Disabled |
|---|---|---|---|
| `primary` | `bg-brand text-white` | `bg-brand-hover` | `opacity-50`, no pointer |
| `secondary` | `bg-white border border-line text-ink` | `bg-wash` | as above |
| `ghost` | `text-brand` no border | `bg-teal-50` | `text-subtle` |
| `danger` | `bg-danger text-white` | darker `#A82828` | as above |
| `glass` (on photo) | `bg-white/15 backdrop-blur text-white border-white/40` | `bg-white/25` | as above |

Sizes: `sm` 36 px (desktop-only dense areas), `md` 44 px (default; matches the 606 existing `min-h-11` uses), `lg` 52 px (mobile primary CTA). Min hit area 44 × 44 always (add invisible padding for 36 px chips). Loading: label stays, a 16 px spinner replaces the leading icon, button disabled, `aria-busy="true"`. One primary button per view.

### 7.2 IconButton

44 × 44 circle (mobile), 36 × 36 on desktop dense rows. Required `aria-label`. Variants: `plain` (header), `outlined` (detail actions: heart, share), `filled` (primary).

### 7.3 Chip / FilterChip / Badge / StatusPill

- **Chip** (category shortcuts, under search): `rounded-full`, `bg-wash`, `text-ink`, 36 px visual height, 44 px hit area, hover `bg-line`.
- **FilterChip selected:** `bg-ink text-white` (or `bg-brand` for market tabs); the choice is reversible and has an `aria-pressed`.
- **Badge** (on photo): one per photo, `rounded-full`, `bg-white/95 text-ink text-xs font-semibold`, optional 6 px `gold` dot for VIP.
- **StatusPill:** §4.1 status map, `rounded-full`, `text-xs font-semibold`, 8 px dot + label; always the same label for the same backend status. Never color alone: label + dot.

### 7.4 Form fields

`Input`, `Select`, `DateField`, `TimeField`, `Textarea`, `PhoneField`. Height 44 px (mobile 48 for text entry), `rounded-ctl`, `border-line` at rest, `border-brand` + ring on focus, `border-danger` + message below on error, `bg-wash` disabled, label above (never placeholder-only), optional helper text `text-xs text-muted`, error text `text-xs text-danger` with `role="alert"` linked by `aria-describedby`. Placeholders are examples, not labels. Date fields open the native picker on mobile; desktop uses the calendar popover. Formats are shown in the field (`12–18 Dec 2026` / `12–18 дек. 2026`).

### 7.5 Search capsule

`rounded-sheet`, `bg-white`, `shadow-card`, 56 px tall (desktop 64). Parts: query (flex), dates+guests button, primary Search. On mobile the query row stays, dates/guests open a bottom sheet. "Dates · 2 guests" default is honest (no preselected dates). Category menu opens from the leading icon.

### 7.6 Cards

One card grammar for every marketplace object:

```
[ photo 4:3 · 1 badge · favourite (optional) ]
Eyebrow: District · Type · Rating      ← text-xs muted
Title (text-card, ≤ 2 lines)           + mono ID (optional)
Meta: bedrooms · m² · guests · distance · features
Price line: "from 7,280 ฿ / night"  or  "On request"
Action (right aligned): "Explore →"    ← one verb per card type
```

Variants: `MarketCard` (stays/experiences/services), `StayCard` (exact unit, dates), `ProjectCard` (development, price band), `ResaleCard` (leasehold, asking price), `GuideCard` (editorial, sand backdrop), `StatCard` (numbers in serif for hero stats only). States: default, hover (`shadow-raised`, image `scale 1.03`), focus (ring on the card), skeleton, empty (never an empty card; hide the card and show the empty state of the section).

### 7.7 Sticky price / request card

Desktop right column (35 %), mobile bottom sheet. Contents in order: price block (total for dates, per-night secondary, "On request" if not priced), what is included, policy summary, primary CTA, secondary "Message host". The price block uses `font-mono` and shows currency explicitly. If data is stale (beyond the operator threshold) the price is "On request" and a notice explains it.

### 7.8 Step indicator (transfer, rental, booking flows)

`Step 1/3 · Route and time` as eyebrow text plus a 3-segment progress line under the sheet title. Steps are short nouns ("Route and time", "Vehicle", "Review"). Back always available (`← All services`). Forward disabled until the step is valid.

### 7.9 Feedback: inline status, toast, alert

- **Inline status** (`role="status"`, `aria-live="polite"`): result of an action on the same screen ("Saved. Guests see the new price within a minute.").
- **Alert** (`role="alert"`): errors that block progress; icon + title + one sentence + action.
- **Toast** (`aria-live="assertive"`): only for global confirmations and SOS; max one at a time, 4 s, bottom-right desktop / top mobile, `rounded-card`, `shadow-float`.
- Never use color alone to indicate an error; pair with text.

### 7.10 Empty, loading, error states

| State | Rule |
|---|---|
| Loading | Skeleton blocks in the shape of the content (no full-screen spinners). Text-only loading: `role="status"` "Loading…" (RU "Загружаем…") |
| Empty (no results) | "Nothing matches “X”. Try a district, a home type or a service — or ask the concierge." + secondary action. Same meaning in RU. |
| Empty (nothing yet) | What this is, why it is empty, one next step ("Your trip is empty. Pick dates on any stay to start.") |
| Error (fetch) | Plain reason + "Try again" + help link. No raw error codes, no "503", no "couldn't load" without a next step. |
| Error (validation) | Field-level message, focus moves to the first invalid field |
| Stale data | Notice with date of last sync and "On request" price |

### 7.11 Sheets, dialogs, menus

Bottom sheet on mobile (`rounded-t-sheet`), centered dialog on desktop (`rounded-sheet`, max 560 px). Scrim `rgba(20,23,26,.45)`. Close: X (44 px), scrim tap, Esc. Title is the action ("Choose dates"). Focus trap, return focus to the trigger. Never use a dialog for a full page.

### 7.12 Navigation components

`Header`, `MarketMenu` (the single market switcher, §2.9), `BackLink` (named destination), `BottomTabBar` (5 items, active `brand`, `aria-current="page"`), `Footer`, `MenuDrawer` (language, currency, account, My Trip, staff links, help), `Breadcrumb` (L2 and above, desktop only). Behaviour and placement: §2.9.

## 8. Micro-interactions and motion

| Token | Duration | Easing | Use |
|---|---|---|---|
| `motion-hover` | 120–160 ms | `cubic-bezier(.22,1,.36,1)` | Hover color/shadow |
| `motion-state` | 200 ms | same | Toggle, tab, chip, focus ring appear |
| `motion-sheet` | 240 ms | same | Sheet, dialog, drawer |
| `motion-image` | 400 ms | same | Image zoom |

Rules: only `transform` and `opacity` animate (never width/height/top). No bounce, no spring, no confetti, no auto-playing video with sound. `@media (prefers-reduced-motion: reduce)` disables transforms and image zoom and keeps opacity fades. Every transition must serve a purpose: show cause→effect (saved, expanded, selected) or give context (sheet origin). Otherwise it is removed.

Touch feedback: pressed state `scale(.98)` for buttons; haptics none (web). Skeletons use a single 1.2 s shimmer.

---

## 9. Tone of voice and localization

This section is the standard for every word the guest, partner or staff member sees: interface labels, buttons, status pills, errors, empty states, emails, WhatsApp messages, documents and page titles. Russian is the reference language for tone; English is written to the same calm standard. Other catalog languages (fr, de, th, zh) are translated from the RU/EN pair and must keep the same glossary and the same placeholders.

### 9.1 The voice in one sentence

**myUNO speaks like a calm, competent local host who works for a public service: clear, polite, friendly and reassuring, never salesy and never vague.**

| Quality | What it means | Not this |
|---|---|---|
| **Calm** | Even pace, no urgency words, no capitals shouting, no exclamation marks | "Ой! Что-то пошло не так!!!" |
| **Clear** | Plain words, short sentences, one idea each, a concrete next step | "Ошибка обработки запроса (код 422)" |
| **Polite** | «вы» to the guest, «мы» for the team, thanks once | «ты», «уважаемый клиент», «Вы» в середине фразы |
| **Friendly** | Warm verbs, personal address, no cold bureaucracy | «Ваше обращение будет рассмотрено в установленном порядке» |
| **Reassuring** | Facts that remove doubt: who does what, when, and how to get help | «Не волнуйтесь!», «Всё будет отлично!» |

The test for every sentence: *Would a calm Gosuslugi-style service write this? Can a guest who reads Russian as a second language understand it on the first try? Does it tell the person what to do next?*

### 9.2 Russian rules (Gosuslugi-like)

1. **Address.** Use «вы» politely, lowercase in the middle of a sentence and «Вы» only at the start of a sentence or message. Never «ты», «гражданин», «клиент» as an address. The team is «мы» or «команда myUNO». (Audit: 37 «вы» against 12 «Вы» in guest strings.)
2. **Sentences.** One idea per sentence, 15–20 words at most, active voice. Break long sentences; lead with the most important fact.
3. **Plain words.** Prefer a Russian word over an anglicism whenever one exists (glossary in §9.4). If an international term is unavoidable, explain it once in plain words and then use the Russian word.
4. **Explain jargon once.** First use: «Защищённая оплата (эскроу) — деньги получает поставщик только после заселения». Later: «Защищённая оплата».
5. **Say what happens next.** Every confirmation, error and empty state ends with a next step, a time and a way to get help: «Мы ответим на WhatsApp в течение 4 часов».
6. **Reassurance is facts.** Replace «Не волнуйтесь!» with a concrete fact: «Оплата не списывается, пока поставщик не подтвердит даты».
7. **No exclamation marks, no caps, no ellipsis for uncertainty, no emoji.** Max one «пожалуйста» per screen, usually in an error.
8. **Numbers before words.** «Ответим в течение 4 часов», not «SLA 4 ч». «3 ночи», not «3н.».
9. **No codes for guests.** Never show «503», `quote_changed`, HTTP or API words. Staff screens may show a short reason plus an action.
10. **No bureaucratic chains.** Avoid 3+ nouns in the genitive: «подтверждение бронирования апартаментов» → «подтверждение брони».
11. **Tell the truth plainly.** «По запросу» means «цена будет известна после запроса»; show «По запросу» with an explanation line, not a fake number or «цена уточняется» without meaning.
12. **Buttons are verbs.** «Отправить запрос», «Выбрать даты», «Попробовать снова». Never «ОК», «Далее» alone, «Отправить» alone where «Отправить что?» is unclear.

### 9.3 English rules

Same structure: plain English, short sentences, "you" to the guest, "we" for the team, no exclamation marks, no hype, no jargon without a plain explanation. British or American spelling: one, British ("organise", "neighbourhood") because the catalogue uses British forms. Numbers: `7,280 THB` in UI for English, `12–18 Dec 2026`; no ordinal abbreviations in body text.

### 9.4 Glossary (one word per concept)

| Concept | RU (guest) | RU (staff) | EN | Never |
|---|---|---|---|---|
| Stay | проживание | проживание | stay | «рент», «рентал» |
| Booking (confirmed) | бронирование | бронь | booking | «букинг» |
| Guest request | запрос | заявка | request | «энквайри» |
| Offer from operator | предложение | оффер | offer | — |
| Price quote | расчёт | расчёт | quote | «квота» (price) |
| Price unknown | по запросу | — | on request | «цена уточняется» |
| Dates | даты | даты | dates | — |
| Check-in / check-out | заезд / выезд | заезд / выезд | check-in / check-out | «чек-ин», «чек-аут» |
| Nights | ночи | ночи | nights | «н.» |
| Unit | квартира, вилла, номер (по типу) | юнит (в CRM), квартира | unit | «юнит» для гостя |
| Manager | специалист | менеджер | manager | «менеджер» для гостя |
| SLA / response time | срок ответа | SLA | response time | «SLA» для гостя |
| Deposit | залог / предоплата (сказать какая) | депозит | deposit | «депозит» без пояснения |
| Escrow | защищённая оплата (эскроу) | эскроу | protected payment (escrow) | «эскроу» без пояснения |
| Leasehold / Freehold | долгосрочная аренда (лизхолд) / полная собственность (фрихолд) | то же | leasehold / freehold | «Leasehold» в русском тексте |
| Instant confirmation | мгновенное подтверждение | — | instant confirmation | «Instant Book» |
| Fast Track (airport) | быстрый проход в аэропорту | Fast Track | fast-track service | «Fast Track» для гостя без пояснения |
| Airport | аэропорт Пхукета | HKT | Phuket airport | «Терминал HKT» для гостя |
| Promo / special offer | акция, специальное предложение | промо | offer | «промо» для гостя |
| Quota (buy) | лимит покупок для иностранцев (квота) | квота | foreign-ownership quota | «квота» без пояснения |
| Lifestyle magazine | Журнал | Lifestyle | magazine | «лайфстайл» |
| Trip bundle / My Trip | план поездки / Моя поездка | — | trip plan / My trip | «бандл», «Trip» |
| Concierge / support | команда поддержки, консьерж-сервис | — | support team, concierge | «консьерж» без пояснения |
| SOS | Экстренная связь | SOS | Emergency SOS | «SOS» без подписи |
| Partner / supplier | партнёр / поставщик | партнёр / поставщик | partner / supplier | смешение терминов |

### 9.5 Anglicism policy

| Class | Rule | Examples |
|---|---|---|
| **Allowed always** | Brand, proper names, legal product names, fixed contact channels | myUNO, Phuket, Bang Tao, The Title, Layantara, WhatsApp, Google |
| **Allowed once, with a Russian explanation, then Russian** | International terms without a short Russian equivalent | эскроу, лизхолд, фрихолд, Fast Track, квота, VIP |
| **Forbidden in guest text** | Words with a clear Russian equivalent | booking, check-in, unit, manager, SLA, promo, deposit, listing, offer (as UI word), instant book, bundle, trip, concierge (as UI word), lifestyle, admin, status (prefer «состояние» or plain status names) |
| **Staff-only** | Technical codes and columns in the CRM | HKT, UTC, USD, CSV, JSON, HTTPS, юнит |

Audit baseline (guest RU strings, 5,585 of 7,147; staff 1,562): «брон…» 119 in guest text (35 «бронь», 84 «бронир…»), «заявк…» 148, «статус…» 49, «заезд» 43, «выезд» 25, «менеджер» 18, «депозит» 10, «промо» 9, «квота» 7, «SLA» 6, «Fast Track» 5, «Leasehold» 5, «Freehold» 6, «лизхолд» 4, «эскроу» 2, «кондо» 5, «Trip» 3, «HKT» 5, «Lifestyle» 6, plus 14 exclamation marks. Every one of these is a candidate for the glossary pass.

### 9.6 Canonical verbs (one action, one label)

| Action | RU | EN | Never |
|---|---|---|---|
| Open a card | `Смотреть →`, `Открыть проект →` | `Explore →`, `Explore project →`, `View →` | «Подробнее», «Ещё», «Details» |
| Open date picker | `Выбрать даты` | `Choose dates` | «Календарь» as the only label |
| Check dates / availability | `Проверить даты` | `Check dates` | «Проверить наличие» (7 uses today), «Check availability», «Ask about dates» |
| Submit a request | `Отправить запрос` | `Send request` | «Забронировать», «Book», «Order», «Send enquiry» (staff only) |
| Sign-in gate | `Войти, чтобы отправить запрос` | `Sign in to send request` | «Sign in to enquire» |
| Price unknown | `По запросу` | `On request` | «Цена уточняется», «Price TBD», «POA» |
| Retry | `Попробовать снова` | `Try again` | «Retry availability check», «Refresh» |
| Cancel / close | `Отмена` (dialog), `Закрыть` (sheet) | `Cancel`, `Close` | «Нет», «Назад» as the only label |
| Save (staff) | `Сохранить` | `Save` | «ОК», «Apply» |
| Emergency | `Экстренная связь` | `Emergency SOS` | «SOS» without a label |

**Reserved words.** «Забронировать»/«Book» only after a confirmed, paid or confirmed-free booking. «Мгновенное подтверждение» only with a verified calendar. «Бесплатно» only when the whole service is free; otherwise say what costs money.

### 9.7 Status vocabulary (one map, guest and staff)

| Backend meaning | RU | EN | Pill color |
|---|---|---|---|
| Request created | `Запрос отправлен` | `Request sent` | ochre |
| Being worked on | `В работе` | `In progress` | ochre |
| Offer made | `Предложение отправлено` | `Offer sent` | info |
| Awaiting confirmation | `Ждём подтверждения` | `Awaiting confirmation` | ochre |
| Confirmed | `Подтверждено` | `Confirmed` | confirmed |
| Declined | `Отклонено` | `Declined` | danger |
| Cancelled | `Отменено` | `Cancelled` | danger |
| Withdrawn | `Отозвано` | `Withdrawn` | neutral |
| Price unknown | `По запросу` | `On request` | ochre |

Housing and transfer statuses are shown separately, never merged into one "trip status". Implement once in `src/domain/statusLabels.ts`; both guest and staff components import it.

### 9.8 Message patterns (RU and EN side by side)

| Type | RU | EN |
|---|---|---|
| **Error, blocking** (what happened, what to do, help) | «Не удалось загрузить даты. Проверьте подключение и попробуйте ещё раз.» + «Попробовать снова» | "We couldn't load dates. Check your connection and try again." + "Try again" |
| **Validation** | «Дата выезда должна быть позже даты заезда.» | "Check-out must be after check-in." |
| **Missing input** | «Выберите район и время для расчёта.» (already good, keep) | "Choose an area and time to calculate." |
| **Confirmation** | «Запрос отправлен. Мы ответим в течение 4 часов в WhatsApp. Следить за запросом можно в разделе «Моя поездка».» | "Request sent. We'll reply on WhatsApp within 4 hours. You can follow it in My trip." |
| **Saved (staff)** | «Сохранено. Гости увидят новую цену в течение минуты.» | "Saved. Guests see the new price within a minute." |
| **Empty search** | «По запросу «…» ничего не нашли. Попробуйте район, тип жилья или услугу — или напишите нам в WhatsApp.» | "Nothing matches “…”. Try a district, a home type or a service — or message us on WhatsApp." |
| **Not available** | «На эти даты виллы заняты. Ближайшие свободные даты: 20–25 июня.» | "No villas are free for these dates. The nearest free dates: 20–25 Jun." |
| **Price on request** | «Цену назовём после запроса. Это займёт до 4 часов.» | "We'll confirm the price after your request. It takes up to 4 hours." |
| **Privacy note** | «Мы передаём поставщику только даты и ваш контакт. Его цены и контакты гостям не показываются.» | "We share only your dates and contact with the supplier. Their prices and contacts are never shown to guests." |
| **Signed out** | «Чтобы отправить запрос, войдите через Google. Это займёт несколько секунд.» | "Sign in with Google to send a request. It takes a few seconds." |
| **Loading** | «Загружаем…» (skeleton preferred) | "Loading…" |

No «Ошибка», «Что-то пошло не так», «Попробуйте позже» alone, «Недостаточно прав» for guests. Never expose a raw status code, a field name, a stack trace or a supplier internal note.

### 9.9 Localization engineering rules

1. **All strings via `t('ru','en')` or the locale catalogs.** No concatenated sentences, no Russian in JSX directly. Placeholders are named: `{count}`, `{name}`, `{date}`, never `${n} ночей`.
2. **Plural rules.** Use `Intl.PluralRules('ru-RU')`: one (1 ночь), few (2–4 ночи), many (5+ ночей). A helper `plural(n, {one, few, many})` lives in `src/i18n/plural.ts`. Never pluralise by string concatenation.
3. **Dates.** `Intl.DateTimeFormat('ru-RU')`: «12–18 дек. 2026», «25 декабря». Date pickers show `дд.мм.гггг` in RU, ISO `yyyy-mm-dd` internally. Durations: «5 ночей», «3 ч».
4. **Numbers.** `Intl.NumberFormat('ru-RU')` with non-breaking spaces: «7 280 ฿»; thousands separator differs by locale (RU space, EN comma). Currency symbol after the number in RU (`7 280 ฿`), code in staff tables only.
5. **Time.** 24-hour clock in RU («14:30»); «4 ч», «24/7» allowed; never «4h» in RU.
6. **Punctuation.** «ёлочки» «…» in RU, “ ” in EN; «—» for the headline dash, «–» for ranges, «−» for minus. Sentence case everywhere. No trailing period on labels and buttons; full sentences in messages end with a period.
7. **Text expansion.** RU is 15–25 % longer than EN. Never fix widths that fit only EN; test the longest label at 360 px and with 200 % zoom.
8. **Placeholders parity.** Every string has the same placeholders in every language; a lint script (`scripts/check-copy.mjs`) compares the sets and fails on mismatch, on Cyrillic in non-RU catalogs, on Latin letters in RU strings outside the allowed list (§9.5) and on `!` in UI strings.
9. **Screens readers.** `aria-label`, `alt` and live-region text follow the same glossary. Do not announce currency codes or IDs unless needed.
10. **Titles and meta.** Page title format `Страница · Место | myUNO` (RU) / `Page · Place | myUNO` (EN). Today: «Пхукет: жильё, впечатления и сервисы | myUNO» (home) vs «Трансферы · Пхукет | myUNO» (transfers) — unify.
11. **Catalogs (fr, de, th, zh).** Translate from RU+EN, not from English alone, when the RU wording is the reference for tone. Do not machine-translate statuses or legal terms without review.
12. **Staff RU** may keep technical terms (CSV, UTC, USD, юнит, SLA) but never shows them to guests. Staff messages to guests follow §9.2 exactly.

### 9.10 Formatting quick table

| Item | RU | EN |
|---|---|---|
| Price | `7 280 ฿ / ночь`, `от 7 280 ฿ / ночь`, `По запросу` | `7,280 THB / night`, `from 7,280 THB / night`, `On request` |
| Date range | `12–18 дек. 2026` | `12–18 Dec 2026` |
| Duration | `5 ночей` | `5 nights` |
| Area | `32 м²` | `32 m²` |
| Distance | `600 м до моря`, `1,2 км` | `600 m to the beach`, `1.2 km` |
| Phone | `+66 95 424 3332` | same |
| Time | `14:30`, `4 ч` | `2:30 pm`, `4 h` (or 24h) |
| Percent | `15 %` (space, Russian typographic rule) | `15%` |
| ID | `H608` (mono, never translated) | same |
| Quote | «ёлочки» | “ ” |

---

## 10. Accessibility

- Target: WCAG 2.2 AA. Contrast: 4.5 : 1 body, 3 : 1 large text and UI boundaries; `subtle` only for non-essential.
- Touch targets ≥ 44 × 44 px; visible focus on every focusable element (single ring style §7).
- Semantic HTML first (`button`, `a`, `label`, `dialog`); `role` only when semantics are impossible.
- Live regions: `role="status"` polite for results, `role="alert"` assertive for errors. The count is 224/176 today: keep.
- Forms: label + `aria-describedby` for helper/error, error summary at the top of long forms, focus to first invalid field.
- Keyboard: tab order follows visual order; Esc closes sheets; arrow keys move tabs/chips; focus trap in dialogs.
- `lang` attribute switches with language; dates/numbers use `Intl`; images have meaningful alt or empty alt.
- Zoom 200 % without loss; no text inside images.

---

## 11. Governance and automated checks

1. **Tokens first.** New color, radius, shadow, font size → add to `@theme` in `src/index.css` and to §4 of this file in the same PR.
2. **Primitives first.** New button/input/card pattern → add a primitive in `src/components/ui/` and use it; a PR that defines a local `const button = '…'` is rejected (40 files do this today).
3. **Copy first.** New string → `t()` with RU and EN in the same PR; add new status words to §9.3.
4. **Design check script** (`scripts/check-design.mjs`, to be added): fails on
   - hex literals in `src/components/**` (allow-list: `src/index.css`),
   - `text-[` font sizes, `rounded-md|lg|xl|2xl|3xl` outside `src/components/ui/`,
   - Tailwind palette color classes (`(bg|text|border|ring|fill|stroke)-(red|green|amber|emerald|rose|slate|gray|stone|neutral|zinc|teal)-[0-9]+`),
   - `outline-none` without a `focus-visible` replacement on the same element,
   - font sizes below 12 px.
5. **PR acceptance (visual):** screenshots at 390 and 1440 px in RU and EN for every changed screen; keyboard tab-through of the changed flow; a "no data" and an "error" state shown; no horizontal scroll.
6. **Ownership:** one person owns `src/index.css` and `src/components/ui/`. Changes there need a second review.

---

## 12. Fix list (prioritized)

Priority: **P0** breaks comprehension or access for guests, **P1** visible inconsistency with a clear fix, **P2** debt and cleanup. None of these fixes is implemented yet; they are the migration backlog from the audit in Appendix A.

| # | Pri | Fix | Where | Effort |
|---|---|---|---|---|
| 1 | P0 | One focus ring (2 px brand, 2 px offset, white halo on dark); remove the 3 px ink and `#08776F` variants | header bag/menu, language/currency selects, 106 `outline-none` | S |
| 2 | P0 | Raise `text-subtle` (#8A929A, 3.2 : 1) out of body copy and placeholders; placeholders use `muted`; min 12 px (remove `text-[11px]`) | ServicesMarketplace, ExperiencesAndCatalog, FirstScreenConcierge | S |
| 3 | P0 | Remove raw error/technical text from guest surfaces; add "Try again" to every failed fetch ("Latest stories couldn't load." on home) | home lifestyle rail, Layantara availability, transfer estimate | S |
| 4 | P0 | One verb per action (§9.6): `Проверить даты` / `Check dates`, `Отправить запрос` / `Send request`, `По запросу` / `On request`; remove double labels on cards; replace «Проверить наличие», «Запросить наличие», «Уточнить условия» | home StayCards, Layantara, AirportTransfer, ManagedHomes | M |
| 5 | P0 | Russian plain-language pass with the glossary (§9.4, §9.5): about 300 «брон…», 148 «заявк…», 18 «менеджер», 10 «депозит», 9 «промо», 6 «SLA», 5 «Fast Track», 5 «Leasehold», 6 «Freehold», 5 «HKT», 6 «Lifestyle», 5 «кондо», 7 «квота»; unify «вы»/«Вы» (37 vs 12); remove 14 exclamation marks | guest components, `t()` pairs | L |
| 6 | P0 | Explain jargon once («защищённая оплата (эскроу)», «долгосрочная аренда (лизхолд)», «квота») | RealEstateHub, Layantara, project pages | M |
| 7 | P0 | **Marketplace navigation model (§2.9):** one market switcher (header menus on every page, drawer on mobile); remove the home 6-tab bar or make it the same menu; named back links in one style (today 4 styles); make `tab=buy` and `tab=help` real routes (`VALID_TABS` lacks them, they render the home page); add a skip link | App.tsx, FirstScreenConcierge, MarketplacePageHeader | M |
| 8 | P0 | **Result header per level (§2.6):** one count line via plural helper (today «Найдено: 11» vs «15 объектов по запросу · 39 вилл Layantara»), one sort control («Сортировка», default «Рекомендуем»; today «Сортировка» vs «Сортировка списка», `recommended` vs `featured`), view switch only when there are two views | Stays, Experiences, Services | S |
| 9 | P0 | **Card system (§2.6):** one anatomy for all markets; remove 4–5 line descriptions from Experiences/Services cards; one CTA verb per card type; «Наличие по запросу» → «Цена по запросу»; host name in meta, not eyebrow | ExperiencesAndCatalog, ServicesMarketplace, Stays cards | M |
| 10 | P1 | Radius: 3-tier tokens (`ctl 10 / card 16 / sheet 24`); replace `rounded-lg/xl/2xl/3xl` (≈ 1,900 uses, 186 files) with primitives + tokens | all cards, buttons, inputs | L |
| 11 | P1 | Replace Tailwind palette and hex (907 palette uses in 145 files, 253 hex in 39 files) with tokens; add status tints and `info`/`sand` | all | L |
| 12 | P1 | Extract `src/components/ui/` primitives (Button, IconButton, Chip, Field, Card, StatusPill, Alert, EmptyState, Skeleton, Sheet, FilterBar, FilterSheet, Facet) and replace 40 local `button`/`field`/`card` constants | components | L |
| 13 | P1 | Header: one height contract (64 desktop / 56 mobile), remove the second toolbar on services pages (100 px desktop, 138 px mobile); one language/currency switcher pattern; container `max-w-[1360px]` everywhere (six places use 1280) | App header, MarketplacePageHeader, MenuDrawer, App.tsx `<main>` | M |
| 14 | P1 | Type scale: home H1 26 px → `text-page`; Layantara H1 72 px serif → `text-display` 52 px max; section H2 mobile 18.4 px → `text-section` 22 px; use the 7 `text-*` utilities everywhere (135 uses today vs 878 `text-sm`) | App.tsx, Layantara.tsx, cards | M |
| 15 | P1 | Touch targets: 36 px chips get 44 px hit areas; currency select 36 px → 44 px; Google sign-in link 16 px tall → button | header, footer | S |
| 16 | P1 | Tap-target spacing: at least 8 px between adjacent targets (25 pairs closer than 8 px on the mobile transfer screen) | ServicesMarketplace, detail headers | S |
| 17 | P1 | Focus and scroll after in-app navigation: focus lands on `BODY` and the scroll position is kept (scrollY 2051 after opening a stay). Move focus to the new H1 or route container, scroll to top, restore on Back | App.tsx router, all detail pages | M |
| 18 | P1 | Shadows: one of `shadow-card / raised / float / sheet` (3 different card shadows today) | cards | M |
| 19 | P1 | Status vocabulary single source (`src/domain/statusLabels.ts`) used by guest and staff pills (§9.7) | Layantara, trip, CRM | M |
| 20 | P1 | Localization helpers: `plural()` (Intl.PluralRules RU one/few/many), `formatMoney`, `formatDate`; no `${n} ночей` string concatenation | `src/i18n/`, `src/currency.tsx` | M |
| 21 | P1 | Page title format `Страница · Место \| myUNO` (today: «Пхукет: жильё, впечатления и сервисы \| myUNO» vs «Трансферы · Пхукет \| myUNO») | `src/domain/pageMeta.ts` | S |
| 22 | P1 | **Filter system (§2.5):** one filter model (facet = id, label, type, options with counts, URL key), `FilterBar` (chips + one «Фильтры · N» control) and `FilterSheet` (mobile, sticky «Применить»); merge the six filter components (`Facet`, `RentalFilters`, `MobileFilters`, `HousingFilterPanel`, `DiningFacets`, `OfferType`); transfer page shows 7 selects and two area controls («Куда», «Район») — reduce to one | ServicesMarketplace, ExperiencesAndCatalog, Stays | L |
| 23 | P1 | **Icons (§2.8):** Lucide only; `strokeWidth 1.5` (today 1.4–1.75); sizes 16/20/24 (today 14–19 ad hoc); remove 16 emoji from UI strings; icon + label, `aria-label` for icon-only | all components | M |
| 24 | P1 | **Buttons (§2.7):** `Button` primitive with 5 variants and 3 sizes, states (default/hover/focus/active/disabled/loading); one primary per view; replace 40 local class constants (today `rounded-lg` 24 vs `rounded-xl` 58, `bg-brand` 29 vs `bg-teal-900` 15) | all components | M |
| 25 | P1 | **Per-level tests and events (§2.12):** browser tests per level (open, filter, sort, card open, back preserves state, reload preserves state, empty, error, axe) and events `market_view`, `search_submit`, `filter_apply`, `sort_change`, `card_open`, `request_open`, `request_send` | tests/e2e, analytics | M |
| 26 | P2 | `prefers-reduced-motion` for all transforms; unify durations to 120/200/240/400 | global CSS | S |
| 27 | P2 | z-index tokens; replace `z-[100]`, `z-50` | App.tsx, overlays | S |
| 28 | P2 | `scripts/check-design.mjs` + `scripts/check-copy.mjs` (hex, arbitrary px, palette classes, `rounded-md/lg/xl/2xl`, `outline-none` without focus-visible, min 12 px; placeholders parity, Latin letters in RU outside the allowed list, `!` in UI strings) as a CI job | CI | M |
| 29 | P2 | axe-core baseline in CI (Playwright + axe, WCAG 2.2 AA): 0 violations today on home, Layantara, transfer and apartment at 1440 and 390 in RU and EN; keep it at 0 and extend to request and sign-in flows | CI | S |
| 30 | P2 | Bottom tab bar (Home · Search · Favorites · Messages · Profile) appears on services, ManagedHomes and project pages but not on home; define the screen list | `BottomNav`, App.tsx | S |
| 31 | P2 | "No horizontal scroll" assertion at 360/390/768/1280 and no clipped text on mobile (currently 0 overflow and 0 clipped on audited routes) | CI | S |
| 32 | P2 | Rewrite root `DESIGN.md` → point to this file (it still says "One-Stop Abroad", 72 px header with 4 links, a trust strip that no longer exists) | docs | XS |
| 33 | P2 | **Market registry (§2.12):** `src/domain/markets.ts` as the single source for id, title, icon, facets, card type, detail route, default sort, empty copy; give the Projects view (`view=projects`) a real design (today 3 unlabeled selects, no count, no cards) | `src/domain/`, App.tsx | M |

Suggested order: 1–6 (focus, contrast, errors, verbs, Russian glossary), then 7–9 (marketplace navigation, result header, cards), then 22–24 (filters, icons, buttons), then 10–21, then 25–33.

---

## Appendix A — Audit findings (2026-12-18)

Method: repository scan of `src/components` (232 files, 79 k lines, 7,237 `t()` calls), token audit of `src/index.css`, a headless Chromium pass over the local build (`http://127.0.0.1:5050`) at 1440 × 900 and 390 × 844 in RU and EN for home, Layantara, services/transfer and buy, a second pass with axe-core 4.10 (WCAG 2.2 AA) and interaction checks (§A.5), and a third pass over the marketplace levels L0–L5 (10 routes × 2 viewports) with icon, button and navigation counts (§2.13).

### A.1 Documentation vs. product

- `DESIGN.md` (root) still describes the old brand **One-Stop Abroad**, a 72 px header with four links, a hero search capsule with rent/buy switch, a 4-item trust strip and a dark admin sidebar. The live app is **myUNO**, has a 68/56 px header, market tabs, no trust strip and a light staff UI. The brand change to myUNO is documented in `docs/myuno-brand-audit.md`; the design document was not updated.
- Tokens in `DESIGN.md` (radius 10/16/24, specific shadows, type scale) are only partly implemented: `@theme` has colors and the `text-*` utilities, but no radius/shadow/z-index tokens and no status tints.
- There is no single design document for the destination flows (Layantara, transfers, My Trip, staff terms). The Destination in a Box docs (`docs/destination-in-a-box/2.1-start.md`, `docs/destination-in-a-box-roadmap.ru.md`) contain UX rules (one hierarchy, one card order, one status vocabulary, mobile acceptance at 360/390 px) that are not reflected in any design file.

### A.2 Token and style inconsistencies

| Area | Measured | Problem |
|---|---|---|
| Colors | 907 raw Tailwind palette classes in 145 files; 253 hex literals in 39 files (201 arbitrary `bg-[#…]`/`text-[#…]`) | Tokens exist but are bypassed; status tints (`#FDECEC` 31×, `#ECF7F2` 20×, `#FDF6E9` 8×) are literals |
| Contrast | `subtle` 3.2 : 1; `gold` 2.6 : 1; `rose-500` 3.7 : 1; `emerald-500` 2.5 : 1 | Fails AA when used as text; `text-subtle` is used 29×, `text-gold` 9×, `text-rose-500` 14× |
| Radius | `rounded-xl` 952, `rounded-lg` 495, `rounded-2xl` 235, `rounded-md` 223, `rounded` 143, `rounded-full` 123, `rounded-3xl` 11; 186 files use `rounded-xl` | Five radii competing; home uses 16 px cards, Layantara/transfer 12 px, pills for chips; DESIGN.md's 10 px is never used |
| Shadows | three card shadows in use (`rgba(7,70,63,.04) 0 2px 10px`, `rgba(18,54,46,.03) 0 3px 16px`, `0 -4px 16px` bottom bars) plus `shadow-lg`; none matches the spec | Inconsistent elevation |
| Type | `text-xs` 1,187, `text-sm` 878, `text-[11px]` 12, `text-[13px]` 3; the 7 role utilities are used 135 times | Ad-hoc sizes; 11 px below minimum |
| Headings | Home H1 26 px/700 desktop, 20 px/700 mobile; Layantara H1 72 px serif/400; transfer H1 26 px/600 | No consistent page-title role |
| Header | 68 px desktop, 56 px mobile; services page adds a second header (100 px desktop, 138 px mobile, transparent) | Two headers on one page |
| Buttons | 40 files define their own `const button/field/card` class strings; variants vary (`rounded-lg` vs `rounded-xl`, `bg-teal-900` vs `bg-brand`, `font-semibold` vs `font-medium`) | No primitive |

### A.3 Interaction and accessibility

- Focus: the audit tabbed through 40 elements; every one is visible, but in **three different styles** — 2 px `#075E59` with white halo (logo, links), 3 px `#172321` (bag, menu), 3 px `#08776F` (language, currency selects). 106 `outline-none` usages; only ~30 `focus-visible` usages overall.
- Touch: mobile search input is 23 px tall (visual height; wrapper 44+), SOS chip 40 px, "Sign in with Google →" is a 16 px-tall link, a 13 × 13 checkbox, a 38 × 44 icon button. Desktop chips ("Yachts & catamarans", "Tours"…) are 36 px tall, currency select 36 px, "Plan my trip" 36 px.
- Motion: durations 200/300/500 only a few times, one `ease-out`, no shared easing; `prefers-reduced-motion` handled in 8 places only.
- No toast system (4 files mention toasts); skeletons in 6 files; `animate-spin/pulse` in 5 places.
- z-index values `z-50` (20×), `z-30`, `z-20`, `z-10`, `z-[100]` (emergency banner) are ad-hoc.
- **Navigation state (second pass).** After opening a stay in the SPA, focus lands on `BODY` (no focus move, no announcement for screen readers) and the scroll position is kept (`scrollY 2051` after clicking a card); Back works and returns to the right URL, and the language switch keeps `apt`/`project` context (good).
- **Adjacent targets.** On the 390 px transfer screen, 25 pairs of interactive elements are closer than 8 px (logo and «Все услуги» 6 px); thumb taps land on the wrong control.
- **Automated check.** axe-core (WCAG 2.2 AA) reports **0 violations** on home, Layantara, transfer and apartment pages at 1440 and 390 in RU and EN. That is the good baseline; it does not cover the request, sign-in, SOS and staff flows.
- **Positive example.** The transfer estimate shows «Выберите район и время для расчёта» when the form is empty — an actionable validation message; use it as the template for §9.8.

### A.4 Copy and UX

- **Action labels for the same guest step** (request dates): `Check dates` (10), `Check availability` (7), `Ask about dates` (1), `Send enquiry` (4), `Quote for your dates` (1), `Request a quote` (3), `Sign in to enquire`, `Message via WhatsApp`, `Ask a question`. A card can show two labels for one action ("Quote for your dates" + "Check dates →").
- **Status words:** `Request sent` (8), `request submitted` (3), `enquiry submitted`, `request received`, `Pending confirmation` (1), `Confirmed` (15), `Declined`, `Cancelled` — no single map, and "Book"/"Booked" are not reserved.
- **Untranslated or mixed copy:** `Leasehold` shown on RU pages; `text-[11px]` labels "What do you need? / Where / When" on the transfer form (desktop); Russian plural "Посуточно и месяц+" label style; mixed "от 7,280 ฿ / night" vs "5,300,000 THB" vs "$270" formats.
- **Error/empty:** home shows "Latest stories couldn't load. Phuket guides are still available." with no retry action; the Layantara screen has "Retry availability check" as a button label (should be "Try again" with a reason). The no-result copy differs in meaning between EN ("Try a district, a home type or a service — or ask the concierge.") and RU ("Укажите другой район или название услуги. Если нужна помощь, напишите нам." — no "home type").
- **Header** shows language/currency as two selects on desktop and "EN · USD" text on mobile; the menu drawer repeats all six languages plus currency (two switchers for the same setting).
- **Home layout:** hero is text-only (no image, no trust strip, no search capsule promise); market tabs (All/Stays/…) and category chips (Yachts, Tours, …) overlap in purpose; "Buy" tab URL falls back to the home view (tab=buy shows the home H1).
- **Layantara** uses a dark glass hero, serif display and pill chips, a language of its own compared with the flat white cards elsewhere; its H1 (72 px serif) dwarfs the home H1 (26 px).
- **Services** has two headers (global + market), step indicator "1/3 · Route and time", and a bottom tab bar on mobile (Home/Search/Favorites/Messages/Profile) that is not present on home.
- **Page titles.** «Пхукет: жильё, впечатления и сервисы | myUNO» (home) vs «Трансферы · Пхукет | myUNO» (transfers): colon vs middle dot, place first vs page first.
- **Address form (RU).** «вы» 37 times vs «Вы» 12 times in guest strings; 14 exclamation marks in guest RU strings; 45 guest strings longer than 160 characters.
- **Search after validation.** After «Выберите район и время для расчёта» the page also shows «Найдено: 2», which reads like a result of the failed action.
- **Russian jargon in guest copy** (counts from the 5,585 guest RU strings; see §9.5): «заявк…» 148, «брон…» 119, «статус…» 49, «заезд» 43, «выезд» 25, «менеджер» 18, «депозит» 10, «промо» 9, «квота» 7, «SLA» 6, «Freehold» 6, «Lifestyle» 6, «Fast Track» 5, «Leasehold» 5, «HKT» 5, «кондо» 5, «лизхолд» 4, «эскроу» 2. Staff components hold 1,562 RU strings with technical terms (CSV, UTC, USD, юнит) that are acceptable behind staff-only screens.
- **Brand in guest strings.** "Lifestyle" (6) and "Trip" (3) remain in guest RU text; «Посуточно и месяц+» label on stay cards (a "+" with no clear meaning).

### A.5 Second-pass findings (Russian copy and interaction)

Marketplace-level findings (levels L0–L5, navigation, filters, cards, icons, buttons) are in §2.13.


Method: 7,147 Russian strings extracted from `t()` calls in 232 components and `App.tsx` (5,585 guest, 1,562 staff by file name), plus a Playwright pass on the local build with axe-core 4.10 and interaction checks (back button, language and currency switch, empty search, empty transfer submit, focus and scroll after navigation, tap spacing, fixed bottom bars, clipped text).

| Area | Result |
|---|---|
| WCAG 2.2 AA (axe) | 0 violations on 4 screens × 2 languages |
| Back button | Works; returns to the previous URL |
| Language switch | Keeps the current view (`apt` / `project` params) |
| Empty transfer submit | «Выберите район и время для расчёта» — good pattern; «Найдено: 2» also shows |
| Focus after navigation | `BODY` (no focus move) |
| Scroll after navigation | Retained (`scrollY 2051`) |
| Tap spacing (mobile transfer) | 25 adjacent pairs closer than 8 px |
| Clipped text on mobile | 0 elements |
| Fixed bottom bars | The mobile tab bar appears on services, ManagedHomes and project pages; not on home |
| Russian copy | 5,585 guest strings; 119 «брон…», 148 «заявк…», 18 «менеджер», 10 «депозит», 9 «промо», 6 «SLA», 6 «Freehold», 6 «Lifestyle», 5 «Fast Track», 5 «Leasehold», 5 «HKT», 5 «кондо», 7 «квота», 14 exclamations, 12 «Вы» vs 37 «вы» |

### A.6 What is already good (keep)

- axe-core WCAG 2.2 AA: 0 violations on the four audited screens in RU and EN.
- 44 px minimum touch target used widely (606 `min-h-11`), `role="status"` (224) and `role="alert"` (176) are widespread, `aria-live` in 24 files, `lang` switching and `Intl` usage are in place, no horizontal overflow at 360/390/768/1280 in the audited routes, the primary teal `#075E59` passes AA on white (7.6 : 1), the wordmark is consistent in the app, and the Russian typography (Golos Text) renders well with Latin.

### A.7 Recommended fixes

See §12. The top nine for the next sprint: focus ring (1), contrast and minimum size (2), guest error states (3), canonical verbs and labels (4), the Russian plain-language pass (5–6), then the marketplace navigation model (7), the result header (8) and the card system (9). Then filters, icons and buttons (22–24).

---

## Appendix B — Screenshots

Captured from a local build (no production data, no sign-in): `home-en-desktop.png`, `home-ru-desktop.png`, `stays-layantara-mobile.png`, `services-transfer-mobile.png`, `noresult-en.png`, `menu-en.png` (in `design-audit/`). Local build shows a 503 from the lifestyle API without the emulator, hence the "Latest stories couldn't load" state; that is the real error-state rendering, not a data problem.
