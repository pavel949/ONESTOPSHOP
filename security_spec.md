# Security Specification & Payload-First TDD (`One-Stop Abroad`)

## 1. Data Invariants
1. **Default-Deny Catch-All**: All unmatched paths in `/databases/{database}/documents` explicitly evaluate to `false`.
2. **Verified Identity**: All mutations require `request.auth != null && request.auth.token.email_verified == true`.
3. **Admin Bootstrap & Isolation**: Only verified `pavel@ignatevestate.com` or UIDs registered in `/admins/{uid}` possess admin privileges. Regular users cannot self-assign `admin` or `finance` roles, nor mark their own `kycStatus` or `verifiedBadge` as verified/approved.
4. **PII Isolation**: User emails, phones, nationalities, and financial totals live strictly in `/users/{userId}/private/{docId}` and `/users/{userId}/kycDocuments/{docId}` — readable only by `request.auth.uid == userId` or `isAdmin()`.
5. **Relational Integrity**:
   - Creating a `booking` requires `exists(/databases/$(database)/documents/stays/$(incoming().stayId))`.
   - Creating a `serviceTicket` requires `exists(/databases/$(database)/documents/serviceProviders/$(incoming().providerId))` or `catalogOfferings`.
   - Creating an `investmentInquiry` requires `exists(/databases/$(database)/documents/investmentProperties/$(incoming().propertyId))` or `properties`.
   - Creating a `review` requires ownership of an existing `booking` (`status in ['active', 'completed']`) or `serviceTicket` (`status == 'completed'`).
6. **Terminal State Locking**: Once a `booking`, `serviceTicket`, `investmentInquiry`, `workOrder`, or `invoice` reaches a terminal state (`completed`, `cancelled`, `closed`, `paid`), non-admin writes are blocked.
7. **Temporal & Structural Integrity**: `createdAt == request.time` on create; `updatedAt == request.time` on create and update; `createdAt` and ownership IDs (`userId`, `ownerId`) are immutable; every string and list enforces strict `.size()` caps.
8. **Query Enforcement**: Every `allow list` rule evaluates `resource.data` directly (`approvalStatus == 'approved'`, `userId == request.auth.uid`, `ownerId == request.auth.uid`, `targetOwnerId == request.auth.uid`, `payeeId == request.auth.uid`, or `isAdmin()`).

## 2. The "Dirty Dozen+" Attack Payloads
1. **Unauthenticated Private Profile Read**: Anonymous `get(/users/user_1/private/profile)` -> `PERMISSION_DENIED`.
2. **Cross-Tenant PII Read**: Authenticated User B attempting `get(/users/user_A/private/profile)` -> `PERMISSION_DENIED`.
3. **Self-Admin Role Escalation**: User A updating `/users/user_A/private/profile` with `currentRole: 'admin'` or `activeRoles: ['tourist', 'admin']` -> `PERMISSION_DENIED`.
4. **Self-KYC Verification Spoof**: User A updating `/users/user_A/kycDocuments/doc1` with `status: 'verified'` -> `PERMISSION_DENIED`.
5. **Shadow Ghost Field Injection**: Creating a `/stays/stay_x` payload containing an undeclared `isPromoted: true` key -> `PERMISSION_DENIED`.
6. **Direct Approval Bypass**: Non-admin creating `/stays/stay_x` with `approvalStatus: 'approved'` -> `PERMISSION_DENIED`.
7. **Orphaned Booking Injection**: Creating `/bookings/bk_x` referencing a nonexistent `stayId: 'nonexistent_stay'` -> `PERMISSION_DENIED`.
8. **Owner Spoofing**: Creating `/bookings/bk_x` with `userId: 'other_user_uid'` while signed in as `user_A` -> `PERMISSION_DENIED`.
9. **Terminal Escrow Tampering**: Reopening an already `'paid'` `/invoices/inv_x` back to `'unpaid'` -> `PERMISSION_DENIED`.
10. **Blanket Collection Scrape**: Unauthenticated `list(/bookings)` or `list(/invoices)` or `list(/crmLeads)` -> `PERMISSION_DENIED`.
11. **Path ID Poisoning / DoW**: Creating `/stays/` with a 500-char ID or invalid characters `../bad` -> `PERMISSION_DENIED`.
12. **Client-Spoofed Timestamp**: Creating `/bookings/bk_x` with `createdAt` set to a forged past timestamp instead of `request.time` -> `PERMISSION_DENIED`.
13. **Orphaned / Unfulfilled Review Injection**: Creating `/reviews/rev_x` referencing a `pending` booking or another user's order -> `PERMISSION_DENIED`.
14. **Partner Commission Tampering**: Non-admin creating or updating `/partnerAccounts/p_x` with `commissionOverridePct` or `status: 'approved'` -> `PERMISSION_DENIED`.
