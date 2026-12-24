import {quoteOnlyService} from '../src/domain/serviceCheckout';
import {matchesAgreement} from './partnerCommitment';
import {commissionUsd,CENT_PRECISION} from '../src/domain/commissionMoney';
import {enoughFlowerStock,afterFlowerCutoff,flowerStockKey} from './flowerCutoff';
import {rentalSnapshot} from '../src/domain/residenceTerms';
import {touchPattern} from '../src/domain/attribution';
import { isDeliveryPoint } from '../src/domain/deliveryPoint';
import { isDemoDocument } from '../src/data/seedPaths';
import { rentalQuote } from './rentalQuote';
import { FieldValue } from 'firebase-admin/firestore';
import { createHash } from 'node:crypto';
import type { Firestore } from 'firebase-admin/firestore';
import type { DirectInput, DirectOrder } from '../src/domain/direct';
import type { PartnerAccount } from '../src/types';
import { DEFAULT_COMMISSIONS_REGISTRY, resolveCommission } from '../src/utils/platformRegistries';
import { categoryCommissionPct } from '../src/domain/pricing';

const validId = (id: unknown): id is string => typeof id === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(id);

function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw new Error(message);
}

function validRate(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 50;
}

const allowed = new Set(['touch','requestId', 'source', 'listingId', 'quantity', 'date', 'amountUsd', 'notes', 'deliveryAddress', 'deliveryPoint', 'guestsCount', 'unitId', 'durationUnit']);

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
  const rental = ['properties','stays','charters','mobility'].includes(source);
  check(rental ? (body.durationUnit === 'days' || body.durationUnit === 'months') &&
      (body.unitId === undefined || (source === 'properties' && validId(body.unitId))) &&
      (body.guestsCount === undefined || (Number.isSafeInteger(body.guestsCount) && body.guestsCount > 0 && body.guestsCount <= 100))
    : body.durationUnit === undefined && body.unitId === undefined && body.guestsCount === undefined, 'Invalid rental terms');
  check(
    validId(requestId) && validId(listingId) && (rental || source === 'serviceProviders' || source === 'catalogOfferings'),
    'Invalid order reference',
  );
  check(
    Number.isSafeInteger(quantity) &&
      quantity >= 1 &&
      quantity <= (rental ? 180 : 60) &&
      (Number.isSafeInteger(amountUsd) || (source==='properties' && Number.isSafeInteger(Math.round(amountUsd*100)) && Math.round(amountUsd*100)/100===amountUsd)) &&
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
  check(body.deliveryPoint === undefined || isDeliveryPoint(body.deliveryPoint), 'Invalid delivery point');
  check(body.deliveryAddress === undefined || (typeof body.deliveryAddress === 'string' &&
    body.deliveryAddress.length <= 300 && body.deliveryAddress.trim().length >= 3), 'Invalid delivery address');
  const deliveryAddress = body.deliveryAddress?.trim();
  const deliveryPoint = body.deliveryPoint && { lat: body.deliveryPoint.lat, lng: body.deliveryPoint.lng };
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
          existing.durationUnit === body.durationUnit &&
          existing.unitId === body.unitId &&
          existing.guestsCount === body.guestsCount &&
          (existing.originalDate ?? existing.date) === date &&
          (existing.originalAmountUsd ?? existing.amountUsd) === amountUsd &&
          existing.deliveryAddress === deliveryAddress &&
          existing.deliveryPoint?.lat === deliveryPoint?.lat &&
          existing.deliveryPoint?.lng === deliveryPoint?.lng &&
          existing.notes === notes,
        'Order reference already used with different details',
      );
      return { id, duplicate: true };
    }
    const createdAt = new Date().toISOString();
    check(date >= createdAt.slice(0, 10), 'Scheduled date has passed');
    const [item, registry, policy, overridePolicy] = await tx.getAll(
      db.collection(source === 'mobility' ? 'catalogOfferings' : source).doc(listingId),
      db.doc('platformRegistries/commissions'),
      db.collection('paymentPolicies').doc(source),
      db.collection('paymentPolicies').doc(source).collection('items').doc(listingId),
    );
    const listing = item.data();
    const specific = overridePolicy.exists && overridePolicy.get('ownerId') === listing?.ownerId
      ? overridePolicy.get('recipient') : 'inherit';
    const recipient = specific === 'inherit' ? (policy.exists ? policy.get('recipient') : rental ? 'platform' : 'both') : specific;
    check(recipient === 'both' || recipient === 'supplier', 'Platform payment required');
    check(
      listing &&
        (!('id' in listing) || listing.id === listingId) &&
        !isDemoDocument(item.ref.parent.id, listingId) && listing.approvalStatus === 'approved' &&
        listing.managedByInHouseTeam !== true &&
        validId(listing.ownerId) &&
        listing.ownerId !== uid,
      'Service unavailable',
    );
    const flower = source === 'catalogOfferings' ? listing.verticalId === 'flowers'
      : source === 'serviceProviders' && listing.category === 'household' && ['bouquet', 'basket'].includes(listing.offerType);
    if(flower && listing.destinationId){
      const stock=await tx.get(db.collection('slotFlowerStock').doc(flowerStockKey(listing.ownerId,listing.destinationId,source,listingId)));
      check(!afterFlowerCutoff(listing.destinationId,date,stock.get('cutoff')), 'Same-day delivery cutoff passed');
      check(enoughFlowerStock(stock.data(),quantity), 'Insufficient flower stock');
      check(!stock.exists, 'Choose a delivery slot to reserve flower stock');
    }
    check(!flower || deliveryAddress || deliveryPoint, 'Delivery destination required');
    check(!(deliveryPoint || deliveryAddress) || !rental || source === 'mobility' ||
      (source === 'charters' && ['car','yacht'].includes(listing.category)), 'Delivery unavailable for this rental');
    const quote = rental ? await rentalQuote(db,tx,body,uid) : null;
    const {supplierId, title, commission} = quote ? {
      supplierId: quote.supplierId, title: quote.title,
      commission: {ratePct:quote.commissionRatePct, source:quote.commissionSource,
        platformCommissionAmount: commissionUsd(amountUsd,quote.commissionRatePct,CENT_PRECISION)}
    } : await serviceQuote();

    async function serviceQuote() {
      check(!quoteOnlyService(listing!), 'Vehicle rental requires a quote');
      const lock = await tx.get(db.collection('inventoryLocks').doc(listingId + '__' + date));
      check(lock.data()?.supplierBlock !== true, 'Service unavailable on this date');
      const supplierId = listing!.ownerId;
      const title = source === 'serviceProviders' ? listing!.name : listing!.title;
      check(typeof title === 'string' && title.trim() && title.length <= 160, 'Invalid listing title');
      check(
        Number.isFinite(listing!.priceAmount) &&
          listing!.priceAmount > 0 &&
          Math.round(listing!.priceAmount * quantity) === amountUsd,
        'Listing price changed',
      );

      const override = listing!.commissionOverridePct;
      let categoryPct: number | undefined;
      if (source === 'catalogOfferings') {
        check(listing!.managedByInHouseTeam !== true, 'In-house services require platform checkout');
        check(validId(listing!.verticalId), 'Invalid category');
        const vertical = (await tx.get(db.collection('catalogVerticals').doc(listing!.verticalId))).data();
        check(vertical?.isActive === true && vertical.group === 'services', 'Service category unavailable');
        if (listing!.pricingUnit === 'per_person') {
          check(Number.isSafeInteger(listing!.capacity) && quantity <= listing!.capacity, 'Capacity exceeded');
        }
        if (vertical.commissionRate != null) {
          check(
            typeof vertical.commissionRate === 'number' && validRate(vertical.commissionRate * 100),
            'Invalid category fee',
          );
          categoryPct = categoryCommissionPct(vertical.commissionRate);
        }
      }

      let partnerAccount: PartnerAccount | undefined;
      if (listing!.partnerId != null) {
        check(validId(listing!.partnerId), 'Invalid partner');
        const partner = (await tx.get(db.collection('partnerAccounts').doc(listing!.partnerId))).data();
        check(matchesAgreement(listing!,partner,'service_provider'), 'Partner unavailable');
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
        categoryPct,
        partnerAccount,
        commissionsRegistry: {
          ...DEFAULT_COMMISSIONS_REGISTRY,
          verticalDefaults: { ...defaults, local_service: rate },
        },
      });
      return {supplierId, title, commission};
    }
    check(validRate(commission.ratePct) && Number.isSafeInteger(Math.round(commission.platformCommissionAmount*100)),'Invalid commission');
    // Opt in for new requests only. Never shorten existing reservations on configuration changes.
    const minutes = process.env.DIRECT_REQUEST_HOLD_MINUTES?.trim();
    let holdExpiresAt: string | undefined;
    if (quote && minutes) {
      check(/^[1-9]\d{0,4}$/.test(minutes) && Number(minutes) <= 43200, 'Invalid request hold configuration');
      holdExpiresAt = new Date(Date.parse(createdAt) + Number(minutes) * 60000).toISOString();
    }
    const order: DirectOrder = {
      ...(source==='properties'?{rentalTerms:{...rentalSnapshot({rateCard:listing.rateCard,houseRules:listing.houseRules,unitSummaries:listing.unitSummaries??[]},date,body.unitId,quote?.durationDays),...(quote?.quotedThb?{quotedThb:quote.quotedThb}:{})}}:{}),
      ...(holdExpiresAt ? {holdExpiresAt} : {}),
      ...(quote ? {rental:true,
        rentalKind: source === 'charters' && listing.category === 'yacht' ? 'yacht'
          : source === 'mobility' || source === 'charters' ? 'vehicle' : 'home',
        durationUnit:body.durationUnit, endDate:quote.endDate, lockIds:quote.lockIds,
        ...(body.unitId ? {unitId:body.unitId} : {}), ...(body.guestsCount ? {guestsCount:body.guestsCount} : {})} : {}),
      id,
      termDays,
      quantity,
      buyerId: uid,
      supplierId,
      title: title.trim(),
      date,
      notes,
      ...(deliveryPoint ? { deliveryPoint } : {}),
      ...(deliveryAddress ? { deliveryAddress } : {}),
      amountUsd,
      createdAt,
      commissionUsd: commission.platformCommissionAmount,
      collectedUsd: 0,
      status: 'requested',
      payments: [],
    };
    const pricing = {
      ...(validId(listing.destinationId) ? {destinationId: listing.destinationId} : {}),
      source,
      listingId,
      quantity,
      commissionRatePct: commission.ratePct,
      commissionPrecision:CENT_PRECISION,
      commissionSource: commission.source,
    };
    if (quote) {
      check(quote.lockIds.length > 0 && quote.lockIds.length <= 480, 'Invalid inventory interval');
      const now = FieldValue.serverTimestamp();
      if (quote.calendar) tx.update(quote.calendar, { revision: FieldValue.increment(1) });
      tx.create(db.collection('bookings').doc(id), {
        id, userId:uid, stayOwnerId:supplierId, stayId:listingId, stayTitle:title,
        destinationId:listing.destinationId, clientName:'', clientEmail:'',
        checkInDate:date, checkOutDate:quote.endDate, durationUnit:body.durationUnit,
        durationMonths: body.durationUnit === 'months' ? quantity : quote.durationDays,
        ...(body.guestsCount?{guestsCount:body.guestsCount}:{}),
        ...(order.rentalTerms?{rentalTerms:order.rentalTerms}:{}),
        monthlyRate:amountUsd / quantity, totalAmount:amountUsd, currencyCode:'USD',
        ...(body.unitId ? {unitId:body.unitId} : {}),
        status:'pending', paymentMethod:'direct_supplier', directStatus:'requested',
        directOrderId:id, protectionGuaranteeActive:false, createdAt:now, updatedAt:now,
      });
      for (const lockId of quote.lockIds) {
        const split = lockId.lastIndexOf('__');
        tx.create(db.collection('inventoryLocks').doc(lockId), {
          resourceId: lockId.slice(0,split), slot:lockId.slice(split+2), bookingId:id,
          userId:uid, createdAt:now, direct:true,
        });
      }
    }
    tx.create(ref, { ...order, ...pricing, ...(typeof body.touch==="string" && touchPattern.test(body.touch)?{touch:body.touch}:{}) });
    tx.create(db.collection('auditLog').doc('create_' + id), {
      action: 'direct_order_created',
      ...(holdExpiresAt ? {holdExpiresAt} : {}),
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
        titleRu: buyer ? 'Заявка отправлена поставщику' : 'Новая заявка',
        titleEn: buyer ? 'Request sent to supplier' : 'New order request',
      });
    }
    return { id, duplicate: false };
  });
}

// Only for the transaction keyed by (buyer, requestId). An ambiguous commit
// must be checked with the same key. A persistent transport error stays a 503.
export async function retryDirectWrite<T>(write: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await write();
    } catch (error) {
      const {code, message} = (error ?? {}) as {code?: number; message?: string};
      // A write in a transaction the database already closed reports INVALID_ARGUMENT. The client library
      // retries only the "transaction has expired" wording. Any other invalid argument is final.
      const closed = code === 3 && /transaction (is invalid|has expired|is no longer valid)/i.test(message ?? '');
      // gRPC CANCELLED, UNKNOWN, DEADLINE_EXCEEDED, ALREADY_EXISTS,
      // ABORTED, INTERNAL and UNAVAILABLE. Do not retry business rejections.
      if (attempt >= 2 || !code || !(closed || [1, 2, 4, 6, 10, 13, 14].includes(code))) throw error;
      await new Promise(resolve => setTimeout(resolve, 100 * 2 ** attempt + Math.random() * 100));
    }
  }
}
