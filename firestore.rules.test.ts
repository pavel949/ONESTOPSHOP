/**
 * Security Rules Verification Suite Specification ("Dirty Dozen" Matrix)
 * Used to verify Firestore rule invariants against adversarial payloads.
 */
export interface AdversarialPayloadCase {
  id: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  actor: 'anonymous' | 'userA' | 'userB' | 'admin';
  expected: 'PERMISSION_DENIED' | 'ALLOW';
  description: string;
}

export const DIRTY_DOZEN_CASES: AdversarialPayloadCase[] = [
  {
    id: 'DD-01',
    collection: 'users/userA/private/profile',
    operation: 'get',
    actor: 'anonymous',
    expected: 'PERMISSION_DENIED',
    description: 'Blocks unauthenticated read of private profile PII.',
  },
  {
    id: 'DD-02',
    collection: 'users/userA/private/profile',
    operation: 'get',
    actor: 'userB',
    expected: 'PERMISSION_DENIED',
    description: 'Blocks cross-user read of another user PII.',
  },
  {
    id: 'DD-03',
    collection: 'users/userA/private/profile',
    operation: 'update',
    actor: 'userA',
    expected: 'PERMISSION_DENIED',
    description: 'Blocks user from setting currentRole=admin or adding admin to activeRoles.',
  },
  {
    id: 'DD-04',
    collection: 'users/userA/kycDocuments/doc1',
    operation: 'update',
    actor: 'userA',
    expected: 'PERMISSION_DENIED',
    description: 'Blocks user from self-verifying KYC status.',
  },
  {
    id: 'DD-05',
    collection: 'stays/stay_test_1',
    operation: 'create',
    actor: 'userA',
    expected: 'PERMISSION_DENIED',
    description: 'Blocks undeclared shadow keys via strict hasOnly key blueprint.',
  },
  {
    id: 'DD-06',
    collection: 'stays/stay_test_2',
    operation: 'create',
    actor: 'userA',
    expected: 'PERMISSION_DENIED',
    description: 'Blocks non-admin user from publishing directly with approvalStatus=approved.',
  },
  {
    id: 'DD-07',
    collection: 'bookings/bk_orphan',
    operation: 'create',
    actor: 'userA',
    expected: 'PERMISSION_DENIED',
    description: 'Blocks booking creation without an existing parent stay document.',
  },
  {
    id: 'DD-08',
    collection: 'bookings/bk_spoof',
    operation: 'create',
    actor: 'userA',
    expected: 'PERMISSION_DENIED',
    description: 'Blocks creating a booking under another user UID.',
  },
  {
    id: 'DD-09',
    collection: 'invoices/inv_paid',
    operation: 'update',
    actor: 'userA',
    expected: 'PERMISSION_DENIED',
    description: 'Blocks modifying terminal paid invoice status by non-admin.',
  },
  {
    id: 'DD-10',
    collection: 'invoices',
    operation: 'list',
    actor: 'anonymous',
    expected: 'PERMISSION_DENIED',
    description: 'Blocks unauthenticated collection listing of invoices.',
  },
  {
    id: 'DD-11',
    collection: 'stays/invalid..id',
    operation: 'create',
    actor: 'userA',
    expected: 'PERMISSION_DENIED',
    description: 'Blocks malformed or oversized document IDs via isValidId().',
  },
  {
    id: 'DD-12',
    collection: 'bookings/bk_time_spoof',
    operation: 'create',
    actor: 'userA',
    expected: 'PERMISSION_DENIED',
    description: 'Blocks client-forged createdAt timestamps not equal to request.time.',
  },
  {
    id: 'DD-13',
    collection: 'reviews/rev_unverified_1',
    operation: 'create',
    actor: 'userA',
    expected: 'PERMISSION_DENIED',
    description: 'Blocks creating a review without owning an active/completed booking or completed service ticket.',
  },
  {
    id: 'DD-14',
    collection: 'partnerAccounts/partner_x',
    operation: 'create',
    actor: 'userA',
    expected: 'PERMISSION_DENIED',
    description: 'Blocks non-admin from self-approving a partner account or injecting commissionOverridePct.',
  },
];
