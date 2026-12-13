import {
  FieldPath,
  FieldValue,
  type Firestore,
  type Transaction,
  type DocumentData,
} from 'firebase-admin/firestore';
import { crmReplyPatch } from '../src/services/crmThread';
import type { CustomerEnquiry } from '../src/types';

export class SalesError extends Error {
  constructor(public status: number) {
    super('Sales operation rejected');
  }
}
const valid = (id: unknown): id is string =>
  typeof id === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(id);
export const commercial = (r: DocumentData) =>
  [
    'property_question',
    'booking_inquiry',
    'rental_booking',
    'purchase_inquiry',
    'service_enquiry',
    'experience_enquiry',
  ].includes(r.enquiryType) &&
  ['new', 'replied', 'scheduled'].includes(r.status);
export const activeSeller = (s: DocumentData | undefined, region: string) =>
  (s?.role === 'sales' || s?.role === 'sales_dispatcher') &&
  s.active === true &&
  s.destinationId === region &&
  s.expiresAt?.toMillis?.() > Date.now();
export async function salesCommand(
  db: Firestore,
  tx: Transaction,
  uid: string,
  region: string,
  input: Record<string, unknown>,
  owner: boolean,
) {
  const { action, cursor, id, revision, due, reply } = input;
  const source = db.collection('enquiries');
  const assignments = db.collection('businessOperations/' + region + '/sales');
  if (action === 'salesTeam') {
    if (!owner) throw new SalesError(403);
    const q = db
      .collection('businessStaff')
      .where('destinationId', '==', region)
      .orderBy(FieldPath.documentId())
      .limit(101);
    const team = await tx.get(valid(cursor) ? q.startAfter(cursor) : q);
    return {
      rows: team.docs
        .slice(0, 100)
        .filter(
          (d) =>
            activeSeller(d.data(), region) &&
            valid(d.id) &&
            typeof d.get('email') === 'string',
        )
        .map((d) => ({ id: d.id, email: d.get('email') })),
      cursor: team.size > 100 ? team.docs[99].id : null,
    };
  }
  if (action === 'salesList') {
    const q = source
      .where('destinationId', '==', region)
      .orderBy(FieldPath.documentId())
      .limit(41);
    if (input.focus !== undefined && (!owner || !valid(input.focus)))
      throw new SalesError(403);
    const page = await tx.get(
      valid(input.focus)
        ? q.where(FieldPath.documentId(), '==', input.focus)
        : valid(cursor)
          ? q.startAfter(cursor)
          : q,
    );
    const docs = page.docs
      .slice(0, 40)
      .filter((d) => commercial(d.data()) && valid(d.id));
    const claims = docs.length
      ? await tx.getAll(...docs.map((d) => assignments.doc(d.id)))
      : [];
    const staffIds = [
      ...new Set(claims.map((d) => d.data()?.manager).filter(valid)),
    ];
    const current = staffIds.length
      ? await tx.getAll(...staffIds.map((id) => db.doc('businessStaff/' + id)))
      : [];
    const live = new Set(
      current.filter((d) => activeSeller(d.data(), region)).map((d) => d.id),
    );
    const rows = docs.map((d, i) => {
      const c = claims[i].data(),
        r = d.data();
      const mine = c?.manager === uid;
      const visible = mine || owner;
      return {
        id: d.id,
        status: r.status,
        type: r.enquiryType,
        revision: c?.revision ?? 0,
        mine,
        taken: !!c?.manager && live.has(c.manager),
        ...(owner ? { manager: c?.manager || '' } : {}),
        ...(visible
          ? {
              subject: r.subjectTitle,
              due: c?.due || '',
              updated: d.updateTime.toMillis(),
              messages: (Array.isArray(r.messages) && r.messages.length
                ? r.messages
                : [{ text: r.message, senderRole: 'client' }]
              ).map((m) => ({
                text: String(m?.text ?? '').slice(0, 2000),
                senderRole:
                  m?.senderRole === 'client'
                    ? 'Клиент'
                    : m?.senderRole === 'partner'
                      ? 'Партнёр'
                      : 'Платформа',
              })),
            }
          : {}),
      };
    });
    return { rows, cursor: page.size > 40 ? page.docs[39].id : null };
  }
  if (
    !valid(id) ||
    ![
      'salesClaim',
      'salesRelease',
      'salesReply',
      'salesDue',
      'salesAssign',
    ].includes(String(action))
  )
    throw new SalesError(400);
  const ref = assignments.doc(id);
  const [doc, claim] = await tx.getAll(source.doc(id), ref);
  const r = doc.data(),
    c = claim.data();
  if (!r || r.destinationId !== region || !commercial(r))
    throw new SalesError(404);
  if ((c?.revision ?? 0) !== revision) throw new SalesError(409);
  if (action === 'salesAssign') {
    if (!owner) throw new SalesError(403);
    if (!valid(input.manager)) throw new SalesError(400);
    const next = (
      await tx.get(db.collection('businessStaff').doc(input.manager))
    ).data();
    if (
      !activeSeller(next, region) ||
      !next?.email ||
      (next.uid && next.uid !== input.manager)
    )
      throw new SalesError(409);
  } else if (action === 'salesClaim') {
    if (owner) throw new SalesError(403);
    if (
      c?.manager &&
      activeSeller(
        (await tx.get(db.doc('businessStaff/' + c.manager))).data(),
        region,
      )
    )
      throw new SalesError(409);
  } else if (
    c?.manager !== uid &&
    !(owner && action === 'salesRelease' && c?.manager)
  )
    throw new SalesError(403);
  if (action === 'salesReply') {
    if (doc.updateTime!.toMillis() !== input.updated) throw new SalesError(409);
    if (typeof reply !== 'string' || !reply.trim() || reply.length > 2000)
      throw new SalesError(400);
    tx.update(doc.ref, {
      ...crmReplyPatch(
        r as CustomerEnquiry,
        {
          senderRole: 'admin',
          senderName: 'Менеджер по продажам',
          text: reply.trim(),
          sentAtText: new Date().toISOString().slice(0, 10),
        },
        r.status === 'scheduled' ? 'scheduled' : 'replied',
      ),
      updatedAt: FieldValue.serverTimestamp(),
    });
  }
  const schedule =
    action === 'salesAssign' ||
    action === 'salesDue' ||
    action === 'salesClaim';
  if (
    schedule &&
    (typeof due !== 'string' ||
      !/^\d{4}-\d\d-\d\dT\d\d:\d\d:00\.000Z$/.test(due) ||
      !(Date.parse(due) > Date.now()) ||
      new Date(due).toISOString() !== due)
  )
    throw new SalesError(400);
  const update = {
    manager:
      action === 'salesRelease'
        ? ''
        : action === 'salesAssign'
          ? input.manager
          : uid,
    due: action === 'salesRelease' ? '' : schedule ? due : c?.due || '',
    revision: (c?.revision ?? 0) + 1,
    at: FieldValue.serverTimestamp(),
    actor: uid,
    action,
  };
  tx.set(ref, update);
  tx.create(ref.collection('events').doc(String(update.revision)), update);
  return { ok: true };
}
