# myUNO Events 1 — implementation and release checks

## Scope

The existing Lifestyle CMS remains the only published event catalogue. Existing articles, guides, translation links, revision history, publication gate, editor roles and issue distribution are preserved. No production data or infrastructure is changed by this branch.

- Home event shortcuts and a preview of up to three verified events today.
- `/lifestyle/phuket/category/events?lang=en` and the equivalent RU page: only real CMS events, no evergreen guides. Quick period links, exact island-local date, region, category, independent family/free/indoors flags. Map pins use only entered coordinates; map links remain available. Events already ended do not appear.
- Admin desk `/lifestyle/editorial?destination=phuket&lang=en` → Events. Enter dates, local times, venue, price, canonical event tags, coordinates and source. Reuse the normal Draft → Review → Publish flow. Each recurrence is its own occurrence; translations share a story ID. No automatic publishing.
- Event page has existing source links, marketplace links and a personal Trip Plan checklist action; this is not a ticket or confirmed reservation. Existing magazine issue distribution remains the editorial newsletter mechanism.
- Signed-in organisers may submit a factual event for editorial review; their identity and intake record remain server-only. Ten unique submissions per user/day. Admin can accept into CMS drafts or reject. Accepted/imported entries leave verification date blank and require a human to verify before review/publication.
- Admin source registry records original site and permission/basis. Sources must be enabled. Import an array of at most 50 events, either pasted JSON or an explicitly approved public Google Drive JSON file. The existing allowlisted Google fetcher prevents arbitrary external fetching. Each event's official URL must match the registered source's origin. No media are copied. Source name/URL become CMS citation. Exact duplicate normalized title/venue/area/start/language is idempotent across sources; same external event and time share story ID across translations; content with different titles or times requires human duplicate review. Never overwrite existing drafts, publications or archives.

## Feed format

An array of objects. Required: `locale` (en/ru), `title` (100 chars), `summary` (300 chars), `venue`, `area`, `startsAt`, `endsAt` (ISO date or timestamp with explicit offset), `url` (HTTPS official source). Optional: `externalId` (stable organiser ID), `cost`, `mapUrl`, `coordinates` (lat/lng), `tags` (up to 12 including canonical event categories, family/free/indoor/accessible/reservation). Repeat occurrences as separate rows. Only verified factual data, original descriptions and authorised media; no copying competitor listings. Use the Events desk to save and pull approved feeds. The pull endpoint is admin-authenticated and uses the existing CMS gate.

## Release and operations

1. CI must pass (typecheck, build, design, Firestore/Auth emulator and Playwright). Confirm new sources/submissions are denied by existing default Firestore rules. Verify new acceptance scenarios in CI using synthetic test data.
2. Review and approve the PR before merging. Existing publication gate must be deliberately enabled in the approved environment. No additional public collections or database rules required.
3. Register actual official organiser sources with documented permission/basis, then populate drafts; editorial team verifies date/time/location/price/age restrictions and translates before publication. For approved feeds, schedule the authenticated pull externally only after credentials and cadence are agreed; no scheduler or real sources are provisioned by this code. Track last verified source/date in the CMS. Do not scrape competitor content or seed fictitious events.
4. Check real Phuket day coverage, with kids/free combinations, map coordinates, mobile layout, stale/cancelled events and both languages before release. Use existing issue desk for newsletters; ticket availability and payments remain in the marketplace and require actual partner offers.
5. Monitor initial metrics: qualified upcoming events, number verified today, zero-result searches, organisers submitting, duplicate/expired events, clicks through to source, saves and marketplace clicks. Calendar pages sort all eligible events by their actual start instant and use a stable start/ID cursor; general magazine pagination is unchanged. The event-end index excludes guides and distant archives. Monitor read volume and add a materialised calendar index/faceting if event volume requires it. Automated partner-feed scheduling remains a release task.

No real source credentials, partner feeds, production event records, scheduler or ticketing integrations are included in this PR. The test fixture is not real event content. 
