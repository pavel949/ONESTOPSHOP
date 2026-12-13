import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  initializeTestEnvironment,
  assertFails,
} from '@firebase/rules-unit-testing';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  deleteDoc,
  type Firestore,
} from 'firebase/firestore';
import { initial, draft, totals, linked } from '../src/domain/crm106';
import { persist } from '../src/services/crm106';
const row = {
  userId: 'guest',
  destinationId: 'phuket',
  relatedBookingId: 'b',
} as any;
const deal = { ...draft(row, initial), amount: 150025 };
test('forecast excludes lost, won and foreign currency, links require exact client and region', () => {
  assert.deepEqual(
    totals(
      [
        deal,
        { ...deal, stage: 'lost' },
        { ...deal, stage: 'won' },
        { ...deal, currency: 'USD' },
      ],
      initial,
      'THB',
    ),
    { pipeline: 150025, forecast: 15003 },
  );
  assert.equal(
    linked(row, [{ ...row, id: 'b', userId: 'other' }], []).booking,
    undefined,
  );
  assert.equal(
    linked(
      row,
      [{ ...row, id: 'b' }],
      [
        {
          ...row,
          destinationId: 'bali',
          referenceId: 'b',
          billingType: 'rental',
        },
      ],
    ).bills.length,
    0,
  );
});
test('admin pipeline, client privacy, atomic audit and concurrent edits', async () => {
  assert.match(process.env.FIRESTORE_EMULATOR_HOST ?? '', /^127\.0\.0\.1:\d+$/);
  const env = await initializeTestEnvironment({
    projectId: 'demo-crm106',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
  try {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'admins', 'op'), { active: true });
      await setDoc(doc(db, 'enquiries', 'case'), row);
    });
    const session = (uid: string) =>
      env
        .authenticatedContext(uid, {
          email: uid + '@example.test',
          email_verified: true,
        })
        .firestore() as unknown as Firestore;
    const db = session('op'),
      guest = session('guest');
    await persist(db, 'op', 'crmPipelines', 'phuket', initial);
    await persist(db, 'op', 'crmClients', 'u_guest', {
      rev: 0,
      ...{
        uid: 'guest',
        kind: 'person',
        phone: '',
        email: '',
        company: '',
        name: 'Guest',
        roles: ['Гость', 'Агент'],
        tags: 'VIP',
        contact: 'Звонок',
        preferences: 'У моря',
      },
    });
    const manual = {
      rev: 0,
      uid: '',
      kind: 'company',
      name: 'Agency',
      email: 'office@example.test',
      phone: '',
      contact: '',
      tags: '',
      roles: ['Агент'],
      preferences: '',
      company: '',
    };
    const concurrent = await Promise.allSettled(
      ['a', 'b'].map((c) =>
        persist(db, 'op', 'crmClients', 'm_' + c.repeat(20), manual),
      ),
    );
    assert.equal(concurrent.filter((r) => r.status === 'fulfilled').length, 1);
    await assertFails(getDoc(doc(guest, 'crmClients', 'u_guest')));
    await assertFails(getDoc(doc(guest, 'crmOpportunities', 'case')));
    const save = (d: typeof deal) =>
      persist(db, 'op', 'crmOpportunities', 'case', d);
    await assert.rejects(save({ ...deal, userId: 'other' }));
    await assert.rejects(save({ ...deal, stage: 'lost' }));
    await assert.rejects(save({ ...deal, assigned: 'guest' }));
    await save({ ...deal, assigned: 'op' });
    const result = await Promise.allSettled([
      save({ ...deal, rev: 1, stage: 'won' }),
      save({ ...deal, rev: 1, stage: 'b' }),
    ]);
    assert.equal(result.filter((x) => x.status === 'fulfilled').length, 1);
    const history = await getDocs(
      collection(db, 'crmOpportunities', 'case', 'history'),
    );
    assert.equal(history.size, 2);
    await assertFails(deleteDoc(history.docs[0].ref));
    await assertFails(deleteDoc(doc(db, 'crmOpportunities', 'case')));
  } finally {
    await env.cleanup();
  }
});
