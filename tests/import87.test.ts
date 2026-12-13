import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import {
  doc,
  getDocFromServer,
  setDoc,
  type Firestore,
} from 'firebase/firestore';
import {
  planSupplierImport,
  supplierHeaders,
  supplierBatch,
  type SupplierScope,
} from '../src/domain/supplierImport';
import {
  commitSupplierImport,
  resumeSupplierImport,
} from '../src/services/supplierImport';
import {
  archivePublications,
  changePublication,
  type SupplierListing,
} from '../src/services/supplierPublication';
import type { CatalogVertical } from '../src/types';

test('87 resume creation and prices after response loss, archive only unchanged approved listings in one transaction', async () => {
  const addr = process.env.FIRESTORE_EMULATOR_HOST || '';
  assert.match(addr, /^127\.0\.0\.1:\d+$/);
  const env = await initializeTestEnvironment({
    projectId: 'demo-onestop',
    firestore: {
      host: '127.0.0.1',
      port: Number(addr.split(':')[1]),
      rules: readFileSync('firestore.rules', 'utf8'),
    },
  });
  try {
    const uid = 'merchant' + Date.now(),
      destinationId = 'phuket';
    const account = (id: string) =>
      env
        .authenticatedContext(id, {
          email_verified: true,
          email: id + '@example.test',
        })
        .firestore() as unknown as Firestore;
    const db = account(uid),
      admin = account('op' + uid);
    const vertical = {
      id: 'v87',
      group: 'experiences',
      isActive: true,
      subcategories: ['Kayak'],
    } as CatalogVertical;
    const scope: SupplierScope = {
      uid,
      destinationId,
      listings: [],
      verticals: [vertical],
    };
    await env.withSecurityRulesDisabled(async (c) => {
      await setDoc(doc(c.firestore(), 'admins', 'op' + uid), { active: true });
      await setDoc(
        doc(c.firestore(), 'catalogVerticals', vertical.id),
        vertical,
      );
    });
    const raw = [
      supplierHeaders.service,
      ...Array.from(
        { length: 102 },
        (_, i) => 'Taxi ' + i + ',driver,15,per_hour,Airport ride',
      ),
    ].join('\n');
    const initial = await planSupplierImport('service', raw, scope, true);
    await commitSupplierImport(db, supplierBatch(initial), uid, destinationId);
    const next = await resumeSupplierImport(db, 'service', raw, scope);
    assert.equal(next.matched?.length, 100);
    assert.deepEqual(
      next.rows.map((r) => r.line),
      [102, 103],
    );
    const conflict = await resumeSupplierImport(
      db,
      'service',
      raw.replace('Taxi 0,driver,15', 'Taxi 0,driver,25'),
      scope,
    );
    assert.throws(() => supplierBatch(conflict));
    await commitSupplierImport(db, next, uid, destinationId);
    assert.equal(
      (await resumeSupplierImport(db, 'service', raw, scope)).rows.length,
      0,
    );
    await assert.rejects(
      resumeSupplierImport(account('unrelated'), 'service', raw, scope),
    );
    const tour =
      supplierHeaders.experience +
      '\nKayak Sunset,v87,Kayak,Patong,25,per_person,2h,5,Evening';
    const create = await planSupplierImport('experience', tour, scope);
    await commitSupplierImport(db, create, uid, destinationId);
    assert.deepEqual(
      (await resumeSupplierImport(db, 'experience', tour, scope)).matched,
      [2],
    );
    const id = next.rows[0].listing.id;
    const price = supplierHeaders.prices + '\nservice,' + id + ',15,20';
    const update = await resumeSupplierImport(db, 'prices', price, scope);
    await commitSupplierImport(db, update, uid, destinationId);
    assert.deepEqual(
      (await resumeSupplierImport(db, 'prices', price, scope)).matched,
      [2],
    );
    const refs = [
      doc(admin, 'serviceProviders', id),
      doc(admin, 'catalogOfferings', create.rows[0].listing.id),
    ];
    const read = async () =>
      Promise.all(
        refs.map(
          async (ref) =>
            (await getDocFromServer(ref)).data() as SupplierListing,
        ),
      );
    const pending = await read();
    for (const row of pending)
      await changePublication(admin, row, { type: 'approve' });
    const live = await read();
    await assert.rejects(archivePublications(db, live));
    await assert.rejects(
      archivePublications(admin, [live[0], pending[1]]),
      /stale/,
    );
    await assert.rejects(
      archivePublications(admin, [live[0], live[0]]),
      /duplicate/,
    );
    assert.ok((await read()).every((x) => x.approvalStatus === 'approved'));
    await archivePublications(admin, live);
    assert.ok((await read()).every((x) => x.approvalStatus === 'rejected'));
    await assert.rejects(archivePublications(admin, live), /stale/);
    for (const row of await read())
      await changePublication(admin, row, { type: 'resubmit' });
    assert.ok((await read()).every((x) => x.approvalStatus === 'pending'));
  } finally {
    await env.cleanup();
  }
});
