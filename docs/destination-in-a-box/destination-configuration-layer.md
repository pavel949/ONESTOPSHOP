# Destination Configuration Layer: architecture and data models

22 December 2026. This plan covers how local regulations, currencies, language mixes and partners are loaded for Phuket at runtime, and how the same mechanism takes a second destination without new code.

Requested as "section 3.1.2". No section with that number exists in this repository, `docs/destination-in-a-box/source/` or the marketplace review PDF. This plan builds on `architecture-2.1.md` ("Destination is a configuration, not a separate engine"), `docs/destination-configuration.md` and the code as it stands on `main` (8859704).

---

## 1. What exists today, and what is wrong with it

A destination is one public Firestore document, `destinations/{id}`, typed as `DestinationConfig` (`src/types.ts:428`). It is edited at `/?tab=destination-config` and read by everyone (`firestore.rules:1726`, `allow list: if true`). An optional `policy` (version 1) adds the visa source, the short-term rental status and the presentment currencies (`src/domain/destinationPolicy.ts`).

That is a sound start: one source of truth, admin-only writes and validation in both the client and the rules. Five structural faults stop it from scaling past Phuket.

| # | Fault | Evidence | Consequence |
|---|---|---|---|
| F1 | **Confidential terms sit in a public document** | `partners[].commissionRate` and `paymentMethods[].commissionRate` are fields of `destinations/{id}`, which anyone can list. The seed publishes 12%, 10% and 15% partner rates (`src/data/seedDestinations.ts:146,246`). The rule "Keep … confidential partner terms out" in `docs/destination-configuration.md` is a sentence, not a constraint. | Partner rates can leak to competitors and guests. This also makes a second rate source compete with `commercialTerms/{id}`, which is the real, versioned, server-only source. |
| F2 | **Four lifecycles share one document** | Identity, law, money and contracts are all fields of one record with one `updatedAt`. | A visa fee edit and a commission edit have the same audit trail, the same access and no effective date. Law that changes on 1 April can't be entered in March. |
| F3 | **Defaults live in code, keyed by ID** | `defaultPolicy()` branches on `id === 'phuket'`. `phuketScope()` returns `[]` for any other destination. `src/` and `server/` hold 248 quoted `'phuket'` literals across 98 files. The 18 December audit counts about 1,680 occurrences in 148 files once data and locales are included (`STATE-AUDIT-2026-12-18.md`). | A new destination either silently gets nothing or quietly inherits Thai assumptions, and nobody can see which. |
| F4 | **National facts are re-entered per city** | Chiang Mai is seeded with `currencyCode: 'USD'` although it is in Thailand (`seedDestinations.ts:253`). Visa, VAT and foreign-ownership rules are national, but each destination copies them. | Facts drift between cities in the same country. The second Thai city is the cheapest expansion, yet it is the one most likely to be wrong. |
| F5 | **"Language mix" is stored but drives nothing** | `DestinationConfig.languages` is read only by the admin editor (`DestinationConfigLayer.tsx:118`). UI locale (5 bundles) and content language (`AppLang = 'ru' \| 'en'`) are global. | You can't express "Phuket: RU first, EN, TH for staff; Bali: EN first, ID, RU". |

There is also a copy-and-claims problem. The payment method `wise_escrow` (`type: 'escrow'`, "Released in 24h after client sign-off") is an escrow claim. The commercial model in `commercial-terms.md` is agent, not escrow. Configuration must not be able to publish a claim that the operating model doesn't support. (Fixed with step 0: the type, the field and the wording are gone.)

---

## 2. First principles

1. **A destination fact has an owner, a source, an effective period and an audience.** Model those four properties, not only the value. Any fact without a source is either a draft or marketing copy, never law.
2. **Most regulation is national; destinations are overrides.** Thailand's visa and VAT rules apply on Phuket, Samui and in Chiang Mai. Enter each fact once at the narrowest jurisdiction where it is true.
3. **Unknown is a first-class state.** A missing fact resolves to "review required" and the product says so, as tax and short-term rental already do today. Nothing is inherited across a country border.
4. **Capabilities are derived, never declared.** The product doesn't ask "is this Phuket?". It asks "does this destination have a verified emergency number set, published guides and an active transfer tariff?". A switch that can drift from the data is a bug waiting to happen.
5. **Audience decides storage, not convenience.** Public facts go in public documents. Contracts, rates, bank details and private contacts go in server-only documents. A field can't move between the two by accident, because the rules list exact keys.
6. **One resolver, one snapshot.** The storefront, the admin preview, the server pricing code and the offline SOS bundle all read the same resolved manifest. No surface assembles destination facts on its own.
7. **The money spine is not configurable.** Settlement currency (USD), integer-minor-unit arithmetic, the agent role and frozen operation snapshots are platform invariants. A destination chooses how prices are *shown* and which rails are *offered*, never how money is *accounted*.

---

## 3. Architecture

```
                 ┌─────────────────────────── write side (admin, versioned) ───────────────────────────┐
                 │                                                                                      │
  countryProfiles/{ISO}            destinations/{id}             destinations/{id}/rules/{ruleId}      │
  national law, currency,          identity, status,             jurisdiction-scoped regulation        │
  languages, emergency numbers     geo, clock, locale mix        (effective dated, sourced)            │
                 │                         │                               │                           │
  destinations/{id}/partners/{pid}         │                  commercialTerms/{termsId}   (server-only)│
  public directory entry ─────────────────►│◄──────────────── paymentRails/{id}           (server-only)│
                 │                         │                  fxRates/{date}              (server-only)│
                 └─────────────────────────┼──────────────────────────────────────────────────────────┘
                                           ▼
                           resolveDestination(id, at)   ← one server function (src/domain + server)
                                           │
                    ┌──────────────────────┼─────────────────────────────┐
                    ▼                      ▼                             ▼
     destinationManifests/{id}     server pricing / checkout     offline bundle (SOS numbers,
     public projection, immutable  reads the private projection  rule sources) shipped with
     per content hash, cached                                    each release for public
                    │                                            destinations
                    ▼
     storefront, editor preview, FAQ, Help & Safety, My Trip
```

### 3.1 Layers

| Layer | Owner | Audience | Changes when | Store |
|---|---|---|---|---|
| **Country profile** | Platform ops | Public | National law, currency or emergency numbers change | `countryProfiles/{ISO-3166-1}` |
| **Destination identity** | Destination lead | Public | Launch, rename, status change | `destinations/{id}` (slimmed) |
| **Regulation** | Legal reviewer | Public | A law, decree or fee changes; effective-dated | `destinations/{id}/rules/{ruleId}` and `countryProfiles/{ISO}/rules/{ruleId}` |
| **Language mix** | Destination lead | Public | Market mix shifts | field group on `destinations/{id}` |
| **Money profile** | Finance | Public part / private part | New rail, new currency shown | public: `destinations/{id}.money`; private: `paymentRails/{id}`, `fxRates/{date}` |
| **Partner directory** | Supply ops | Public | Partner verified, paused or retired | `destinations/{id}/partners/{partnerId}` |
| **Commercial terms** | Finance | Server-only | Contract signed or amended | `commercialTerms/{termsId}` (exists, versioned, R4) |
| **Manifest** | Resolver (machine) | Public projection | Any of the above is published | `destinationManifests/{id}` |

### 3.2 Resolution and precedence

`resolveDestination(id, at)` is a pure function over the documents above. It runs on the server when an editor publishes, and in tests with fixtures.

- **Regulation:** a destination rule overrides a country rule **for the same `domain` and `key`**. Otherwise both apply. Rules are filtered by `effectiveFrom ≤ at < effectiveTo`. Overlapping versions of the same key are a data error, rejected on publish (the same rule `commercialTerms` already uses).
- **Currency and language:** a destination field overrides the country field. An absent destination field inherits the country value. An absent country field resolves to `review` (shown as "not configured"), never to a Thai or USD default.
- **Commercial terms:** unchanged order, offer → supplier → vertical default. A missing or invalid term shows "price on request" (`commercial-terms.md`).
- **Capabilities** are computed last, from the resolved facts (§4.6).

### 3.3 Loading at runtime

1. **Publish:** the editor saves a draft. "Publish" calls an admin server endpoint, which runs the resolver and the readiness checks (§6). It writes `destinationManifests/{id}` with `{hash, version, publishedAt, manifest}` and keeps the previous hash for rollback.
2. **Client:** at boot, the client fetches only the manifest for the active destination, once per session and revalidated on focus. Today it lists every destination document (`getAllPages('destinations')`); that is replaced. The selector reads a tiny `destinationIndex` document (id, name, flag, status), so a guest in Phuket never downloads Bali's rules.
3. **Server:** pricing and checkout read the private projection (manifest + rails + terms) through the same resolver, cached in-process by hash.
4. **Offline:** each public destination's emergency numbers and official rule sources are compiled into the release (`public/destinations/{id}.json`, checked by the release `sourceId` hash). Help & Safety still shows emergency numbers with no network.
5. **Language:** the manifest's `localeMix` sets the default UI locale for a first visit with no `?lang=` and no stored choice. It also sets the order in the language menu. The visitor's explicit choice always wins, as with currency today.

---

## 4. Data models

TypeScript is the source. Firestore rules mirror each key list exactly (the existing `hasOnly` pattern). All money is integer minor units. All dates are ISO `YYYY-MM-DD` in the destination's time zone.

### 4.1 Shared building blocks

```ts
/** BCP-47 tag, e.g. 'ru', 'en', 'th', 'zh-Hans'. */
type LangTag = string;
/** ISO 4217, e.g. 'THB'. */
type CurrencyCode = string;
type LocalText = Partial<Record<LangTag, string>>;

/** Who said so, and how sure we are. Required on every regulatory fact. */
interface Provenance {
  status: 'review' | 'verified' | 'expired';
  /** HTTPS link to an official source. Required unless status is 'review'. */
  source: string;
  sourceTitle?: string;
  verifiedBy?: string;   // staff uid
  verifiedAt?: string;   // ISO date
  /** Re-verify by this date; after it the resolver downgrades the fact to 'review'. */
  reviewBy?: string;
}

interface Effective {
  effectiveFrom: string;
  effectiveTo?: string;   // exclusive; absent = open-ended
  version: number;
}
```

`reviewBy` matters: legal facts decay. An expired fact goes back to "check with the authority" on its own, instead of quietly staying wrong.

### 4.2 Country profile (new): `countryProfiles/{ISO}`

```ts
interface CountryProfile {
  iso: string;                    // 'TH'
  name: LocalText;
  currency: CurrencyCode;         // 'THB'
  languages: {
    official: LangTag[];          // ['th']
    /** Languages that financial, legal and safety copy must be reviewed in before going public. */
    legalReview: LangTag[];       // ['th', 'en']
  };
  emergency: EmergencyNumber[];   // national numbers
  updatedAt: Timestamp;
}

interface EmergencyNumber {
  kind: 'police' | 'ambulance' | 'fire' | 'tourist_police' | 'coast_guard' | 'general';
  number: string;                 // dialable, e.g. '1155'
  label: LocalText;
  provenance: Provenance;
}
```

National regulation is stored under `countryProfiles/{ISO}/rules/{ruleId}`, in the same `RegulatoryRule` shape as §4.4.

### 4.3 Destination identity (slimmed): `destinations/{id}`

```ts
interface Destination {
  id: string;                     // stable slug: 'phuket'; never reused
  schemaVersion: 2;
  country: string;                // ISO 'TH' → countryProfiles/TH
  /** Narrowest admin area that its own rules attach to, e.g. 'TH-83' (Phuket province). */
  jurisdiction: string;           // ISO 3166-2
  name: LocalText;
  status: 'draft' | 'pilot' | 'public' | 'retired';
  timeZone: string;               // IANA; validated by validTimeZone()
  geo: { center: {lat:number; lng:number}; bounds: [[number,number],[number,number]] };
  /** Overrides country values; absent fields inherit. */
  localeMix?: LocaleMix;
  money?: MoneyProfile;
  /** URL segment for public routes: /{routeSlug}/sos. Defaults to id. */
  routeSlug: string;
  areas: Area[];                  // replaces neighborhoods (see §5)
  updatedAt: Timestamp;
}
```

`status` replaces the `public` boolean, which only covered draft and public. `pilot` means bookable by invitation or link, but not in the selector. That is the state the architecture plan calls for ("launch a new city after the pilot").

### 4.4 Regulation: `destinations/{id}/rules/{ruleId}`

One discriminated union, one collection. A new rule domain is a new variant, not a new collection or a new field on the destination.

```ts
type RegulatoryRule = Effective & {
  id: string;                     // `${domain}:${key}`, e.g. 'str:licence'
  domain: RuleDomain;
  key: string;
  jurisdiction: string;           // 'TH' or 'TH-83'
  title: LocalText;
  summary: LocalText;             // public, plain language
  provenance: Provenance;
  /** 'inform' shows the rule. 'gate' blocks a product action; only allowed when verified (§6). */
  enforcement: 'inform' | 'gate';
} & RulePayload;

type RuleDomain = 'visa' | 'str' | 'ownership' | 'tax' | 'consumer' | 'transport' | 'safety';

type RulePayload =
  | { domain: 'visa'; payload: { category: string; stayDays: number | null; feeMinor: number | null;
        feeCurrency: CurrencyCode | null; requirements: LocalText[]; renewal: LocalText } }
  | { domain: 'str'; payload: { status: 'review' | 'licensed' | 'restricted' | 'prohibited';
        minimumNights: number | null; requirements: LocalText } }
  | { domain: 'ownership'; payload: { assetType: 'condo' | 'villa' | 'land';
        foreignQuotaPercent: number | null; leaseLimitYears: number | null;
        renewalsAllowed: boolean | null; mechanism: LocalText } }
  | { domain: 'tax'; payload: { label: LocalText; rateBp: number | null;   // basis points; null = review
        appliesTo: ('stay' | 'service' | 'experience' | 'sale')[]; includedInPrice: boolean | null } }
  | { domain: 'consumer'; payload: { topic: 'cancellation' | 'disclosure' | 'deposit'; text: LocalText } }
  | { domain: 'transport'; payload: { topic: 'licence' | 'helmet' | 'airport_taxi'; text: LocalText } }
  | { domain: 'safety'; payload: { emergency: EmergencyNumber[] } };
```

How the current fields map:

| Today | Becomes |
|---|---|
| `visas[]` | `countryProfiles/TH/rules/visa:*` (national) |
| `policy.visaSource` | `provenance.source` on each visa rule |
| `policy.str` | `destinations/phuket/rules/str:licence` |
| `ownershipRules[]` | `countryProfiles/TH/rules/ownership:*` |
| `localizationKeys.taxLabel` / `taxRate` | `rules/tax:vat` with `rateBp`; `null` = "Tax review required" (current behaviour kept) |
| `localizationKeys.disclaimerText` | `rules/consumer:disclosure` |
| Emergency numbers hardcoded in `Safety.tsx:26` (1669, 191, 1155, 199, 1178) and `App.tsx:3451` | `countryProfiles/TH.emergency` + `rules/safety:local` |

Tax uses `rateBp`, not a float `taxRate`, so it fits the integer arithmetic in `commercialTerms.ts`.

### 4.5 Language mix: `Destination.localeMix`

```ts
interface LocaleMix {
  /** UI locale order for this destination's guests: first entry is the first-visit default. */
  guestUi: LangTag[];             // Phuket: ['ru','en','zh-Hans','th','de','fr']
  /** Languages that content records (listings, guides) are authored in. Today: ['ru','en']. */
  content: LangTag[];
  /** Language that staff, suppliers and CRM templates use. */
  operations: LangTag[];          // Phuket: ['en','th','ru']
  /** Guide and partner language filters offered in this market. */
  serviceLanguages: LangTag[];    // feeds the guide-language filter
}
```

Each language is validated against the bundles that actually ship (`src/locales/index.ts`). You can't configure a language the product can't render. The resolver also checks `legalReview` from the country profile: a destination can't go `public` while any `rules/*` summary is missing in those languages. That turns the README's "review financial, safety and legal terms with native speakers" from advice into a gate.

Copy that names a place ("Чем заняться на Пхукете") moves to destination-namespaced keys: `dest.{id}.discover.title`. Locale files hold the template ("Чем заняться: {place}") and the manifest supplies `name`. This removes most of the 248 literals without touching layout.

### 4.6 Capabilities (derived, part of the manifest)

```ts
interface Capabilities {
  sos: boolean;            // ≥1 verified emergency number for police and ambulance
  guides: boolean;         // ≥1 published guide with this destinationId
  stays: boolean;          // str rule not 'prohibited' AND ≥1 approved stay
  sales: boolean;          // ownership rules verified for ≥1 asset type
  transfers: boolean;      // active commercialTerms for a transfer supplier in this destination
  payments: ('card' | 'bank_transfer' | 'qr_local' | 'manager_invoice')[]; // from paymentRails/{id}
}
```

`App.tsx` gates, `phuketScope()`, My Trip filters and the Help routes read `manifest.capabilities`, never an ID. Navigation hides a vertical whose capability is false. It doesn't render an empty shelf or Phuket data.

### 4.7 Money: public profile vs private rails

```ts
/** Public. On Destination.money; overrides the country profile. */
interface MoneyProfile {
  local: CurrencyCode;                 // 'THB'
  presentment: CurrencyCode[];         // display order; must include local and 'USD'
  rounding: { currency: CurrencyCode; stepMinor: number }[]; // e.g. THB to 1 baht
  settlement: 'USD';                   // literal type: not configurable
}

/** Server-only: paymentRails/{destinationId}. Never readable by clients. */
interface DestinationRails {
  destinationId: string;
  rails: {
    id: string;                        // 'promptpay', 'bank_th', 'card_stripe'
    kind: 'card' | 'bank_transfer' | 'qr_local' | 'manager_invoice';
    currency: CurrencyCode;
    enabled: boolean;
    /** Secret Manager reference, never the account itself. */
    detailsRef: string | null;
  }[];
  updatedAt: Timestamp;
}

/** Server-only: fxRates/{YYYY-MM-DD}. Replaces the single thbPerUsd. */
interface FxRates { date: string; perUsd: Record<CurrencyCode, number>; source: string }
```

What goes away: `paymentMethods[].commissionRate` and `escrowSla` on the public document, and the `escrow` kind. A rail's cost to us is a commercial term, so it lives in `commercialTerms`. The client learns only which kinds are available (`capabilities.payments`), the same way `PaymentRails` already hides unconfigured methods today.

### 4.8 Partners: public directory, private terms

```ts
/** Public: destinations/{id}/partners/{partnerId} */
interface PartnerListing {
  id: string;                          // = supplierId used by commercialTerms
  name: string;
  category: 'legal' | 'visa' | 'cleaning' | 'driver' | 'tutor' | 'developer' | (string & {});
  areas: string[];                     // Area ids
  languages: LangTag[];
  verification: Provenance;            // licence or registration source
  status: 'listed' | 'paused' | 'retired';
  /** Public promise only. The contractual SLA lives in commercialTerms. */
  responseTarget?: { minutes: number };
}
```

Commission, payout and SLA penalties stay in `commercialTerms/{termsId}`, joined by `supplierId`. A directory listing still approves nothing and pays nothing, as today. Once partners are one document each, the rules for `partners/*` can list exact keys with no `commission*`, so a commission field can't be written there at all. That check is cheap per document. On today's list field it is not: unrolled over 30 entries it exceeds the 1,000-expression limit, which is why step 0 uses the `entrySchema` marker instead.

### 4.9 Manifest (machine-written): `destinationManifests/{id}`

```ts
interface DestinationManifest {
  id: string;
  hash: string;                        // sha256 of the canonical JSON below
  previousHash: string | null;         // one-click rollback
  publishedAt: Timestamp;
  publishedBy: string;
  asOf: string;                        // date the rules were resolved for
  identity: Pick<Destination, 'id'|'name'|'country'|'jurisdiction'|'status'|'timeZone'|'geo'|'routeSlug'|'areas'>;
  localeMix: LocaleMix;                // resolved: destination over country
  money: MoneyProfile;                 // resolved, public part only
  rules: RegulatoryRule[];             // effective at asOf, country + destination merged
  emergency: EmergencyNumber[];
  partners: PartnerListing[];          // status === 'listed'
  capabilities: Capabilities;
  readiness: ReadinessReport;          // §6
}
```

Rules effective in the future are resolved at publish time with `asOf = today`. A scheduled job republishes at 00:05 destination time on any day where a rule's `effectiveFrom` or `effectiveTo` falls, or a fact passes its `reviewBy` date. Clients never evaluate dates themselves.

---

## 5. Phuket under the new model

| Fact | Lives in | Value / state |
|---|---|---|
| Currency THB, presentment THB → USD | `countryProfiles/TH.currency`; `destinations/phuket.money.presentment` | inherited + override |
| Visa categories, fees | `countryProfiles/TH/rules/visa:*` | `review` until checked against thaievisa.go.th |
| Short-term rental | `destinations/phuket/rules/str:licence` | `review`, no minimum nights (as today) |
| VAT | `countryProfiles/TH/rules/tax:vat` | `rateBp: null` until verified; still shows "Tax review required" |
| Emergency numbers | `countryProfiles/TH.emergency` + `destinations/phuket/rules/safety:local` (tourist police, marine) | verified before `status: public` is re-confirmed |
| Language mix | `destinations/phuket.localeMix` | guest UI ru, en, zh-Hans, th, de, fr; content ru, en; operations en, th, ru |
| Partners | `destinations/phuket/partners/*` | existing directory entries without rates; rates move to `commercialTerms` |
| Areas | `destinations/phuket.areas` | from `src/data/areas.ts`; `averagePricePerMonth` dropped (an unsourced number on a public document) |
| Rails | `paymentRails/phuket` | PromptPay, THB bank, card, manager invoice, mirrored from today's server env |

**Koh Samui** (if it comes next) would need: one `destinations/koh-samui` document with jurisdiction `TH-84`, its own STR and safety rules, areas and partners. Currency, visas, VAT, ownership and national emergency numbers are inherited from `TH` with no re-entry. **Bali** would need a new `countryProfiles/ID` first. Until that exists, the resolver reports every Indonesian fact as `review` and readiness blocks `public`.

---

## 6. Readiness: what "can go public" means

`readiness` is computed by the resolver and stored on the manifest. The publish endpoint refuses `status: 'public'` unless every blocking check passes. The same check runs in CI against the fixture manifests.

| Check | Blocking for `public` | Blocking for `pilot` |
|---|---|---|
| Time zone valid, jurisdiction under its country | yes | yes |
| Police and ambulance numbers verified, within `reviewBy` | yes | yes |
| Local currency resolved, at least one enabled rail for it | yes | yes |
| Every `enforcement: 'gate'` rule is `verified` | yes | yes |
| Rule summaries present in every `legalReview` language | yes | no |
| No rule in `review` for a vertical whose capability is true (e.g. stays on while STR is `review`) | warning, shown on the page as "check with authority" | no |
| No partner listing without verification provenance | yes | no |
| Place-named copy keys present for every `guestUi` language | warning | no |

This replaces the prose list in `docs/destination-configuration.md` ("Limits for a second destination") with a test.

---

## 7. Security and access

| Path | Read | Write |
|---|---|---|
| `countryProfiles/{iso}`, `…/rules/*` | public | admin, via publish endpoint |
| `destinations/{id}`, `…/rules/*`, `…/partners/*` | public (exact key lists) | admin, via publish endpoint |
| `destinationManifests/{id}`, `destinationIndex` | public | server only (admin SDK) |
| `paymentRails/{id}`, `fxRates/*` | server only | server only |
| `commercialTerms/*` | unchanged (admin/finance) | unchanged |

Rule tests to add to `tests/destinationRegistry.rules.test.mjs`:
- A client can't write any key matching `commission*`, `account*`, `iban`, `swift` or `escrow*` under `destinations/**` or `countryProfiles/**`.
- An anonymous client can't read `paymentRails/*`.
- Only the admin SDK can write a manifest.

---

## 8. Migration: no big bang

Each step ships alone and keeps Phuket working. The reader dual-reads (new modules first, then legacy fields) until the last step.

| Step | Change | Done when |
|---|---|---|
| **0. Stop the leak** (done in this PR, except the production scrub) | Remove `commissionRate` from the public partner and payment shapes, the editor and the seed. The save path keeps only allow-listed keys. The rules require `entrySchema: 2`, which refuses older editors that copied rates. `scripts/scrubDestinationTerms.ts` cleans stored documents and backs them up first. The `escrow` payment type, `escrowSla` and other escrow wording are removed too; the scrub drops stored escrow entries. | Unit, rules and editor tests green; production scrub run by the owner |
| **1. Country profile + resolver** | Add `CountryProfile`, `RegulatoryRule`, `resolveDestination()` with fixtures for TH/Phuket. Legacy fields map into the resolver output. | Resolver output for Phuket equals what the storefront shows today (snapshot test) |
| **2. Manifest publishing** | Publish endpoint, `destinationManifests`, `destinationIndex`. The client reads the manifest instead of listing all destinations. | Storefront and FAQ render from the manifest; rollback restores the previous hash |
| **3. Capabilities replace ID branches** | Replace `defaultPolicy`'s Phuket branch, `phuketScope`, the `App.tsx` gates and My Trip filters. `/phuket/*` routes become `/{routeSlug}/*`, with permanent redirects that keep existing URLs. | `grep "=== 'phuket'"` in `src/` returns 0 outside seeds and tests |
| **4. Locale mix + namespaced copy** | `localeMix` drives the first-visit default and menu order; place names come from the manifest. | A fixture destination with `guestUi: ['en']` shows no Russian place copy |
| **5. Money split** | `paymentRails/{id}`, `fxRates`; `thbPerUsd` becomes `perUsd.THB`. The ledger is untouched. | Checkout for Phuket is identical; payment tests green |
| **6. Dry run** | A second destination in `pilot` status, e.g. Koh Samui, to prove inheritance, then a non-TH fixture to prove currency and language. | Readiness report is accurate; no Thai fact appears in the non-TH fixture |

Step 0 is a data-exposure fix, done in this PR except the production scrub, which needs production credentials.

---

## 9. What this deliberately does not do

- **No rules engine.** Rules are typed data with a small fixed set of domains. A new domain is a code change with a test, which is the right friction for law.
- **No per-destination ledger, settlement currency or commission math.** Those stay platform invariants (`commercialTerms.ts`, USD settlement).
- **No automatic legal enforcement.** `gate` can block a product action (e.g. hide short stays where STR is prohibited). It never asserts that a listing is legal. Legal sign-off stays with people.
- **No machine-translated legal copy going public.** Machine translations may draft, but readiness blocks `public` until the `legalReview` languages are present, and a person is expected to review them.

---

## 10. Decisions for the owner

1. **Next destination after Phuket:** a second Thai city (cheap: proves inheritance) or a new country (proves the full model).
2. **Who may verify regulatory facts:** a named legal reviewer role, or admins until one exists.
3. **Partner response targets:** whether a public "responds within N minutes" promise is wanted at all, given the contractual SLA already lives in `commercialTerms`.
