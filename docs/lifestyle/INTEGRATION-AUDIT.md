# App integration audit — 15 December 2026

The only release candidate is existing draft PR #44. Current main snapshot: `61d6d957d52b31c3319157760e0f7a1023b947c9`. Preserve its request review, reload scheduling, order history and earlier home/resort work. Merge it into the feature branch; never into main automatically.

| PR | Decision | Evidence / remaining work |
|---|---|---|
| #44 | Sole candidate | Contains #43; previous4472 CI264 green, fresh main integration requires new complete CI. |
| #43 | Already contained | Head8eaf163, CI255 green; avoid duplicate merge. |
| #42 | Superseded selectors | Head e16b41a1, CI253 green; current #44 smoke covers fresh guide/SOS path. |
| #41 | Excluded | Compiled rules-size release changes conflict and need separate current emulator/deployment assessment; not a fix for the live-listener failure. |
| #40 | Excluded | 448-file media/resort work overlaps #37/main; exact CI223 failed, conflicts and scope unfinished. |
| #38 | Excluded in full | Private Supplier integration; exact b69e4ee head has no native PR/push CI proof. Runtime access/import not demonstrated. Mounted admin endpoint is read-only projection with nativeReviewAvailable:false. Seven-tab/write/mirror adapters require independent permissions/schema/readback review. No private permissions rewritten. |
| #37 | Excluded | Old green CI203 does not verify current main; gallery/resort/commercial model overlaps #40/main and conflicts. |
| #32 | Excluded | Separate owner/ledger access migration with conflicts, not required for Lifestyle; needs independent security acceptance. |

No PR was closed/deleted and no Supplier data was imported. Historical green is explicitly not current integration acceptance. Exact final head/base, native jobs, local browser results and open gates belong in #44 description.

Main CI266 run49581350210 failed183/184 rule tests: newCrm live buyer/partner/operator queues timed out after SDK RESOURCE_EXHAUSTED large gRPC frame. The relevant rules/test/lock/listener files matched the earlier green merge. Cause of the frame remains unproved. The candidate adds a mocked deterministic listener recovery test: cache/90-second SDK recovery retains subscriptions; terminal transient error retries after4s; auth denials never retry; unsubscribe ignores late callbacks. No rule/assertion/timeout relaxation is included.
