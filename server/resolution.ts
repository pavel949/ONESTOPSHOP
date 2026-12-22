import {getApp} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import { deliverResolutionReminders } from './resolutionReminders';
import type { Express } from 'express';
import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import { ledgerDb, isLedgerAdmin, requireUser } from './ledger';
import {
  allowed,
  updateDeadline,
  issues,
  outcomes,
  type CaseRow,
  type Action,
} from '../src/domain/resolution';
const valid = (s: unknown): s is string =>
  typeof s === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(s);
class Invalid extends Error {}
const check = (ok: unknown) => {
  if (!ok) throw new Invalid();
};
export async function resolveCommand(
  db: Firestore,
  uid: string,
  admin: boolean,
  input: any,
) {
  check(input && valid(input.id));
  const ref = db.collection('resolutionCases').doc(input.id);
  return db.runTransaction(async (tx) => {
    const old = (await tx.get(ref)).data() as CaseRow | undefined;
    const action: Action | 'create' = input.action;
    const text = typeof input.text === 'string' ? input.text.trim() : '';
    check(text.length <= 2500);
    const amount = input.amount || '',
      currency = input.currency || 'THB';
    check(
      typeof amount === 'string' &&
        (!amount ||
          (/^[0-9]{1,9}(\.\d{1,2})?$/.test(amount) &&
            Number(amount) > 0 &&
            ['create', 'offer'].includes(action))) &&
        ['THB', 'USD', 'EUR', 'RUB'].includes(currency),
    );
    let c: CaseRow;
    if (action === 'create') {
      const { source, issue, outcome, destination } = input;
      check(
        !old &&
          text &&
          valid(destination) &&
          valid(issue) &&
          Object.hasOwn(issues, issue) &&
          valid(outcome) &&
          Object.hasOwn(outcomes, outcome) &&
          typeof source === 'string',
      );
      c = {
        id: ref.id,
        issue,
        outcome,
        destination,
        source,
        title: '',
        creator: uid,
        members: [uid],
        stage: 'review',
        version: 0,
        updated: 0,
        assigned: '',
        mediated: true,
        author: '',
        proposal: '',
        amount,
        currency,
      };
      if (source) {
        const [kind, id, ...extra] = source.split(':');
        check(
          !extra.length &&
            valid(id) &&
            ['bookings', 'serviceTickets'].includes(kind),
        );
        const row = (await tx.get(db.collection(kind).doc(id))).data();
        if (!row || row.destinationId !== destination) throw new Invalid();
        const booking = kind === 'bookings',
          partner = booking ? row.stayOwnerId : row.providerOwnerId;
        check(uid === row.userId || uid === partner);
        const other = uid === row.userId ? partner : row.userId;
        if (
          valid(other) &&
          other !== uid &&
          !['urgent', 'payment'].includes(issue) &&
          !input.private
        ) {
          c.members.push(other);
          c.stage = 'waiting';
          c.mediated = false;
        }
        c.title = String((booking ? row.stayTitle : row.providerName) || id);
        c.terms = {
          date: (booking ? row.checkInDate : row.dateScheduled) || '',
          price: (booking ? row.totalAmount : row.price) ?? 0,
          status: row.status,
          policy: row.rentalTerms ?? null,
        };
      }
    } else {
      if (
        !old ||
        old.version !== input.version ||
        !allowed(old, uid, admin).includes(action)
      )
        throw new Invalid();
      c = { ...old };
      if (['message', 'offer', 'note', 'reopen'].includes(action)) check(text);
      if (action === 'offer') {
        c.author = uid;
        c.proposal = text;
        c.amount = amount;
        c.currency = currency;
        c.stage = 'offer';
      }
      if (action === 'accept') c.stage = 'agreed';
      if (action === 'decline') {
        c.stage = c.mediated ? 'review' : 'waiting';
        c.proposal = '';
        c.author = '';
      }
      if (action === 'escalate' || action === 'claim' || action === 'reopen') {
        c.mediated = true;
        if (action === 'claim') c.assigned = uid;
        if (action === 'reopen' || c.stage === 'waiting') {
          c.stage = 'review';
          c.proposal = '';
          c.author = '';
        }
      }
      if (action === 'done') c.stage = 'done';
      if (action === 'close') c.stage = 'closed';
      // A pending proposal must be reissued after escalation. Preserve its original
      // event for audit, but never surface withdrawn terms as a live agreement.
      if (action === 'escalate' && old.stage === 'offer') c.stage = 'review';
      if (['decline', 'reopen', 'close'].includes(action) ||
          (action === 'escalate' && old.stage === 'offer')) {
        c.author = '';
        c.proposal = '';
        c.amount = '';
      }
    }
    const file = input.file || '';
    check(
      typeof file === 'string' &&
        (!file ||
          (['message', 'create'].includes(action) &&
            file.length < 450000 &&
            /^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/=]+$/.test(file))),
    );
    const privateNote = action === 'note';
    const event = ref.collection(privateNote ? 'notes' : 'events').doc();
    const time = Date.now();
    if (action === 'schedule') {
      const deadline = updateDeadline(input.hours, time);
      if (!deadline || !text) throw new Invalid();
      c.nextUpdateAt = deadline;
      c.reminderDue = deadline;
    } else if (action === 'claim' && c.nextUpdateAt) {
      c.reminderDue = c.nextUpdateAt;
    } else if (['done','close','reopen'].includes(action) ||
               (action === 'message' && c.assigned === uid)) {
      delete c.nextUpdateAt;
      delete c.reminderDue;
    }
    tx.create(event, {
      ...(action === 'schedule' ? {nextUpdateAt:c.nextUpdateAt} : {}),
      time,
      by: uid,
      action,
      text,
      amount,
      currency,
      attachment: !!file,
    });
    if (file)
      tx.create(ref.collection('evidence').doc(event.id), { file, by: uid });
    if (!privateNote) {
      c.version++;
      c.updated = time;
      tx.set(ref, c);
      for (const recipient of new Set([...c.members, c.assigned])) {
        if (!recipient || recipient === uid) continue;
        const id = 'resolution_' + event.id;
        tx.set(
          db
            .collection('users')
            .doc(recipient)
            .collection('notifications')
            .doc(id),
          {
            id,
            kind: 'resolution',
            link: c.id,
            referenceId: c.id,
            read: false,
            createdAt: FieldValue.serverTimestamp(),
            titleRu: 'Центр урегулирования',
            titleEn: 'Resolution center',
            bodyRu: 'Обновление обращения',
            bodyEn: 'Case updated',
          },
        );
      }
    }
    return { id: c.id };
  });
}
export async function readCase(
  db: Firestore,
  uid: string,
  admin: boolean,
  id: string,
  file?: string,
) {
  check(valid(id));
  const ref = db.collection('resolutionCases').doc(id);
  const c = (await ref.get()).data() as CaseRow;
  if (!c || (!admin && !c.members.includes(uid))) throw new Invalid();
  const staff = admin && !c.members.includes(uid);
  if (file) {
    check(valid(file));
    const data = (await ref.collection('evidence').doc(file).get()).data();
    if (!data || (!staff && data.by !== uid)) throw new Invalid();
    return { file: data.file };
  }
  const events = [];
  for (const name of staff ? ['events', 'notes'] : ['events']) {
    for (const doc of (await ref.collection(name).get()).docs) {
      const e = doc.data();
      events.push({
        ...e,
        id: doc.id,
        attachment: e.attachment && (staff || e.by === uid),
        time: e.time,
      });
    }
  }
  return { row: c, events: events.sort((a, b) => a.time - b.time) };
}
export function registerResolution(app: Express) {
  // A warm instance polls; authenticated admin visits also catch up after idle periods.
  let busy=false;
  async function tick(){
    const db=ledgerDb();
    if(!db||busy)return;
    busy=true;
    try{
      const result=await deliverResolutionReminders(db,Date.now(),async uid=>{
        const user=await getAuth(getApp('ledger')).getUser(uid);
        return !user.disabled && user.emailVerified && isLedgerAdmin(user);
      });
      if(result.failed)console.warn('[resolution] reminder delivery failures',result.failed);
    } catch {console.warn('[resolution] reminder queue unavailable')}
    finally{busy=false}
  }
  setInterval(tick,5*60*1000).unref();
  app.post('/api/resolution', async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    try {
      const db = ledgerDb(),
        user = await requireUser(req);
      if (!db) return res.sendStatus(503);
      if (!user) return res.sendStatus(401);
      const admin = await isLedgerAdmin(user),
        uid = user.uid,
        b = req.body;
      if (b?.action === 'list') {
        if (admin) void tick();
        const all = db.collection('resolutionCases');
        const docs = await (
          admin ? all : all.where('members', 'array-contains', uid)
        ).get();
        return res.json({
          rows: docs.docs
            .map((d) => d.data())
            .sort((a, b) => b.updated - a.updated),
        });
      }
      if (b?.action === 'read')
        return res.json(await readCase(db, uid, admin, b.id, b.file));
      return res.json(await resolveCommand(db, uid, admin, b));
    } catch (e) {
      return res.sendStatus(e instanceof Invalid ? 409 : 503);
    }
  });
}
