import {quoteOnlyService} from '../src/domain/serviceCheckout';
import {canCommitPartner} from './partnerCommitment';
import {afterFlowerCutoff,validCutoff} from './flowerCutoff';
import {acceptsShift,validShifts,type DiningShifts} from '../src/domain/diningShifts';
import {slotInvoice} from './slotInvoice';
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

type Resource = DiningShifts & { id: string; name: string; capacity: number; hours: number[] };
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
type Ingredient={name:string;per:number;free:number};
function recipe(input:unknown):Ingredient[]{
  check(Array.isArray(input)&&input.length<=16);
  const names=new Set<string>();
  return input.map(x=>{
    check(x && text(x.name,60,1)&&!names.has(x.name.trim().toLowerCase())&&
      Number.isSafeInteger(x.per)&&x.per>0&&x.per<=10000&&Number.isSafeInteger(x.free)&&x.free>=0&&x.free<=100000000);
    names.add(x.name.trim().toLowerCase());
    return {name:x.name.trim(),per:x.per,free:x.free};
  });
}
function adjustParts(parts:Ingredient[],delta:number){
  return parts.map(p=>{
    const free=p.free+delta*p.per;
    check(Number.isSafeInteger(free)&&free>=0,409);
    return {...p,free};
  });
}
function parseResources(rows: Resource[], limit: number, table:boolean, previous:Resource[], today:string):Resource[] {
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
    const exceptions = r.closedShifts === undefined
      ? previous.find(old=>old.id===r.id)?.closedShifts : r.closedShifts;
    check(exceptions===undefined || (table&&validShifts(exceptions)));
    const closedShifts = Object.fromEntries(Object.entries(exceptions??{}).filter(([day])=>day>=today));
    ids.add(r.id);
    return {
      id: r.id,
      ...(Object.keys(closedShifts).length?{closedShifts}:{}),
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
  const stock = db.collection('slotFlowerStock');
  const locks = db.collection('slotLocks');
  const configs = db.collection('slotConfigs');
  const days = db.collection('slotDays');
  const threads = db.collection('enquiries');
  return db.runTransaction(async (tx) => {
    // Incidents never move funds or mark a customer as having acknowledged delivery.
    if (action==='invoices'||action==='link') {
      return slotInvoice(db,tx,uid,body.id,body.invoiceId,action==='link',check);
    }
    if (action === 'review') {
      const {id,rating,comment}=body
      check(valid(id)&&Number.isInteger(rating)&&rating>=1&&rating<=5&&text(comment,600,3))
      const ref=bookings.doc(id)
      const row=(await tx.get(ref)).data()
      check(row&&row.buyerId===uid&&row.ownerId!==uid,403)
      check(row.kind==='restaurant'&&row.source==='catalogOfferings'&&row.status==='completed'&&
        row.fulfilledBy===row.ownerId&&row.fulfilledAt&&row.acknowledgedBy===uid&&row.acknowledgedAt,409)
      const referenceId=hash('visit',id)
      const review=db.collection('reviews').doc('visit_'+referenceId)
      if(row.reviewId){
        check(row.reviewId===review.id&&row.reviewHash===hash(rating,comment.trim()),409)
        return {id:review.id}
      }
      check(!(await tx.get(review)).exists,409)
      tx.create(review,{
        id:review.id,userId:hash('visitor',uid,referenceId),authorName:'Guest',
        referenceType:'restaurant_visit',referenceId,targetType:'experience',targetId:row.listingId,
        targetTitle:row.title,destinationId:row.destinationId,rating,comment:comment.trim(),
        createdAtText:new Date().toISOString().slice(0,10),createdAt:stamp(),updatedAt:stamp()
      })
      tx.update(ref,{reviewId:review.id,reviewHash:hash(rating,comment.trim())})
      return {id:review.id}
    }
    // A restaurant bill is evidence of on-site spend, never money received by the platform.
    if (action === 'bill') {
      const {id,step,revision} = body;
      check(valid(id) && ['submit','accept','reject','verify'].includes(step));
      const ref = bookings.doc(id);
      const row = (await tx.get(ref)).data();
      check(row && row.kind === 'restaurant' && row.ownerId !== row.buyerId,409);
      if (step === 'submit') check(uid===row.ownerId,403);
      else if (step === 'verify') check(admin && uid!==row.buyerId && uid!==row.ownerId &&
        uid!==row.fulfilledBy && await isLedgerAdmin(user,tx),403);
      else check(uid===row.buyerId,403);
      check(row.status==='completed' && row.acknowledgedBy===row.buyerId &&
        row.fulfilledBy===row.ownerId && row.acknowledgedAt,409);
      const old=row.visitBill;
      check(Number.isSafeInteger(revision) && revision>=0 && revision<30);
      const state = step==='submit'?'submitted':step==='accept'?'accepted':step==='reject'?'rejected':'verified';
      const {satang}=body;
      let receiptHash='';
      if(step==='submit'||step==='verify'){
        check(Number.isSafeInteger(satang)&&satang>0&&satang<=1000000000&&
          typeof body.receipt==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9._/-]{2,63}$/.test(body.receipt));
        receiptHash=hash(row.ownerId,row.listingId,row.date,body.receipt.toUpperCase());
      }
      if(old?.revision===revision+1 && old.state===state &&
        (!receiptHash || (old.receiptHash===receiptHash&&old.satang===satang))) return {id,state};
      check((old?.revision??0)===revision,409);
      if(step==='submit'){
        check(!old || old.state==='rejected',409);
        const key=db.collection('slotRestaurantBills').doc(receiptHash);
        const claim=await tx.get(key);
        check(!claim.exists||claim.get('reservation')===id,409);
        if (!claim.exists) tx.create(key,{reservation:id,at:stamp()});
      } else if(step==='verify'){
        check(old?.state==='accepted'&&old.receiptHash===receiptHash&&old.satang===satang,409);
      } else check(old?.state==='submitted',409);
      const visitBill={state,revision:revision+1,currency:'THB',
        receiptHash: receiptHash || old.receiptHash,
        satang:step==='submit'?satang:old.satang};
      tx.create(ref.collection('events').doc('bill_'+visitBill.revision),{...visitBill,by:uid,at:stamp()});
      tx.update(ref,{visitBill});
      return {id,state};
    }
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
            revision: r.incidentRevision, enquiryId: r.enquiryId, orderId: r.orderId, invoiceId:r.invoiceId,ticketId:r.ticketId,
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
      if (row.stockKey) {
        const inv = await tx.get(stock.doc(row.stockKey));
        check(inv.exists && inv.get('ownerId')===row.ownerId && inv.get('listingId')===row.listingId &&
          Number.isSafeInteger(inv.get('available')+row.quantity),409);
        const current:Ingredient[]=inv.get('parts')??[];
        const parts=current.map(p=>{
          const before=(row.parts??[]).find((x:Ingredient)=>x.name===p.name);
          const free=p.free+(before?.per??0)*row.quantity;
          check(Number.isSafeInteger(free)&&free>=0,409);
          return {...p,free};
        });
        tx.update(inv.ref,{available:FieldValue.increment(row.quantity),version:FieldValue.increment(1),parts});
        tx.create(inv.ref.collection('events').doc('cancel_'+ref.id),{by:uid,delta:row.quantity,at:stamp()});
      }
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
            kind, supplierReport, customerReport, decision, substitution, ownerId, visitBill, buyerId, fulfilledBy, invoiceId, ticketId, reviewId, acknowledgedBy, title,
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
            kind, decision, substitution, invoiceId, ticketId,
            ...(kind==='restaurant'&&buyerId===uid?{
              title,reviewed:!!reviewId,mayReview:!reviewId&&status==='completed'&&fulfilledBy===ownerId&&acknowledgedBy===uid
            }:{}),
            ...(kind==='restaurant'&&status==='completed'&&fulfilledBy===ownerId?{
              billRole:uid===buyerId?'customer':uid===ownerId?'supplier':admin?'admin':null,
              ...(visitBill?{bill:{state:visitBill.state,revision:visitBill.revision,satang:visitBill.satang}}:{})
            }:{}),
            mayOffer:ownerId===uid, supplierReason:supplierReport?.reason, customerReason:customerReport?.reason,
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
    if (action === 'reserve' && listing.verticalId !== 'restaurants') check(!quoteOnlyService(listing), 409);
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
    const stockRef=stock.doc(hash(pool,key));
    const inventory=flower?(await tx.get(stockRef)).data():undefined;
    const parts:Ingredient[]=inventory?.parts??[];
    const freeBouquets=Math.min(inventory?.available??100,...parts.map(p=>Math.floor(p.free/p.per)));
    const manageStock=flower && (admin || (uid===ownerId && !listing.managedByInHouseTeam));
    if (action==='stock') {
      check(manageStock && (uid===ownerId || await isLedgerAdmin(user,tx)),403);
      check(Number.isSafeInteger(quantity)&&quantity>=0&&quantity<=1000000&&text(body.note,160,3));
      check(version===(inventory?.version??0),409);
      const cutoff=body.cutoff===undefined?(inventory?.cutoff??''):body.cutoff;
      check(validCutoff(cutoff));
      const nextParts=recipe(body.parts===undefined&&!parts.length ? [] : body.parts);
      const active=await tx.get(bookings.where('activeKey','==',key));
      if(active.docs.some(d=>d.get('parts')?.length)) {
        check(parts.every(p=>nextParts.some(n=>n.name===p.name)),409);
      }
      const next=version+1;
      tx.set(stockRef,{cutoff,ownerId,listingId,source,destinationId,version:next,available:quantity,parts:nextParts,updatedAt:stamp()});
      tx.create(stockRef.collection('events').doc('count_'+next),{by:uid,previous:inventory?.available??null,
        available:quantity,cutoff,previousCutoff:inventory?.cutoff??'',parts:nextParts,previousParts:parts,note:body.note.trim(),at:stamp()});
      return {version:next};
    }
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
      const next = parseResources(body.resources, limit, table, resources, today);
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
            acceptsShift(match,row.date,row.hour),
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
    const pastCutoff=flower&&afterFlowerCutoff(destinationId,date,inventory?.cutoff);
    const nowHour = date === today ? localHour(zone) : -1;
    const lockRef = (id: string, h: number) =>
      locks.doc(hash(pool, id, date, h));
    const lockSet = (id:string,h:number) => groups.get(id)?.members.map(m =>
      locks.doc(hash(m.pool,m.resourceId,date,h))) ?? [lockRef(id,h)];
    if (action === 'read') {
      const entries = closed || pastCutoff
        ? []
        : resources.flatMap((r) =>
            r.hours
              .filter((h) => h > nowHour && r.capacity <= limit && acceptsShift(r,date,h))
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
          remaining: Math.max(0,Math.min(freeBouquets, r.capacity - lockSet(r.id,h).reduce((n,ref)=>n+(used.get(ref.id)??0),0))),
        }))
        .filter((s) => s.remaining > 0);
      const visibleResources=table && !admin && uid!==ownerId
        ? resources.map(({closedShifts,...row})=>row) : resources;
      return { resources:visibleResources, slots, zone, version: revision,
        ...(table?{tableWindows:entries.map(({r,h})=>({hour:h,capacity:r.capacity}))}:{}),
        ...(flower?{stockManaged:inventory!==undefined}:{}),
        ...(flower&&inventory?.cutoff?{cutoff:inventory.cutoff,pastCutoff}:{}),
        ...(manageStock?{stock:{...(inventory?.cutoff?{cutoff:inventory.cutoff}:{}),available:inventory?.available??null,version:inventory?.version??0,...(parts.length?{parts}:{})}}:{}) };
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
      !closed && !pastCutoff &&
        r &&
        version === revision &&
        acceptsShift(r,date,body.hour) &&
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
    let linkedStatus:unknown;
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
      linkedStatus=order.status;
    }
    check(await canCommitPartner(db,listing,tx,linkedStatus,table?'experience_operator':'service_provider'),409);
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
    if (inventory) {
      check(Number.isSafeInteger(inventory.available)&&inventory.available>=quantity,409);
      tx.update(stockRef,{available:FieldValue.increment(-quantity),version:FieldValue.increment(1),parts:adjustParts(parts,-quantity)});
      tx.create(stockRef.collection('events').doc('reserve_'+id),{by:uid,delta:-quantity,at:stamp()});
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
      ...(inventory?{stockKey:stockRef.id,parts:parts.map(({name,per})=>({name,per}))}:{}),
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
          ['bill','stock','read','list', 'configure', 'cancel','fulfill','incidents','resolve'].includes(req.params.action) &&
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
