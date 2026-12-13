import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { initializeApp as clientApp, deleteApp as close } from 'firebase/app';
import {
  connectFirestoreEmulator,
  getFirestore as store,
  doc,
  getDocFromServer,
  setDoc,
  serverTimestamp,
  terminate,
} from 'firebase/firestore';
import {
  connectAuthEmulator,
  signInWithEmailAndPassword,
  getAuth as auth,
} from 'firebase/auth';
import {
  savePortfolioRate,
  type PortfolioRate,
} from '../src/services/portfolioRates';

test('portfolio edit is atomic, owner-scoped, conflict-aware and preserves blocked days', async () => {
  const { FIRESTORE_EMULATOR_HOST: fs, FIREBASE_AUTH_EMULATOR_HOST: as } =
    process.env;
  assert.match(fs ?? '', /^127\.0\.0\.1:\d+$/);
  assert.match(as ?? '', /^127\.0\.0\.1:\d+$/);
  const projectId = 'demo-onestop',
    id = crypto.randomUUID();
  const admin = initializeApp({ projectId }, id),
    db = getFirestore(admin);
  const client = clientApp({ projectId, apiKey: 'demo' }, id);
  const api = store(client),
    accounts = auth(client);
  connectFirestoreEmulator(api, '127.0.0.1', Number(fs!.split(':')[1]));
  connectAuthEmulator(accounts, 'http://' + as, { disableWarnings: true });
  try {
    const email = id + '@example.test',
      password = crypto.randomUUID();
    const { uid } = await getAuth(admin).createUser({
      email,
      password,
      emailVerified: true,
    });
    await signInWithEmailAndPassword(accounts, email, password);
    const preset = doc(api, 'users', uid, 'rateSets', 'winter');
    const rule = {
      id: 'x',
      annual: true,
      startDate: '2030-12-01',
      endDate: '2031-01-31',
      nightlyThb: 4500.75,
    };
    await setDoc(preset, {
      name: 'Winter',
      rules: [rule],
      updatedAt: serverTimestamp(),
    });
    assert.deepEqual((await getDocFromServer(preset)).get('rules'), [rule]);
    const complete = {
      name: 'Deluxe',
      rules: [],
      bahtRate: { nightly: 4123.45, weekend: 5000 },
      bookingPolicy: { shortCancellation: 'moderate', longCancellation: 'strict', noticeDays: 0, cutoff: '14:30' },
      updatedAt: serverTimestamp(),
    };
    await setDoc(preset, complete);
    const stored = await getDocFromServer(preset);
    assert.deepEqual(stored.get('bahtRate'), complete.bahtRate);
    assert.deepEqual(stored.get('bookingPolicy'), complete.bookingPolicy);
    for (const key of ['bahtRate', 'bookingPolicy'] as const) {
      await assert.rejects(
        setDoc(preset, { ...complete, [key]: { ...complete[key], unitId: 'other' } }),
        /permission/i,
      );
    }
    await assert.rejects(
      setDoc(preset, { name: 'empty', rules: [], updatedAt: serverTimestamp() }),
      /permission/i,
    );

    await assert.rejects(
      getDocFromServer(doc(api, 'users', 'other', 'rateSets', 'winter')),
      /permission/i,
    );
    await assert.rejects(
      setDoc(preset, {
        name: 'Limit',
        rules: Array(366).fill(rule),
        updatedAt: serverTimestamp(),
      }),
      /permission/i,
    );
    const prior = [
      {
        id: 'hold',
        blocked: true,
        startDate: '2035-01-02',
        endDate: '2035-01-02',
      },
    ];
    const names = ['a', 'b', 'c'].map((k) => k + id);
    for (const name of names)
      await db.doc('properties/' + name).set({
        id: name,
        destinationId: 'phuket',
        ownerId: name === names[2] ? 'other' : uid,
        area: 'Kata',
        image: '',
        approvalStatus: 'approved',
        description: 'Synthetic',
        title: 'QA property',
        propertyClass: 'villa',
        dealModes: ['rent_short'],
        ownershipType: 'freehold',
        minPricePerNight: 10,
        minPricePerMonth: 0,
        minSalePrice: 0,
        occupancyRate: 0,
        adr: 0,
        rating: 0,
        amenities: [],
        unitSummaries: [{ unitId: 'A', pricePerNight: 10 }],
        managedByTeam: false,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
        rateCard: { dateOverrides: prior, cleaningFee: 12 },
      });
    const targets = names.map((id, i) => ({
      id,
      units: i ? ['A'] : [],
      prior,
    }));
    const cmd: PortfolioRate = {
      start: '2035-01-01',
      checkout: '2035-01-05',
      amount: 3555.25,
      currency: 'THB',
      destination: 'phuket',
      targets,
    };
    await assert.rejects(savePortfolioRate(api, cmd), {
      code: 'permission-denied',
    });
    const read = async (i: number) =>
      (await db.doc('properties/' + names[i]).get()).get('rateCard');
    assert.deepEqual((await read(0)).dateOverrides, prior);
    cmd.targets = targets.slice(0, 2);
    await assert.rejects(
      savePortfolioRate(api, { ...cmd, amount: 12.345 }),
      /invalid/,
    );
    await assert.rejects(
      savePortfolioRate(api, {
        ...cmd,
        targets: [targets[0], { ...targets[1], units: ['deleted'] }],
      }),
      /stale/,
    );
    assert.deepEqual((await read(0)).dateOverrides, prior);
    await savePortfolioRate(api, cmd);
    await assert.rejects(savePortfolioRate(api, cmd), /stale/);
    for (const i of [0, 1]) {
      const card = await read(i);
      assert.equal(card.cleaningFee, 12);
      assert.equal(card.dateOverrides.length, 2);
      assert.deepEqual(card.dateOverrides[0], prior[0]);
      assert.equal(card.dateOverrides[1].unitId, i ? 'A' : undefined);
      assert.equal(card.dateOverrides[1].nightlyThb, 3555.25);
      assert.equal(card.dateOverrides[1].endDate, '2035-01-04');
    }
  } finally {
    await terminate(api);
    await close(client);
    await deleteApp(admin);
  }
});
