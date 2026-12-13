import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import {
  initializeTestEnvironment,
  assertFails,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import {
  references,
  importReferences,
} from '../src/services/referenceCatalog.ts';
import {
  linkProject,
  fetchProjectLinks,
} from '../src/services/projectLinks.ts';
import { findCards } from '../src/data/bangGuide.ts';
test('complete Bang Tao records without implicit yields or bookable stock', () => {
  assert.equal(new Set(references.map((r) => r.id)).size, 19);
  assert.equal(findCards('homes', 'Sansiri').length, 1);
  assert.equal(findCards('homes', 'Rhom Bho').length, 3);
  for (const r of references) {
    assert.ok(!('projectedYield' in r) && !('ownerId' in r));
    assert.ok(r.galleryImages.every((file) => existsSync('public' + file)));
    if (r.section === 'homes') {
      assert.equal(r.residentialBuildings.length, r.projectSpecs.buildings);
      assert.ok(
        r.amenities.length && r.nearby.length && r.coordinates && r.developerId,
      );
    } else if (r.section === 'flowers')
      assert.ok(
        !r.supplierId &&
          !r.businessPhone &&
          !r.website &&
          !r.source &&
          r.priceTHB &&
          r.currency === 'THB' &&
          r.composition.length,
      );
    else assert.ok(r.openingHours && r.cuisine.length);
  }
});
test('verified administrator imports once, other users cannot import or replace', async () => {
  assert.match(process.env.FIRESTORE_EMULATOR_HOST || '', /^127\.0\.0\.1:\d+$/);
  const env = await initializeTestEnvironment({
    projectId: 'demo-reference76',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
  try {
    await env.withSecurityRulesDisabled(async (c) =>
      setDoc(doc(c.firestore(), 'admins', 'staff76'), { active: true }),
    );
    const user = (id) =>
      env
        .authenticatedContext(id, {
          email: id + '@example.test',
          email_verified: true,
        })
        .firestore();
    const staff = user('staff76');
    const first = references[0];
    const path = 'destinationReferences/' + first.id;
    await assertFails(setDoc(doc(user('buyer76'), path), first));
    assert.equal(await importReferences(staff), 24);
    assert.equal(await importReferences(staff), 0);
    for (const row of references)
      assert.deepEqual(
        (await getDoc(doc(staff, 'destinationReferences', row.id))).data(),
        row,
      );
    await assertFails(updateDoc(doc(staff, path), { mode: 'bookable' }));
    // Synthetic tenure and deal mode are used only in the emulator.
    const homes = references.filter((r) => r.section === 'homes');
    for (const residence of homes) {
      await linkProject(staff, residence.id, residence.id, {
        ownerId: 'staff76',
        ownershipType: 'leasehold',
        dealMode: 'buy_new',
      });
      const property = (
        await getDoc(doc(staff, 'properties', residence.id))
      ).data();
      assert.deepEqual(property.unitSummaries, []);
      assert.equal(property.minSalePrice, 0);
      assert.equal(property.area, residence.area);
      assert.equal(property.propertyClass, residence.propertyClass);
      assert.equal(
        property.developerId,
        residence.developerRole === 'operator'
          ? undefined
          : residence.developerId,
      );
      const labels = residence.residentialBuildings.filter((b) => b.label);
      for (const [i, building] of labels.entries()) {
        const ref = doc(
          staff,
          'properties',
          residence.id,
          'buildings',
          'building_' + (i + 1),
        );
        assert.equal((await getDoc(ref)).get('name'), building.label);
      }
    }
    const links = await fetchProjectLinks(
      env.unauthenticatedContext().firestore(),
    );
    assert.equal(Object.keys(links).length, homes.length);
    assert.ok(
      homes.every(
        (h) => links[h.id].propertyId === h.id && !links[h.id].completed,
      ),
    );
  } finally {
    await env.cleanup();
  }
});
