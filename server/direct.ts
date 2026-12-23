import {commissionUsd} from '../src/domain/commissionMoney';
import { rentalQuote } from './rentalQuote';
import { canCommitPartner } from './partnerCommitment';
import { charterTrack } from '../src/domain/partnerScope';
import { incidentKinds } from '../src/domain/direct';
import { linkCalendar, calendarMembers } from './physicalCalendar';
import { paymentReference } from '../src/domain/paymentReference';
import { createHash } from 'node:crypto';
import type { Express, Request, Response } from 'express';
import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import type { DirectAction, DirectCommand, DirectOrder } from '../src/domain/direct';
import { ledgerDb, requireUser, isLedgerAdmin, settlementReady } from './ledger';
import { setSupplierAvailability } from './supplierAvailability';
import { createDirectOrder, retryDirectWrite } from './directOrder';
import { clientIp, createRateLimiter } from './security';

const day = 86400000;
export function commissionDays() {
  const days = Number(process.env.DIRECT_COMMISSION_DAYS ?? 7);
  return Number.isInteger(days) && days > 0 && days <= 365 ? days : 0;
}
const messages: Record<DirectAction, [string, string]> = {
  proposeDeduction: ['Проверьте предложение об удержании из залога','Review a proposed deposit deduction'],
  acceptDeduction: ['Клиент согласовал удержание','Customer agreed to the deduction'],
  declineDeduction: ['Клиент отклонил удержание','Customer declined the deduction'],
  crew: ['Экипаж обновлён', 'Crew updated'],
  inspect: ['Проверьте акт осмотра транспорта', 'Review the vehicle inspection'],
  signInspection: ['Клиент подтвердил акт осмотра', 'Inspection acknowledged'],
  message: ['Новое сообщение по заказу', 'New order message'],
  agreeDeposit: ['Клиент согласовал залог', 'Customer agreed to the deposit'],
  returnDeposit: ['Поставщик зарегистрировал возврат залога', 'Supplier recorded deposit return'],
  accept: ['Поставщик принял заказ', 'Supplier accepted your order'],
  cancel: ['Заказ отменён', 'Order cancelled'],
  receive: ['Поставщик подтвердил получение денег', 'Supplier recorded payment'],
  complete: ['Подтвердите исполнение или откройте спор', 'Review the delivered service'],
  approve: ['Услуга принята, комиссия начислена', 'Service accepted and fee accrued'],
  reschedule: ['Дата выхода в море изменена', 'Sailing date changed'],
  incident: ['Проблема с арендой. Нужна проверка', 'Rental incident requires review'],
  dispute: ['Открыт спор', 'Dispute opened'],
  resolve: ['Решение по спору зарегистрировано', 'Dispute resolved'],
  refund: ['Зарегистрирован возврат от поставщика', 'Supplier refund recorded'],
  claim: ['Перевод комиссии ожидает сверки', 'Commission pending reconciliation'],
  collect: ['Поступление комиссии подтверждено', 'Commission receipt confirmed'],
  reject: ['Проверьте данные перевода комиссии', 'Check commission transfer details'],
  remind: ['Просрочена оплата комиссии', 'Commission overdue'],
};
class Failure extends Error {
  constructor(public status = 409) {
    super();
  }
}
function check(value: unknown, status = 409): asserts value {
  if (!value) throw new Failure(status);
}
const cents = (v: number) => Math.round(v * 100);
const digest = (s: string) => createHash('sha256').update(s.toUpperCase().replace(/ /g, '')).digest('hex');
const monetary = ['returnDeposit', 'receive', 'refund', 'claim', 'collect'];
async function apply(db: Firestore, uid: string, admin: boolean, cmd: DirectCommand, expiry = false) {
  const { id, action, amountUsd } = cmd ?? {};
  check(typeof id === 'string' && /^direct_[a-f0-9]{64}$/.test(id) && typeof action === 'string' && Object.hasOwn(messages, action), 400);
  const reference = paymentReference(cmd.reference);
  const reason = typeof cmd.reason === 'string' ? cmd.reason.trim() : '';
  const money = monetary.includes(action);
  const explain = ['proposeDeduction','incident', 'dispute', 'resolve', 'reject', 'cancel'].includes(action);
  if (money)
    check(
      reference &&
        typeof amountUsd === 'number' &&
        amountUsd > 0 &&
        Number.isSafeInteger(cents(amountUsd)) &&
        cents(amountUsd) / 100 === amountUsd,
      400,
    );
  if (explain) check(reason.length >= 5 && reason.length <= 500, 400);
  const ref = db.doc('directOrders/' + id);
  return db.runTransaction(async (tx) => {
    const r = (await tx.get(ref)).data() as DirectOrder & { listingId: string; source: string; originalDate?: string; commissionRatePct: number; destinationId: string };
    check(r && r.id === id, 404);
    const buyer = uid === r.buyerId,
      supplier = uid === r.supplierId,
      operator = admin && !buyer && !supplier;
    const supplierAction = ['proposeDeduction','inspect', 'crew', 'returnDeposit', 'accept', 'receive', 'complete', 'claim'].includes(action);
    check(
      action === 'incident' ? buyer || supplier : action === 'cancel' || action === 'message'
        ? buyer || supplier || operator
        : supplierAction
          ? supplier
          : ['acceptDeduction','declineDeduction','signInspection', 'agreeDeposit', 'approve', 'dispute', 'reschedule'].includes(action)
            ? buyer
            : operator,
      403,
    );
    const rental = r.rental === true;
    const deposit = r.depositUsd ?? 0;
    check(Number.isSafeInteger(deposit) && deposit >= 0 && deposit <= 1_000_000 && (rental || !deposit));
    if (cmd.depositUsd !== undefined) {
      check(rental && (action === 'accept' || action === 'agreeDeposit') &&
        Number.isSafeInteger(cmd.depositUsd) && cmd.depositUsd >= 0 && cmd.depositUsd <= 1_000_000);
    }
    const outstanding = r.depositReturnedAt ? 0 : deposit;
    const now = new Date().toISOString();
    if (expiry) {
      check(action === 'cancel' && rental && r.status === 'requested' && !r.receivedAt &&
        !r.depositReceivedAt && !r.collectedUsd && !r.dispute && r.holdExpiresAt &&
        Date.parse(r.holdExpiresAt) <= Date.parse(now));
    }
    const receipt =
      action === 'collect'
        ? db.doc('auditLog/offline_' + digest(reference))
        : db.doc('directReferences/' + digest(r.supplierId + ':' + reference));
    if (money && action !== 'claim') {
      const used = await tx.get(receipt);
      if (used.exists) {
        check(used.get('orderId') === id && used.get('action') === action && used.get('amountUsd') === amountUsd);
        return { ok: true, duplicate: true };
      }
    }
    const duplicate = { ok: true, duplicate: true };
    const paidBefore = r.payments.reduce((sum, p) => sum + cents(p.amountUsd), 0);
    const due = cents(r.commissionUsd) - paidBefore;
    check(due >= 0 && paidBefore === cents(r.collectedUsd));
    const patch: Record<string, unknown> = { updatedAt: now };
    let replacement: Awaited<ReturnType<typeof rentalQuote>> | undefined;
    if (action === 'reschedule') {
      check(typeof cmd.incidentId === 'string' && /^[a-f0-9-]{36}$/.test(cmd.incidentId));
      const previous = await tx.get(ref.collection('incidents').doc(cmd.incidentId));
      check(previous.get('proposedUsd') === cmd.proposedUsd);
      if (previous.get('outcome') === action && previous.get('proposedDate') === cmd.proposedDate) return duplicate;
    }
    if (action !== 'incident' && cmd.incidentId !== undefined) check(cmd.incidentId === r.incident?.id);
    if (r.dispute && action !== 'message' && action !== 'incident') {
      if (r.incident) {
        check(cmd.incidentId === r.incident.id && (action === 'reschedule' ||
          (operator && (action === 'resolve' || action === 'refund' || action === 'cancel'))));
        patch.incident = FieldValue.delete();
        patch.dispute = FieldValue.delete();
      } else check(action === 'resolve' || action === 'refund' || action === 'dispute');
    }
    let snapshot: Buffer | undefined;
    switch (action) {
      case 'proposeDeduction':
      case 'acceptDeduction':
      case 'declineDeduction': {
        check(rental && r.rentalKind === 'vehicle' && r.dropoff?.signedAt && r.pickup?.signedAt &&
          outstanding > 0 && r.depositReceivedAt && ['received','completed'].includes(r.status));
        const n = cmd.deductionCents;
        check(typeof n === 'number' && Number.isSafeInteger(n) && n > 0 && n < cents(deposit),400);
        if(action === 'proposeDeduction'){
          if(r.deduction){
            check(r.deduction.cents === n && r.deduction.reason === reason);
            return duplicate;
          }
          patch.deduction = { cents:n, reason, proposedAt:now };
        }else{
          check(r.deduction?.cents === n);
          const field = action === 'acceptDeduction' ? 'acceptedAt' : 'declinedAt';
          if(r.deduction[field]) return duplicate;
          check(!r.deduction.acceptedAt && !r.deduction.declinedAt);
          patch.deduction = {...r.deduction,[field]:now};
        }
        break;
      }
      case 'inspect':
      case 'signInspection': {
        const key = cmd.stage;
        check(key === 'pickup' || key === 'dropoff', 400);
        check(rental && r.rentalKind === 'vehicle' && r.status === 'received' && !r.depositReturnedAt);
        const existing = r[key];
        if (action === 'signInspection') {
          check(existing && existing.photoHash === cmd.photoHash);
          if (existing.signedAt) return duplicate;
          patch[key] = { ...existing, signedAt: now };
          break;
        }
        const input = cmd.inspection;
        check(input && typeof input.condition === 'string' && input.condition.trim().length >= 3 &&
          input.condition.length <= 400 && Number.isInteger(input.km) && input.km >= 0 && input.km <= 9999999 &&
          Number.isInteger(input.fuel) && input.fuel >= 0 && input.fuel <= 100 &&
          typeof input.pixels === 'string' && input.pixels.length === 307200, 400);
        snapshot = Buffer.from(input.pixels, 'base64');
        // Raw RGB, fixed size, no encoded files, EXIF or location metadata.
        check(snapshot.length === 320 * 240 * 3 && snapshot.toString('base64') === input.pixels, 400);
        const photoHash = createHash('sha256').update(snapshot).digest('hex');
        const condition = input.condition.trim();
        if (existing) {
          check(existing.km === input.km && existing.fuel === input.fuel &&
            existing.condition === condition && existing.photoHash === photoHash);
          return duplicate;
        }
        if (key === 'dropoff') check(r.pickup?.signedAt && input.km >= r.pickup.km && photoHash !== r.pickup.photoHash);
        patch[key] = {km:input.km, fuel:input.fuel, condition, photoHash, at:now};
        break;
      }
      case 'crew': {
        const c = cmd.crew;
        check(rental && r.rentalKind === 'yacht' && ['accepted','received'].includes(r.status));
        check(c && c.date === r.date && c.version === (r.crew?.version ?? 0));
        check(Array.isArray(c.codes) && c.codes.length <= 10 &&
          c.codes.every(code => typeof code === 'string' && /^[A-Z0-9_-]{2,24}$/.test(code)) &&
          new Set(c.codes).size === c.codes.length, 400);
        if (JSON.stringify(c.codes) === JSON.stringify(r.crew?.codes ?? [])) return duplicate;
        patch.crew = {codes:c.codes, date:r.date, version:c.version+1};
        break;
      }
      case 'message': {
        const sender = buyer ? 'buyer' : supplier ? 'supplier' : 'admin';
        check(
          typeof cmd.messageId === 'string' &&
            /^[a-f0-9-]{36}$/i.test(cmd.messageId) &&
            reason.length > 0 &&
            reason.length <= 500,
          400,
        );
        const messages = r.messages ?? [];
        const prior = messages.find((m) => m.id === cmd.messageId);
        if (prior) {
          check(prior.sender === sender && prior.text === reason);
          return duplicate;
        }
        check(messages.length < 100 && !['cancelled', 'refunded', 'approved'].includes(r.status));
        patch.messages = [...messages, { id: cmd.messageId, sender, text: reason, at: now }];
        break;
      }
      case 'accept': {
        if (r.status === 'accepted') {
          check((cmd.depositUsd ?? 0) === deposit);
          return duplicate;
        }
        check(r.status === 'requested');
        // An agreement can be paused while a direct request awaits acceptance.
        // Recheck inside the transaction without repricing the original order.
        const source = r.source === 'mobility' ? 'catalogOfferings' : r.source;
        check(['properties', 'stays', 'charters', 'serviceProviders', 'catalogOfferings'].includes(source));
        const listing = (await tx.get(db.collection(source).doc(r.listingId))).data();
        check(listing && listing.ownerId === r.supplierId);
        const track = source === 'properties' || source === 'stays' ? 'property_owner'
          : source === 'charters' ? charterTrack(listing.category) : 'service_provider';
        check(await canCommitPartner(db, listing, tx, r.status, track));
        if (r.holdExpiresAt) {
          check(Date.parse(r.holdExpiresAt) > Date.parse(now));
          patch.holdExpiresAt = FieldValue.delete();
        }
        patch.status = 'accepted';
        if (rental) patch.depositUsd = cmd.depositUsd ?? 0;
        break;
      }
      case 'agreeDeposit':
        check(rental && deposit > 0 && cmd.depositUsd === deposit);
        if (r.depositAgreedAt) return duplicate;
        check(r.status === 'accepted');
        patch.depositAgreedAt = now;
        break;
      case 'cancel':
        if (r.status === 'cancelled') return duplicate;
        check(r.status === 'requested' || ((!buyer || rental) && r.status === 'accepted'));
        patch.status = 'cancelled';
        patch.cancelReason = reason;
        if (r.holdExpiresAt) patch.holdExpiresAt = FieldValue.delete();
        if (expiry) patch.expiredAt = now;
        break;
      case 'receive':
        check(r.status === 'accepted' && (!deposit || r.depositAgreedAt) && amountUsd === r.amountUsd + deposit);
        patch.status = 'received';
        patch.receivedAt = now;
        if (rental) patch.receivedTotalUsd = amountUsd;
        if (deposit) patch.depositReceivedAt = now;
        break;
      case 'returnDeposit': {
        const retained = r.deduction?.acceptedAt ? r.deduction.cents : 0;
        check(!r.deduction || r.deduction.acceptedAt || r.deduction.declinedAt);
        check(!r.pickup || r.dropoff?.signedAt);
        check(rental && outstanding > 0 && r.depositReceivedAt && cents(amountUsd!) === cents(outstanding)-retained &&
          ['received', 'completed'].includes(r.status));
        patch.depositReturnedAt = now;
        patch.depositReturnReference = reference;
        if(retained) patch.retainedCents = retained;
        break;
      }
      case 'complete':
        check(!r.pickup || r.dropoff?.signedAt);
        if (r.status === 'completed') return duplicate;
        check(r.status === 'received');
        patch.status = 'completed';
        patch.completedAt = now;
        break;
      case 'approve':
        if (r.status === 'approved') return duplicate;
        check(!outstanding && r.status === 'completed' && r.receivedAt && (r.termDays ?? commissionDays()));
        patch.status = 'approved';
        patch.approvedAt = now;
        patch.dueAt = new Date(Date.parse(now) + (r.termDays ?? commissionDays()) * day).toISOString();
        break;
      case 'reschedule': {
        const date = r.incident?.proposedDate;
        check(date && date === cmd.proposedDate && r.dispute && r.incident?.kind === 'weather' &&
          r.incident.reporter === 'supplier' && r.source === 'charters' && r.rentalKind === 'yacht' &&
          (r.status === 'accepted' || r.status === 'received'));
        const newPrice = r.incident.proposedUsd ?? r.amountUsd;
        check(r.incident.proposedUsd === cmd.proposedUsd && (r.status === 'accepted' || newPrice === r.amountUsd));
        replacement = await rentalQuote(db, tx, {
          source: 'charters', listingId: r.listingId, requestId: id, durationUnit: 'days',
          date, quantity: r.quantity, guestsCount: r.guestsCount, amountUsd: newPrice,
        }, r.buyerId);
        check(replacement.listing.category === 'yacht' && replacement.supplierId === r.supplierId &&
          replacement.listing.destinationId === r.destinationId && replacement.commissionRatePct === r.commissionRatePct);
        if (newPrice !== r.amountUsd) {
          patch.amountUsd = newPrice;
          patch.commissionUsd = commissionUsd(newPrice,r.commissionRatePct,r.commissionPrecision);
          patch.originalAmountUsd = r.originalAmountUsd ?? r.amountUsd;
          patch.priceAmendment = cmd.incidentId;
        }
        patch.date = date;
        patch.originalDate = r.originalDate ?? r.date;
        patch.endDate = replacement.endDate;
        patch.lockIds = replacement.lockIds;
        break;
      }
      case 'incident': {
        const kind = cmd.incidentKind;
        check(rental && r.rentalKind && kind && incidentKinds[r.rentalKind]?.some(k => k === kind), 400);
        check(typeof cmd.incidentId === 'string' && /^[a-f0-9-]{36}$/.test(cmd.incidentId), 400);
        const date = cmd.proposedDate;
        if(cmd.proposedUsd !== undefined) check(date && Number.isSafeInteger(cmd.proposedUsd) && cmd.proposedUsd > 0 && Number.isSafeInteger(cents(cmd.proposedUsd)),400);
        if (date !== undefined) {
          check(supplier && kind === 'weather' && typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) &&
            Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0,10) === date, 400);
        }
        const history = ref.collection('incidents').doc(cmd.incidentId);
        const previous = await tx.get(history);
        if (previous.exists) {
          check(previous.get('uid') === uid && previous.get('reason') === reason && previous.get('kind') === kind && previous.get('proposedDate') === date && previous.get('proposedUsd') === cmd.proposedUsd);
          return duplicate;
        }
        check(!r.dispute && ['accepted', 'received', 'completed'].includes(r.status));
        if (date) check(r.status !== 'completed' && r.endDate && date >= r.endDate && date >= now.slice(0,10));
        if(cmd.proposedUsd !== undefined){
          check(r.status==='accepted' && r.rentalKind==='yacht' && r.source==='charters' && date);
          const quote=await rentalQuote(db,tx,{source:'charters',listingId:r.listingId,requestId:id,durationUnit:'days',date,quantity:r.quantity,guestsCount:r.guestsCount,amountUsd:cmd.proposedUsd},r.buyerId);
          check(quote.supplierId===r.supplierId && quote.listing.category==='yacht' &&
            quote.listing.destinationId===r.destinationId && quote.commissionRatePct===r.commissionRatePct);
        }
        patch.incident = { ...(cmd.proposedUsd ? {proposedUsd:cmd.proposedUsd}:{}), id: cmd.incidentId, kind, ...(date ? {proposedDate: date} : {}), reporter: buyer ? 'buyer' : 'supplier', openedAt: now };
        patch.dispute = reason;
        patch.resolution = FieldValue.delete();
        break;
      }
      case 'dispute':
        if (r.dispute === reason) return duplicate;
        check(!r.dispute && ['received', 'completed'].includes(r.status));
        patch.dispute = reason;
        break;
      case 'resolve':
        check(r.dispute);
        patch.dispute = FieldValue.delete();
        patch.resolution = reason;
        break;
      case 'refund':
        check(['received', 'completed'].includes(r.status) && cents(amountUsd!) === cents(r.amountUsd + outstanding) + (r.retainedCents ?? 0));
        if(r.retainedCents) patch.retainedRefundReference = reference;
        else if(r.deduction) patch.deduction = FieldValue.delete();
        if (rental) patch.refundedTotalUsd = amountUsd;
        if (outstanding) {
          check(r.depositReceivedAt);
          patch.depositReturnedAt = now;
          patch.depositReturnReference = reference;
        }
        patch.status = 'refunded';
        patch.refundedAt = now;
        patch.dispute = FieldValue.delete();
        break;
      case 'claim':
      case 'collect': {
        check(r.status === 'approved' && cents(amountUsd) <= due);
        if (r.claim) {
          check(r.claim.reference === reference && r.claim.amountUsd === amountUsd);
          if (action === 'claim') return duplicate;
        }
        if (action === 'claim') {
          check(!(await tx.get(db.doc('auditLog/offline_' + digest(reference)))).exists);
          patch.claim = { amountUsd, reference };
          patch.rejection = FieldValue.delete();
        } else {
          patch.claim = FieldValue.delete();
          patch.payments = [...r.payments, { amountUsd, reference, at: now }];
          patch.collectedUsd = (paidBefore + cents(amountUsd)) / 100;
        }
        break;
      }
      case 'reject':
        check(r.claim);
        patch.claim = FieldValue.delete();
        patch.rejection = reason;
        break;
      case 'remind':
        check(
          r.status === 'approved' &&
            due > 0 &&
            !r.claim &&
            r.dueAt &&
            now >= r.dueAt &&
            (!r.lastReminderAt || Date.parse(now) - Date.parse(r.lastReminderAt) >= day),
        );
        patch.lastReminderAt = now;
        break;
    }
    // A crew code is unique within the supplier. The first code is the skipper.
    // All reads precede the booking writes. A conflict rolls back the whole assignment.
    const shifts = new Map<string, {id:string;start:string;end:string}[]>();
    if (action === 'crew' || (r.crew?.codes.length && (replacement || action === 'cancel' || action === 'refund'))) {
      const planned = action === 'crew' ? cmd.crew!.codes : [];
      if (action !== 'crew') patch.crew = {codes:[], date:patch.date ?? r.date, version:r.crew!.version+1};
      check(r.endDate && r.endDate > r.date);
      for (const code of [...new Set([...(r.crew?.codes ?? []), ...planned])].sort()) {
        const path = 'directCrew/' + createHash('sha256').update(JSON.stringify([r.supplierId,code])).digest('hex');
        const schedule = await tx.get(db.doc(path));
        const entries: {id:string;start:string;end:string}[] = schedule.get('shifts') ?? [];
        const retained = entries.filter(x=>x.id!==id && x.end>=now.slice(0,10));
        if (planned.includes(code)) {
          check(retained.length<500 && retained.every(x=>x.end <= r.date || x.start >= r.endDate!));
          retained.push({id,start:r.date,end:r.endDate});
        }
        shifts.set(path,retained);
      }
    }
    if (rental && (replacement || patch.deduction || patch.status || ['inspect','signInspection','crew','agreeDeposit', 'returnDeposit', 'incident', 'dispute', 'resolve'].includes(action))) {
      const booking = await tx.get(db.collection('bookings').doc(id));
      const bookingState = (status: string) => {
        if (status === 'cancelled' || status === 'refunded') return 'cancelled';
        if (status === 'approved' || status === 'completed') return 'completed';
        return status === 'received' ? 'active' : 'pending';
      };
      check(booking.exists && booking.get('id') === id && booking.get('userId') === r.buyerId &&
        booking.get('directOrderId') === id && booking.get('paymentMethod') === 'direct_supplier' &&
        booking.get('stayOwnerId') === r.supplierId && booking.get('directStatus') === r.status &&
        booking.get('status') === bookingState(r.status));
      const next = String(patch.status ?? r.status);
      if (replacement || action === 'cancel' || action === 'refund') {
        const locks = r.lockIds;
        check(Array.isArray(locks) && locks.length > 0 && locks.length <= 480 && new Set(locks).size === locks.length &&
          locks.every(lock => typeof lock === 'string' && /^[a-zA-Z0-9_-]{1,256}$/.test(lock)));
        if (locks.length) {
          const reserved = await tx.getAll(...locks.map(lock => db.collection('inventoryLocks').doc(lock)));
          check(reserved.every(lock => lock.exists && lock.get('direct') === true &&
            lock.get('bookingId') === id && lock.get('userId') === r.buyerId));
          for (const lock of reserved) tx.delete(lock.ref);
        }
      }
      if (replacement) {
        check(booking.get('checkInDate') === r.date && booking.get('checkOutDate') === r.endDate &&
          booking.get('stayId') === r.listingId && booking.get('totalAmount') === r.amountUsd);
        if (replacement.calendar) tx.update(replacement.calendar, {revision: FieldValue.increment(1)});
        for (const lockId of replacement.lockIds) {
          const split = lockId.lastIndexOf('__');
          tx.create(db.collection('inventoryLocks').doc(lockId), {
            resourceId: lockId.slice(0,split), slot: lockId.slice(split+2), bookingId:id,
            userId:r.buyerId, createdAt:FieldValue.serverTimestamp(), direct:true,
          });
        }
      }
      tx.update(booking.ref, {
        ...(patch.amountUsd ? {totalAmount:patch.amountUsd,monthlyRate:Number(patch.amountUsd)/r.quantity}:{}),
        ...(patch.retainedCents ? {retainedCents:patch.retainedCents}:{}),
        ...(patch.retainedRefundReference ? {retainedCents:0}:{}),
        ...(replacement ? {checkInDate: patch.date, checkOutDate: patch.endDate} : {}),
        ...(patch.crew ? {crewCount: (patch.crew as NonNullable<DirectOrder['crew']>).codes.length} : {}),
        ...(cmd.stage && patch[cmd.stage] && ['inspect','signInspection'].includes(action)
          ? {inspectionStage: cmd.stage, inspectionSigned: action === 'signInspection'} : {}),
        directStatus: next, status: bookingState(next), directDispute: action === 'dispute' || action === 'incident',
        updatedAt: FieldValue.serverTimestamp(),
      });
    }
    for (const [path,entries] of shifts) tx.set(db.doc(path),{shifts:entries});
    if (snapshot) tx.create(ref.collection('inspections').doc(cmd.stage!), {pixels:snapshot, at:now, by:uid});
    if (action === 'incident') {
      tx.create(ref.collection('incidents').doc(cmd.incidentId!), {
        ...(cmd.proposedUsd ? {proposedUsd:cmd.proposedUsd}:{}),
        uid, reason, kind: cmd.incidentKind, openedAt: now, originalDate: r.date,
        ...(cmd.proposedDate ? {proposedDate: cmd.proposedDate} : {}),
      });
    } else if (r.incident && patch.incident) {
      tx.update(ref.collection('incidents').doc(r.incident.id), {
        closedBy: uid, closedAt: now, outcome: action, resolution: replacement ? patch.date : reason || reference,
      });
    }
    const audit = patch.priceAmendment ? db.doc('auditLog/amend_' + id + '_' + cmd.incidentId) : db.collection('auditLog').doc();
    const event = {
      orderId: id,
      action,
      by: uid,
      at: now,
      ...(money ? { amountUsd, reference, currency: 'USD' } : {}),
      ...(rental && ['accept', 'agreeDeposit', 'receive', 'returnDeposit', 'refund'].includes(action)
        ? { depositUsd: action === 'accept' ? (cmd.depositUsd ?? 0) : action === 'refund' ? outstanding : deposit }
        : {}),
      ...(action === 'incident' ? { incident: patch.incident } : r.incident ? { incident: r.incident } : {}),
      ...(patch.priceAmendment ? {originalAmountUsd:patch.originalAmountUsd, previousAmountUsd:r.amountUsd, amountUsd:patch.amountUsd, commissionUsd:patch.commissionUsd, supplierId:r.supplierId} : {}),
      ...(patch.deduction && action!=='refund' ? {deduction:patch.deduction} : {}),
      ...(patch.retainedCents ? {retainedCents:patch.retainedCents} : {}),
      ...(patch.retainedRefundReference ? {reversedRetentionCents:r.retainedCents} : {}),
      ...(patch.crew ? {crew:patch.crew} : {}),
      ...(action === 'inspect' || action === 'signInspection' ? {stage:cmd.stage, inspection:patch[cmd.stage!]} : {}),
      ...(explain ? { reason } : {}),
    };
    if (money && action !== 'claim') tx.create(receipt, event);
    tx.create(audit, { ...event, action: 'direct_' + action });
    tx.update(ref, patch);
    const targets = ['remind', 'collect', 'claim', 'reject'].includes(action)
      ? [r.supplierId]
      : [r.buyerId, r.supplierId];
    for (const user of targets) {
      if (action === 'message' && user === uid) continue;
      tx.create(db.doc('users/' + user + '/notifications/' + audit.id), {
        id: audit.id,
        kind: 'direct_' + action,
        referenceId: id,
        read: false,
        createdAt: FieldValue.serverTimestamp(),
        titleRu: messages[action][0],
        titleEn: messages[action][1],
      });
    }
    return { ok: true, duplicate: false };
  });
}

// The transaction rechecks status, identity and every lock after acquiring the worklist.
export async function expireDirectRequests(db: Firestore) {
  const cutoff = new Date().toISOString();
  let query = db.collection('directOrders').where('holdExpiresAt','<=',cutoff).orderBy('holdExpiresAt').limit(30);
  let released = 0, failed = 0;
  for (;;) {
    const page = await query.get();
    for (const row of page.docs) {
      try {
        await apply(db,'system:request-expiry',true,{
          id:row.id, action:'cancel', reason:'Supplier acceptance deadline expired'
        },true);
        released++;
      } catch {
        // Another worker may already have cancelled it. Never release individual locks on failure.
        if ((await row.ref.get()).get('holdExpiresAt')) failed++;
      }
    }
    if (page.size < 30) break;
    query = query.startAfter(page.docs[page.size - 1]);
  }
  if (failed) console.warn('[ledger] direct holds requiring review:',failed);
  return {released,failed};
}

export function startDirectExpiry() {
  let running=false;
  const sweep=async()=>{
    const db=ledgerDb();
    if (!db || !settlementReady() || running) return;
    running=true;
    try { await expireDirectRequests(db); }
    catch { console.warn('[ledger] direct expiry unavailable'); }
    finally { running=false; }
  };
  void sweep();
  setInterval(sweep,60000).unref();
}

export function registerDirect(app: Express) {
  const base = '/api/ledger/direct';
  app.use(base, createRateLimiter({ windowMs: 60000, max: () => 180, key: clientIp }));
  async function handle(req: Request, res: Response, op: 'photo' | 'list' | 'action' | 'create' | 'availability' | 'calendar') {
    res.set('Cache-Control', 'private, no-store');
    try {
      const db = ledgerDb();
      check(db && (op === 'availability' || op === 'calendar' || settlementReady()), 503);
      const user = await requireUser(req);
      check(user, 401);
      if (op === 'photo') {
        const {id,stage} = req.body ?? {};
        check(typeof id === 'string' && /^direct_[a-f0-9]{64}$/.test(id) && (stage === 'pickup' || stage === 'dropoff'),400);
        const order = await db.doc('directOrders/'+id).get();
        check(order.exists && (order.get('buyerId')===user.uid || order.get('supplierId')===user.uid || await isLedgerAdmin(user)),403);
        const image = await order.ref.collection('inspections').doc(stage).get();
        const pixels = image.get('pixels');
        check(Buffer.isBuffer(pixels) && pixels.length===230400 && createHash('sha256').update(pixels).digest('hex') === order.get(stage+'.photoHash'),404);
        return res.json({pixels:pixels.toString('base64')});
      }
      if (op === 'calendar') {
        check(await isLedgerAdmin(user), 403);
        if (req.body?.action==='lookup') return res.json(await calendarMembers(db,req.body));
        return res.json(await linkCalendar(db,user.uid,req.body));
      }
      if (op === 'availability') {
        const status = await setSupplierAvailability(db, user.uid, req.body);
        return res.status(status).json({ updated: status === 200 });
      }
      if (op === 'create') {
        check(commissionDays(), 503);
        // Firestore may report contention at commit, after the availability read.
        // Re-read under the same idempotency key before reporting a conflict.
        const days=commissionDays();
        const input = req.body;
        return res.json(await retryDirectWrite(() => createDirectOrder(db,user.uid,input,days)));
      }
      if (op === 'action') {
        // Two clicks on the same button race inside one Firestore transaction. Contention aborts
        // one of them; retry it so it reads the committed state and returns as a duplicate.
        const admin = await isLedgerAdmin(user);
        return res.json(await retryDirectWrite(() => apply(db, user.uid, admin, req.body)));
      }
      const role = req.query.role;
      check(role === 'admin' || role === 'buyer' || role === 'supplier', 400);
      const all = db.collection('directOrders');
      if (role === 'admin') check(await isLedgerAdmin(user), 403);
      const result = await (
        role === 'admin' ? all : all.where(role === 'buyer' ? 'buyerId' : 'supplierId', '==', user.uid)
      ).get();
      const rows = result.docs.map((doc) => {
        const row = doc.data();
        if (role !== 'admin') delete row.lockIds;
        if (role === 'buyer') {
          for (const key of [
            'claim',
            'dueAt',
            'depositReturnReference',
            'commissionRatePct',
            'commissionPrecision',
            'commissionSource',
            'termDays',
            'rejection',
            'lastReminderAt',
          ])
            delete row[key];
          Object.assign(row, { commissionUsd: 0, collectedUsd: 0, payments: [] });
        }
        return row;
      });
      return res.json(rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
    } catch (err) {
      const status = err instanceof Failure ? err.status : (err as { code?: unknown })?.code ? 503 : 409;
      // The caller only learns "refused"; without the database code an outage cannot be told from contention.
      if (status === 503) console.warn('[ledger] direct request unavailable:', op, String((err as { code?: unknown })?.code ?? 'configuration'));
      return res.status(status).json({ error: 'Direct order request refused' });
    }
  }
  app.get(base, (req, res) => handle(req, res, 'list'));
  app.post(base + '/calendar', (req, res) => handle(req, res, 'calendar'));
  app.post(base + '/availability', (req, res) => handle(req, res, 'availability'));
  app.post(base + '/create', (req, res) => handle(req, res, 'create'));
  app.post(base + '/photo', (req, res) => handle(req, res, 'photo'));
  app.post(base + '/action', (req, res) => handle(req, res, 'action'));
}
