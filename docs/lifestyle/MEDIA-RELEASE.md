# Media and first-issue release evidence

Audit date: 2026-12-15. Read-only review; no live upload, rule deployment or publication. Source review is not evidence of a personal visit, current availability, or permission to reuse photographs. Four first-issue candidates remain drafts.

## Existing pipeline

Reviewed src/services/uploads.ts, storage.rules, uploadFile consumers and server/lifestyleCms.ts. Shared helper checks declared MIME/size, sanitises name/scope, reports resumable progress and returns download tokens. Listing images (JPEG/PNG/WebP, below 10 MB) become publicly readable immediately. Attachments/KYC (PDF/images below 15 MB) live under uploader UID and are shared through token URLs. Neither path provides editorial quarantine, signature verification, malware scanning, licence verification or publisher-controlled promotion. No video-file uploader exists.

Reuse validation/progress concepts only. Do not put drafts into public listing storage or repurpose KYC/CRM attachments; never publish their private token URLs. Dedicated editorial storage requires separately tested rules: current catch-all denies unknown paths. New uploads must stay emulator/staging only until acceptance.

Baseline CMS media wire contract before this continuation: kind(image|pdf|video),url,alt,license,transcript?. Server checks HTTPS and nonempty alt/license; video requires transcript. This validates syntax, not provenance or file contents. Proposed provenance fields must be agreed with CMS before contract changes.

## Exact source checks, 2026-12-15

- Phuket family: https://aquaria-phuket.com/ substantively identifies Central Phuket Floresta; https://www.andamandaphuket.com/plan/get-ready and https://hanumanworldphuket.com/ provide substantive operator pages. https://www.tatnews.org/2021/03/phuket-and-phang-nga-viewpoints-are-among-the-worlds-best-for-good-reason/ describes Karon/Promthep, historically (2021), not current access. **Resolved in seed:** https://www.tourismthailand.org/Attraction/phuket-old-town returns only a shell, no factual attraction content. The Old Town item and source were removed, the title now has four ideas, and the historical viewpoint caveat is explicit. No route walked, ride suitability certified or operator contacted.
- Phuket without car: https://www.tatnews.org/2025/07/phuket-onemap-a-convenient-guide-to-getting-around-by-public-bus/ is substantive evidence of the planning resource. No current schedule, last service, journey time or practical walking access verified. Copy is an editorial checklist.
- Bali families: https://www.waterbom-bali.com/slide-restrictions verified through official indexed search; root direct open failed (not evidence of closure). https://www.balibirdpark.com/, https://rusia.tamansafaribali.com/en and https://www.indonesia.travel/id/en/destination/bali-nusa-tenggara/bali/pantai-sanur return substantive pages. Safari regional page links to third-party ticket checkout; no direct-checkout endorsement. Zoo removed because fetched source was only GTM. No animal-welfare certification or stroller route verified.
- Jimbaran: https://jimbaranbayrestaurant.com/menu/ substantively identifies Kelan Beach and menu/tax/service information. No meal, price comparison, seating or sunset guarantee tested. Example restaurant, not ranking.

No candidate has documented visit evidence. Never label «Проверили на себе», add review ratings or invented author credentials. No rights-cleared photographs, verified video or editorial PDF are supplied. checkedAt means limited online source review, not universal fact certification.

## Safe deployment handoff gaps

1. Coordinator confirms exact-head CI, Firestore emulator and real browser flows separately; this audit does not replace testing.
2. Old Town was removed from the seed; publisher still reviews RU/EN and source-to-claim correspondence. Recheck volatile information on publication day; keep draft until approved.
3. Keep issue text-only until media owner/source/licence scope, alt and review decision are recorded. Do not import private correspondence or children’s data.
4. Dedicated quarantine and immutable approved public projection need server destination-scoped roles, publisher promotion, type/signature/size validation, scanning, PDF sanitisation/headers, EXIF handling and immutable asset provenance. Test cross-user/island denial, private drafts, anonymous approved PDF download, conflicts and rollback in emulators.
5. Video needs approved provider/domain validation and matching transcript before embed; HTTPS alone is insufficient. No YouTube account mutation.
6. Staging must use separate approved Firebase target and synthetic accounts; verify rules, asset paths, rights, cache invalidation and rollback. Staging evidence is not live evidence.
7. Production release needs separate operator-authorised release check. No main/production sync, live seed, subscription sending, advertising network/billing or YouTube mutation is performed or authorised here.

## Implemented closed module

`server/lifestyleMedia.ts` is enabled only by `LIFESTYLE_MEDIA_MODE=emulator`, a loopback Firestore emulator host and matching `demo-*` server project. There is no production-enable flag, public download endpoint, token URL or scanner-success override. Uploads require a current editorial role, explicit rights, alt and licence. JPG/PNG/WebP/PDF are limited to 5 MB with byte-signature checks, 100 files/100 MB per island and four concurrent upload requests. Video file uploads are rejected. Bytes are isolated in a process-private directory outside public/dist with integrity checks; private download requires current authorization, uses attachment/nosniff/sandbox headers, and images can be previewed as authorized blobs.

A different publisher, or any administrator, can record staging rights approval; this does **not** assert malware safety. `scanStatus=unscanned` and `productionEligible=false` remain. Drafts/review may reference an existing same-island asset with matching metadata; publication rejects every such reference, including attempts to disguise a private path as an absolute HTTPS URL. Public article projection also excludes corrupted/forged records containing private asset references.

Operational limitation: quarantine bytes are process-local emulator test storage. Restarting the process makes those bytes unavailable (410/reupload), while metadata/quota remain. Durable private object storage, retention/cleanup, trusted scanning and PDF/image sanitisation, immutable public promotion and a separately tested storage-rule version remain release blockers. No uploaded file should be imported or published live from this module.

`server/lifestyleIssues.ts` manages issue revisions and archive, published-article references bound to island/locale, manual pins/order and independent publisher decisions. Advertisement metadata is labelled and bounded, but never served publicly or billed. Notification tests return a preview with `delivered=false`; they do not write real subscriptions or send messages.
