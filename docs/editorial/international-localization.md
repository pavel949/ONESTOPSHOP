# International editorial standard

Scope: ONESTOPSHOP, all customer-facing and staff interfaces, editorial content and SEO. Supported locales: en, ru, fr, de, th, zh (Simplified Chinese).

## Voice
Professional, welcoming, clear and locally informed. Use sentence case for interface labels. Prefer specific actions and factual descriptions to hype. Address the customer respectfully. Russian uses «вы»; French uses vous; German uses Sie. Thai should be polite and natural; Chinese concise and idiomatic. Never imply guaranteed availability, approval, returns or booking confirmation without evidence.

## Canonical customer navigation (proposed)
| en | ru | fr | de | th | zh |
|---|---|---|---|---|---|
| Places to stay | Аренда жилья | Hébergements | Unterkünfte | ที่พัก | 住宿 |
| Property for sale | Покупка недвижимости | Biens à vendre | Immobilien zum Kauf | อสังหาริมทรัพย์สำหรับขาย | 房产出售 |
| Experiences | Экскурсии и впечатления | Activités et excursions | Erlebnisse und Ausflüge | กิจกรรมและทัวร์ | 体验与旅行活动 |
| Local services | Услуги | Services locaux | Lokale Dienstleistungen | บริการในพื้นที่ | 本地服务 |
| Car rental | Аренда автомобилей | Location de voitures | Mietwagen | รถเช่า | 汽车租赁 |
| Yacht charters | Аренда яхт | Location de yachts | Yachtcharter | เช่าเรือยอชต์ | 游艇租赁 |
| Restaurants | Рестораны | Restaurants | Restaurants | ร้านอาหาร | 餐厅 |
| Lifestyle & guides | Жизнь и путеводители | Vie locale et guides | Alltag und Reiseführer | ไลฟ์สไตล์และคู่มือ | 生活与指南 |

These are editorial proposals, not changes to stored category identifiers or routing.

## Localization acceptance
Preserve placeholders, prices, currencies, units, conditions, IDs, aliases and routes. Do not change settlement or booking logic. Existing English source phrases are dictionary keys: update every dependent translation and registry mapping atomically when changing them. Prefer stable semantic keys in future work, with an explicit migration. Do not translate customer-generated content without permission. Distinguish requests, quotes, payments and confirmed bookings. Native specialist review is required for legal, financial, safety and immigration copy.

## Baseline audit, 2026-12-16
Union of four additional locale dictionaries: 5579 keys. Missing relative to union: de 34, fr 49, th 129, zh 171 (383 entries total). This is not a full source-coverage metric; some entries are technical tokens or obsolete copy. Review actual source usage before removal or translation. Existing article and about-page editorial models support en/ru only. Audit live CMS separately.

## Release gates
1. Inventory active source strings and classify invariant tokens.
2. Review English/Russian copy and align all six locales.
3. Validate placeholder parity, missing active keys and unintended fallback.
4. Check desktop/mobile rendering, forms, errors, booking states and localized SEO.
5. Review high-risk claims and native-language quality.
6. Deliver isolated commits for AI Studio; do not merge main or deploy without approval.
