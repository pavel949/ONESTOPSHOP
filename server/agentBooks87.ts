import { createHash } from 'node:crypto';
import type { Firestore, Transaction } from 'firebase-admin/firestore';
import type { BusinessReport, Movement } from './businessReport';
import { channelResult } from '../src/domain/channelResult';
import type { Journey } from './journey';
import { paymentReference } from '../src/domain/paymentReference';
export type Share87 = {
  key: string;
  partner: string;
  kind: 'agent' | 'operator';
  revision: number;
  amount: number;
  date: string;
  due: string;
  blocked: boolean;
  paid?: string;
  batch?: string;
};
export const hash87 = (s: string) =>
  createHash('sha256').update(s).digest('hex');
export const fingerprint = (rows: Share87[]) =>
  hash87(
    JSON.stringify(
      rows.map((r) => [
        r.key,
        r.partner,
        r.kind,
        r.revision,
        r.amount,
        r.date,
        r.due,
      ]),
    ),
  );
export async function agentBooks(
  db: Firestore,
  tx: Transaction,
  books: BusinessReport,
  moves?: Movement[],
) {
  const root = db.doc('businessOperations/' + books.destination);
  const channels = await tx.get(root.collection('channels').limit(5001));
  const transfers = await tx.get(root.collection('agentPayments').limit(5001));
  if (channels.size > 5000 || transfers.size > 5000) throw Error('limit');
  const index = new Map<string, typeof books.rows>();
  for (const row of books.rows) {
    const key = row.orderSource + '_' + row.orderId;
    const group = index.get(key) ?? [];
    group.push(row);
    index.set(key, group);
  }
  const terms = channels.docs.filter(
    (c) =>
      index.has(c.id) &&
      ['agent', 'operator'].includes(c.get('kind')) &&
      Number.isSafeInteger(c.get('revision')),
  );
  const history = new Map();
  for (let n = 0; n < terms.length; n += 150) {
    const refs = terms
      .slice(n, n + 150)
      .map((c) => c.ref.collection('history').doc(String(c.get('revision'))));
    for (const doc of await tx.getAll(...refs))
      history.set(doc.ref.parent.parent!.id, doc.data());
  }
  const shares = new Map<string, Share87>();
  const errors = new Set<string>();
  for (const c of channels.docs) {
    const t = c.data(),
      matches = index.get(c.id);
    if (
      !matches ||
      !['agent', 'operator'].includes(t.kind) ||
      t.basis === 'none'
    )
      continue;
    if (
      !history.get(c.id) ||
      !['kind', 'partner', 'amount', 'days', 'basis', 'revision', 'by'].every(
        (k) => t[k] === history.get(c.id)[k],
      ) ||
      t.at?.toMillis?.() !== history.get(c.id).at?.toMillis?.() ||
      matches.length !== 1 ||
      matches[0].review ||
      !t.at?.toDate ||
      !Number.isSafeInteger(t.amount) ||
      t.amount <= 0 ||
      t.amount > (t.basis === 'flat' ? 100000000 : 10000) ||
      typeof t.partner !== 'string' ||
      !Number.isInteger(t.days) ||
      t.days < 0 ||
      t.days > 365 ||
      !['gross', 'fee', 'flat'].includes(t.basis) ||
      !Number.isSafeInteger(t.revision) ||
      !/^[-\w]{1,128}$/.test(t.partner)
    ) {
      errors.add(c.id);
      continue;
    }
    const x = matches[0];
    const line = channelResult(
      { ...t, id: x.orderId, source: x.orderSource } as Journey,
      { report: { ...books, rows: matches }, costs: [], contracts: [] },
    );
    if (!line?.earned || !line.share || !x.date) continue;
    if (!Number.isSafeInteger(line.share) || line.share < 0) {
      errors.add(c.id);
      continue;
    }
    const date = [x.date, t.at.toDate().toISOString().slice(0, 10)].sort()[1];
    const due = new Date(Date.parse(date) + t.days * 86400000)
      .toISOString()
      .slice(0, 10);
    shares.set(c.id, {
      key: c.id,
      partner: t.partner,
      kind: t.kind,
      revision: t.revision,
      amount: line.share,
      date,
      due,
      blocked: !!x.payoutBlocked || x.dueUsd > 0 || x.state === 'queued',
    });
  }
  const markers = new Map();
  for (let i = 0; i < transfers.size; i += 150) {
    const refs = transfers.docs
      .slice(i, i + 150)
      .map((d) => db.doc('auditLog/offline_' + d.id));
    for (const d of await tx.getAll(...refs)) markers.set(d.id, d.data());
  }
  const channelRefs = new Map(channels.docs.map((c) => [c.id, c]));
  for (const d of transfers.docs) {
    const p = d.data(),
      marker = markers.get('offline_' + d.id);
    const rows: Share87[] = Array.isArray(p.keys)
      ? p.keys.map((k: string) => shares.get(k))
      : [];
    if (
      !rows.length ||
      new Set(p.keys).size !== rows.length ||
      rows.some(
        (r) =>
          !r ||
          r.partner !== p.partner ||
          r.kind !== p.kind ||
          r.paid ||
          r.blocked ||
          r.date > p.day ||
          channelRefs.get(r.key)?.get('agentPayment') !== d.id,
      ) ||
      p.currency !== 'USD' ||
      p.destination !== books.destination ||
      p.attest !== true ||
      marker?.currency !== 'USD' ||
      marker.at?.toMillis?.() !== p.at?.toMillis?.() ||
      !paymentReference(p.reference) ||
      hash87(paymentReference(p.reference).replace(/ /g, '')) !== d.id ||
      !p.by ||
      !p.at?.toDate ||
      !/^20\d\d-\d\d-\d\d$/.test(p.day) ||
      !Number.isSafeInteger(p.amount) ||
      rows.reduce((s, r) => s + r.amount, 0) !== p.amount ||
      fingerprint(rows) !== p.digest ||
      marker?.action !== 'agent_payment' ||
      marker.destination !== books.destination ||
      marker.digest !== p.digest ||
      marker.amount !== p.amount ||
      marker.by !== p.by ||
      marker.day !== p.day
    ) {
      errors.add('batch/' + d.id.slice(0, 12));
      continue;
    }
    for (const row of rows) {
      row.paid = p.day;
      row.batch = d.id;
    }
    moves?.push({
      category: 'agent',
      amount: -p.amount,
      document: d.id,
      hash: d.id,
      day: p.day,
    });
  }
  for (const c of channels.docs)
    if (
      c.get('agentPayment') &&
      shares.get(c.id)?.batch !== c.get('agentPayment')
    )
      errors.add(c.id);
  return { shares: Array.from(shares.values()), errors: Array.from(errors) };
}
