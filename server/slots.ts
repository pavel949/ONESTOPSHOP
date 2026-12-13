import {touchPattern} from '../src/domain/attribution';
import { slotGroup } from './physicalCalendar';
import { isDeliveryPoint } from '../src/domain/deliveryPoint';
import type { Express } from 'express';
import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import { createHash } from 'node:crypto';
import { isLedgerAdmin, ledgerDb, requireUser } from './ledger';
import { clientIp, createRateLimiter } from './security';
import {
  destinationDay,
  destinationZone,
} from '../src/domain/destinationClock';
import { isDemoDocument } from '../src/data/seedPaths';
import {
  ADMIN_CONTACT_EMAIL,
  ADMIN_WHATSAPP_DISPLAY,
} from '../src/utils/contactRouting';

type Resource = { id: string; name: string; capacity: number; hours: number[] };
type Actor = { uid: string; email?: string; admin: boolean };
const hash = (...args: unknown[]) =>
  createHash('sha256').update(JSON.stringify(args)).digest('hex');
const valid = (id: unknown): id is string =>
  typeof id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(id);
const text = (s: unknown, max: number, min = 0): s is string =>
  typeof s === 'string' && s.trim().length >= min && s.length <= max;
const hour = (n: number) => Number.isInteger(n) && n >= 0 && n < 24;
// Do not expose HTTP 409 as error.code. Firestore retries that code with maximum backoff.
class SlotError extends Error {
  constructor(public httpStatus: number) {
    super('Slot request failed');
  }
}
function check(ok: unknown, status = 400): asserts ok {
  if (!ok) throw new SlotError(status);
}
function parseResources(rows: Resource[], limit: number) {
  check(Array.isArray(rows) && rows.length <= 24);
  const ids = new Set<string>();
  return rows.map((r) => {
    check(
      r &&
        valid(r.id) &&
        !ids.has(r.id) &&
        text(r.name, 80, 1) &&
        Number.isInteger(r.capacity) &&
        r.capacity >= 1 &&
        r.capacity <= limit &&
        Array.isArray(r.hours) &&
        r.hours.length > 0 &&
        r.hours.length <= 24 &&
        r.hours.every(hour) &&
        new Set(r.hours).size === r.hours.length,
    );
    ids.add(r.id);
    return {
      id: r.id,
      name: r.name.trim(),
      capacity: r.capacity,
      hours: [...r.hours].sort((a, b) => a - b),
    };
  });
}
const stamp = () => FieldValue.serverTimestamp();
const dayValid = (date: string) =>
  typeof date === 'string' &&
  /^\d{4}-\d\d-\d\d$/.test(date) &&
  Number.isFinite(Date.parse(date)) &&
  new Date(date).toISOString().slice(0, 10) === date;
const localHour = (zone: string) =>
  Number(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: zone,
      hour: '2-digit',
      hourCycle: 'h23',
    }).format(new Date()),
  );

// Time reservations never certify payment, create an invoice or change a financial order.
export async function slotCommand(
  db: Firestore,
  user: Actor,
  action: string,
  body: Record<string, any>,
) {
  check(body && typeof body === 'object' && !Array.isArray(body));
  const { uid, admin } = user;
  const { source, listingId, date, resourceId, quantity, requestId, version } =
    body;
  const bookings = db.collection('slotReservations');
  const locks = db.collection('slotLocks');
  const configs = db.collection('slotConfigs');
  const days = db.collection('slotDays');
  const threads = db.collection('enquiries');
  return db.runTransaction(async (tx) => {
    // Incidents never move funds or mark a customer as having acknowledged delivery.
    if (action === 'incidents') {
      check(valid(body.destination));
      check(admin && await isLedgerAdmin(user, tx), 403);
      const page = await tx.get(bookings.where('incidentQueue', '==', body.destination).limit(101));
      return {
        more: page.size > 100,
        cases: page.docs.slice(0, 100).map(s => {
          const r = s.data();
          check(r.destinationId === body.destination && r.status === 'disputed', 409);
          return {
            id: s.id, title: r.title, date: r.date, hour: r.hour, zone: r.zone,
            revision: r.incidentRevision, enquiryId: r.enquiryId, orderId: r.orderId,
            supplier: r.supplierReport, customer: r.customerReport,
          };
        }),
      };
    }
    if (action === 'report' || action === 'resolve') {
      check(valid(body.id) && text(body.note, 500, 5));
      const note = body.note.trim();
      const ref = bookings.doc(body.id);
      const row = (await tx.get(ref)).data();
      check(row && row.buyerId !== row.ownerId, 409);
      const supplier = row.ownerId === uid;
      const customer = row.buyerId === uid;
      const resolution = action === 'resolve';
      const { reason } = body;
      const role = supplier ? 'supplierReport' : 'customerReport';
      if (resolution) {
        check(admin && !customer && !supplier && row.fulfilledBy !== uid && await isLedgerAdmin(user, tx), 403);
        check(row.destinationId === body.destination && ['resolved','not_provided'].includes(reason));
        if (row.resolvedBy === uid && row.status === reason && row.decision === note && body.revision === row.incidentRevision)
          return {id: ref.id, status: row.status};
        check(row.status === 'disputed' && Number.isSafeInteger(body.revision) && row.incidentRevision === body.revision, 409);
      } else {
        check(supplier || customer, 403);
        const kind = row.kind || 'service';
        check(customer ? reason === 'customer_dispute' :
          reason === 'service_issue' || (reason === 'delivery_failed' && kind === 'flowers') ||
          (reason === 'no_show' && kind === 'restaurant'));
        if (row[role]) {
          check(row[role].reason === reason && row[role].note === note, 409);
          return {id: ref.id, status: row.status};
        }
        const today = destinationDay(row.destinationId);
        check(row.date < today || (row.date === today &&
          localHour(row.zone) >= row.hour + (reason === 'no_show' ? 1 : 0)), 409);
        check(row.status === 'confirmed' || row.status === 'disputed' ||
          (customer && row.status === 'fulfilled'), 409);
        if (supplier && row.fulfilledBy) check(reason === 'service_issue',409);
      }
      if (row.createdThread) {
        const thread = await tx.get(threads.doc(row.enquiryId));
        check(thread.exists && thread.id === ref.id && thread.get('userId') === row.buyerId &&
          thread.get('targetOwnerId') === row.ownerId, 409);
        tx.update(thread.ref, {
          status: resolution ? 'closed' : 'scheduled',
          subjectTitle: (resolution ? (reason === 'resolved' ? 'Вопрос решён' : 'Не выполнено') : 'Требуется разбор') + ' · ' + row.title.slice(0,150),
          updatedAt: stamp(),
        });
      }
      const status = resolution ? reason : 'disputed';
      tx.create(ref.collection('events').doc(resolution ? 'decision' : role),
        {by: uid, reason, note, at: stamp(), previous: row.status, status});
      if (resolution) {
        tx.update(ref, { status, decision: note, resolvedBy:uid, resolvedAt:stamp(),
          incidentQueue:FieldValue.delete(), activeKey:FieldValue.delete() });
      } else {
        tx.update(ref, { status, [role]: {reason, note}, incidentQueue:row.destinationId,
          incidentRevision:FieldValue.increment(1) });
      }
      return {id:ref.id, status};
    }
    if (action === 'substitute') {
      const {id,revision,choice} = body;
      check(valid(id) && Number.isSafeInteger(revision) && revision >= 0 &&
        ['offer','accepted','declined'].includes(choice));
      const ref = bookings.doc(id);
      const row = (await tx.get(ref)).data();
      const offer = choice === 'offer';
      check(row && row.ownerId !== row.buyerId &&
        (offer ? uid === row.ownerId : uid === row.buyerId),403);
      check(row.kind === 'flowers' && row.status === 'confirmed',409);
      if (offer) check(text(body.note,300,5));
      const old = row.substitution;
      const state = offer ? 'pending' : choice;
      if (old?.revision === revision + 1 && old.state === state &&
        (!offer || old.note === body.note.trim())) return {id,state,revision:old.revision};
      check(revision === (old?.revision ?? 0) && revision < 20,409);
      check(offer ? (!old || old.state === 'declined') : old?.state === 'pending',409);
      const today = destinationDay(row.destinationId);
      check(row.date > today || (row.date === today && row.hour >= localHour(row.zone)),409);
      const note = offer ? body.note.trim() : old.note;
      if (row.createdThread) {
        const thread = await tx.get(threads.doc(row.enquiryId));
        check(thread.exists && thread.id === ref.id && thread.get('userId') === row.buyerId &&
          thread.get('targetOwnerId') === row.ownerId && thread.get('status') === 'scheduled',409);
        const label = offer ? 'Предложена замена' : choice === 'accepted' ? 'Замена согласована' : 'Исходный состав';
        tx.update(thread.ref,{subjectTitle:label+' · '+row.title.slice(0,150), updatedAt:stamp()});
      }
      const substitution = {state,note,revision:revision+1};
      tx.create(ref.collection('events').doc('flowers_'+substitution.revision),
        {...substitution,by:uid,at:stamp()});
      tx.update(ref,{substitution});
      return {id,state,revision:substitution.revision};
    }
    if (action === 'fulfill' || action === 'acknowledge') {
      check(valid(body.id));
      const ref = bookings.doc(body.id);
      const row = (await tx.get(ref)).data();
      check(row && row.buyerId !== row.ownerId, 409);
      const supplier = action === 'fulfill';
      check(supplier ? uid !== row.buyerId && (admin || row.ownerId === uid) : uid === row.buyerId, 403);
      if (row.status === 'completed' || (supplier && row.status === 'fulfilled'))
        return { id: ref.id, status: row.status };
      if (supplier) {
        if (row.substitution) check(row.substitution.state !== 'pending' &&
          row.substitution.revision === body.revision,409);
        const today = destinationDay(row.destinationId);
        check(row.status === 'confirmed' && (row.date < today ||
          (row.date === today && row.hour <= localHour(row.zone))), 409);
        tx.update(ref, { status:'fulfilled', fulfilledAt:stamp(), fulfilledBy:uid });
        return {id:ref.id, status:'fulfilled'};
      }
      check(row.status === 'fulfilled' && row.fulfilledBy && row.fulfilledBy !== uid && row.fulfilledAt, 409);
      if (row.createdThread) {
        const thread = await tx.get(threads.doc(row.enquiryId));
        check(thread.exists && thread.id === ref.id && thread.get('userId') === uid &&
          thread.get('targetOwnerId') === row.ownerId, 409);
        tx.update(thread.ref,{ status:'closed', updatedAt:stamp() });
      }
      tx.update(ref, { status:'completed', activeKey:FieldValue.delete(), acknowledgedBy:uid, acknowledgedAt:stamp() });
      return {id:ref.id,status:'completed'};
    }
    if (action === 'cancel') {
      check(valid(body.id));
      const ref = bookings.doc(body.id);
      const row = (await tx.get(ref)).data();
      check(row && (admin || uid === row.buyerId || uid === row.ownerId), 403);
      if (row.status === 'cancelled')
        return { id: ref.id, status: 'cancelled' };
      check(
        row.status === 'confirmed' &&
          (row.date > destinationDay(row.destinationId) ||
            (row.date === destinationDay(row.destinationId) &&
              row.hour > localHour(row.zone))),
        409,
      );
      const [lock, day, thread] = await tx.getAll(
        locks.doc(row.lockId),
        days.doc(row.dayKey),
        threads.doc(row.enquiryId),
      );
      check(
        lock.exists &&
          lock.get('used') >= row.units &&
          day.exists &&
          day.get('count') > 0,
        409,
      );
      if (lock.get('used') === row.units) tx.delete(lock.ref);
      else tx.update(lock.ref, { used: FieldValue.increment(-row.units) });
      if (day.get('count') === 1) tx.delete(day.ref);
      else tx.update(day.ref, { count: FieldValue.increment(-1) });
      if (
        row.createdThread &&
        thread.exists &&
        thread.get('userId') === row.buyerId
      )
        tx.update(thread.ref, {
          status: 'closed',
          subjectTitle: 'Cancelled · ' + row.title.slice(0, 160),
          updatedAt: stamp(),
        });
      tx.delete(db.collection('slotClaims').doc(row.claim));
      tx.update(ref, {
        status: 'cancelled',
        activeKey: FieldValue.delete(),
        cancelledAt: stamp(),
        cancelledBy: uid,
      });
      return { id: ref.id, status: 'cancelled' };
    }
    check(
      ['catalogOfferings', 'serviceProviders'].includes(source) &&
        valid(listingId) &&
        !isDemoDocument(source, listingId),
    );
    const key = source + '_' + listingId;
    const dayKey = key + '__' + date;
    if (action === 'list') {
      check(date === undefined || dayValid(date));
      const mine = body.mine === true || date === undefined;
      const query = mine
        ? bookings.where('buyerKey', '==', hash(key, uid))
        : bookings.where('dayKey', '==', dayKey);
      const rows = (await tx.get(query)).docs
        .map((d) => d.data())
        .filter(
          (r) =>
            (!date || r.date === date) &&
            (admin || r.ownerId === uid || r.buyerId === uid),
        );
      return {
        reservations: rows.map(
          ({
            id,
            kind, supplierReport, customerReport, decision, substitution, ownerId,
            date,
            hour,
            resourceId,
            resourceName,
            status,
            quantity,
            contact,
            address,
            deliveryPoint,
            notes,
            enquiryId,
            orderId,
            zone,
          }) => ({
            id,
            kind, decision, substitution, mayOffer:ownerId===uid, supplierReason:supplierReport?.reason, customerReason:customerReport?.reason,
            date,
            hour,
            resourceId,
            resourceName,
            status,
            quantity,
            contact,
            address,
            deliveryPoint,
            notes,
            enquiryId,
            orderId,
            zone,
          }),
        ),
      };
    }
    const ref = configs.doc(key);
    const [item, config] = await tx.getAll(
      db.collection(source).doc(listingId),
      ref,
    );
    const listing = item.data();
    check(
      listing &&
        listing.approvalStatus === 'approved' &&
        (!listing.id || listing.id === listingId) &&
        valid(listing.ownerId) &&
        valid(listing.destinationId),
      404,
    );
    const { ownerId, destinationId } = listing;
    const zone = destinationZone(destinationId);
    check(zone !== 'UTC', 409);
    const catalog = source === 'catalogOfferings';
    const title = catalog ? listing.title : listing.name;
    check(text(title, 200, 1), 409);
    const table = catalog && listing.verticalId === 'restaurants';
    const flower = catalog
      ? listing.verticalId === 'flowers'
      : listing.category === 'household' &&
        ['basket', 'bouquet'].includes(listing.offerType);
    if (catalog) {
      check(valid(listing.verticalId), 409);
      const vertical = (
        await tx.get(db.collection('catalogVerticals').doc(listing.verticalId))
      ).data();
      check(
        vertical?.isActive === true &&
          vertical.group === (table ? 'experiences' : 'services'),
        409,
      );
    } else
      check(valid(listing.category) && listing.category !== 'auto_rental', 409);
    const limit = table ? Math.min(100, listing.capacity) : 100;
    check(Number.isInteger(limit) && limit >= 1, 409);
    const pool = hash(
      ownerId,
      destinationId,
      table ? 'table' : flower ? 'flowers' : 'service',
    );
    const current = config.data();
    const revision = current?.version ?? 0;
    const resources: Resource[] =
      current?.pool === pool ? current.resources : [];
    const today = destinationDay(destinationId);
    const groups = new Map(await Promise.all(resources.map(async r =>
      [r.id, await slotGroup(db, tx, pool, r.id, r.capacity, table)] as const)));
    if (action === 'configure') {
      check(admin || (uid === ownerId && !listing.managedByInHouseTeam), 403);
      check(version === revision, 409);
      const next = parseResources(body.resources, limit);
      for (const r of resources) if(groups.get(r.id)) {
        check(next.some(n => n.id===r.id && n.capacity===r.capacity),409);
      }
      const others = await tx.get(configs.where('pool', '==', pool));
      for (const other of others.docs)
        if (other.id !== ref.id)
          for (const r of other.get('resources') as Resource[]) {
            const match = next.find((n) => n.id === r.id);
            check(!match || match.capacity === r.capacity, 409);
          }
      // A new timetable must still cover every pending reservation.
      const active = await tx.get(bookings.where('activeKey', '==', key));
      for (const d of active.docs) {
        const row = d.data();
        if (row.date < today) continue;
        const match = next.find((r) => r.id === row.resourceId);
        check(
          current?.pool === pool &&
            match &&
            match.capacity === row.capacity &&
            match.hours.includes(row.hour),
          409,
        );
      }
      tx.set(ref, {
        pool,
        ownerId,
        destinationId,
        source,
        listingId,
        resources: next,
        version: revision + 1,
        updatedBy: uid,
        updatedAt: stamp(),
      });
      return { version: revision + 1 };
    }
    check(
      dayValid(date) &&
        date >= today &&
        Date.parse(date) <= Date.parse(today) + 730 * 86400000,
    );
    const closed = (
      await tx.get(db.collection('inventoryLocks').doc(listingId + '__' + date))
    ).exists;
    const nowHour = date === today ? localHour(zone) : -1;
    const lockRef = (id: string, h: number) =>
      locks.doc(hash(pool, id, date, h));
    const lockSet = (id:string,h:number) => groups.get(id)?.members.map(m =>
      locks.doc(hash(m.pool,m.resourceId,date,h))) ?? [lockRef(id,h)];
    if (action === 'read') {
      const entries = closed
        ? []
        : resources.flatMap((r) =>
            r.hours
              .filter((h) => h > nowHour && r.capacity <= limit)
              .map((h) => ({ r, h })),
          );
      const refs = [...new Map(entries.flatMap(({r,h})=>lockSet(r.id,h)).map(ref=>[ref.id,ref])).values()];
      const used = new Map<string,number>();
      for(let i=0;i<refs.length;i+=400) {
        const found=await tx.getAll(...refs.slice(i,i+400));
        for(const row of found) used.set(row.id,row.data()?.used??0);
      }
      const slots = entries
        .map(({ r, h }) => ({
          resourceId: r.id,
          hour: h,
          remaining: Math.max(0, r.capacity - lockSet(r.id,h).reduce((n,ref)=>n+(used.get(ref.id)??0),0)),
        }))
        .filter((s) => s.remaining > 0);
      return { resources, slots, zone, version: revision };
    }
    check(
      action === 'reserve' &&
        valid(requestId) &&
        valid(resourceId) &&
        hour(body.hour) &&
        Number.isInteger(quantity) &&
        quantity > 0 &&
        quantity <= 100 &&
        text(body.contact, 150, 3) &&
        (body.deliveryPoint === undefined || (!table && isDeliveryPoint(body.deliveryPoint))) &&
        text(body.address ?? '', 300, (body.address || (flower && !body.deliveryPoint)) ? 3 : 0) &&
        text(body.notes ?? '', 500),
    );
    check(ownerId !== uid, 403);
    const deliveryPoint = body.deliveryPoint && { lat: body.deliveryPoint.lat, lng: body.deliveryPoint.lng };
    const contact = body.contact.trim(),
      address = (body.address ?? '').trim(),
      notes = (body.notes ?? '').trim();
    const id = 'slot_' + hash(uid, requestId);
    const reservation = bookings.doc(id);
    const fingerprint = hash(
      key,
      date,
      resourceId,
      body.hour,
      quantity,
      version,
      contact,
      address,
      notes,
      body.enquiryId,
      body.orderId,
      // Preserve the original fingerprint for retries without a map pin.
      ...(deliveryPoint ? [deliveryPoint.lat, deliveryPoint.lng] : []),
    );
    const prev = (await tx.get(reservation)).data();
    if (prev) {
      check(prev.fingerprint === fingerprint, 409);
      return { id, status: prev.status, enquiryId: prev.enquiryId };
    }
    const r = resources.find((r) => r.id === resourceId);
    check(
      !closed &&
        r &&
        version === revision &&
        r.hours.includes(body.hour) &&
        body.hour > nowHour &&
        r.capacity <= limit,
      409,
    );
    const claim = hash(uid, key, date, body.hour);
    const lock = lockRef(r.id, body.hour);
    const [duplicate, ...occupied] = await tx.getAll(
      db.collection('slotClaims').doc(claim), ...lockSet(r.id,body.hour),
    );
    const units = table ? r.capacity : quantity;
    check(
      !duplicate.exists &&
        quantity <= r.capacity &&
        occupied.every(row=>!row.exists || row.get('capacity')===r.capacity) &&
        units + occupied.reduce((n,row)=>n+(row.data()?.used??0),0) <= r.capacity,
      409,
    );
    if (body.orderId !== undefined) {
      check(valid(body.orderId));
      const order = (
        await tx.get(db.collection('directOrders').doc(body.orderId))
      ).data();
      check(
        order &&
          order.source === source &&
          order.listingId === listingId &&
          order.buyerId === uid &&
          order.supplierId === ownerId &&
          order.date === date &&
          ['requested', 'accepted'].includes(order.status),
        409,
      );
    }
    const enquiryId = body.enquiryId ?? id;
    check(valid(enquiryId));
    const thread = threads.doc(enquiryId);
    if (body.enquiryId !== undefined) {
      const e = (await tx.get(thread)).data();
      check(
        e &&
          e.serviceId === listingId &&
          e.userId === uid &&
          e.targetOwnerId === ownerId &&
          e.checkInDate === date &&
          e.status !== 'closed',
        409,
      );
    } else {
      check(text(user.email, 160, 3), 403);
      tx.create(thread, {
        ...(typeof body.touch==='string'&&touchPattern.test(body.touch)?{touch:body.touch}:{}),
        id,
        userId: uid,
        destinationId,
        enquiryType: table ? 'experience_enquiry' : 'service_enquiry',
        subjectTitle: 'Slot confirmed · ' + title.slice(0, 160),
        serviceId: listingId,
        targetOwnerId: ownerId,
        clientName: user.email.split('@')[0].slice(0, 120) || 'Guest',
        clientEmail: user.email,
        clientPhone: '',
        checkInDate: date,
        ...(table ? { guests: quantity } : {}),
        message: [
          date +
            ' ' +
            String(body.hour).padStart(2, '0') +
            ':00 (' +
            zone +
            ')',
          r.name + ' × ' + quantity,
          contact,
          address,
          notes,
          id,
        ]
          .filter(Boolean)
          .join('\n'),
        recipientEmail: ADMIN_CONTACT_EMAIL,
        recipientWhatsApp: ADMIN_WHATSAPP_DISPLAY,
        status: 'scheduled',
        createdAt: stamp(),
        updatedAt: stamp(),
      });
    }
    const shared = groups.get(r.id);
    if(shared) tx.update(shared.ref,{revision:FieldValue.increment(1)});
    tx.create(duplicate.ref, { id });
    tx.set(
      lock,
      { capacity: r.capacity, used: FieldValue.increment(units) },
      { merge: true },
    );
    tx.set(
      days.doc(dayKey),
      { count: FieldValue.increment(1) },
      { merge: true },
    );
    tx.create(reservation, {
      ...(typeof body.touch==='string'&&touchPattern.test(body.touch)?{touch:body.touch}:{}),
      id,
      kind:table?'restaurant':flower?'flowers':'service',
      activeKey: key,
      buyerKey: hash(key, uid),
      dayKey,
      claim,
      lockId: lock.id,
      source,
      listingId,
      ownerId,
      buyerId: uid,
      destinationId,
      zone,
      title,
      date,
      hour: body.hour,
      quantity,
      units,
      capacity: r.capacity,
      resourceId,
      resourceName: r.name,
      contact,
      address,
      ...(deliveryPoint ? { deliveryPoint } : {}),
      notes,
      enquiryId,
      createdThread: body.enquiryId === undefined,
      ...(body.orderId ? { orderId: body.orderId } : {}),
      fingerprint,
      status: 'confirmed',
      createdAt: stamp(),
    });
    return { id, status: 'confirmed', enquiryId };
  });
}

export function registerSlots(app: Express) {
  app.post(
    '/api/slots/:action',
    createRateLimiter({ windowMs: 60000, max: () => 120, key: clientIp }),
    async (req, res) => {
      res.set('Cache-Control', 'no-store');
      try {
        const db = ledgerDb();
        if (!db) return res.sendStatus(503);
        const user = await requireUser(req);
        if (!user) return res.sendStatus(401);
        const admin =
          ['list', 'configure', 'cancel','fulfill','incidents','resolve'].includes(req.params.action) &&
          (await isLedgerAdmin(user));
        return res.json(
          await slotCommand(
            db,
            { ...user, admin },
            req.params.action,
            req.body,
          ),
        );
      } catch (e) {
        return res.sendStatus(e instanceof SlotError ? e.httpStatus : 503);
      }
    },
  );
}
