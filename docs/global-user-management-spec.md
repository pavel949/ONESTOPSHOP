# Global User Management System — Technical Specification & Database Schema

**Status:** Production Baseline (Grounded in Current Codebase) + Hardening Roadmap  
**Related Documents:** [`docs/firebase-authentication.md`](./firebase-authentication.md) · [`docs/onboarding.md`](./onboarding.md) · [`docs/MEDIA-STORAGE.ru.md`](./MEDIA-STORAGE.ru.md)  
**Authoritative Enforcement Files:** [`firestore.rules`](../firestore.rules) · [`storage.rules`](../storage.rules) · [`firebase-blueprint.json`](../firebase-blueprint.json) · [`src/services/firestoreService.ts`](../src/services/firestoreService.ts) · [`src/services/uploads.ts`](../src/services/uploads.ts) · [`server/kyc.ts`](../server/kyc.ts) · [`server/adminBootstrap.ts`](../server/adminBootstrap.ts) · [`server/businessStaff.ts`](../server/businessStaff.ts) · [`server/partnerStatus.ts`](../server/partnerStatus.ts) · [`server/crmContactLink.ts`](../server/crmContactLink.ts)

---

## 1. Architectural Principles & Identity Authority

The global user management system separates **who an account is** (authentication), **which workspace lens the user is currently viewing** (profile persona & console switching), and **what operations the user is authorized to perform** (database- and server-enforced RBAC/ABAC).

### 1.1 Single Identity Authority (`uid`)
- **Primary Key:** Firebase Authentication `uid` (`^[a-zA-Z0-9_-]{1,128}$`) is the sole ownership and actor identifier across Firestore documents, Cloud Storage paths, and Express Admin SDK routes.
- **Verified Email Invariant:** Every client write rule (`isVerifiedUser()` in `firestore.rules`), Storage rule (`signedIn(uid)` in `storage.rules`), and server bearer check (`requireUser()` in `server/ledger.ts` calling `verifyIdToken(token, true)`) requires `email_verified == true` and rejects disabled or revoked tokens.
- **Authentication Providers:**
  - **Implemented:** Google OAuth via `signInWithPopup` (`src/firebase.ts`, `src/App.tsx`).
  - **Planned Extension (Not Yet Active):** Passwordless Email Link (`sendSignInLinkToEmail` / `signInWithEmailLink`) documented in [`docs/firebase-authentication.md`](./firebase-authentication.md), relying on Firebase Console's verified-provider account linking (*One account per email address*) rather than custom password tables or client-side email merges.
- **No Implicit Email Merging:** Email strings in enquiries, partner applications, or manual CRM contacts never grant automatic ownership. Linking a pre-existing manual CRM contact (`crmClients/m_{20alnum}`) to a verified user (`crmClients/u_{uid}`) requires an explicit admin transaction (`linkContact` in `server/crmContactLink.ts`) verifying exact email parity against `firebase-admin` Auth.

### 1.2 Split-PII Isolation Model
To prevent PII exposure while supporting fast role/KYC lookups, user profile state is split across two documents (`firestore.rules:2424-2485`):
1. **Non-PII Public Metadata (`/users/{uid}` — `UserPublicMeta`):** Stores only `uid`, `displayName`, `currentRole`, `kycStatus`, `createdAt`, and `updatedAt`. Readable only by `isOwner(uid) || isAdmin()` (never blanket-readable by arbitrary signed-in users).
2. **Isolated PII & Commercial Profile (`/users/{uid}/private/profile` — `UserPrivateProfile`):** Stores `email`, `phone` (validated against `^\+[1-9][0-9]{7,14}$` when non-empty), `nationality`, `preferredLanguages`, `activeRoles`, `lifecycleStagePerRole`, financial rollups (`lifetimeValue`, `spend`, `escrowLocked`, `releasedPayouts`), `segmentationTags`, and `preferences`.

### 1.3 First Sign-In Provisioning (`ensureUserAccount`)
On first authenticated session (`src/services/firestoreService.ts:302-453`), the client executes an idempotent initialization sequence:
1. Probes `getDocFromServer(doc(db, 'admins', uid))` to verify live administrator status.
2. If the signed-in Google email matches `BOOTSTRAPPED_ADMIN_EMAIL` and `/admins/{uid}` does not yet exist, calls `POST /api/admin/bootstrap-owner` (`server/adminBootstrap.ts`) so the server transactionally creates `/admins/{uid}` (`active: true`). If `/admins/{uid}` exists with `active: false`, the server returns `409` and leaves admin access disabled.
3. Commits a single Firestore `writeBatch` initializing:
   - `/users/{uid}` (`kycStatus: 'unverified'`, `currentRole: verifiedAdmin ? 'admin' : 'tourist'`)
   - `/users/{uid}/private/profile` (`activeRoles: verifiedAdmin ? ['tourist','expat','investor','owner','admin'] : ['tourist','expat']`)
   - Three default `/users/{uid}/kycDocuments/{docId}` checklist slots (`doc_passport`, `doc_proof_of_funds`, `doc_contract`) with `status: 'missing'`
   - `/crmLeads/lead_{uid}` initial funnel record scoped to `activeDestinationId`

---

## 2. Multi-Role Taxonomy, Privilege Tiers & Profile Switching

### 2.1 Separation of Display Personas vs. Security Grants
A foundational security rule of this codebase is that **`currentRole` and `activeRoles` on `/users/{uid}` are UI workspace lenses—they never confer elevated privileges.** Actual authorization is evaluated from dedicated, server- or admin-controlled grant collections.

| Layer | Type / Collection | Allowed Values | Who Can Assign | Enforcement Boundary |
| :--- | :--- | :--- | :--- | :--- |
| **Public Workspace Personas** | `PlatformRole` (`isValidPublicRole`) | `'tourist'`, `'expat'`, `'owner'`, `'investor'`, `'provider'` | Self-service by verified account owner (`activeRoles` max 8) | Controls storefront/console navigation only; supply publishing still requires approved `partnerAccounts` or `ownerId == uid`. |
| **Staff Workspace Personas** | `PlatformRole` (`STAFF_ROLES`) | `'admin'`, `'crm'`, `'finance'` | Verified Administrators only (`isAdmin()`) | Blocked for non-admins in `firestore.rules:428-430, 2441, 2471` and stripped on read in `ensureUserAccount` (`firestoreService.ts:487`). |
| **Platform Owner** | `/admins/{uid}` + `BOOTSTRAPPED_ADMIN_EMAIL` | `active: true` + owner email | Server bootstrap (`server/adminBootstrap.ts`) | `isPlatformOwner()` (`server/ledger.ts:1252`). Unlocks executive console desks (`customers`, `results`, `signals`) and `POST /api/owner/team`. |
| **Platform / Ledger Admin** | `/admins/{uid}` (+ server `ADMIN_EMAILS`) | `active: boolean` (default `true`) | Existing `isAdmin()` or server bootstrap | `isAdmin()` (`firestore.rules:211-215`) & `isLedgerAdmin()` (`server/ledger.ts:1240`). Grants moderation, KYC review, partner status, and CRM access. |
| **Regional Operational Staff** | `/businessStaff/{uid}` | `'operator'`, `'accountant'`, `'sales'`, `'dispatcher'`, `'sales_dispatcher'` | Platform Owner via `POST /api/owner/team` (`server/businessStaff.ts`) | Time-boxed (`7`, `30`, or `90` days), single `destinationId`, optimistic `version`. Excludes existing admins (`422`); enforces accounting vs. execution separation. |
| **Delegated Editorial Staff** | `/editorGrants/{uid}` (via `/editorRequests/{uid}`) | `'author'`, `'publisher'`, `'revoked'` | Admin (cannot self-grant: `uid != me()`) | Time-boxed (`<= 91` days in `firestore.rules:233`), email-matched, Phuket-scoped (`guideBooks/phuket/{drafts|published}/{article}`). |
| **Commercial Supply Partner** | `/partnerAccounts/{partnerId}` | `track`: `'property_owner'`, `'service_provider'`, `'experience_operator'` | Applicant submits `pending`; Admin approves/suspends | `publishable(d)` (`firestore.rules:527-532`) requires `partnerAccounts/{partnerId}.status == 'approved'` to publish linked supply. |
| **Verified Project Unit Owner** | `/properties/{propertyId}/owners/{ownerUid}` | Presence of owner membership doc | Project owner or Admin | Grants read access to `audience == 'owners'` documents and construction updates inside that project. |
| **CRM Contact Classification** | `/crmClients/{contactId}.roles` | `'Гость'`, `'Собственник'`, `'Агент'`, `'Поставщик'`, `'Туроператор'`, `'Покупатель'`, `'Застройщик'`, `'Сотрудник'` | Admin only (max 8 roles) | Internal commercial segmentation on manual (`m_*`) or UID-linked (`u_{uid}`) CRM records. |

### 2.2 Multi-Role Profile Switching State Machine & Algorithm
Users frequently act across multiple capacities on the same account (e.g., an `'expat'` resident who is also a `'property_owner'` and `'investor'`). Role switching is implemented across four coordinated mechanisms:

```
[UI Role Selector / Deep Link ?role=...]
        │
        ▼
1. Client Guard (App.tsx: handleRoleSwitch)
   - Rejects STAFF_ROLES ('admin' | 'finance' | 'crm') to 'tourist' unless isAdmin === true.
   - Pins selection in memory (chosenRole.current = safeRole) so async reloads do not clobber user intent.
        │
        ▼
2. Atomic Dual-Document Persistence (firestoreService.ts: switchUserActiveRole / toggleProfileRole)
   - switchUserActiveRole (writeBatch):
       • /users/{uid}                 -> { currentRole: safeRole, updatedAt: serverTimestamp() }
       • /users/{uid}/private/profile -> { currentRole: safeRole, activeRoles: union<=8, updatedAt: serverTimestamp() }
   - toggleProfileRole (runTransaction):
       • Adds/removes role in activeRoles (enforces 1 <= size <= 8; falls back to 'tourist' if empty).
       • If removed role === currentRole, cascades fallback currentRole to /users/{uid} in the same transaction.
        │
        ▼
3. URL & Console Desk Synchronization (consoleRoute.ts & Consoles.tsx)
   - Routes 'owner' | 'provider' | 'admin' | 'crm' | 'finance' -> activeTab = 'consoles'; 'investor' -> 'investments'.
   - Consoles.tsx detects activeRole / activeDestinationId transitions, strips stale ?desk=... via history.replaceState,
     and resolves permitted desk via consoleSection(link, activeRole, isAdmin, platformOwner, destinationId).
   - Record identifiers (case, contact, invoice) remain strictly in React memory—never written to browser history.
        │
        ▼
4. Scoped Workspace Reload & Live Revocation (workspaceScope.ts & App.tsx)
   - loadGeneration.current++ invalidates in-flight queries from the previous role/user/destination scope.
   - readWorkspaceScope(uid, ensureUserAccountPromise, isCurrentGeneration) re-fetches ABAC-filtered collections.
   - If admins/{uid} is revoked mid-session, subscribeUserOps fires adminRevoked(), bumping loadGeneration and calling resetWorkspace().
```

### 2.3 Partner Agreement Context Switching (`partnerWorkspace.ts`)
A single supplier `uid` may hold multiple `/partnerAccounts/{partnerId}` agreements across destinations or tracks (`property_owner`, `service_provider`, `experience_operator`).
- When `activeUid` changes, `activeAgreementId` resets (`src/App.tsx:660`).
- Inside `Consoles.tsx`, `partnerWorkspace()` binds the active `selectedId` agreement only when `account.status === 'approved' && account.userId === uid && account.destinationId === activeDestinationId` and matches the active desk (`owner` vs `provider`), routing creation flows to `property`, `fleet`, `catalog`, `experience`, or `service` forms without cross-contaminating agreements.
- Suspending an agreement (`POST /api/admin/partner-status` with `action: 'suspend'`) transitions only that specific `partnerAccounts/{partnerId}` from `'approved'` to `'suspended'` (with optimistic `reviewRevision` checking), leaving historical reservations, payouts, and sibling agreements intact (`server/partnerStatus.ts:47-56`).

---

## 3. Complete Database Schema (Cloud Firestore)

All document IDs match `^[a-zA-Z0-9_-]{1,128}$` unless otherwise constrained. Timestamps are server-enforced (`request.time` in rules / `FieldValue.serverTimestamp()` in Admin SDK).

### 3.1 Entity-Relationship Overview

```
Firebase Auth (uid, email_verified == true)
 │
 ├── 1:1 ── /users/{uid}                                  (UserPublicMeta: displayName, currentRole, kycStatus)
 │           ├── 1:1 ── /private/profile                  (UserPrivateProfile: isolated PII, activeRoles[1..8], metrics)
 │           ├── 1:N ── /kycDocuments/{docId}             (KycDocument: missing | uploaded | verified, Storage pointer)
 │           ├── 1:N ── /relocationTasks/{taskId}         (RelocationTask: per-destination checklist)
 │           ├── 1:N ── /rateSets/{setId}                 (UserRateSet: owner seasonal pricing templates)
 │           ├── 1:1 ── /cart/current                     (UserCart: cross-device checkout draft, <=10 lines)
 │           ├── 1:N ── /favorites/{region}               (UserFavorites: saved homes/services/experiences, <=500 each)
 │           └── 1:N ── /notifications/{noteId}           (UserNotification: server/admin inbox alerts)
 │
 ├── 0:1 ── /admins/{uid}                                 (AdminRecord: platform/ledger admin gate, active flag)
 ├── 0:1 ── /businessStaff/{uid}                          (BusinessStaff: server-managed regional ops grant)
 │           └── 1:N ── /businessStaffHistory/{eventId}   (Server-only immutable grant/revoke audit log)
 ├── 0:1 ── /editorRequests/{uid} ──► /editorGrants/{uid} (Delegated Phuket guide author/publisher grant)
 │                                     └── 1:1 ── /editorEvents/{eventId} (Atomic audit mirror)
 ├── 0:N ── /partnerAccounts/{partnerId}                  (Commercial supply onboarding & commission tier)
 │           ├── 0:1 ── /staffNotes/review                (Admin-only internal review note)
 │           └── 0:N ── /statusHistory/{entryId}          (Server-only suspend/reactivate audit trail)
 ├── 0:N ── /kycReviews/{reviewId}                        (Server-only immutable KYC verification/rejection log)
 └── 0:1 ── /crmClients/u_{uid} ◄─── /crmContactLinks/{m_id} ─── /crmClients/m_{20alnum}
```

### 3.2 Core User & KYC Collections

#### A. `/users/{userId}` (`UserPublicMeta`)
*Blueprint Ref:* `#/entities/UserPublicMeta` · *Rules:* `firestore.rules:637-646, 2424-2447`

| Field | Firestore Type | Required | Constraints / Validation | Mutability & Access Notes |
| :--- | :--- | :---: | :--- | :--- |
| `uid` | `string` | Yes | `uid == userId`, `1..128` chars, `^[a-zA-Z0-9_-]+$` | Immutable (`kept('uid')`). |
| `displayName` | `string` | Yes | `1..120` chars | Owner or Admin editable. |
| `currentRole` | `string` | Yes | Enum: `'tourist' \| 'expat' \| 'owner' \| 'investor' \| 'provider' \| 'admin' \| 'crm' \| 'finance'` | Owner restricted to `isValidPublicRole` (first 5 values); Staff roles require `isAdmin()`. |
| `kycStatus` | `string` | Yes | Enum: `'unverified' \| 'pending' \| 'verified'` | Must be `'unverified'` on create. Client can set `'unverified'` or `'pending'`, never escalate to `'verified'`. Once `'verified'`, owner can only change `currentRole` + `updatedAt` while keeping `kycStatus`. |
| `createdAt` | `timestamp` | Yes | `== request.time` on create | Immutable (`kept('createdAt')`). |
| `updatedAt` | `timestamp` | Yes | `== request.time` on create/update | Updated on every write. |

- **Access Matrix:** `get`: `isOwner(userId) || isAdmin()`; `list`: `isAdmin()`; `create`/`update`: Owner (constrained) or Admin; `delete`: `isAdmin()`.

#### B. `/users/{userId}/private/{docId}` (`UserPrivateProfile`, canonical `docId = "profile"`)
*Blueprint Ref:* `#/entities/UserPrivateProfile` · *Rules:* `firestore.rules:648-687, 2449-2485`

| Field | Firestore Type | Required | Constraints / Validation | Mutability & Access Notes |
| :--- | :--- | :---: | :--- | :--- |
| `id` | `string` | Yes | `id == docId` (`"profile"`) | Immutable (`kept('id')`). |
| `userId` | `string` | Yes | `userId == path.userId` | Immutable (`kept('userId')`). |
| `name` | `string` | Yes | `1..120` chars | Locked for non-admin owner once `kycStatus == 'verified'`. |
| `email` | `string` | Yes | `3..160` chars | Locked for non-admin owner once `kycStatus == 'verified'`. |
| `phone` | `string` | Yes | `<= 40` chars; `""` or `^\+[1-9][0-9]{7,14}$` | Locked for non-admin owner once `kycStatus == 'verified'`. |
| `nationality` | `string` | Yes | `<= 80` chars | Locked for non-admin owner once `kycStatus == 'verified'`. |
| `preferredLanguages` | `list<string>` | Yes | `0..10` items | Editable via PII update action when `kycStatus != 'verified'`. |
| `kycStatus` | `string` | Yes | `'unverified' \| 'pending' \| 'verified'` | Synchronized with `/users/{userId}.kycStatus`. Client cannot transition to `'verified'`. |
| `activeRoles` | `list<string>` | Yes | `1..8` items | Non-admin cannot include `'admin'` or `'finance'` (and `'crm'` is stripped on read; see §6.1). |
| `currentRole` | `string` | Yes | `PlatformRole` enum | Non-admin restricted to `isValidPublicRole`. |
| `lifecycleStagePerRole` | `map` | Yes | Map of role key → stage label | Updated during role/financial lifecycle actions. |
| `lifetimeValue` | `number` | Yes | `>= 0` | Commercial rollup metric (USD). |
| `spend` | `number` | Yes | `>= 0` | Settled spend rollup (USD). |
| `escrowLocked` | `number` | Yes | `>= 0` | Funds currently held in escrow (USD). |
| `releasedPayouts` | `number` | Yes | `>= 0` | Released supplier payouts rollup (USD). |
| `segmentationTags` | `list<string>` | Yes | `0..15` items | CRM/persona tags. |
| `preferences` | `map` | No | `<= 16` keys (`preferredCurrency`, `stayPurpose`, `preferredDistricts`, `bedroomsMin`, `monthlyBudgetUsd`, `petFriendly`) | Editable by owner even after `kycStatus == 'verified'`. |
| `createdAt` / `updatedAt` | `timestamp` | Yes | Server timestamp (`request.time`) | `createdAt` immutable. |

- **Action-Partitioned Owner Updates (`firestore.rules:2476-2482`):** Non-admin updates must match one of five strict `changed().hasOnly(...)` action groups (PII Contact Info, Preferences, Role & Segmentation, KYC Status Submission, or Financial Rollups). Once `kycStatus == 'verified'`, non-admin owners are restricted strictly to `['preferences', 'currentRole', 'activeRoles', 'updatedAt']`.

#### C. `/users/{userId}/kycDocuments/{docId}` (`KycDocument`)
*Blueprint Ref:* `#/entities/KycDocument` · *Rules:* `firestore.rules:689-705, 2487-2506`

| Field | Firestore Type | Required | Constraints / Validation | Mutability & Access Notes |
| :--- | :--- | :---: | :--- | :--- |
| `id` | `string` | Yes | `id == docId` (`doc_passport`, `doc_proof_of_funds`, `doc_contract`, or `doc_{ts}`) | Immutable (`kept('id')`). |
| `userId` | `string` | Yes | `userId == path.userId` | Immutable (`kept('userId')`). |
| `name` | `string` | Yes | `1..160` chars | Original filename or checklist placeholder title. |
| `type` | `string` | Yes | `1..40` chars (`passport`, `proof_of_funds`, `contract`, etc.) | Editable on re-upload while `status != 'verified'`. |
| `status` | `string` | Yes | `'missing' \| 'uploaded' \| 'verified'` | Client can create `'missing' \| 'uploaded'` and update to `'uploaded'` when `existing().status != 'verified'`. Only server Admin SDK (`server/kyc.ts`) writes `'verified'` or resets rejected docs to `'missing'`. |
| `uploadedAt` | `string` | Yes | `<= 32` chars (`YYYY-MM-DD` or `""` when `missing`) | Set by client on upload. |
| `fileSize` | `string` | Yes | `<= 32` chars (e.g., `"1.4 MB"` or `""`) | Human-readable size label; actual byte size verified from GCS metadata in `server/kyc.ts`. |
| `notes` | `string` | No | `<= 500` chars | Submitter note on upload; overwritten with reviewer rejection reason on `method: 'reject'` or cleared (`""`) on approval. |
| `storagePath` | `string` | No | `<= 300` chars, regex `^users/{userId}/kyc/.+` | Enforces strict UID namespace binding; deleted via `deleteField()` if metadata-only submission. |
| `downloadUrl` | `string` | No | `<= 1000` chars, regex `^https://firebasestorage\.googleapis\.com/.+` | Tokenized Firebase Storage capability URL for admin review. |
| `contentType` | `string` | No | `<= 80` chars | Verified against actual GCS `meta.contentType` during `method: 'attachment'` review. |
| `createdAt` / `updatedAt` | `timestamp` | Yes | Server timestamp (`request.time`) | `updatedAt` (`seconds:nanoseconds`) acts as the optimistic lock token (`version`) for `/api/admin/kyc`. |

- **Terminal Lock:** Once `status == 'verified'`, client `update` and `delete` (even by admins via client SDK) are blocked (`existing().status != 'verified'`).

#### D. `/kycReviews/{reviewId}` (Server-Only KYC Audit Log)
*Source:* `server/kyc.ts:58, 128-137` · *Client Rules:* Default-deny (`allow read, write: if false`)

| Field | Firestore Type | Required | Constraints / Description |
| :--- | :--- | :---: | :--- |
| `uid` | `string` | Yes | Target user UID whose KYC document was reviewed (`validId`). |
| `docId` | `string` | Yes | Reviewed `kycDocuments/{docId}` identifier. |
| `reviewedBy` | `string` | Yes | Reviewer admin UID (`actor.uid !== uid` enforced). |
| `version` | `string` | Yes | Exact `updatedAt` optimistic version reviewed (`^\d{1,12}:\d{1,9}$`). |
| `method` | `string` | Yes | `'attachment' \| 'original' \| 'reject'`. |
| `status` | `string` | Yes | Resulting document status: `'verified'` or `'missing'` (on reject). |
| `generation` | `string` | Yes | Cloud Storage object `meta.generation` attested at approval time (`""` for `'original'` or `'reject'`). |
| `at` | `timestamp` | Yes | Server decision timestamp (`FieldValue.serverTimestamp()`). |

#### E. User-Scoped Auxiliary Subcollections (`/users/{userId}/...`)
All subcollections below isolate per-user state behind `isOwner(userId)` (with `isAdmin()` read/write where noted):
- **`/users/{userId}/relocationTasks/{taskId}` (`RelocationTask`):** `id`, `userId`, `destinationId`, `title` (`1..200`), `category` (`'visa' | 'housing' | 'schools' | 'banking' | 'healthcare' | 'arrival'`), `status` (`'pending' | 'in_progress' | 'completed'`), `dueDate` (`<=32`), `details` (`<=1000`), `createdAt`, `updatedAt`. Queried with `where('userId', '==', uid), limit(200)`.
- **`/users/{userId}/rateSets/{setId}` (`UserRateSet`):** Owner-private seasonal pricing & cancellation policy templates (`name` `1..64`, `rules` `<=365`, optional `bahtRate`, optional `bookingPolicy`, `updatedAt`). Strictly `isOwner(userId)` only.
- **`/users/{userId}/cart/current` (`UserCart`):** Cross-session basket draft (`lines` list `<=10`, `updatedAt`). Strictly `isOwner(userId)`.
- **`/users/{userId}/favorites/{region}` (`UserFavorites`):** Saved listing IDs per destination (`homes`, `services`, `experiences` lists `<=500` items each). Strictly `isOwner(userId)`.
- **`/users/{userId}/notifications/{noteId}` (`UserNotification`):** Server/Admin-created alerts (`titleRu`, `titleEn`, `bodyRu`, `bodyEn`, `kind`, `link`, `read: boolean`, `createdAt`). Owner may only `update` `['read']` or `delete`.

---

### 3.3 Privileged Staff, Partner & CRM Identity Collections

#### A. `/admins/{uid}` (`AdminRecord`)
*Blueprint Ref:* `#/entities/AdminRecord` · *Rules:* `firestore.rules:1718-1729` · *Server:* `server/adminBootstrap.ts`, `server/ledger.ts:1240-1254`
- **Fields:** `uid` (`== path.uid`), `email` (`<=160`), `active` (`boolean`, optional, defaults to `true` when omitted; setting `active: false` immediately disables admin privileges and blocks re-bootstrap with HTTP `409`), `createdAt` (`timestamp`).
- **Access:** `get`: `isOwner(uid) || isAdmin()`; `list`, `create`, `update`, `delete`: `isAdmin()` (plus initial owner bootstrap via Admin SDK `/api/admin/bootstrap-owner`).

#### B. `/businessStaff/{uid}` & `/businessStaffHistory/{eventId}`
*Blueprint Ref:* `#/entities/BusinessStaff` · *Rules:* `firestore.rules:304-306` · *Server:* `server/businessStaff.ts`
- **`/businessStaff/{uid}` Fields:** `uid`, `email` (`<=254`), `destinationId`, `role` (`'operator' | 'accountant' | 'sales' | 'dispatcher' | 'sales_dispatcher'`), `active` (`boolean`), `expiresAt` (`timestamp`, `now + {7|30|90}d` on grant, `now` on revoke), `updatedAt` (`timestamp`), `updatedBy` (Platform Owner `uid`), `version` (monotonic integer starting at `1`).
- **`/businessStaffHistory/{eventId}` Fields:** Full snapshot of `/businessStaff/{uid}` plus `action: 'grant' | 'revoke'`.
- **Access:** Client `firestore.rules` permits only `allow get: if isOwner(uid);` on `/businessStaff/{uid}` (no client `list` or `write`). All mutations and team listings go through `POST /api/owner/team` gated by `isPlatformOwner(user)`.

#### C. `/editorRequests/{uid}`, `/editorGrants/{uid}`, & `/editorEvents/{eventId}`
*Blueprint Ref:* `#/entities/EditorRequest`, `#/entities/EditorGrant` · *Rules:* `firestore.rules:217-258` · *UI:* `src/components/StaffAccess.tsx`
- **`/editorRequests/{uid}`:** Created by verified user (`email == request.auth.token.email`, `<=254`, `requestedAt == request.time`). Deleted atomically when an admin approves or declines.
- **`/editorGrants/{uid}`:** Written by an admin (`uid != me()`) in an atomic transaction with `/editorEvents/{eventId}` (`getAfterD('editorEvents', d.eventId).data == d`). Fields: `uid`, `email`, `role` (`'author' | 'publisher' | 'revoked'`), `actor` (`me()`), `changedAt` (`request.time`), `expiresAt` (`request.time < expiresAt <= request.time + 91d` for grants; `== request.time` for `'revoked'`), `eventId`.
- **Authorization Effect:** `canEditGuide('phuket', stage)` grants `'author'` and `'publisher'` write access to `/guideBooks/phuket/drafts/{article}`, and `'publisher'` write/publish access to `/guideBooks/phuket/published/{article}`, with zero access to CRM, invoices, or user management.

#### D. `/partnerAccounts/{partnerId}`, `/staffNotes/review`, & `/statusHistory/{entryId}`
*Blueprint Ref:* `#/entities/PartnerAccount`, `#/entities/PartnerStaffNote` · *Rules:* `firestore.rules:2935-2973` · *Server:* `server/partnerStatus.ts`
- **`/partnerAccounts/{partnerId}` Fields:** `id`, `userId` (`== me()` on create), `companyName` (`<=160`), `contactName` (`<=120`), `email` (`<=160`), `phone` (`<=60`), `whatsapp` (`<=60`, optional), `destinationId`, `districtsServed` (list), `track` (`'property_owner' | 'service_provider' | 'experience_operator'`), `calendarPreference` (`'platform_owned' | 'partner_external'`), `portfolioSummary` (`<=1500`), `unitOrServiceCount` (`number`), `status` (`'pending' | 'approved' | 'rejected' | 'suspended'`), `verificationTier` (`'pending_review' | 'verified_partner' | 'exclusive_managed'`), `commissionOverridePct` (admin-only), `adminNotes` (`<=1000`, admin-only), `createdAtText`, `createdAt`, `updatedAt`.
- **Self-Service vs. Admin Constraints:** Applicants can create only with `status == 'pending'`, `verificationTier == 'pending_review'`, and no `commissionOverridePct` or `adminNotes`, and can edit contact/portfolio metadata only while `status == 'pending'`. Once `'suspended'`, client `update` and `delete` are locked (`existing().status != 'suspended'`); suspension and reactivation execute exclusively via `POST /api/admin/partner-status`, writing `/partnerAccounts/{partnerId}/statusHistory/{entryId}` (`at`, `actor`, `from`, `status`, `reason`, `partnerId`, `destinationId`, `userId`, `track`).
- **`/partnerAccounts/{partnerId}/staffNotes/review`:** Admin-only (`text <= 1000`, `updatedAt == request.time`), atomically coupled to parent `partnerAccounts/{partnerId}.updatedAt == request.time`.

#### E. `/crmClients/{id}`, `/crmContactKeys/{sha256}`, `/crmContactLinks/{sourceId}`, & `/crmSubscriptions/{uid}`
*Blueprint Ref:* `#/entities/CrmClient`, `#/entities/CrmContactKey`, `#/entities/CrmSubscription` · *Rules:* `firestore.rules:20-41, 80-102` · *Server:* `server/crmContactLink.ts`
- **Identity Keying on `/crmClients/{id}`:** Manual unlinked contacts use `id = m_{20alnum}` with `uid: ""`. Account-linked person contacts MUST use `id = u_{uid}` with `kind: 'person'` and `uid == {uid}` (`uid` and `kind` are immutable after creation).
- **Deduplication & Explicit Merge:** `/crmContactKeys/{sha256}` stores SHA-256 hashes of normalized email (`0:<lower_email>`) and digits-only phone (`1:<digits>`) pointing to `{ contact: id }`. `linkContact()` merges `m_*` into `u_{uid}` inside a server transaction only when the admin-selected `uid` has a verified Firebase Auth email matching `src.email`, migrating up to 200 `crmOpportunities`, recording `/crmContactLinks/{source}`, and deleting `m_*`.
- **Marketing Consent (`/crmSubscriptions/{uid}`):** User-controlled opt-in (`enabled: bool`, `updated: request.time`). Admins can deliver `/crmSubscriptions/{uid}/offers/{code}` only if `enabled == true`, `consent == sub.updated` (revoking and re-enabling invalidates stale consent timestamps), and the user owns an enquiry in the campaign's `destinationId`.

### 3.4 Query & Index Profile
- Single-field indexes automatically back `where('kycStatus', 'in', ['pending', 'verified'])` on `users`, `where('userId', '==', uid)` on `users/{uid}/kycDocuments`, `users/{uid}/relocationTasks`, and `partnerAccounts`, and `where('destinationId', '==', destination)` on `businessStaff`.
- Composite indexes in [`firestore.indexes.json`](../firestore.indexes.json) cover cross-entity user lookups on `invoices` (`paymentReference ASC, userId ASC` and `userId ASC, id ASC`), `serviceTickets` (`userId ASC, providerId ASC, dateScheduled ASC`), and `inventoryLocks` (`bookingId ASC, userId ASC`).

---

## 4. KYC Verification State Machine & API Contract

### 4.1 Dual-Level State Model
KYC state is tracked at two levels simultaneously to support multi-document checklists (Passport, Proof of Funds, Lease/Purchase Agreement, plus custom slots) without losing per-document auditability:

1. **Document State (`kycDocuments/{docId}.status`):** `'missing'` → `'uploaded'` → `'verified'` (or back to `'missing'` on `'reject'`).
2. **Profile Aggregate State (`users/{uid}.kycStatus` & `private/profile.kycStatus`):** `'unverified'` | `'pending'` | `'verified'`.

#### Aggregate Derivation Formula (`server/kyc.ts:119-126`)
After every admin decision across all `kycDocuments` belonging to `uid`:
```ts
const kycStatus = states.includes('uploaded')
  ? 'pending'
  : states.includes('verified')
    ? 'verified'
    : 'unverified';
```
*(Implication: If a user already has a `'verified'` passport and uploads a new `'proof_of_funds'` document, profile `kycStatus` transitions to `'pending'` until all `'uploaded'` items are adjudicated; if the second document is rejected back to `'missing'`, profile `kycStatus` resolves back to `'verified'` because the passport remains `'verified'`.)*

### 4.2 KYC State Transition Table

| Transition | Trigger / Function | Actor | Document `status` | Profile `kycStatus` | Pre-conditions & Invariants |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **1. Seed Checklist** | `ensureUserAccount` (`firestoreService.ts:405`) | Verified User (1st sign-in) | *(none)* → `'missing'` (x3 slots) | *(none)* → `'unverified'` | Atomic batch creating `users/{uid}`, `private/profile`, and 3 default `kycDocuments`. |
| **2. Upload / Resubmit** | `uploadFile('kyc', ...)` + `uploadKycDoc` (`firestoreService.ts:1912`) | Verified Owner (`isOwner(uid)`) | `'missing'` or `'uploaded'` → `'uploaded'` | Any → `'pending'` | `existing().status != 'verified'`. File uploaded to `/users/{uid}/kyc/{scope}/{file}` (`<15 MiB`, PDF/JPEG/PNG/WEBP/HEIC). Updates doc + both user profile docs in one `writeBatch`. |
| **3. Verify Attachment** | `POST /api/admin/kyc` (`method: 'attachment'`) | Ledger Admin (`actor.uid !== uid`) | `'uploaded'` → `'verified'` | Recomputed (`'pending'` or `'verified'`) | `attested === true`, optimistic `version` matches `updatedAt`, Storage path & URL match `users/{uid}/kyc/{scope}/{file}`, live GCS metadata confirms `size <= 15 MiB`, valid MIME, and records `meta.generation` in `kycReviews`. |
| **4. Verify Original** | `POST /api/admin/kyc` (`method: 'original'`) | Ledger Admin (`actor.uid !== uid`) | `'uploaded'` → `'verified'` | Recomputed (`'pending'` or `'verified'`) | `attested === true`, physical/in-person document sighted, optimistic `version` matches `updatedAt`. Clears `notes: ''` and writes `kycReviews` (`generation: ''`). |
| **5. Reject Submission** | `POST /api/admin/kyc` (`method: 'reject'`) | Ledger Admin (`actor.uid !== uid`) | `'uploaded'` → `'missing'` | Recomputed (`'pending'`, `'verified'`, or `'unverified'`) | Non-empty `notes` (`1..500` chars) persisted onto `kycDocuments/{id}.notes` so the user sees why re-upload is needed; writes `kycReviews` audit entry. |

### 4.3 Server-Side Verification Endpoint (`POST /api/admin/kyc`)
*Implementation:* [`server/kyc.ts`](../server/kyc.ts) · *Client Caller:* `reviewKycUpload` (`src/services/firestoreService.ts:1982`)

- **Rate Limit & Caching:** 40 requests / 60s per client IP; `Cache-Control: private, no-store`.
- **Authentication:** `Authorization: Bearer <Firebase_ID_Token>` verified via `verifyIdToken(token, true)` with `email_verified === true`.
- **Concurrency Control:** Per-UID in-memory mutex (`inProfileOrder(uid, ...)`) serialized ahead of a Firestore Admin SDK transaction (`db.runTransaction`) + timestamp version lock (`version: "${seconds}:${nanoseconds}"`).
- **Request Payload:**
  ```json
  {
    "uid": "target_user_uid",
    "id": "doc_passport",
    "version": "1735140000:123456000",
    "method": "attachment",
    "attested": true,
    "notes": ""
  }
  ```
- **HTTP Status Codes:**
  - `200`: Transaction committed (`kycReviews` created; `kycDocuments/{id}`, `users/{uid}`, and `users/{uid}/private/profile` updated).
  - `400`: Malformed `uid`/`id`/`version`, missing `attested: true` on approval, or empty/`>500`-char `notes` on `'reject'`.
  - `401`: Missing, expired, revoked, or unverified Bearer ID token.
  - `403`: Caller is not an active Ledger Admin (`isLedgerAdmin`) OR attempted self-review (`uid === actor.uid`).
  - `409`: Target user/profile/document missing, `status !== 'uploaded'`, `updatedAt` version mismatch, invalid Storage path/origin, or GCS object metadata mismatch (`size`, `contentType`, `generation`).
  - `503`: Admin SDK ledger not initialized or Storage emulator absent during isolated Firestore emulator runs.

---

## 5. Document Upload Handling & Cloud Storage Architecture

### 5.1 Storage Bucket Topology & Namespace Rules
Binary files are never stored in Firestore documents. As documented in [`docs/MEDIA-STORAGE.ru.md`](./MEDIA-STORAGE.ru.md), curated storefront media (`bang/` prefix) lives in a dedicated regional GCS showcase bucket (`asia-southeast1`), while all user, partner, and supplier operational uploads reside in the Firebase Storage bucket governed by [`storage.rules`](../storage.rules):

| Storage Path Pattern | Upload Channel | Max Size | Permitted `contentType` | `storage.rules` Client Access | Primary Consumers |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `/users/{uid}/kyc/{scope}/{file}` | Client `uploadFile('kyc', ...)` | `< 15 MiB` | `application/pdf`, `image/jpeg`, `image/png`, `image/webp`, `image/heic` | `create`, `read`, `delete`: `signedIn(uid)` only (**no `update`**, **no cross-user read**) | `CrmProfileHub.tsx` (`scope = docType`), verified via Admin SDK in `server/kyc.ts`. |
| `/users/{uid}/attachments/{scope}/{file}` | Client `uploadFile('attachment', ...)` | `< 15 MiB` | `application/pdf`, `image/jpeg`, `image/png`, `image/webp`, `image/heic` | `create`, `read`, `delete`: `signedIn(uid)` only (**no `update`**, **no cross-user read**) | `CaseAttachments.tsx` (`enquiryId`), `AdminDealRoom.tsx` (`deal_{id}`), `AdminProjectPosts.tsx`. |
| `/listings/{uid}/{scope}/{file}` | Client `uploadFile('listing', ...)` | `< 10 MiB` | `image/jpeg`, `image/png`, `image/webp` | `read`: `true` (public); `create`, `delete`: `signedIn(uid)` (**no `update`**) | `PhotoUploadButton.tsx`, `FleetStudio.tsx`, `HotelCardEditor.tsx`, `PublisherDraft.tsx`. |
| `/supplier-files/{fileId}` | Server `supplierBucket().save()` | `<= 25 MiB` | Magic-byte verified PDF, JPG, PNG, WebP, DOCX, XLSX, DOC, XLS, PPTX, CSV, TXT | `allow read, write: if false` (Admin SDK only) | `server/supplierOffers.ts` inbound supplier email intake & AI parsing staging. |
| `/supplier-listing-media/{folder}/{id}-{uuid}.{ext}` | Server `supplierBucket().publish()` | `<= 25 MiB` | Validated listing image MIME | `allow read, write: if false` (served via minted `firebaseStorageDownloadTokens` bearer URL) | Published supplier offer photos (`server/supplierFiles.ts`). |

### 5.2 Client Upload Execution Flow (`src/services/uploads.ts`)
1. **Pre-Flight Validation (`validateUpload`):** Rejects empty files (`size === 0`), files `>= maxBytes` (15 MiB for `kyc`/`attachment`, 10 MiB for `listing`), and disallowed MIME types before opening a network stream, returning localized RU/EN error messages.
2. **Path & Filename Sanitization (`safeName` & `cleanScope`):**
   - `cleanScope = scope.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80) || 'misc'`
   - `safeName = "${Date.now()}_${sanitizedStem.slice(0, 60)}${sanitizedLowerExt}"`
   - Because every upload includes a millisecond timestamp prefix and `storage.rules` omits `allow update`, uploads are **immutable create-only objects**, eliminating overwrite race conditions and stale CDN/browser cache collisions.
3. **Resumable Transfer & Progress Reporting:** Uses `uploadBytesResumable` with explicit `{ contentType: file.type }`, reporting `0..100%` progress to UI state, then retrieves the capability URL via `getDownloadURL(task.snapshot.ref)`.
4. **Metadata Binding & Anti-SSRF Verification:**
   - The returned `{ storagePath, downloadUrl, name, contentType, sizeLabel }` is persisted to Firestore (`kycDocuments`, `enquiries`, `deals/{id}/entries`, etc.).
   - During KYC attachment verification (`server/kyc.ts:80-117`), the backend **never makes an outbound HTTP fetch to `downloadUrl`**. Instead, it parses `new URL(downloadUrl)`, asserts `origin === 'https://firebasestorage.googleapis.com'` and exact `/v0/b/{configuredBucket}/o/{encodeURIComponent(storagePath)}` parity, and inspects the object directly via `bucket.file(path).getMetadata()` on the Firebase Admin Storage SDK.

### 5.3 Zero-Trust Reviewer Access Model (Why `storage.rules` Has No Admin Wildcard)
 Firebase Storage rules cannot natively traverse arbitrary Firestore relational graphs (such as checking whether a partner is assigned to an enquiry or whether an operator holds a scoped role) without brittle coupling. Therefore:
- Direct Storage SDK reads (`getBytes` / `listAll` / `getDownloadURL`) on `/users/{uid}/...` are locked strictly to `request.auth.uid == uid && request.auth.token.email_verified == true`.
- Authorized reviewers (Platform Admins reviewing KYC in `Consoles.tsx`, or counterparties on an enquiry/deal thread) receive the tokenized `downloadUrl` **only because `firestore.rules` permits them to read the parent Firestore document**. Unauthorized users cannot read the Firestore document and cannot enumerate or read `/users/{uid}/...` in Storage.

### 5.4 Server-Side Magic-Byte Inspection (`server/supplierOffers.ts`)
For external supplier attachments arriving outside interactive browser sessions (`takeFile` in `server/supplierOffers.ts:30-37, 129-145`), extension matching is reinforced by binary magic-byte inspection before `supplier-files/{id}` is written:
- `application/pdf`: `%PDF-` signature within first 1024 bytes
- `image/jpeg`: `ffd8ff` header; `image/png`: `89504e47` header; `image/webp`: bytes `8..12 == "WEBP"` (images `< 20 KB` are skipped as email signature icons)
- `docx`/`xlsx`/`pptx`: `504b0304` (PKZIP); legacy `doc`/`xls`: `d0cf11e0` (OLE2); `csv`/`txt`: zero NUL (`0x00`) bytes

---

## 6. Identified Evolutionary Gaps & Hardening Roadmap

The items below distinguish **already-implemented behavior** (Sections 1–5) from targeted enhancements recommended for upcoming iterations:

1. **Align `'crm'` Staff Role Guard on `activeRoles` Writes (`Low Risk / Defense-in-Depth`):**
   - *Current State:* `isValidPublicRole` (`firestore.rules:429`) and `ensureUserAccount` (`firestoreService.ts:487`) already treat `'crm'` as an admin-only staff role alongside `'admin'` and `'finance'`, preventing non-admins from setting `currentRole: 'crm'` or seeing `'crm'` in hydrated `profile.activeRoles`. However, `firestore.rules:2458, 2472` (`!incoming().activeRoles.hasAny(['admin', 'finance'])`) and `firestoreService.ts:1854, 1860, 1886` only filter `'admin'` and `'finance'` when writing `activeRoles`.
   - *Recommendation:* Extend `hasAny(['admin', 'finance', 'crm'])` in `firestore.rules` and `STAFF_ROLES` filtering in `switchUserActiveRole` / `toggleProfileRole` so `'crm'` cannot be persisted as an inert string in `activeRoles`.

2. **Token Rotation / Object Purge on KYC Rejection & Replacement (`Medium Priority / Privacy Hygiene`):**
   - *Current State:* When an admin rejects a KYC document (`method: 'reject'`) or a user uploads a replacement document into `doc_passport`, the Firestore record updates immediately, but the previous GCS object under `/users/{uid}/kyc/{scope}/{oldFile}` retains its `firebaseStorageDownloadTokens` metadata unless explicitly deleted by the owner.
   - *Recommendation:* In `server/kyc.ts` (`decideKyc`), when `method === 'reject'` and `current.get('storagePath')` is present, delete the rejected Storage object (or clear its download token metadata) after recording the audit `generation`, and clear `storagePath` / `downloadUrl` / `contentType` on the reset `'missing'` Firestore document.

3. **Orphaned Upload Garbage Collection (`Operational Maintenance`):**
   - *Current State:* Browser uploads execute in two steps (`uploadFile` to Storage → `uploadKycDoc` / `appendEnquiryMessage` to Firestore). Network loss between steps leaves an unreferenced blob under `/users/{uid}/...`.
   - *Recommendation:* Schedule a daily background maintenance job (or GCS object lifecycle policy on staging prefixes) scanning Storage objects older than 24 hours without a matching Firestore `storagePath` / `downloadUrl` reference.

4. **Paginated Admin KYC Queue Query (`Scalability Guard`):**
   - *Current State:* `fetchPendingKycUsers()` (`src/services/firestoreService.ts:1994-2045`) queries `where('kycStatus', 'in', ['pending', 'verified'])` across `/users` without a `limit()` and fans out `2 * N` reads (`private/profile` + `kycDocuments`).
   - *Recommendation:* Default the live admin queue query to `where('kycStatus', '==', 'pending'), limit(50)` for actionable reviews, loading `'verified'` archives on demand with cursor pagination (`orderBy('updatedAt', 'desc'), startAfter(...)`) to stay well within daily Firestore read budgets as verified accounts scale.

5. **Passwordless Email-Link Rollout (`Planned Feature`):**
   - *Current State:* Documented in [`docs/firebase-authentication.md`](./firebase-authentication.md), not yet enabled in client UI.
   - *Recommendation:* Enable Email Link under Firebase Console → Authentication → Sign-in method while keeping *One account per email address* active so verified Google and Email-Link sessions resolve to the exact same `uid` without schema changes.
