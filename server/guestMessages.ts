import { createHash } from 'node:crypto';
import {
  FieldValue,
  Timestamp,
  type Firestore,
  type DocumentSnapshot,
  type Query,
  type DocumentData,
} from 'firebase-admin/firestore';
import {
  destinationDay,
  destinationZone,
} from '../src/domain/destinationClock';
import { beforeText, afterText } from '../src/domain/guestMessages';
import { stayRange } from '../src/domain/realEstate';

const day = 86400000;
const validId = (id: unknown): id is string =>
  typeof id === 'string' && /^[\w-]{1,128}$/.test(id);
const shift = (date: string, days: number) =>
  new Date(Date.parse(date) + days * day).toISOString().slice(0, 10);
function eligible(b: DocumentData) {
  return (
    validId(b.stayId) &&
    validId(b.userId) &&
    validId(b.stayOwnerId) &&
    b.userId !== b.stayOwnerId &&
    b.calendarDecision !== 'unavailable' &&
    !b.directDispute &&
    ['escrow', 'active', 'completed'].includes(b.status)
  );
}

async function deliver(db: Firestore, snapshot: DocumentSnapshot, now: Date) {
  if (!eligible(snapshot.data()!)) return false;
  return db.runTransaction(async (tx) => {
    const b = (await tx.get(snapshot.ref)).data();
    if (!b || !eligible(b)) return false;
    const property = (
      await tx.get(db.collection('properties').doc(b.stayId))
    ).data();
    const settings = property?.rateCard?.guestMessages;
    if (
      !property ||
      !settings ||
      property.ownerId !== b.stayOwnerId ||
      property.destinationId !== b.destinationId
    )
      return false;
    const today = destinationDay(property.destinationId, now);
    const range = stayRange(
      b.checkInDate,
      b.durationMonths,
      b.durationUnit ?? 'months',
    );
    if (!range) return false;
    const hour = Number(
      new Intl.DateTimeFormat('en-GB', {
        timeZone: destinationZone(property.destinationId),
        hour: '2-digit',
        hourCycle: 'h23',
      }).format(now),
    );
    const arrival =
      !b.arrivedAt &&
      !b.departedAt &&
      ['active', 'escrow'].includes(b.status) &&
      (!b.directOrderId || b.directStatus === 'received') &&
      [1, 3].includes(settings.beforeDays) &&
      today < range.start &&
      today >= shift(range.start, -settings.beforeDays) &&
      hour >= 9;
    // Ledger stays require a recorded departure. A direct reservation must be
    // explicitly completed and its booked interval must have elapsed.
    const departed = b.departedAt?.toMillis?.();
    const after =
      settings.afterDeparture === true &&
      (b.directOrderId
        ? b.status === 'completed' &&
          ['approved', 'completed'].includes(b.directStatus) &&
          range.end === b.checkOutDate &&
          today > range.end &&
          today <= shift(range.end, 2)
        : !!b.arrivedAt &&
          Number.isFinite(departed) &&
          departed <= now.getTime() &&
          departed >= now.getTime() - 2 * day);
    if (!arrival && !after) return false;
    const event = arrival ? 'arrival' : 'departure';
    const id =
      'stay_' +
      createHash('sha256')
        .update(
          JSON.stringify([
            snapshot.id,
            event,
            arrival ? range.start : range.end,
          ]),
        )
        .digest('hex');
    const receipt = db.collection('guestMessageReceipts').doc(id);
    if ((await tx.get(receipt)).exists) return false;
    const createdAt = FieldValue.serverTimestamp();
    const name = String(property.title || '').slice(0, 80);
    const date = range.start.split('-').reverse().join('.');
    const text = arrival ? beforeText : afterText;
    tx.create(receipt, { event, bookingId: snapshot.id, createdAt });
    tx.create(
      db.collection('users').doc(b.userId).collection('notifications').doc(id),
      {
        id,
        kind: 'stay_' + event,
        referenceId: snapshot.id,
        createdAt,
        read: false,
        titleRu: arrival
          ? 'Заезд ' + date + ' · ' + name
          : 'После выезда · ' + name,
        titleEn: arrival
          ? 'Check-in ' + range.start + ' · ' + name
          : 'After checkout · ' + name,
        bodyRu: text.ru,
        bodyEn: text.en,
      },
    );
    return true;
  });
}

export async function deliverGuestMessages(db: Firestore, now = new Date()) {
  const bookings = db.collection('bookings');
  const utc = now.toISOString().slice(0, 10);
  const queries = [
    bookings
      .where('checkInDate', '>=', utc)
      .where('checkInDate', '<=', shift(utc, 4)),
    bookings.where(
      'departedAt',
      '>=',
      Timestamp.fromMillis(now.getTime() - 2 * day),
    ),
    bookings
      .where('checkOutDate', '>=', shift(utc, -2))
      .where('checkOutDate', '<=', shift(utc, 1)),
  ];
  let sent = 0,
    failed = 0;
  const seen = new Set<string>();
  for (const window of queries) {
    let page: Query = window.limit(100);
    while (true) {
      const batch = await page.get();
      for (const row of batch.docs) {
        if (seen.has(row.id)) continue;
        seen.add(row.id);
        try {
          if (await deliver(db, row, now)) sent++;
        } catch {
          failed++;
        }
      }
      if (batch.size < 100) break;
      page = window.startAfter(batch.docs[batch.size - 1]).limit(100);
    }
  }
  return { sent, failed };
}

export function startGuestMessages(db: Firestore | null) {
  if (!db || process.env.GUEST_MESSAGES_ENABLED === 'false') return;
  let busy = false;
  const tick = async () => {
    if (busy) return;
    busy = true;
    try {
      const result = await deliverGuestMessages(db);
      if (result.failed)
        console.warn('[stay] reminders retry pending', result.failed);
    } catch {
      console.warn('[stay] reminders unavailable, retrying next cycle');
    } finally {
      busy = false;
    }
  };
  void tick();
  setInterval(tick, 30 * 60 * 1000).unref();
}
