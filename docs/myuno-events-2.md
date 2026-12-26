# myUNO Events — official-source monitoring and editorial operations

This extends the existing Lifestyle CMS, not its public data model. The first event-calendar implementation is described in `myuno-events-1.md`.

## Initial registry and candidates

- `ops/events/phuket-sources.json`: 16 official tourism, organiser and venue pages. A source being enabled permits factual editorial intake; it **does not** imply a licensed feed, permission to scrape, or reuse of photographs or prose. No automated website scraping or feed credentials have been assumed.
- `ops/events/phuket-initial-2026-12-26.json`: 10 upcoming or current occurrences as of 26 December 2026 (20 EN/RU entries); each contains a primary URL. Date-only entries must be checked for opening/session times, admission conditions and time-sensitive availability. The original facts are paraphrased; media are intentionally empty.
- Validate without database access:
  ```sh
  node --import tsx server/lifestyleEventJob.ts --check-sources ops/events/phuket-sources.json
  node --import tsx server/lifestyleEventJob.ts --check-events ops/events/phuket-sources.json ops/events/phuket-initial-2026-12-26.json 2026-12-26T10:00:00+07:00
  ```
- After approval of deployment, sign in as an existing editorial admin to `/lifestyle/editorial?destination=phuket&lang=en` → Events → import source registry, then import the daily packet. Source import is create-only and repeatable. Entries go into normal CMS drafts with blank editorial verification dates. Expired rows are skipped using Phuket local dates; do not backdate or silently republish stale events. Human review must verify each card and publish through the existing CMS; no automatic publication.
- The source packet files are deliberately outside the public build. They are operator inputs, not hardcoded storefront content.

## Daily collection and freshness

Use source-level batches `[{ "sourceId":"...", "events":[...] }]` from daily primary-source research or an approved Drive JSON feed. Include a stable organiser occurrence `externalId` for both locale versions, even if dates or venue change. Recurrences need separate stable IDs. A scheduled entry includes all normal event fields. An explicit cancellation/postponement includes only `externalId`, `locale`, `url`, and `sourceStatus: "cancelled" | "postponed"`. Do not infer cancellation when a source is unavailable or a listing disappears.

Reimporting unchanged facts updates last observation; material changes and explicit cancellation/postponement create editorial alerts, never update public content. The editor checks the linked source, edits/archives the original CMS article as appropriate, and records a decision with a note in the Events desk. Source changes after the note create a new alert. Future events not observed for 48 hours are flagged for recheck. Rights, time/price/age restrictions and duplicated occurrences across sources with divergent titles still require human review. Observations are private and are not proof of public editorial verification.

## Private daily job (release prerequisite, not deployed by this branch)

The build produces `dist/event-jobs.cjs`. Approved sources can provide an explicitly authorised Google Drive JSON feed, and the admin can turn on Daily for those sources only. The job uses the same allowlisted fetcher, role validation and source registry as the CMS. One lease per source/local day prevents duplicate concurrent pulls; failed sources are eligible for retry. The manual Run approved daily feeds button uses the same logic. No new public route, database rules, external secrets or automatic publisher required.

After separate production approval, configure a private Cloud Run Job from the **approved release image**, using its authorised service account and the existing CMS database, not a default database. Explicit invocation:
```sh
node dist/event-jobs.cjs --daily PROJECT_ID DATABASE_ID
```
Set `LIFESTYLE_CMS_ENABLED=true`, `EVENT_DAILY_ENABLED=true`, `EVENT_EDITOR_UID=<existing active editorial admin UID>`, and the explicit `LEDGER_PROJECT_ID`. A mismatch, missing gate, or forbidden actor aborts. The job must have least-privilege existing Firestore access; do not expose an unauthenticated job trigger. Configure the Cloud Scheduler invocation using an authorised service account at 07:00 Asia/Bangkok daily (retry on failed run) only when feed permissions and target project/database are verified. The job logs source statuses; an empty result means **no enabled daily feeds**, not successful website collection. At first activation, run manually and confirm private observations, drafts, alerts and an unchanged public count in the approved environment.

Until approved feeds exist, use the daily research packet and the admin's bulk import. The discovery report and CMS ingestion are separate; no production automation is claimed. Do not publish or enable infrastructure as part of code review.
