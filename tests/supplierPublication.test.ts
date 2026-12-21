/** Local Firestore emulator only. Fixture creation obeys production repository rules. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { assertFails, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import {
  collection, deleteDoc, doc, getDocFromServer, updateDoc, getDocsFromServer, query, serverTimestamp, setDoc, where, type Firestore,
} from 'firebase/firestore';
import { changePublication, type SupplierListing } from '../src/services/supplierPublication';
import { serviceOfferings, uniqueProviders } from '../src/domain/market';
import { federatedSearch } from '../src/utils/federatedSearch';
import type { CatalogOffering, CatalogVertical, ServiceProvider } from '../src/types';

test('supplier edits, moderation, public search, withdrawal and resubmission', async () => {
  const host = process.env.FIRESTORE_EMULATOR_HOST || '';
  assert.match(host, /^(127\.0\.0\.1|localhost):\d+$/);
  const env = await initializeTestEnvironment({ projectId: 'demo-onestop',
    firestore: { host: host.split(':')[0], port: Number(host.split(':')[1]), rules: readFileSync('firestore.rules', 'utf8') } });
  try {
    const stamp = Date.now();
    const member = (uid: string) => env.authenticatedContext(uid, {
      email_verified: true, email: uid + '@example.test',
    }).firestore() as unknown as Firestore;
    const ownerId = 'supplier' + stamp;
    const owner = member(ownerId);
    const stranger = member('other' + stamp);
    const admin = member('operator' + stamp);
    const publicDb = env.unauthenticatedContext().firestore() as unknown as Firestore;
    const category = { id: 'vertical' + stamp, group: 'services', isActive: true } as CatalogVertical;
    await env.withSecurityRulesDisabled(async c => {
      const db = c.firestore();
      await setDoc(doc(db, 'admins', 'operator' + stamp), { uid: 'operator' + stamp });
      await setDoc(doc(db, 'catalogVerticals', category.id), category);
    });

    for (const col of ['serviceProviders', 'catalogOfferings']) {
      const service = col === 'serviceProviders';
      const id = 'listing' + stamp;
      const get = async (db: Firestore) => (await getDocFromServer(doc(db, col, id))).data() as SupplierListing;
      const observable = async () => {
        const results = await getDocsFromServer(query(collection(publicDb, col), where('approvalStatus', '==', 'approved')));
        const values = results.docs.map(s => s.data());
        const providers = service ? uniqueProviders(values as ServiceProvider[], [], 'phuket') : [];
        const offerings = service ? [] : serviceOfferings(values as CatalogOffering[], [category], 'phuket');
        const visible = [...providers, ...offerings].find(s => s.id === id);
        const search = federatedSearch('New title', {
          providers, offerings, serviceIds: new Set(offerings.map(s => s.id)),
          complexes: [], stays: [], investments: [], charters: [], situations: [],
        }, { destinationId: 'phuket', isRu: false, perGroup: 100 });
        assert.equal(search.groups.services.find(hit => hit.id === id)?.priceUsd, visible?.priceAmount);
        return visible;
      };
      await setDoc(doc(owner, col, id), { id, ownerId, destinationId: 'phuket', approvalStatus: 'pending',
        createdAt: serverTimestamp(), updatedAt: serverTimestamp(), priceAmount: 100, description: 'Test only',
        ...(service ? { name: 'Test service', category: 'legal', verifiedBadge: false, rating: 0, priceRate: '$100 / Session' }
          : { title: 'Test visit', verticalId: category.id, subcategory: 'Test', area: 'Test area', pricingUnit: 'per_visit',
            durationLabel: '2 hours', capacity: 2, highlights: [], customAttributes: {}, managedByInHouseTeam: false, image: 'local://test' }),
      });
      const draft = await get(admin);
      assert.equal(await observable(), undefined);
      const edit = { type: 'edit' as const, title: 'New title', description: 'New description', priceAmount: 120 };
      await assert.rejects(changePublication(stranger, draft, edit));
      await assert.rejects(changePublication(owner, draft, { type: 'approve' }));
      await assert.rejects(changePublication(owner, draft, { ...edit, priceAmount: 0 }), /invalid/);
      await changePublication(owner, draft, edit);
      await assert.rejects(changePublication(admin, draft, { type: 'approve' }), /stale/);
      const edited = await get(admin);
      if (!service) {
        await env.withSecurityRulesDisabled(async c => setDoc(doc(c.firestore(), 'catalogVerticals', category.id), { ...category, isActive: false }));
        await assert.rejects(changePublication(admin, edited, { type: 'approve' }), /inactive/);
        await env.withSecurityRulesDisabled(async c => setDoc(doc(c.firestore(), 'catalogVerticals', category.id), category));
      }
      await changePublication(admin, edited, { type: 'approve' });
      const live = await get(owner);
      assert.equal((await observable())?.priceAmount, 120);
      if ('name' in live) {
        assert.equal(live.priceRate, '$120 / Session');
        assert.equal(live.verifiedBadge, true);
      }
      await assert.rejects(changePublication(owner, live, edit), /invalid/);
      await assertFails(updateDoc(doc(owner, col, id), { priceAmount: 300, updatedAt: serverTimestamp() }));
      await assertFails(deleteDoc(doc(owner, col, id)));
      assert.equal((await observable())?.priceAmount, 120);
      await assert.rejects(changePublication(owner, live, { type: 'withdraw' }));
      await changePublication(admin, live, { type: 'withdraw' });
      assert.equal(await observable(), undefined);
      const withdrawn = await get(owner);
      assert.equal(withdrawn.approvalStatus, 'rejected');
      if ('name' in withdrawn) assert.equal(withdrawn.verifiedBadge, false);
      await changePublication(owner, withdrawn, { ...edit, priceAmount: 140 });
      const corrected = await get(owner);
      await assert.rejects(changePublication(stranger, corrected, { type: 'resubmit' }));
      await assertFails(updateDoc(doc(owner, col, id), { approvalStatus: 'pending', priceAmount: 1, updatedAt: serverTimestamp() }));
      await changePublication(owner, corrected, { type: 'resubmit' });
      await assert.rejects(changePublication(owner, corrected, { type: 'resubmit' }), /stale/);
      assert.equal((await get(owner)).approvalStatus, 'pending');
      assert.equal(await observable(), undefined);
      await changePublication(admin, await get(admin), { type: 'approve' });
      assert.equal((await observable())?.priceAmount, 140);
      console.log(col, 'PASS');
    }
  } finally {
    await env.cleanup();
  }
});

test('disabled or absent services cannot leak into public search through legacy default category IDs', () => {
  const row = { id: 'off', destinationId: 'phuket', verticalId: 'property_care', approvalStatus: 'approved' } as CatalogOffering;
  const vertical = { id: row.verticalId, group: 'services', isActive: false } as CatalogVertical;
  assert.deepEqual(serviceOfferings([row], [], 'phuket'), []);
  assert.deepEqual(serviceOfferings([row], [vertical], 'phuket'), []);
  assert.deepEqual(serviceOfferings([{ ...row, approvalStatus: 'rejected' }], [{ ...vertical, isActive: true }], 'phuket'), []);
});
