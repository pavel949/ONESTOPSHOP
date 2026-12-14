# DESIGN.md — One-Stop Abroad (Resort Editorial & Managed Marketplace)

## 1. Brand Essence & Positioning
- **Brand:** One-Stop Abroad
- **Core Promise (RU):** «Ваш дом, сервис и спокойствие за рубежом — со своей командой на месте»
- **Core Promise (EN):** "Your home, local care, and peace of mind abroad — backed by our on-island team."
- **Visual Archetype:** *Quiet Tropical Luxury × Precision Hospitality* (inspired by Aman Resorts, Onefinestay, Plum Guide, and Airbnb Luxe — never a dark crypto/trading terminal).
- **Emotional Goal:** Effortless warmth, high financial trust, clarity on complex real estate/escrow/SLA terms, and effortless discovery of villas, condos, projects, yachts, and 24/7 local services.

---

## 2. Color System (Dual-Mode Architecture)

### A. Public Storefront & Guest Hub (Warm Editorial Light Mode)
- **Primary Canvas (`--bg-canvas`):** `#FAF8F4` (Warm Alabaster / Limestone)
- **Elevated Surface / Cards (`--bg-surface`):** `#FFFFFF` (Pure Crisp White)
- **Subtle Surface / Inputs & Strips (`--bg-subtle`):** `#F2EFE9` (Warm Sand Tint)
- **Primary Ink (`--text-primary`):** `#14171A` (Deep Coastal Charcoal — high legibility)
- **Secondary Ink (`--text-secondary`):** `#5E666E` (Muted Slate)
- **Muted / Captions (`--text-muted`):** `#8A929A`
- **Primary Trust Accent (`--accent-primary`):** `#0F4C4C` (Deep Andaman Teal — primary CTAs, verified badges, active map pins)
- **Primary Accent Hover:** `#0B3A3A`
- **Luxury Highlight (`--accent-gold`):** `#C89B3C` (Brushed Champagne Gold — VIP tags, featured spotlights, ratings stars, promo accents)
- **Escrow / Instant Book Success (`--status-success`):** `#157F56` (Emerald Leaf, soft tint `#ECF7F2`)
- **Partner Request / SLA Notice (`--status-amber`):** `#B7791F` (Warm Ochre, soft tint `#FDF6E9`)
- **24/7 SOS / Alert (`--status-danger`):** `#C53030` (Refined Terracotta Red, soft tint `#FDECEC`)
- **Hairline Borders (`--border-subtle`):** `rgba(20, 23, 26, 0.08)`
- **Focus Ring:** `2px solid #0F4C4C` with `2px` offset

### B. Operations, Partner CRM & Admin OS (Clean Neutral SaaS)
- **App Canvas:** `#F5F6F8`
- **Sidebar:** `#111418` (Deep Slate Navigation Rail with `#FFFFFF` active text and `#E5B84B` accent dot)
- **Cards & Tables:** `#FFFFFF` with `1px solid rgba(17, 20, 24, 0.08)`
- **Data Highlights:** Tabular monospace metrics, muted semantic status tags (no neon glows)

---

## 3. Typography (Native Cyrillic + Latin Excellence)
- **Display & Headings:** `Golos Text` (700 / 800, letter-spacing `-0.025em`, line-height `1.12`) — crisp modern geometry with native Russian Cyrillic support. Optional editorial serif accent `Cormorant Garamond` (600, italic/regular) for hero sub-eyebrows or destination names.
- **UI Body & Controls:** `Golos Text` (400 / 500 / 600, line-height `1.5`, base `15px–16px`).
- **Prices, IDs, Rates & Tables:** `JetBrains Mono` (500 / 600, `font-variant-numeric: tabular-nums`) for property codes (`OSA-PKT-4021`), nightly/monthly rates, FX conversions, and commission splits.
- **Type Scale:**
  - Hero H1: `44px–56px` desktop / `30px–34px` mobile
  - Section H2: `28px–32px`
  - Card Title H3: `17px–18px` (600 weight, max 1–2 lines)
  - Metadata / Labels: `12px–13px` (500 weight, never tiny `<11px` illegible copy)

---

## 4. Layout Grid, Spacing & Elevation
- **Container Max Width:** `1280px` (`max-w-7xl`), horizontal page padding `24px` desktop / `16px` mobile.
- **Grid Rhythm:** 12-column responsive grid, `24px` gutter (`gap-6`), `64px–80px` vertical rhythm between major homepage sections.
- **Corner Radius Scale (Strict 3-Tier):**
  - Small controls (buttons, inputs, selects): `10px`
  - Standard cards & panels: `16px`
  - Hero search capsule, modals, bottom sheets: `24px` (search bar may use full pill `9999px` on desktop)
- **Elevation (Soft, Never Heavy):**
  - Default card: `0 1px 2px rgba(20,23,26,0.04), 0 4px 16px rgba(20,23,26,0.04)` + `1px solid rgba(20,23,26,0.07)`
  - Hover card: `0 8px 28px rgba(20,23,26,0.09)` + subtle image scale `1.03`
  - Sticky booking box / floating search bar: `0 12px 36px rgba(20,23,26,0.10)`

---

## 5. Iconography & Imagery Rules
- **Icon Library:** Thin, refined stroke icons (`stroke-width: 1.5px` — Phosphor Light/Duotone or Material Symbols Rounded weight 300).
- **Zero-Clutter Metadata Rule:**
  - Maximum **1 badge** overlaid on top-left of a property photo (e.g., `Featured` or `Instant Book` or `-10% Early Bird`). Never stack 3–4 pills over images.
  - Under each property photo: maximum **4 clean scannable lines**:
    1. District + Property Class + Star Rating (`Банг Тао · Вилла · ★ 4.9`)
    2. Title + subtle mono ID (`Laguna Pool Residence · OSA-PKT-104`)
    3. Specs + Calendar Trust (`3 сп. · 240 м² · Instant Book · Эскроу`)
    4. Price in selected currency (`₽ 24 500 / ночь · $270`)
- **Photography Direction:** Sunlit, architectural resort photography, warm golden-hour lighting, turquoise Andaman Sea / lush tropical greenery, clean 4:3 aspect ratio on listing cards and 5-photo mosaic (`1 large + 4 grid`) on property/project detail pages.

---

## 6. Key Page Templates & Navigation Architecture
1. **Single Clean Header (72px height, sticky with `backdrop-blur-xl`):**
   - Left: Wordmark `One-Stop Abroad` + compact Destination selector (`Пхукет ▾`).
   - Center: 4 primary links (`Недвижимость`, `Впечатления`, `Сервисы`, `Инвестиции`).
   - Right: `Стать партнёром` text link · Currency/Language switcher (`RUB · RU ▾`) · Account pill menu (holds *My Hub*, *Visas*, *Operations/Admin*, *Registries*, *Role Switcher*, and *24/7 SOS*).
   - **Rule:** Never show a second cluttered utility toolbar under the header on public pages.
2. **Homepage Hero (60% viewport height):**
   - Full-bleed sunlit villa/coastline editorial image with subtle bottom gradient scrim (`rgba(20,23,26,0.55)`).
   - Headline + 1-line subtitle.
   - Floating **Unified Search Capsule** inside Hero: `[Локация / Проект] | [Заезд – Выезд] | [Гости] | [Аренда / Покупка] | [Найти]`.
   - Immediately below Hero: **4-item Trust Strip** (`40+ специалистов на месте · Эскроу-защита оплаты · Проверенные календари · Поддержка 24/7 на русском`).
3. **Promo & Marketplace Grid:**
   - Curated horizontal **Featured Deals / Spotlight** strip (visual photo cards with promo badge + CTA).
   - Sticky Category Bar (`Все`, `Проекты и комплексы`, `Виллы`, `Кондо`, `Курорты`, `Новостройки`, `Вторичка`) + `Фильтры` button + `Список / Карта` split-view toggle.
4. **Property & Project Detail Page (Full Page, Not Cramped Modal):**
   - Top 5-photo mosaic + video tour trigger.
   - 2-column layout (65% left content / 35% right sticky booking widget):
     - Left: Project vs. Unit amenities, gated security & visitor access, interactive Google Map + distance matrix cards, filterable available unit catalog with floorplans.
     - Right: Sticky booking card with live rate breakdown, **Hybrid Calendar Trust Card** (`Instant Book · Owned Calendar` OR `Verified Request · 4h Partner SLA` + expandable Escrow & Backup Replacement Guarantee).
5. **Become a Partner Portal:**
   - Editorial value-prop hero → 3 selectable Partner Track cards (Property Owners, Local Services, Experiences & Yachts) → transparent canonical commission schedule → clean multi-step application form.
6. **Admin & Partner Operations Console:**
   - Left dark vertical sidebar (`240px`) grouped by: *Inventory & Projects*, *Partners & Approvals*, *Promo Manager*, *Commissions & SLA Queue*, *24/7 SOS Dispatch*, *Canonical Registries*.
   - Right workspace with KPI summary strip, filterable tables, and Slide-over Drawers for creating/editing properties, promos, and partner overrides.

---

## 7. Motion & Interaction Guidelines
- **Easing:** `cubic-bezier(0.22, 1, 0.36, 1)` (calm, luxurious deceleration; zero bouncy springs).
- **Durations:** Micro-hover `160ms`, card/modal transitions `240ms`, image zoom `400ms`.
- **Feedback:** Subtle bottom-right toast notifications, skeleton shimmer loading states (no full-screen blocking spinners), smooth `layoutId` sliding tab indicators.
