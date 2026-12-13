import {
  commercial,
  activeSeller,
  salesCommand,
  SalesError,
} from './salesDesk';
import type { Express } from 'express';
import { createHash } from 'node:crypto';
import {
  FieldPath,
  FieldValue,
  type Firestore,
  type Transaction,
  type DocumentData,
} from 'firebase-admin/firestore';
import { isLedgerAdmin, ledgerDb, requireUser } from './ledger';
import { clientIp, createRateLimiter } from './security';

class TaskFailure extends Error {
  constructor(public status: number) {
    super('Task request rejected');
  }
}
function check(ok: unknown, status = 400): asserts ok {
  if (!ok) throw new TaskFailure(status);
}
const valid = (v: unknown): v is string =>
  typeof v === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(v);
const digest = (v: unknown) =>
  createHash('sha256').update(JSON.stringify(v)).digest('hex');
const stages = ['bookings', 'serviceTickets', 'directOrders'];
const transitions: Record<string, string[]> = {
  assigned: ['working', 'blocked'],
  working: ['blocked', 'submitted'],
  blocked: ['working'],
  submitted: [],
};
const closed = (s: string) => s === 'cancelled' || s === 'done';
const grantValid = (
  s: DocumentData | undefined,
  destination: string,
  role = 'operator',
) =>
  s?.active === true &&
  s.role === role &&
  s.destinationId === destination &&
  s.expiresAt?.toMillis?.() > Date.now() &&
  typeof s.email === 'string';
function text(v: unknown, max: number) {
  check(typeof v === 'string' && v.trim().length <= max);
  return v.trim();
}
function deadline(v: unknown) {
  check(
    typeof v === 'string' &&
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00\.000Z$/.test(v) &&
      Date.parse(v) > Date.now() &&
      new Date(v).toISOString() === v,
  );
  return v;
}
async function readSource(
  db: Firestore,
  tx: Transaction,
  source: string,
  sourceId: string,
  destination: string,
) {
  check(stages.includes(source) && valid(sourceId));
  const row = (await tx.get(db.doc(source + '/' + sourceId))).data();
  check(row, 404);
  let region = row.destinationId;
  if (!region && source === 'directOrders') {
    check(
      [
        'properties',
        'stays',
        'charters',
        'mobility',
        'catalogOfferings',
        'serviceProviders',
      ].includes(row.source) && valid(row.listingId),
      409,
    );
    const listing = (
      await tx.get(
        db.doc(
          (row.source === 'mobility' ? 'catalogOfferings' : row.source) +
            '/' +
            row.listingId,
        ),
      )
    ).data();
    check(listing?.ownerId && listing.ownerId === row.supplierId, 409);
    region = listing.destinationId;
  }
  check(region === destination, 409);
  check(
    typeof row.status === 'string' &&
      !['cancelled', 'refunded', 'rejected', 'expired'].includes(row.status) &&
      row.calendarDecision !== 'unavailable',
    409,
  );
  return String(row.stayTitle || row.providerName || row.title || '').slice(
    0,
    160,
  );
}
type Person = { uid: string; email?: string };
export async function businessCommand(
  db: Firestore,
  user: Person,
  input: Record<string, unknown>,
) {
  const { action, destination, cursor } = input;
  check(
    valid(destination) &&
      valid(user.uid) &&
      (cursor === undefined || valid(cursor)),
  );
  const tasks = db.collection('businessOperations/' + destination + '/tasks');
  return db.runTransaction(async (tx) => {
    const administrator = await isLedgerAdmin(user, tx);
    let dispatch = administrator;
    const staff = db.collection('businessStaff');
    if (!administrator) {
      const grant = (await tx.get(staff.doc(user.uid))).data();
      check(
        grant &&
          grant.email === user.email &&
          (!grant.uid || grant.uid === user.uid),
        403,
      );
      const combined = grantValid(grant, destination, 'sales_dispatcher');
      if (
        grantValid(grant, destination, 'sales') ||
        (combined && typeof action === 'string' && action.startsWith('sales'))
      )
        return salesCommand(db, tx, user.uid, destination, input, false);
      dispatch = combined || grantValid(grant, destination, 'dispatcher');
      check(dispatch || grantValid(grant, destination), 403);
    }
    if (
      administrator &&
      typeof action === 'string' &&
      action.startsWith('sales')
    )
      return salesCommand(db, tx, user.uid, destination, input, true);
    if (action === 'attention') {
      check(administrator, 403);
      const leads = input.kind === 'sales';
      check(leads || input.kind === 'tasks');
      const q = (
        leads
          ? db
              .collection('enquiries')
              .where('destinationId', '==', destination)
              .select('status', 'enquiryType')
          : tasks.select('status', 'due', 'assignedTo')
      )
        .orderBy(FieldPath.documentId())
        .limit(201);
      const page = await tx.get(cursor ? q.startAfter(cursor) : q);
      const rows = page.docs
        .slice(0, 200)
        .filter(
          (d) =>
            valid(d.id) &&
            (leads ? commercial(d.data()) : !closed(d.get('status'))),
        );
      const claims =
        leads && rows.length
          ? await tx.getAll(
              ...rows.map((d) =>
                db.doc('businessOperations/' + destination + '/sales/' + d.id),
              ),
            )
          : [];
      const items = rows.map((d, i) => {
        const row = leads ? claims[i].data() : d.data();
        return {
          id: d.id,
          status: d.get('status'),
          due: row?.due || '',
          person: leads ? row?.manager : row?.assignedTo,
        };
      });
      const ids = [...new Set(items.map((r) => r.person).filter(valid))];
      const team = ids.length
        ? await tx.getAll(...ids.map((k) => staff.doc(k)))
        : [];
      const live = new Set(
        team
          .filter((d) =>
            leads
              ? activeSeller(d.data(), destination)
              : grantValid(d.data(), destination),
          )
          .map((d) => d.id),
      );
      const now = Date.now();
      return {
        open: rows.length,
        rows: items.flatMap(({ id, status, due, person }) => {
          const reasons = [];
          if (!person) reasons.push('unassigned');
          else if (!live.has(person)) reasons.push('expired');
          if (person && !Number.isFinite(Date.parse(due)))
            reasons.push('unscheduled');
          if (Date.parse(due) <= now) reasons.push('late');
          if (status === 'blocked' || status === 'submitted')
            reasons.push(status);
          return reasons.length ? [{ id, due, reasons }] : [];
        }),
        cursor: page.size > 200 ? page.docs[199].id : null,
      };
    }
    if (action === 'orders') {
      const { source } = input;
      check(dispatch, 403);
      check(typeof source === 'string' && stages.includes(source));
      const query = db
        .collection(source)
        .where('destinationId', '==', destination)
        .orderBy(FieldPath.documentId())
        .limit(51);
      const page = await tx.get(cursor ? query.startAfter(cursor) : query);
      return {
        rows: page.docs
          .slice(0, 50)
          .filter(
            (d) =>
              !['cancelled', 'refunded', 'expired', 'rejected'].includes(
                d.get('status'),
              ) &&
              !d.get('directOrderId') &&
              d.get('calendarDecision') !== 'unavailable',
          )
          .map((d) => ({
            id: d.id,
            title: String(
              d.get('stayTitle') ||
                d.get('providerName') ||
                d.get('title') ||
                '',
            ).slice(0, 160),
          })),
        cursor: page.size > 50 ? page.docs[49].id : null,
      };
    }
    if (action === 'list') {
      const q = (dispatch ? tasks : tasks.where('assignedTo', '==', user.uid))
        .orderBy(FieldPath.documentId())
        .limit(51);
      if (input.focus !== undefined)
        check(administrator && valid(input.focus), 403);
      const page = await tx.get(
        valid(input.focus)
          ? q.where(FieldPath.documentId(), '==', input.focus)
          : cursor
            ? q.startAfter(cursor)
            : q,
      );
      const rows = page.docs.slice(0, 50).map((d) => {
        const {
          title,
          assignedTo,
          source,
          sourceId,
          subject,
          status,
          due,
          revision,
          note,
          assignedEmail,
        } = d.data();
        return {
          id: d.id,
          title,
          source,
          sourceId,
          subject,
          status,
          due,
          revision,
          note,
          ...(dispatch ? { assignedTo, assignedEmail } : {}),
        };
      });
      return { rows, cursor: page.size > 50 ? rows[49].id : null };
    }
    if (action === 'employees') {
      check(dispatch, 403);
      const q = staff
        .where('destinationId', '==', destination)
        .orderBy(FieldPath.documentId())
        .limit(101);
      const page = await tx.get(cursor ? q.startAfter(cursor) : q);
      return {
        rows: page.docs
          .slice(0, 100)
          .filter((d) => grantValid(d.data(), destination))
          .map((d) => ({ id: d.id, email: d.get('email') })),
        cursor: page.size > 100 ? page.docs[99].id : null,
      };
    }
    check(
      action === 'create' ||
        action === 'transition' ||
        action === 'change' ||
        action === 'history',
    );
    const creating = action === 'create';
    if (action !== 'transition') check(dispatch, 403);
    check(creating ? valid(input.requestId) : valid(input.id));
    const id = creating
      ? digest([user.uid, input.requestId])
      : String(input.id);
    const ref = tasks.doc(id),
      prev = (await tx.get(ref)).data();
    if (!creating) {
      check(prev && (dispatch || prev.assignedTo === user.uid), 403);
      if (action === 'history') {
        const events = await tx.get(
          ref.collection('events').orderBy('revision', 'desc').limit(50),
        );
        return {
          events: events.docs.map((d) => ({
            ...d.data(),
            at: d.get('at').toDate().toISOString(),
          })),
        };
      }
      check(prev.revision === input.revision && !closed(prev.status), 409);
    }
    const title = creating ? text(input.title, 160) : prev!.title;
    const note = text(input.note ?? '', 500);
    const source = creating ? input.source : prev!.source;
    const sourceId = creating ? input.sourceId : prev!.sourceId;
    const assignment = creating || action === 'change';
    const assignedTo = assignment ? input.assignedTo : prev!.assignedTo;
    check(
      title.length >= 3 &&
        valid(assignedTo) &&
        valid(sourceId) &&
        stages.includes(source),
    );
    const signature = digest([
      source,
      sourceId,
      title,
      assignedTo,
      input.due,
      note,
    ]);
    if (creating && prev) {
      check(prev.signature === signature, 409);
      return { id, duplicate: true };
    }
    const due = assignment ? deadline(input.due) : prev!.due;
    const status = assignment ? 'assigned' : input.status;
    check(typeof status === 'string');
    if (!assignment) {
      const current = prev!.status;
      const manager =
        dispatch &&
        prev!.assignedTo !== user.uid &&
        (status === 'cancelled' ||
          (current === 'submitted' &&
            (status === 'done' || status === 'working')));
      check(
        manager ||
          (!dispatch &&
            prev!.assignedTo === user.uid &&
            transitions[current]?.includes(status)),
        403,
      );
      if (
        ['blocked', 'submitted', 'cancelled'].includes(status) ||
        (current === 'submitted' && status === 'working')
      )
        check(note.length >= 3);
    }
    const subject =
      status === 'cancelled'
        ? prev!.subject
        : await readSource(db, tx, source, sourceId, destination);
    let assignedEmail = prev?.assignedEmail;
    if (assignment) {
      const grant = (await tx.get(staff.doc(assignedTo))).data();
      check(grantValid(grant, destination), 409);
      assignedEmail = grant!.email;
    }
    const revision = (prev?.revision ?? 0) + 1;
    const updatedAt = FieldValue.serverTimestamp();
    tx.set(
      ref,
      {
        source,
        sourceId,
        title,
        subject,
        assignedTo,
        assignedEmail,
        due,
        status,
        note: assignment ? note : note || prev!.note,
        revision,
        updatedAt,
        ...(creating
          ? { signature, createdAt: updatedAt, createdBy: user.uid }
          : {}),
      },
      { merge: true },
    );
    tx.create(ref.collection('events').doc(String(revision)), {
      action,
      revision,
      at: updatedAt,
      actor: user.uid,
      status,
      note,
      assignedTo,
      assignedEmail,
      due,
    });
    return { id, revision };
  });
}
export function registerBusinessTasks(app: Express) {
  app.post(
    '/api/business/tasks',
    createRateLimiter({ windowMs: 60000, max: () => 180, key: clientIp }),
    async (req, res) => {
      res.set('Cache-Control', 'private, no-store');
      try {
        const db = ledgerDb();
        if (!db) return res.sendStatus(503);
        const user = await requireUser(req);
        if (!user) return res.sendStatus(401);
        return res.json(await businessCommand(db, user, req.body ?? {}));
      } catch (error) {
        return res.sendStatus(
          error instanceof TaskFailure || error instanceof SalesError
            ? error.status
            : 503,
        );
      }
    },
  );
}
