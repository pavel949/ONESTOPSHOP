import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { ref, uploadBytes, getBytes } from 'firebase/storage';

let env: RulesTestEnvironment;
const pdf = new Uint8Array([37, 80, 68, 70]);

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-onestop',
    storage: { rules: readFileSync('storage.rules', 'utf8'), host: '127.0.0.1', port: 9199 },
  });
});
after(() => env.cleanup());

const user = (uid: string) => env.authenticatedContext(uid, { email_verified: true }).storage();

test('owner uploads and reads own KYC file; others cannot', async () => {
  const path = 'users/alice/kyc/passport/1_pass.pdf';
  await assertSucceeds(uploadBytes(ref(user('alice'), path), pdf, { contentType: 'application/pdf' }));
  await assertSucceeds(getBytes(ref(user('alice'), path)));
  await assertFails(getBytes(ref(user('bob'), path)));
  await assertFails(uploadBytes(ref(user('bob'), 'users/alice/kyc/x/2.pdf'), pdf, { contentType: 'application/pdf' }));
});

test('wrong type and unverified email are refused', async () => {
  await assertFails(uploadBytes(ref(user('alice'), 'users/alice/kyc/x/a.exe'), pdf, { contentType: 'application/x-msdownload' }));
  const unverified = env.authenticatedContext('carol', { email_verified: false }).storage();
  await assertFails(uploadBytes(ref(unverified, 'users/carol/kyc/x/a.pdf'), pdf, { contentType: 'application/pdf' }));
});

test('listing photos: images only, public read', async () => {
  const path = 'listings/alice/prop1/1_cover.jpg';
  await assertSucceeds(uploadBytes(ref(user('alice'), path), pdf, { contentType: 'image/jpeg' }));
  await assertSucceeds(getBytes(ref(env.unauthenticatedContext().storage(), path)));
  await assertFails(uploadBytes(ref(user('alice'), 'listings/alice/prop1/doc.pdf'), pdf, { contentType: 'application/pdf' }));
  await assertFails(uploadBytes(ref(user('bob'), 'listings/alice/prop1/2.jpg'), pdf, { contentType: 'image/jpeg' }));
});

test('supplier attachments and unlisted prepared photos deny direct client access', async () => {
  for (const path of ['supplier-files/private.pdf', 'supplier-listing-media/admin/draft/photo.jpg']) {
    await env.withSecurityRulesDisabled(async ctx => {
      await uploadBytes(ref(ctx.storage(), path), pdf, { contentType: 'application/pdf' });
    });
    await assertFails(getBytes(ref(env.unauthenticatedContext().storage(), path)));
    await assertFails(getBytes(ref(user('admin'), path)));
    await assertFails(uploadBytes(ref(user('admin'), path), pdf, { contentType: 'application/pdf' }));
  }
});
