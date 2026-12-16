import {restoreCart,syncCart} from '../src/cartSync';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  initializeTestEnvironment,
  assertFails,
} from '@firebase/rules-unit-testing';
import {
  serverTimestamp,
  query,
  where,
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  deleteDoc,
  type Firestore,
} from 'firebase/firestore';
import { initial, draft, totals, linked } from '../src/domain/crm';
import { persist } from '../src/services/crm';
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
      await setDoc(doc(db, 'bookings', 'b'), row);
      await setDoc(doc(db, 'serviceTickets', 's'), row);
      await setDoc(doc(db, 'bookings', 'foreign'), {
        ...row,
        userId: 'someone',
      });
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
    const first=[{id:'a',quantity:1}];
    await env.withSecurityRulesDisabled(async ctx=>{await setDoc(doc(ctx.firestore(),'users/guest/cart/current'),{lines:first,updatedAt:new Date(0)})});
    await assert.rejects(syncCart(guest,'guest',first),/another device/);
    assert.deepEqual(await restoreCart(guest,'guest'),[]);
    await syncCart(guest,'guest',[],first);
    await syncCart(guest,'guest',[{quantity:1,id:'a'}]);
    await assert.rejects(syncCart(guest,'guest',[],[{id:'b'}]),/another device/);
    await assert.rejects(syncCart(db,'guest',first,[]),/permission/i);
    await syncCart(guest,'guest',first,[]);
    await assert.rejects(syncCart(guest,'guest',first),/another device/);
    const campaignRef = doc(db, 'crmCampaigns', 'a'.repeat(20));
    const campaign = {
      destinationId: 'phuket',
      state: 'draft',
      rev: 0,
      title: 'Test',
      body: 'Test',
      role: '',
      tag: '',
      status: '',
      path: '/',
    };
    await persist(db, 'op', 'crmCampaigns', campaignRef.id, campaign);
    const sub = doc(guest, 'crmSubscriptions', 'guest');
    await assertFails(
      setDoc(doc(db, sub.path), { enabled: true, updated: serverTimestamp() }),
    );
    await setDoc(sub, { enabled: true, updated: serverTimestamp() });
    const consent = (await getDoc(sub)).get('updated');
    const offer = doc(db, sub.path, 'offers', campaignRef.id);
    const payload = {
      caseId: 'case',
      editor: 'op',
      sent: serverTimestamp(),
      consent,
      title: 'Test',
      body: 'Test',
      path: '/',
    };
    await assertFails(setDoc(offer, payload));
    await persist(db, 'op', 'crmCampaigns', campaignRef.id, {
      ...campaign,
      rev: 1,
      state: 'active',
    });
    await assertFails(setDoc(offer, { ...payload, path: '//example.com' }));
    await setDoc(offer, payload);
    await assertFails(setDoc(offer, payload));
    const inbox = query(
      collection(sub, 'offers'),
      where('consent', '==', consent),
    );
    assert.equal((await getDocs(inbox)).size, 1);
    await assertFails(getDoc(doc(session('other'), offer.path)));
    await setDoc(sub, { enabled: false, updated: serverTimestamp() });
    await assertFails(getDocs(inbox));
    await persist(db, 'op', 'crmCampaigns', campaignRef.id, {
      ...campaign,
      rev: 2,
      state: 'closed',
    });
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
    const handoff = { supplier:'demo', outcome:'requested' as const, details:'Phone', expires:'2031-04-11' };
    await assert.rejects(save({...deal,handoff:{...handoff,supplier:''}}));
    await save({ ...deal, assigned: 'op',handoff });
    await assertFails(getDoc(doc(guest,'crmOpportunities','case')));
    const plan = {
      ...initial,
      rev: 1,
      order: [...initial.order, 'e'],
      e: { title: 'Договор', chance: 95 },
      fields: { x: 'Рейс' },
    };
    await persist(db, 'op', 'crmPipelines', 'phuket', plan);
    const direct = {
      ...deal,
      stage: 'e',
      fields: { x: 'F1' },
      contactId: 'u_guest',
      subject: 'Аренда виллы',
    };
    await persist(
      db,
      'op',
      'crmOpportunities',
      'manual_' + 'a'.repeat(20),
      direct,
    );
    const add = (kind: string, order: string, id = 'case') =>
      setDoc(doc(db, 'crmOrderLinks', kind + '_' + order), {
        order,
        kind,
        deal: id,
        destinationId: 'phuket',
        updated: serverTimestamp(),
        editor: 'op',
      });
    await add('bookings', 'b');
    await add('serviceTickets', 's');
    await assertFails(add('bookings', 'foreign'));
    await assertFails(add('bookings', 'b', 'manual_' + 'a'.repeat(20)));
    await assertFails(getDoc(doc(guest, 'crmOrderLinks', 'bookings_b')));
    const result = await Promise.allSettled([
      save({ ...deal, rev: 1, stage: 'won' }),
      save({ ...deal, rev: 1, stage: 'b' }),
    ]);
    assert.equal(result.filter((x) => x.status === 'fulfilled').length, 1);
    const history = await getDocs(
      collection(db, 'crmOpportunities', 'case', 'history'),
    );
    assert.equal(history.size, 2);
    assert.deepEqual(history.docs.find(d=>d.data().rev===1)?.data().handoff,handoff);
    await assertFails(deleteDoc(history.docs[0].ref));
    await assertFails(deleteDoc(doc(db, 'crmOpportunities', 'case')));
  } finally {
    await env.cleanup();
  }
});
