import { FieldValue } from 'firebase-admin/firestore';
import { createHash } from 'node:crypto';
import type { Firestore } from 'firebase-admin/firestore';
import type { DirectInput, DirectOrder } from '../src/domain/direct';
import type { PartnerAccount } from '../src/types';
import { DEFAULT_COMMISSIONS_REGISTRY, resolveCommission } from '../src/utils/platformRegistries';

const validId = (id: unknown): id is string => typeof id === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(id);

function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw new Error(message);
}

function validRate(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 50;
}

const allowed = new Set(['requestId', 'source', 'listingId', 'quantity', 'date', 'amountUsd', 'notes']);

/** Direct orders record the supplier's obligation only. No invoice or custody of buyer funds. */
export async function createDirectOrder(db: Firestore, uid: string, body: DirectInput, termDays: number) {
  check(
    validId(uid) &&
      body &&
      typeof body === 'object' &&
      !Array.isArray(body) &&
      Object.keys(body).every((key) => allowed.has(key)),
    'Invalid direct order',
  );
  const { requestId, source, listingId, quantity, date, amountUsd } = body;
  check(
    validId(requestId) && validId(listingId) && (source === 'serviceProviders' || source === 'catalogOfferings'),
    'Invalid order reference',
  );
  check(
    Number.isSafeInteger(quantity) &&
      quantity >= 1 &&
      quantity <= 60 &&
      Number.isSafeInteger(amountUsd) &&
      amountUsd > 0,
    'Invalid price or quantity',
  );
  check(
    typeof date === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(date) &&
      Number.isFinite(Date.parse(date)) &&
      new Date(date).toISOString().slice(0, 10) === date,
    'Invalid date',
  );
  check(
    body.notes === undefined || (typeof body.notes === 'string' && body.notes.length <= 1000),
    'Invalid notes',
  );
  const notes = body.notes?.trim() ?? '';
  const id =
    'direct_' +
    createHash('sha256')
      .update(JSON.stringify([uid, requestId]))
      .digest('hex');
  const ref = db.collection('directOrders').doc(id);

  return db.runTransaction(async (tx) => {
    const existing = (await tx.get(ref)).data();
    if (existing) {
      check(
        existing.buyerId === uid &&
          existing.source === source &&
          existing.listingId === listingId &&
          existing.quantity === quantity &&
          existing.date === date &&
          existing.amountUsd === amountUsd &&
          existing.notes === notes,
        'Order reference already used with different details',
      );
      return { id, duplicate: true };
    }
    const createdAt = new Date().toISOString();
    check(date >= createdAt.slice(0, 10), 'Scheduled date has passed');
    const [item, registry, policy, overridePolicy] = await tx.getAll(
      db.collection(source).doc(listingId),
      db.doc('platformRegistries/commissions'),
      db.collection('paymentPolicies').doc(source),
      db.collection('paymentPolicies').doc(source).collection('items').doc(listingId),
    );
    const listing = item.data();
    const specific = overridePolicy.exists && overridePolicy.get('ownerId') === listing?.ownerId
      ? overridePolicy.get('recipient') : 'inherit';
    const recipient = specific === 'inherit' ? (policy.exists ? policy.get('recipient') : 'both') : specific;
    check(recipient === 'both' || recipient === 'supplier', 'Platform payment required');
    check(
      listing &&
        (!('id' in listing) || listing.id === listingId) &&
        listing.approvalStatus === 'approved' &&
        listing.managedByInHouseTeam !== true &&
        validId(listing.ownerId) &&
        listing.ownerId !== uid,
      'Service unavailable',
    );
    const supplierId = listing.ownerId;
    const title = source === 'serviceProviders' ? listing.name : listing.title;
    check(typeof title === 'string' && title.trim() && title.length <= 160, 'Invalid listing title');
    check(
      Number.isFinite(listing.priceAmount) &&
        listing.priceAmount > 0 &&
        Math.round(listing.priceAmount * quantity) === amountUsd,
      'Listing price changed',
    );

    let override = listing.commissionOverridePct;
    if (source === 'catalogOfferings') {
      check(listing.managedByInHouseTeam !== true, 'In-house services require platform checkout');
      check(validId(listing.verticalId), 'Invalid category');
      const vertical = (await tx.get(db.collection('catalogVerticals').doc(listing.verticalId))).data();
      check(vertical?.isActive === true && vertical.group === 'services', 'Service category unavailable');
      if (listing.pricingUnit === 'per_person') {
        check(Number.isSafeInteger(listing.capacity) && quantity <= listing.capacity, 'Capacity exceeded');
      }
      if (vertical.commissionRate != null && override == null) {
        check(
          typeof vertical.commissionRate === 'number' && validRate(vertical.commissionRate * 100),
          'Invalid category fee',
        );
        override = Math.round(vertical.commissionRate * 1000) / 10;
      }
    }

    let partnerAccount: PartnerAccount | undefined;
    if (listing.partnerId != null) {
      check(validId(listing.partnerId), 'Invalid partner');
      const partner = (await tx.get(db.collection('partnerAccounts').doc(listing.partnerId))).data();
      check(partner?.status === 'approved' && partner.userId === supplierId, 'Partner unavailable');
      partnerAccount = partner as PartnerAccount;
    }
    const defaults = DEFAULT_COMMISSIONS_REGISTRY.verticalDefaults;
    const rate = registry.data()?.verticalDefaults?.local_service ?? defaults.local_service;
    check(
      validRate(rate) &&
        (override == null || validRate(override)) &&
        (partnerAccount?.commissionOverridePct == null || validRate(partnerAccount.commissionOverridePct)),
      'Invalid commission',
    );
    const commission = resolveCommission({
      grossAmount: amountUsd,
      verticalKey: 'local_service',
      listingOverridePct: override,
      partnerAccount,
      commissionsRegistry: {
        ...DEFAULT_COMMISSIONS_REGISTRY,
        verticalDefaults: { ...defaults, local_service: rate },
      },
    });
    const order: DirectOrder = {
      id,
      termDays,
      quantity,
      buyerId: uid,
      supplierId,
      title: title.trim(),
      date,
      notes,
      amountUsd,
      createdAt,
      commissionUsd: commission.platformCommissionAmount,
      collectedUsd: 0,
      status: 'requested',
      payments: [],
    };
    const pricing = {
      source,
      listingId,
      quantity,
      commissionRatePct: commission.ratePct,
      commissionSource: commission.source,
    };
    tx.create(ref, { ...order, ...pricing });
    tx.create(db.collection('auditLog').doc('create_' + id), {
      action: 'direct_order_created',
      orderId: id,
      by: uid,
      at: createdAt,
      supplierId,
      termDays,
      amountUsd,
      commissionUsd: order.commissionUsd,
      ...pricing,
    });
    for (const userId of [uid, supplierId]) {
      const buyer = userId === uid;
      tx.create(db.collection('users').doc(userId).collection('notifications').doc(id), {
        id,
        kind: 'direct_order_requested',
        referenceId: id,
        read: false,
        createdAt: FieldValue.serverTimestamp(),
        titleRu: buyer ? 'Заявка отправлена поставщику' : 'Новая заявка на услугу',
        titleEn: buyer ? 'Request sent to supplier' : 'New service request',
      });
    }
    return { id, duplicate: false };
  });
}
