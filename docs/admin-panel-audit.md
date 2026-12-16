# Admin panel audit and operating plan

Phuket · AI Studio · 16 December 2026 · baseline `49be492`

**The daily starting point should be the work that needs a decision.** The console already has the ingredients. An operator can still spend time deciding which of several places owns a conversation, property, partner or financial event. Keep the underlying records, introduce a single queue by responsibility, and keep the existing guest and partner experiences separate from staff tools.

## 1. What was inspected

I traced the branch from [App](../src/App.tsx) through [console routing](../src/domain/consoleRoute.ts), [Consoles](../src/components/Consoles.tsx), CRM, the server transactions, Firestore rules and finance reports. Chromium opened all **18 standard administrator sections** at **390 × 844** and **1440 × 950** pixels, both before and after the changes. The owner also has Customers, Business results and Marketplace signals. Those extra entries were inspected in code. The separate resolution queue is outside the count.

The browser used synthetic accounts and a local Auth and Firestore database. The ordinary navigation scan deliberately had no production HTTP backend. “Unavailable” on Reservation issues in these images is the failure state shown to the operator. It cannot establish whether the production service is working. Separate tests exercise server decisions. The updated order test adds a synthetic non-housing booking, so the fixtures differ. No screen score here measures conversion, speed on physical phones or completeness of supplier records.

### Walkthrough

| Step and health | What the operator encounters | Decision |
|---|---|---|
| 1 · Start shift · Improved | [Before](admin-evidence/01-overview-390.jpg) · [After](admin-evidence/updated-01-overview-390.jpg) · [Desktop](admin-evidence/updated-01-overview-1440.jpg). The mobile marketplace shortcuts used three rows above the console. The overview counted only the host calendar for supplier reviews. | Removed the public row inside the console. The review count uses orders from the selected destination across verticals. Arrivals and departures still use the host calendar. |
| 2 · Triage an enquiry · Improved | [Before](admin-evidence/15-crm-390.jpg) · [After](admin-evidence/updated-15-crm-390.jpg) · [Desktop](admin-evidence/updated-15-crm-1440.jpg). CRM tabs used Russian in an English session. A cruise linked to an enquiry could appear as a plain order ID. | Localized the main controls. A linked non-stay order opens a read-only dialog with dates, guest count when known, amount and a route to the review queue. Escape returns to the enquiry. The confirmation dialog also supports Tab, Shift+Tab and focus return. |
| 3 · Reply and hand off · Improved | The operator opens CRM, then “Open and reply” lands in [Moderation](admin-evidence/17-admin-1440.jpg). A close action could append an old reply or a pending draft. Changing a deal administrator could leave a different reservation manager. | Separate reply from closing and reopening. In CRM → Shift handover, assign an eligible colleague, local due date and next action. For Layantara, the reservation, deal, history and in-app notice change together. The separate sales assignment retains its own authorization. The jump to Moderation is still present. |
| 4 · Manage inventory · Partial | [Owner portal](admin-evidence/updated-08-owner-1440.jpg). Portfolio, Owner & Portfolio, Service Partner, Vertical Builder and Moderation all offer routes into supply. A publisher also sees acquisition forms. | Keep today's arrivals, prices and closures in a calendar workspace. Put listing creation, source evidence and moderation in the inventory workspace. Make partner-facing applications a separate view. |
| 5 · Review a partner · Improved | A suspended agreement could be filtered, but the operator lacked a safe pause and resume workflow. | In Partner CRM review linked items, record a reason and explicitly confirm. Inspect unlinked inventory separately. Existing published cards remain visible. A pause restricts new work tied to that agreement. Existing accepted obligations and other contracts remain serviceable. |
| 6 · Reconcile money · Improved | [Commissions](admin-evidence/updated-13-commissions-390.jpg). The creation, payment and credit periods differ. Partial refunds on paid invoices were absent from the refund month. A generated order ID could not reliably supply the response deadline. | UTC refund movements include dated partial credits. A credit does not re-recognize income. Unverified totals stay hidden. Review age uses the recorded creation time. Invoices cover all regions on this page, while booking review is regional. |
| 7 · Configure categories · Partial | [Vertical Builder](admin-evidence/updated-11-verticals-390.jpg). The first scan detected 24 controls under 32 px high. The final mobile scan found 20. The count includes inputs that may have larger enclosing labels. The mobile navigation selector is usable, but it exposes a long list of options. | Move setup off the daily path. Use grouped navigation and 44 px targets for frequent touch actions. Repeat with keyboard, screen reader, enlarged text and physical devices. |

<table><tr><th>Previous mobile overview</th><th>Updated mobile overview</th><th>Updated enquiry board</th></tr><tr>
<td><img src="admin-evidence/01-overview-390.jpg" width="245" alt="Marketplace links above overview and resolution queue"></td>
<td><img src="admin-evidence/updated-01-overview-390.jpg" width="245" alt="Shorter header and regional queue including one date review"></td>
<td><img src="admin-evidence/updated-15-crm-390.jpg" width="245" alt="CRM with Enquiries, Deals, Shift handover and a sample enquiry"></td>
</tr></table>

No document-level horizontal overflow appeared in the two 36-view runs. For unchanged sections such as Agreements and Team access, removing the guest links recovered 145 vertical pixels on mobile. Long pages remain. The revised Owner portal measured 4,461 px, Finance 4,098 px and Moderation 3,523 px for these fixtures. These heights help prioritize the work. They do not show that every control is usable or every nested table fits.

## 2. Changes and boundaries

| Priority | Failure and fix | Source and regression evidence |
|---|---|---|
| P0 | One agreement can be paused or resumed with an admin-only reason and revision check. A competing decision is rejected. A pending direct order requires a current agreement at acceptance. No bulk cancellation or retrospective commission change. | [Partner control](../src/components/PartnerStatusControl.tsx), [transaction](../server/partnerStatus.ts), [direct orders](../server/direct.ts), [rules](../firestore.rules), [pause test](../tests/partnerStatus.test.ts), [direct tests](../tests/direct.test.ts) |
| P0 | The on-duty manager needs to inherit the live reservation. The resort transaction validates the deal revision, current manager, target eligibility and guest identity, then writes a single handover. Work still due after a won sale stays visible. | [Shift queue](../src/components/CrmShift.tsx), [resort step](../server/resortFlow.ts), [Layantara integration](../tests/layantara.integration.ts), [queue cases](../tests/conciergeOperations.test.ts) |
| P0 | Reply and status changes are separate. Reject a stale reply after a newer message. Generic closing no longer duplicates a reply. Dedicated reservation actions remain separate. | [Reply logic](../src/domain/crmThread.ts), [service](../src/services/firestoreService.ts), [thread tests](../tests/crmThread.test.ts), [CRM cases](../tests/newCrm.test.ts) |
| P0 | Dashboard, CRM and calendar-review scope now include regional orders. A missing sync cannot stand in for a zero count. Invoices and credits use distinct dates. | [Order scope](../src/domain/adminOrderScope.ts), [overview](../src/components/BusinessDesk.tsx), [ledger](../src/domain/commissionLedger.ts), [finance tests](../tests/commissionLedger.test.ts), [scope tests](../tests/adminOrderScope.test.ts) |
| P1 | New eligible per-person experience requests carry structured party data. Supplier versions the route, adult and child fares and expiry. Guest explicitly agrees to the current terms. The transaction recalculates the USD total. Acceptance is consent to terms. No reservation, charge or invoice is issued by this action. | [Supplier and guest controls](../src/components/ExperienceTerms.tsx), [server checks](../server/experienceProposal.ts), [integration](../tests/experienceProposal.integration.ts), [two-account browser test](../tests/experienceProposal.browser.mjs) |
| P1 | Catalogue coverage now tracks evidence per listing, region and use. A dual-purpose listing can have separate rental and sale reviews. A changed listing version, owner, partner or expired permission requires review. Evidence remains private and advisory. | [Coverage](../src/components/SupplyAudit.tsx), [review form](../src/components/SupplyEvidence.tsx), [transaction](../src/services/supplyEvidence.ts), [rules tests](../tests/supplyEvidence.test.ts) |

### Operating limits

- A paused listing can still be discovered. Evaluate a public “Contact our team” state that omits the private reason. Existing unlinked listings require a deliberate contract match.
- An administrator must inspect and attest the real document. No permission was invented. Evidence attaches to a stored property or offer record. If a complex stores multiple units inside a single record, use a unit-level review when each has a different right to list.
- An older tour message without structured party data stays in manual follow-up. Never infer child ages, amounts or guest acceptance from free text.
- The existing enquiry document retains the most recent 30 messages. Conversation storage, deal history and supplier decision history are separate. Establish retention and redaction rules before advertising a full archive.
- The admin scan exercised the standard account. It did not certify owner-only screens, delivered emails, live supplier data, settlement, or the deployed ruleset.

### Four operator checks for this release

| Scenario | Reproduction | Evidence |
|---|---|---|
| Changed family tour | Create an enquiry for two adults and a child. Supplier sends the first quote, then changes the route and child rate. Guest reopens the same thread after refresh, cancels the confirmation once, then agrees to the revision. | 360 px Chromium. The new USD 235.50 total replaced USD 250.00. Refresh retained the accepted terms. A verified emulator token called the real transaction through a local test bridge. The enquiry was created via the app service. |
| Suspended supplier | Partner CRM → approved agreement → review linked and unrelated inventory → enter reason → cancel, then pause. Reload and resume. | [360 px confirmation](admin-evidence/partner-confirmation.png) · [history](admin-evidence/partner-history.png). Both server transactions used a local token-verifying bridge. One cancel wrote nothing. Both decisions survived reload and the 12% fixture commission stayed intact. An unbroken 68-character identifier now fits the 328 px dialog. |
| Shift change | CRM & marketing → Shift handover → unassigned work → choose administrator, next action and local deadline. Follow the booking link, then dismiss the dialog with Escape. | [Assignment](admin-evidence/handover-390.jpg). A local admin moved the synthetic cruise deal once. The test read back revision 2 and one history entry. The 1440 px view showed the saved action. Layantara manager transfer, private notes and the recipient notice were tested separately against Firestore. |
| Listing evidence | Moderation → Catalogue coverage → Sources and permissions → select the listing and use → record source, reviewer, review dates, permission and reference. | [390 px form](admin-evidence/evidence-form.png) · [1440 px reload](admin-evidence/evidence-reload.png). The saved record matched the listing timestamp. Revocation retained both versions. A later price edit triggered another review. The initial standalone capture reported a CLI error during shutdown. The combined [partner and listing test](../tests/adminSupply.browser.mjs) subsequently passed, including clean emulator shutdown. |

## 3. Proposed admin organization

This is the proposed next navigation change. The current eighteen destinations still work. Preserve existing `desk` links, permissions and document IDs through any regrouping. Never pass customer names, messages or financial values in navigation URLs.

| Proposed entry | Primary operator question | Existing sections to bring together |
|---|---|---|
| **Today** | Who needs help now, what is overdue, what changed since the last shift? | Overview, Team tasks, reservation incidents, shortcuts to Resolution and Dispatch. Keep urgent incidents at the top. |
| **Orders & conversations** | What did the guest ask for, what is agreed, and who owes the next reply? | Booking reviews, supplier decisions, guest replies, service tickets, disputes. Make one case view reachable from the overview, calendar and CRM. |
| **Customers & sales** | What is this customer trying to do next? | Contacts, deals, sales assignments, developer leads, marketing consent, campaigns and shift handover. Keep private staff notes visually separate from guest messages. |
| **Inventory & calendar** | What can be sold or reserved, at which price, and by whom? | Portfolio, Owner & Portfolio, listing and experience editors, moderation, private evidence, availability, calendar and rate tools. Add a visible switch for the partner-facing view. |
| **Partners** | Which agreement permits this work and what would a pause affect? | Partner CRM, applications, agreements, document deadlines, live listings, unlinked records and incident history. |
| **Money & reporting** | What did we collect, earn, refund and owe? | Finance, commissions, payouts, expenses, business results and signals. Move time-sensitive booking checks to Orders while retaining a link from the ledger. |
| **Storefront & content** | What does a guest see in this destination? | Vertical Builder, promotions, lifestyle editorial, translations and merchandising. Provide preview and publication history. |
| **People & settings** | What can this person do, where and until when? | Team access, operator grants, infrastructure health and integration status. Show effective rights and expiry before saving. |

On desktop, keep the left navigation and put a selected case beside its queue. On mobile, open the case as a full screen and return to the original filter and scroll position. Keep the destination, current role and data freshness visible. Move public browsing to one “View storefront” link. Keep an emergency shortcut available in every staff view authorized for dispatch.

### Rules for running a shift

1. **Start with exceptions.** Show urgent cases, overdue supplier replies, upcoming arrivals without confirmation, disputed payments and expiring permissions. Distinguish zero, pending sync, no permission and failed load. The manager should be able to open the records behind each count.
2. **Choose responsibility explicitly.** An admin owns the CRM next action. Sales staff own assigned leads. A supplier confirms availability. The current resort manager owns that reservation. Show their names side by side. Never grant permissions by changing a deal field.
3. **Keep transaction states independent.** A tour quote can be agreed before stock is confirmed. A booking can be confirmed before settlement. An enquiry can close while arrival work is due. A property lead can become a viewing without creating rental inventory. Provide the relevant action and a visible reason for any block.
4. **Work from one record per purpose.** Link the existing customer, enquiry, deal, order, case, agreement and invoice IDs. Opening a customer from another queue must preserve those references. A compound with rental and sales stock needs separate permissions and rates. Keep assignments within new developments and keep completed resales separate.
5. **Reconcile and hand over.** Require an owner, next action and deadline for open work. List unresolved supplier decisions, booking conflicts and credit exceptions separately. A manager should be able to distinguish a recorded in-app notice from an externally delivered message.

### Delegation and next acceptance criteria

| Priority | Work remaining | Acceptance criterion |
|---|---|---|
| P0 before live use | Match live agreements and inventory. Validate supplier decisions, recipient accounts and notification delivery. | One real authorized example for each role and source, including a paused agreement, an existing obligation and an unrelated agreement. Nothing newly accepted against paused inventory. |
| P0 before live use | Confirm access and accounting boundaries. | Verify scoped reads and writes after expiry and revocation. Reconcile two months of invoices, partial credits and payouts to the actual source ledger. Confirm the deployed server and Firestore rules match the same release. |
| P1 · First navigation pass | Combine scattered work queues with a shared case view, keeping old links. | An operator can reply and return to the same filtered queue without searching twice. Conversation, dispute and booking states remain distinct. |
| P1 · Access | Explain the difference between the administrator list and delegated work. [Business staff](../server/businessStaff.ts) supports operator, accountant, sales, dispatcher and combined sales/dispatcher grants for 7, 30 or 90 days. Check for an existing grant before changing destinations. | Preview effective permissions, destination and expiry. Show which grant would change. A staff member can get to authorized work without an administrator role. |
| P1 · Accessibility and language | Complete translation of legacy forms, reduce repeated headings and test long labels. | Validate 320, 360, 390, 768 and 1440 px with zoom, keyboard, assistive technology and two real phones. No hidden primary action or trapped focus. |
| P1 · Measure | Track median first reply, overdue cases by owner, agreement-to-publication time, expired evidence, quote acceptance and unresolved credits. | Each metric exposes its event date, scope, denominator and matching records. Avoid synthetic conversion claims. |

## 4. Acceptance results

- The updated console passed the 36 viewport checks. Tab and Shift+Tab stayed within the handover confirmation. The assignment and associated history persisted.
- The [regional CRM browser test](../tests/subscriptions125.test.ts) exercised all seven counters while switching between Phuket and Bali. It started with 250 synthetic rows in each operations queue, disconnected, loaded new data and ended with 267. Disabling the administrator cleared the subscriptions before the next queue write.
- The 188-test Firestore suite passed with no expression-budget failure. A separate group of 50 tests passed for direct orders, intake recovery, Layantara and delegated roles.
- The local compiler reported 233,917 bytes. The repository estimates 237,426 bytes including its safety adjustment. This is within the warning band, below the internal 245,000 ceiling. Preserve that guard when changing rules.
- All screenshots show synthetic data. The local checks made no Cloud Run deployments, changes to partner agreements in production, supplier notifications or payments.

## 5. Repeatable checks

Run from the repository root with the project dependencies installed. Use Java, the Firebase CLI and Playwright Chromium. Set `CHROMIUM_PATH` if the executable is elsewhere.

- `npm run check:studio` covers TypeScript, client and server builds, four overlapping regression groups and local request acceptance.
- `bash scripts/rules-budget.sh npm run test:rules` covers the Firestore policy, rejection, concurrent-write and history tests. The local run used the installed Firebase CLI and isolated ports.
- `npm run test:studio:journeys` includes [the admin scan](../tests/adminPanel.mjs), [the partner and listing checks](../tests/adminSupply.browser.mjs) and [the tour handoff](../tests/experienceProposal.browser.mjs). Each uses fresh emulators. Set `ADMIN_SHOTS` to an empty local output directory to retain the synthetic scan.
- The separate resort, direct-order and role tests are [Layantara](../tests/layantara.integration.ts), [direct orders](../tests/direct.test.ts) and [delegation](../tests/roles84.test.ts). Only run these in their configured emulator environment.
