import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { assertFails, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDocFromServer, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { initLedger, ledgerDb } from '../server/ledger';
import { partnerStatus } from '../server/partnerStatus';
import { reviewRevision } from '../src/domain/partnerQueue';
import type { PartnerAccount } from '../src/types';

test('a pause applies to new work for one agreement and requires an audited admin decision to resume', async () => {
  const host = process.env.FIRESTORE_EMULATOR_HOST ?? '';
  assert.match(host, /^(127\.0\.0\.1|localhost):\d+$/);
  const projectId = process.env.LEDGER_PROJECT_ID = 'demo-onestop';
  const env = await initializeTestEnvironment({ projectId, firestore: {
    host: host.split(':')[0], port: Number(host.split(':')[1]), rules: readFileSync('firestore.rules', 'utf8'),
  } });
  assert.ok(initLedger());
  const db = ledgerDb()!;
  try {
    const partnerId = 'pa_' + Date.now();
    const ownerId = partnerId + '_supplier', adminId = partnerId + '_admin', clientId = partnerId + '_client';
    const member = (uid: string) => env.authenticatedContext(uid, { email_verified: true, email: uid + '@example.test' }).firestore();
    const client = member(clientId), admin = member(adminId);
    const account = db.doc('partnerAccounts/' + partnerId);
    const revision = async () => reviewRevision((await account.get()).data() as PartnerAccount);
    const command = (uid: string, action: string, expectedRevision = '', reason = '  Recheck licence  ') =>
      partnerStatus(db, { uid }, { partnerId, action, reason, expectedRevision });
    const now = new Date();
    const destinationId = 'phuket';
    await db.doc('admins/' + adminId).set({ active: true });
    await account.set({
      id: partnerId, status: 'approved', userId: ownerId, destinationId, track: 'service_provider',
      companyName: 'Partner', contactName: 'Contact', phone: '123456', email: 'a@example.test',
      districtsServed: [], calendarPreference: 'platform_owned', portfolioSummary: 'Service', unitOrServiceCount: 2,
      verificationTier: 'verified_partner', commissionOverridePct: 12, createdAt: now, updatedAt: now,
    });
    const details = {
      ownerId, destinationId, priceAmount: 100, description: 'Service', name: 'Service', category: 'legal',
      verifiedBadge: false, rating: 0, priceRate: '$100 / Session', createdAt: now, updatedAt: now,
    };
    const draft = partnerId + '_draft', unlinked = partnerId + '_other';
    await db.doc('serviceProviders/' + partnerId).set({ ...details, id: partnerId, approvalStatus: 'approved', partnerId });
    await db.doc('serviceProviders/' + draft).set({ ...details, id: draft, approvalStatus: 'pending', partnerId });
    await db.doc('serviceProviders/' + unlinked).set({ ...details, id: unlinked, approvalStatus: 'approved' });
    const stamp = () => ({ createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    const order = (id: string, providerId = partnerId) => setDoc(doc(client, 'serviceTickets', id), {
      id, userId: clientId, providerId, providerOwnerId: ownerId, providerName: 'Service',
      destinationId, category: 'legal', clientName: 'Buyer', status: 'pending', dateScheduled: '2030-01-01', price: 100, ...stamp(),
    });
    const ask = () => setDoc(doc(client, 'enquiries', partnerId), {
      id: partnerId, userId: clientId, destinationId, serviceId: partnerId, enquiryType: 'service_enquiry',
      subjectTitle: 'Service', clientName: 'Buyer', clientEmail: 'buyer@example.test', clientPhone: '',
      message: 'Request', recipientEmail: 'company@example.test', recipientWhatsApp: '12345', status: 'new', ...stamp(),
    });
    const publish = () => updateDoc(doc(admin, 'serviceProviders', draft), { approvalStatus: 'approved', updatedAt: serverTimestamp() });
    const bypass = (status: string) => updateDoc(doc(admin, 'partnerAccounts', partnerId), { status, updatedAt: serverTimestamp() });
    await order(partnerId);
    const oldTicket = db.doc('serviceTickets/' + partnerId);
    await oldTicket.update({ status: 'accepted' });
    const saved = (await oldTicket.get()).data();
    const first = await revision();
    await assertFails(bypass('suspended'));
    assert.equal((await command(ownerId, 'suspend', first)).status, 403);
    assert.equal((await command(adminId, 'suspend', first, '  ')).status, 400);
    assert.equal((await command(adminId, 'reactivate', first)).status, 409);
    const attempts = await Promise.all([command(adminId, 'suspend', first), command(adminId, 'suspend', first)]);
    assert.deepEqual(attempts.map(r => r.status).sort(), [200, 409]);
    await assertFails(bypass('approved'));
    await assertFails(order(draft));
    await assertFails(ask());
    await assertFails(publish());
    await order(unlinked, unlinked);
    assert.equal((await getDocFromServer(doc(client, 'serviceTickets', partnerId))).get('status'), 'accepted');
    assert.deepEqual((await oldTicket.get()).data(), saved);
    assert.equal((await command(adminId, 'reactivate', first)).status, 409);
    const paused = await revision();
    await db.doc('admins/' + adminId).update({ active: false });
    assert.equal((await command(adminId, 'reactivate', paused)).status, 403);
    await db.doc('admins/' + adminId).update({ active: true });
    assert.equal((await command(adminId, 'reactivate', paused, 'Licence renewed')).status, 200);
    assert.equal((await account.get()).get('commissionOverridePct'), 12);
    const history = await command(adminId, 'history');
    assert.ok('entries' in history && history.entries);
    assert.deepEqual(history.entries.map(e => [e.status, e.reason]), [['approved', 'Licence renewed'], ['suspended', 'Recheck licence']]);
    assert.equal((await command(ownerId, 'history')).status, 403);
    await assertFails(getDocFromServer(doc(member(ownerId), 'partnerAccounts', partnerId, 'statusHistory', history.entries[0].id)));
    await publish();
    await order(draft);
    await ask();
  } finally {
    await env.cleanup();
    await db.terminate();
  }
});
