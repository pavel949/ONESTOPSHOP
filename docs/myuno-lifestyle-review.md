# myUNO Lifestyle · From a destination directory to a daily edition

> [Phuket pilot implementation, screenshots, verification and remaining launch work](myuno-lifestyle-pilot.md). The audit below records the earlier build.

**Product and editorial review | 16 December 2026 | Phuket pilot**

**Recommendation.** Let readers enter the Phuket edition directly today. Earn the right to make it the front page by publishing a useful local briefing consistently, then test it against the search-led homepage. Keep direct booking and owner links available throughout. The pilot can run alongside the existing homepage without rewriting marketplace navigation.

A reader opening myUNO on Thursday should find something worth doing on Saturday, know what has changed near them and be able to ask the local team a question. Someone moving next year should find an equally good reason to save the page. A reader who never books should still get the answer.

[Reader journey](#1-what-readers-see-now) · [Editorial tools](#2-what-the-team-can-actually-publish) · [Global references](#3-global-editorial-benchmarks) · [Audience](#4-reader-needs-and-fears-to-validate) · [Front page](#5-what-the-front-page-should-feel-like) · [Voice and media](#6-content-voice-and-pictures) · [Rhythm and workflow](#7-publishing-that-can-be-sustained) · [Decision gates](#8-build-order-and-front-page-decision)

## 1. What readers see now

This review covers the local production build of the review branch based on `57def20`, the existing editorial server and its bundled content. Captures use Chromium. The commercial APIs were simulated as unavailable in the baseline. An additional successful magazine response used the repository's Phuket stories, explicitly marked published for that test only. This is evidence of interface and routing behavior. Live inventory, publication counts, newsroom staffing, email delivery, assistive technology and real-world conversion were not verified.

| 1 · Homepage | 2 · Lifestyle | 3 · Phuket, successful fixture |
|---|---|---|
| <img src="lifestyle-evidence/01-home.jpg" width="260" alt="Two rows sit above the homepage photograph, with Explore Phuket and Lifestyle separate."> | <img src="lifestyle-evidence/02-directory.jpg" width="260" alt="Two destinations appear first as buttons and again as large text cards."> | <img src="lifestyle-evidence/03-issue.jpg" width="260" alt="On a loaded Phuket edition, island controls and a form precede the first story."> |
| Explore Phuket and Lifestyle lead to different reading experiences. | The first tap asks a Phuket reader to choose an island again. No lead story. | A date, category code and text card arrive after a second hero and a form. |

| 4 · Open through Family | 5 · Same article by direct URL | 6 · Magazine unavailable |
|---|---|---|
| <img src="lifestyle-evidence/04-topic.jpg" width="260" alt="A filtered article opens on school results from the Russian guide archive."> | <img src="lifestyle-evidence/05-article.jpg" width="260" alt="The direct article opens on the destination hero and byline."> | <img src="lifestyle-evidence/06-outage.jpg" width="260" alt="The outage screen shows a failed feed, search controls and an inactive digest."> |
| The browser scrolls beyond the story. | The headline starts about 496 px down. | A useful saved guide is below the fold in a closed panel. |

1. **Enter.** At 390 × 844 the white homepage header takes 101 px, made up of a 56 px account row, a 44 px utility row and a border. It consumes 12% of the screen before search. The 65 px bottom bar covers the lowest two category captions at first paint in the outage state. The first rental card starts near y=910. There was no horizontal overflow at the four widths tested.
2. **Choose.** The desktop top menu takes 73 px, followed by a second 44 px strip mostly empty on the left. The hero begins at y=121. At y=331 the search panel repeats almost the whole commercial menu. At 768 px the first visible Lifestyle shortcut in this test appeared about 2,618 px down the page. The desktop menu opens the island chooser while the hero opens the Phuket edition.
3. **Browse.** The standalone Lifestyle header is only 57 px, but drops the primary navigation, familiar icon and account controls. The destination page spends another 274 px on introductory text and island switches. In the loaded sample, topic keys such as “civic” are exposed as labels. The sample has no photography. In the failure state, the site devotes space to an unavailable digest and a search it cannot complete.
4. **Read and return.** Opening Family → *Four ideas for a family day in Phuket* put the headline **1,794 px above** the viewport. Back landed 902 px below the result. In a separate saved-guide test, *All guides* returned to the top, 1,409 px above the results. Direct article links worked. The root cause is shared `section` state and unconditional scrolling in [Lifestyle](../src/components/Lifestyle.tsx#L27) and [LifestyleReader](../src/components/LifestyleReader.tsx#L9).
5. **Act.** The bilingual trial-week guide reached Stays and Airport Transfers. In a separate test using supported category tags, the magazine sent yachts to general Services and property buyers to rentals. The shipped fixture has no such tags. The bug is in [the link mapping](../src/components/LifestyleReader.tsx#L29). Preserve the meaning of rentals, sales and projects as distinct actions.
6. **Return tomorrow.** The journal and library have separate search, topic and archive systems. At the time of testing, the bundled English restaurant filter could return a single Russian table-request checklist. The fallback for Urban life had zero items. A reader cannot reliably predict what “Archive”, “Guides” or “Lifestyle” contains.

[Desktop homepage](lifestyle-evidence/07-home-desktop.jpg) · [Desktop directory](lifestyle-evidence/08-directory-desktop.jpg) · [Phuket during outage](lifestyle-evidence/09-phuket-desktop.jpg) · [English food filter](lifestyle-evidence/10-food.jpg) · [Useful long-stay guide](lifestyle-evidence/11-trial.jpg)

**Accessibility.** Preserve the large, labelled island controls and strong dark-teal contrast where useful. Small inline topic links sit close together. Give interactive targets at least 44 × 44 CSS px, allow long localized labels to wrap, announce result counts and restore keyboard focus on Back. The unexpected scroll, covered captions and language changes impose particular costs for keyboard and low-vision readers. Test keyboard-only use, 200% zoom, screen readers, reduced motion and caption quality before release.

## 2. What the team can actually publish

| Capability | Current implementation | What this means for an editor |
|---|---|---|
| Editorial desk | [Separate route](../src/main.tsx#L34) at `/lifestyle/editorial`. The existing [admin Content entry](../src/components/Consoles.tsx#L948) opens the legacy library. | An operator can easily update the wrong collection. Add a clearly named **Editorial desk** entry for authorized staff and label the older library explicitly. |
| Writing and approval | [CMS](../server/lifestyleCms.ts#L27) supports guide, news, event and review, with area, audience, sources, checked date, visit evidence and revision checks. Admin-backed database and `LIFESTYLE_CMS_ENABLED=true` required. A different authorized publisher must approve the submitted revision. | Preserve independent review. In a one-person shift, queue work for a second reviewer. A founder cannot self-publish the last revision under the current rule. Verify the deployment flag and assign a backup publisher before promising a rhythm. |
| Authoring friction | [Editor](../src/components/LifestyleEditorialDesk.tsx#L40) uses a single body and text parsing for sources. Even a saved draft must satisfy the full content validator. | Allow incomplete private drafts. Use separate source title and URL fields, autosave, media captions and a phone preview. Apply strict checks at review and publication. |
| Media | External HTTPS images, PDFs and YouTube embeds have checks for rights, alt text and transcripts. [Upload path](../server/lifestyleMedia.ts) is limited to emulator quarantine, without a working production scan-to-publish chain. | Use rights-cleared hosted media during the pilot. Keep unscanned files blocked. Avoid promising direct video upload. |
| Collection and discovery | [Public feed](../server/lifestyleCms.ts#L139) caps documents at 200 before language selection. [Reader](../src/components/LifestyleReader.tsx#L10) looks up the slug in that list. [Server HTML](../server/lifestyleSeo.ts#L24) reads a different set. | A valid result in search can disappear after JavaScript loads. Resolve by destination, language and slug on both clients. Paginate by publication time with an ID tie-breaker. |
| Retention | Island Pulse issues and legacy guide following exist. [Issue delivery](../server/lifestyleIssues.ts#L62) is a test and the reader displays an inactive delivery notice. | Ship an on-site edition first. Show a subscription only when consent, unsubscribe, delivery and failure handling work. |

**Inventory.** The [guide sources](../src/data/islandGuides.ts) and [topic data](../src/data/topics.ts) provide 62 starter items and six additional playbooks. Sixteen have bilingual material including 53 checklist tasks. The other 52 are marked Russian. The 62 starter records share one publication date, which cannot reliably indicate freshness. The [magazine seed](../src/data/lifestyleIssue.ts#L98) exports four candidates across two islands in EN and RU, eight drafts total, with no media or offer links. [Seeding is for the emulator](../scripts/seedLifestyleIssue.ts). Neither list measures published stock.

**Safety boundary.** Before linking service cards into sensitive editorial, review [assistance data](../src/data/lifeSituations.ts#L161) for unsupported response times, vetting assertions, hardcoded prices and mixed jurisdictions. Use [the central emergency directory](../src/components/Safety.tsx). Emergency steps and phone numbers must remain available without login, tracking consent or a booking prompt. Link professional advice separately.

## 3. Global editorial benchmarks

Use **Time Out** as the primary product reference for an edition people consult repeatedly. Borrow precise practices from other global publications. Their editorial methods are the benchmark. Phuket is the reporting territory.

| Reference and observed pattern | How myUNO should adapt it |
|---|---|
| [Time Out London · This weekend](https://www.timeout.com/london/things-to-do-in-london-this-weekend) and [Time Out Singapore](https://www.timeout.com/singapore) combine dated plans, news, features and reviews. | A persistent weekend URL with a date range, last check, free picks and fallback plans. Expired events automatically leave current modules. |
| [The New York Times · 36 Hours](https://www.nytimes.com/interactive/2023/02/02/travel/things-to-do-bangkok.html) separates recommendations and an itinerary with named writing and photography. | A repeatable route with times, transport between stops, map, approximate spend, accessibility and a rain alternative. Save the route without buying anything. |
| [Eater · Maps methodology](https://www.eater.com/eater-maps-methodology) explains geographic, ownership and price diversity, including smaller establishments. | State selection criteria. Display venue cards on a map and a list. Include a family-run place without a commercial agreement if it deserves coverage. |
| [Condé Nast Traveler · Hot List](https://www.cntraveler.com/story/editors-letter-how-a-hotel-earns-its-place-on-the-hot-list) explains how editors assess a property. | Show the reporter, visit date, first-hand detail, trade-offs and commercial relationship. A myUNO-hosted villa can have a transparent field report without an independent-review badge. |
| [Monocle · Newsletters](https://monocle.com/newsletters/) gives weekday, weekend, specialist and shop editions different promises. | Start with one dependable Thursday briefing. Keep operator promotions separate from news and practical updates. |
| [The Guardian · Readers’ editor](https://www.theguardian.com/theguardian/page/readerseditor) describes a process for investigating reader concerns. | Put “Report a change” on every guide, give it an owner and record material corrections visibly. A small team can do this with a review queue. |

## 4. Reader needs and fears to validate

These are design hypotheses inferred from the product and journeys. We have no interviews or conversion baseline here. Use each row as a usability task with a real reader before treating it as proven.

| Who and when | The question behind the click | What could undermine trust | First answer and useful next step |
|---|---|---|---|
| First visitor, planning from home | “Will I regret the area I chose?” | Misleading beach distances, traffic, staged photos and hidden costs | Compare actual walking routes, transport, noise and trade-offs. Save two areas or inspect relevant stays. |
| Family already on the island | “What can we do for three hours if it rains?” | A closed venue, inappropriate age range, long drive or inaccessible entrance | A short plan near their area with wet-weather backup, ages, toilets, access and last check. Save, map or ask about a time. |
| Returning visitor or resident | “What changed since last week?” | Tourist lists recycled as news, hidden advertising | A dated, sourced change with who is affected and when it ends. Follow an area or submit a correction. |
| Relocating household | “Will this work on a normal Tuesday?” | School-run time, unexpected rental costs, unfamiliar procedures | A trial-week plan, checklist and dated sources. Compare monthly stays or ask about a specific constraint. |
| Buyer or investor | “What is actually ready, and who benefits from this recommendation?” | Sales copy presented as advice, undocumented yields, unclear tenure | Dated construction evidence, tenure questions and independent checks. Compare developer offers with actual assignments in the same development. Show completed resale separately. |
| Owner, management company or local operator | “Can I contribute without losing control of my property or having to pay for coverage?” | Confused roles, private details exposed, pay-to-play coverage | Separate **Submit an update** and **List a property / business**. Explain the review, operator role and myUNO guest hosting. |
| Anyone with an urgent problem | “What should I do first?” | Outdated rules, unsafe advice, a sales form before help | Official actions first, time and jurisdiction, optional human support. Suppress commercial suggestions. |

Interview at least one reader from each group in the pilot. Watch them choose, verify and return. Ask “What would you need to check somewhere else?” and “Who benefits if you book this?” Those answers are more useful than a visual rating.

## 5. What the front page should feel like

**Public name** · **myUNO Lifestyle** in shared navigation. **Phuket Today** as the edition heading only when the lead has been checked that day. Use **Phuket** with an explicit edition date on quieter days. Keep **Island Pulse** for a recognisable weekly digest. Do not publish another destination switch until that edition has a staffed publishing plan.

**One homepage header.** Keep the established teal, Golos, rounded corners and myUNO mark. Geometry should tell readers that commerce and editorial are part of the same product.

| Screen | Persistent controls | First content |
|---|---|---|
| 320–430 px | One 56 px row with the mark, Phuket, search, visible SOS and account menu. At the narrowest width put location in the edition line. Menu holds language, currency, messages, partner links and account. | A dated edition line, one lead photo and headline, then one row of actions. Place a 44 px Lifestyle entry in the homepage hero's existing navigation or the single discovery row. Keep the bottom navigation and reserve its safe-area inset. |
| 768–1023 px | One 60–64 px row. Show Lifestyle, search and SOS explicitly, with a single overflow menu. | Two-column lead and short briefs when width permits. No gap between mobile and desktop discovery. |
| 1024–1440+ px | One 68–72 px row with the brand, marketplace navigation, Lifestyle, preferences, SOS and account. Fold help into a compact support menu. | A two-thirds lead plus three timely briefs. Search is one field with contextual scope. Remove the repeated marketplace tab bar inside it. |

On the existing marketplace home keep the search box first. Removing the permanent second toolbar should recover about **44 px** on phones. Keep emergency access obvious and independent of sign-in. Place a narrow search field or search icon in the shared header on editorial pages. Never stack a story-level island hero over the actual story. A short alert may temporarily use its own row for verified, time-limited information.

### Proposed mobile edition, in reading order

```text
myUNO        Phuket ▾        Search    SOS   ☰
Phuket · Thu [date]                All topics
[Lead photo showing the actual place, 16:9]
Weekend · Bang Tao                  [verified]
One beach, two rainy-day backups
and a route you can do without a car
[Save plan]                       [Open map]

Today     Weekend     Near me     Free     Family
Three things that changed this week       All →
[Time] [Place] One-line verified headline
[Time] [Place] One-line verified headline
[Time] [Place] One-line verified headline

Plan your stay     Find an activity     Get help
Neighbourhoods · one current field report
Eat & drink · independent shortlist with map
Living here · practical guide and checklist
Meet a local · photo essay or short video
Island Pulse · current issue and next edition
Submit an update  ·  List a property or service
```

This is an example hierarchy, with proposed headlines. Actual events and claims require verification. The lead should be visible without scrolling even on a short phone. Show the first useful headline by **y=360** at 390 px and a second useful item before the bottom navigation. Keep short briefs as headlines with timestamps. Reserve horizontal rails for secondary collections. Never repeat the same lead in several blocks.

### Five reader-facing sections

| Section | Primary reader action | Examples to commission |
|---|---|---|
| **Today & Weekend** | Choose a time and a plan | News, transport changes, openings, events, cancellations and free options. Filter by today, tomorrow, weekend, cost, area and indoor suitability. |
| **Eat & Drink** | Choose a place | One-dish guides, date-night selections, family tables, independent cafés. Filter by spend per person, cuisine, occasion and access. |
| **Things to Do** | Build a day | Beaches, culture, wellness, sea trips, sport and family plans. Show duration, travel, age limits and alternatives. |
| **Neighbourhoods** | Understand a place | Bang Tao, Kamala, Rawai and other canonical areas. Explain day and evening differences, routes, local voices, trade-offs, current changes and relevant properties. |
| **Living Here** | Complete a task | Schools, health, settling in, rental checklists, buying and owning. Keep urgent actions immediately accessible. |

Treat **News**, **Field report**, **Guide**, **Review**, **Itinerary**, **Event**, **Shortlist**, **Interview** and **Video** as formats or labels. Keep audience, district, time, price and accessibility as filters. A parent can read a restaurant review without entering a separate family section. Keep search URL state, an explicit clear action and separate result counts for *Stories*, *Places*, *Things to book* and *Practical help*. Offer text alternatives to maps. “Near me” must also work through manual area selection.

## 6. Content, voice and pictures

The editorial test is simple. **What can the reader confidently do after reading this that they could not do before?**

**Voice.** Write like an experienced neighbour who checked the details. Lead with the answer, include one concrete observation and name a drawback. Name Thai places in Thai as well as the selected reading language where this helps a driver or a map search. Credit people and photographers. Distinguish an observed fact, a report from a venue and editorial judgment. Avoid “paradise”, “hidden gem”, artificial urgency, guarantees and undisclosed hosted visits.

| Format | What the editor must supply | Refresh rule proposed for the pilot |
|---|---|---|
| News or opening | What changed, where, who is affected, effective date, primary source, confirmation time and what to do | Check on publication. Set an expiry for time-limited changes. Append dated corrections and link the follow-up. |
| Event | Start and end in Phuket time, venue, map, age, price range, official link, cancellation state, last confirmation | Recheck before featuring and on the day. Drop from Today when over. Keep the historic page with a past-event label. |
| Evergreen guide | Answer, steps, costs with source date, alternatives, downloadable or saved checklist and named reviewer | Review every 90 days or on a source change. For immigration, health and legal topics review sooner and show a warning when overdue. |
| Venue or stay review | Visit evidence, who paid, strengths, drawbacks, accessibility, fit and comparison | Recheck practical details monthly and on any change signal. Hosted or managed inventory carries a relationship label. |
| Itinerary or shortlist | Area, stops in order, timing, realistic gaps, transport, total cost assumptions, weather backup, selection method | Recheck before each featured weekend. Reuse canonical place records. |
| Photo story or short film | Named subject and permission, fact-checked caption, rights holder, date, transcript and related guide | Review when location, rights or portrayed circumstances change. |

**Photographs.** A 16:9 desktop and 4:3 mobile focal crop for the lead. Use 4:3 cards and a two- or three-image sequence inside a report. Pair the beautiful shot with practical evidence such as an entrance, the crossing to the beach, pavement, shade or a dated menu. Require usage rights, original credit, alt text, focal point and capture date. Never imply a generic or generated image documents a visit.

**Video.** A 30–60 second vertical field clip answers one question. A two- to four-minute horizontal walk-through explains a route, district or inspection. Provide a poster, duration, caption track, readable transcript, low-bandwidth fallback and a map link. Load the player on request. Avoid autoplay audio. Explain when footage was recorded and prevent exposure of guest names, documents and children without permission.

**Sample assignment, not a reported event** · *Bang Tao with a stroller. Which route actually reaches the beach?* Walk two routes from identifiable public landmarks. Record when and how long each takes, shade, crossings, steps and a wet-weather alternative. Take an entrance photo and a short continuous clip of the difficult stretch. Publish a map, the trade-off and any unanswered question. Only then offer *See stays near this route* or *Ask about accessible transport*. No availability badge until the authoritative calendar confirms it.

## 7. Publishing that can be sustained

**Proposed launch rhythm, Asia/Bangkok.** One editor coordinates a local contributor and a second authorized reviewer. Protect field time and verification time before adding volume. A quiet edition can lead with a recently checked guide. Never manufacture a daily headline or a “last updated” date.

| When | Editorial work | Delivery |
|---|---|---|
| Daily, 08:00 and 16:00 | Check official notices, organizers, reader corrections and expiring cards. Record a check even when there is no change. | Publish a brief only if something materially changes. An urgent, verified correction goes out immediately. |
| Monday | Review the previous week’s reader questions in aggregate. Refresh one high-use guide and commission a field visit. | Updated practical guide with a change note. |
| Tuesday or Wednesday | Report a place, a person or a neighbourhood. Capture one short clip during the same visit. | One original feature with useful evidence. |
| Thursday, 16:00 | Confirm weekend events and one free, accessible or wet-weather option. | One weekend edition in the app. Add opt-in email only after delivery tests. |
| Friday and weekend | Confirm alterations, cancellations and closures. Assign a specific reviewer on duty. | Update the edition in place and link to current alternatives. |
| Monthly | Audit source freshness, district coverage, corrections, media rights, sponsorship balance and search gaps. | One deeper neighbourhood report and a public “what changed” note. |

**First four commissioning themes.** Week one tests *Your first 48 hours without a car*. Week two compares *A family day in rain and sun*. Week three follows *A trial week before signing a monthly lease*. Week four covers *How to inspect a completed condo and read a construction update*. Each package should work in English and Russian, carry the original evidence and offer one practical next step. Use local-language sources and confirm names with Thai contributors. Add Thai and further editions when editorial review capacity exists.

### The editor's workflow

1. **Admin → Editorial** opens *Due today*, *Drafts*, *In review*, *Scheduled*, *Published*, *Needs checking*, *Corrections* and *Archive*. Keep a separate intake queue for events, tips and business corrections. Operators never publish their own recommendations automatically.
2. **New story** asks for a format, area, primary reader question and working title. Save immediately as a private draft. Add sections for prose, practical facts, map stops, gallery, video, checklist or a related offer. Provide a mobile preview and a separate search/share preview.
3. **Verify** source URL and name, who checked it, time, evidence of a visit, commercial relationship, rights and expiry. Sensitive claims need the appropriate specialist and jurisdiction. Keep internal evidence private. Preview a human-readable correction log.
4. **Review** locks the submitted revision. Another authorized person can request changes, approve or schedule it. A changed revision must be reviewed again. Localize by linking articles with different slugs under a stable story ID. If a translation is missing, offer the original with its language explicitly marked.
5. **Publish** updates the story, issue, section, search, neighbourhood page and sitemap through the same published version. Unpublish removes all cards. Keep stable URLs for still useful archives and redirect replaced pages individually.
6. **Maintain** one assigned owner and next review date per story. Expired event cards disappear automatically. Overdue high-risk instructions leave recommendations until checked. Every public correction has an owner and date.

### How the magazine can sell without losing trust

| Story | Useful first action | Optional commercial action |
|---|---|---|
| A route near Bang Tao | Save or open its map | Browse the same area in Stays with the visitor's existing dates and party. |
| A restaurant selection | Compare dishes, spend and atmosphere | Request a table at the chosen place. Label a request as awaiting confirmation. |
| A family boat day | Check pier location, journey time and age suitability | Open the actual yacht catalogue with guest count and date. Offer transfer only after that choice. |
| A buyer's site visit | Read the dated report and compare delivery stages | Open that development. Separate developer stock and documented assignments. Request a viewing. |
| An owner's guide | Use a checklist for preparing a listing | Apply as an owner or management company, with myUNO as guest host. |
| A road closure or medical emergency | See the official notice and action | No promotion in the urgent instructions. |

**Commercial rules.** Keep a single canonical place, listing, provider and transaction. The article stores references and the reason for including them. Resolve price, availability, currency and request status from the existing marketplace. When the supplier or calendar cannot be verified, offer a clearly labelled enquiry. Do not copy a static price into a bookable component. Preserve the return URL and scroll position. Cap contextual offers at two and place them after useful answers. Never require a booking to read, save or share.

Use visible labels such as *Reported by myUNO*, *Hosted by myUNO*, *Partner offer*, *Paid feature* and *Hosted visit* according to the actual relationship. Explain when myUNO may earn money. Advertising buys a labelled placement. Editors retain control of reviews, rankings and corrections. Keep paid items out of official notices, emergency guidance and independent shortlists. Use only aggregate, de-identified questions for reporting ideas.

### Technical contract for a future front page

- Reuse the existing editorial CMS, guide IDs, CMS access checks and canonical marketplace route helpers. Give each district and venue one stable ID. Add validated references to places, events, listings and service categories. Migrate legacy links through an ID map while preserving bookmarks. Avoid a second CMS or parallel inventory.
- Keep `/lifestyle/phuket` as the edition and send all Phuket navigation there. Keep `/lifestyle` as a locale-aware entry with a usable default. Use `/lifestyle/phuket/category/{topic}` for magazine topics and reserve legacy guide parameters for guide links. Resolve the article before applying scroll. Return to a stable card ID after the feed loads.
- Distinguish source-verified, updated, published, scheduled, start, end, expiry and next-review timestamps. Store timezone-aware instants for events and display Phuket time. Do not silently turn a routine check into a new publication date. Translate human labels separately from stable keys.
- Give crawlers and readers the same headline, answer, publication and modification dates, author, source links, images, captions, event details and corrections. Reuse the existing [server rendering](../server/lifestyleSeo.ts) and canonical origin. Publish only available language alternatives. Choose Article, NewsArticle, Event or VideoObject according to visible facts and required fields. Do not promise placement in Google News, Discover or AI-generated answers.
- Resolve booking links through [customerHref and supplierHref](../src/domain/invite.ts) and [marketHubs](../src/domain/marketHubs.ts). Carry campaign attribution, selected area, dates and party when meaningful. Never forward free-text conversations, personal details or private access parameters.
- Record edition viewed → story opened → practical action → offer opened → enquiry submitted → confirmed → completed. Separate partner applications and approved listings. Attribute through an opaque story ID and the existing consent-aware journey where permitted. Exclude sensitive reading and raw search text. Display actual completed-order contribution separately from estimated opportunity value.

## 8. Build order and front-page decision

| Priority | Deliverable | Acceptance test |
|---|---|---|
| P0 | Fix topic, language, Back, sales and yacht destinations | Direct, filtered, reloaded and translated URLs resolve to the same story or an explicit original-language option. Back restores the card and focus. A yacht opens Yachts. A buyer sees sales. Test 320, 390, 768 and 1440 px. |
| P0 | Make the editorial desk usable | A staff author saves an incomplete draft, resumes, adds verified sources and media, submits and sees feedback. A separate reviewer approves. Anonymous readers get only that approved version. A correction reaches every placement. |
| P0 | Protect trust and continuity | Test live, empty, rejected, offline, expired and 201+ article states. Never replace a news feed with an unlabelled checklist. Suppress stale safety claims, unsupported guarantees and expired events. Verify media rights and publishing permissions. |
| P1 | Consolidate navigation and launch the Phuket edition | One masthead at all breakpoints. All routes lead to the edition with a useful lead above the fold. No duplicated island gates. Search, services and SOS remain directly reachable. |
| P1 | Build format templates and useful actions | Publish one real example per supported format with a mobile preview, disclosure and next review date. Links preserve area and recover on Back. Verify at least one owner and one manager submission from editorial. |
| P1 | Prove publishing rhythm | Four consecutive weekly editions, checked dates on every featured item, no expired promotion, a working corrections queue and coverage during staff absence. |
| P2 | Evaluate default homepage | Test only after the above gates. Retain the current homepage as a reversible control and keep direct marketplace links unchanged. |

**Decision rule.** Start with a baseline by language, device and intent. Then test an editorial-first home with persistent search against the current search-led home. Measure seven-day return rate, saves or map opens per reader, successful searches, completed eligible enquiries, confirmed orders, approved listings and corrections overdue. Decide sample size from observed traffic. Predefine a maximum acceptable loss in booking starts and completed enquiries before testing. If evidence is weak, keep a parallel edition. An increase in reading time alone is insufficient.

**Still to verify before changing the default.** Production CMS settings, actual coverage and rights, publisher roster, speed on real phones, logged-in journeys, available audience sample and measured commercial impact. This assessment proposes the next design and implementation steps. It does not switch the homepage, change the header layout or publish articles.
