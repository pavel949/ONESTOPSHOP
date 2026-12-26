/** Emulator-only independent acceptance. Run with firebase.direct-test.json, firestore+auth. */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { setTimeout as sleep } from 'node:timers/promises';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import { chromium, type Page } from 'playwright';
import { createServer } from 'vite';

assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8585');
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9595');
const projectId = 'demo-onestop';
const app = initializeApp({ projectId }, 'lifestyle-acceptance');
const db = getFirestore(app), auth = getAuth(app);
const api = 'http://127.0.0.1:3187', base = 'http://127.0.0.1:5387';
const stamp = Date.now().toString(), password = crypto.randomUUID();
const actors = { author: 'life_author_' + stamp, publisher: 'life_publisher_' + stamp, outsider: 'life_outsider_' + stamp, boss: 'life_boss_' + stamp };
const credentials = new Map<string, { email: string; password: string; token: string }>();
const server = spawn(process.execPath, ['--import', 'tsx', 'server.ts'], {
  env: { ...process.env, PORT: '3187', NODE_ENV: 'production', LEDGER_PROJECT_ID: projectId,
    STRIPE_SECRET_KEY: '', ALLOW_SIMULATED_PAYMENTS: 'false', PAYMENT_SIGNING_SECRET: crypto.randomUUID() },
  stdio: 'inherit',
});
let vite: Awaited<ReturnType<typeof createServer>> | undefined;
let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
const errors: string[] = [];
async function request(path: string, actor?: keyof typeof actors, body?: unknown) {
  return fetch(api + path, { method: body === undefined ? 'GET' : 'PUT', headers: {
    ...(actor ? { Authorization: 'Bearer ' + credentials.get(actor)!.token } : {}),
    ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
  }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
}
async function login(actor: keyof typeof actors, width: number): Promise<Page> {
  const page = await browser!.newPage({ viewport: { width, height: 900 }, serviceWorkers: 'block' });
  page.setDefaultTimeout(20000);
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.hostname === '127.0.0.1' && ['5387', '8585', '9595'].includes(url.port) ? route.continue() : route.abort();
  });
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(base + '/lifestyle/editorial?destination=phuket&lang=ru');
  await page.evaluate(async ({ email, password }) => {
    const sdk = await import('/src/firebase.ts' as string);
    if (sdk.auth.emulatorConfig?.port !== 9595) throw Error('Local Auth emulator required');
    await sdk.signInWithEmailAndPassword(sdk.auth, email, password);
  }, credentials.get(actor)!);
  return page;
}
try {
  for (let n = 0; n < 90; n++) {
    if (server.exitCode !== null) throw Error('Local API exited before readiness: ' + server.exitCode);
    try { if ((await fetch(api + '/api/health')).status < 500) break; } catch { /* starting */ }
    if (n === 89) throw Error('Local API did not start');
    await sleep(1000);
  }
  for (const [role, uid] of Object.entries(actors)) {
    const email = uid + '@example.test';
    await auth.createUser({ uid, email, password, emailVerified: true });
    if (role === 'boss') await db.doc('admins/' + uid).set({ email, active: true });
    else if (role !== 'outsider') await db.doc('editorGrants/' + uid).set({ uid, email, role, expiresAt: Timestamp.fromMillis(Date.now() + 86400000) });
    const signed = await fetch('http://127.0.0.1:9595/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password, returnSecureToken: true }),
    });
    assert.equal(signed.status, 200);
    credentials.set(role, { email, password, token: (await signed.json()).idToken });
  }
  assert.equal((await request('/api/editorial/lifestyle/phuket/articles')).status, 401);
  assert.equal((await request('/api/editorial/lifestyle/phuket/articles', 'outsider')).status, 403);
  assert.equal((await request('/api/editorial/lifestyle/bali/articles', 'author')).status, 403);
  const intakeBase='/api/editorial/lifestyle/phuket/event-intake';
  async function eventRequest(path:string,actor:keyof typeof actors|undefined,method:string,body?:unknown){
    return fetch(api+path,{method,headers:{...(actor?{Authorization:'Bearer '+credentials.get(actor)!.token}:{}),'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
  }
  const invite=(role:keyof typeof actors|undefined,action:string,id='')=>eventRequest('/api/partner-invites',role,'POST',{action,id,dest:'phuket',lane:'tours',lang:'ru',email:credentials.get('outsider')!.email,partnerId:'prt_'+'a'.repeat(64)});
  assert.equal((await invite('outsider','create')).status,403);
  const invitationId=(await (await invite('boss','create')).json()).id;
  assert.ok(invitationId);
  assert.equal((await invite('outsider','list')).status,403);
  assert.ok((await (await invite('boss','list')).json()).items.some((i:any)=>i.id===invitationId));
  assert.equal((await invite('boss','send',invitationId)).status,503);
  const invitationRef=db.doc('partnerInvitations/'+invitationId);
  assert.equal((await invite(undefined,'opened',invitationId)).status,200);
  assert.ok((await invitationRef.get()).get('opened'));
  await invite('author','started',invitationId);
  assert.equal((await invitationRef.get()).get('started'),undefined);
  await invite('outsider','started',invitationId);
  assert.ok((await invitationRef.get()).get('started'));
  await invite('outsider','submitted',invitationId);
  assert.equal((await invitationRef.get()).get('submitted'),undefined);
  const fixturePartner=db.doc('partnerAccounts/prt_'+'a'.repeat(64));
  await fixturePartner.set({userId:actors.outsider,companyName:'Test Tours',track:'experience_operator',portfolioSummary:'[Tours] Test',destinationId:'phuket',status:'pending'});
  await invite('outsider','submitted',invitationId);
  assert.equal((await invitationRef.get()).get('partnerId'),fixturePartner.id);
  assert.equal((await fixturePartner.get()).get('status'),'pending');
  await fixturePartner.delete();await invitationRef.delete();
  const revoked=(await (await invite('boss','create')).json()).id;
  await invite('boss','revoke',revoked);await invite(undefined,'opened',revoked);
  assert.equal((await db.doc('partnerInvitations/'+revoked).get()).get('opened'),undefined);
  await db.doc('partnerInvitations/'+revoked).delete();
  console.log('PASS admin invitation, verified identity, application association and revocation without email or privilege changes');
  const fixtureSource={name:'Acceptance fixture',url:'https://example.test/events',permission:'Synthetic test only',enabled:true};
  const fixtureEvent={locale:'en',title:'Acceptance workshop '+stamp,summary:'Synthetic acceptance fixture',venue:'Test hall',area:'Bang Tao',startsAt:'2099-12-26T10:00:00+07:00',endsAt:'2099-12-26T11:00:00+07:00',url:'https://example.test/events/workshop',tags:['family','free','event:workshop']};
  assert.equal((await eventRequest(intakeBase+'/sources/'+stamp,'outsider','PUT',fixtureSource)).status,403);
  assert.equal((await eventRequest(intakeBase+'/sources/'+stamp,'boss','PUT',fixtureSource)).status,200);
  assert.equal((await eventRequest('/api/lifestyle/phuket/event-intake/submissions',undefined,'POST',fixtureEvent)).status,401);
  const submitted=await eventRequest('/api/lifestyle/phuket/event-intake/submissions','outsider','POST',fixtureEvent);
  assert.equal(submitted.status,200);
  const sid=(await submitted.json()).id;
  assert.equal((await eventRequest(intakeBase+'/submissions','outsider','GET')).status,403);
  assert.equal((await eventRequest(intakeBase+'/submissions/'+sid,'boss','POST',{action:'accept'})).status,200);
  const dup=await eventRequest(intakeBase+'/import','boss','POST',{sourceId:stamp,events:[fixtureEvent]});
  assert.equal(dup.status,200);const imported=(await dup.json()).results[0];assert.equal(imported.status,'existing');
  const unpublished=await request('/api/lifestyle/phuket/articles?lang=en&section=events&eventDate=2099-12-26&q='+stamp);
  assert.equal((await unpublished.json()).articles.length,0);
  const eventDraft=(await db.doc('lifestyleBooks/phuket/drafts/'+imported.id).get()).data()!;
  const publication=await request('/api/editorial/lifestyle/phuket/articles/'+imported.id,'boss',{
    expectedRevision:1,action:'publish',content:{...eventDraft.content,checkedAt:new Date(Date.now()+7*3600000).toISOString().slice(0,10)}});
  assert.equal(publication.status,200,await publication.text());
  const upcoming=await request('/api/lifestyle/phuket/articles?lang=en&section=events&eventDate=2099-12-26&family=1&free=1&eventCategory=event%3Aworkshop');
  assert.equal(upcoming.status,200);assert.ok((await upcoming.json()).articles.some((a:any)=>a.id===imported.id));
  const watched={...fixtureEvent,externalId:'acceptance-'+stamp};
  const snapshot={sourceId:stamp,events:[watched]};
  assert.equal((await eventRequest(intakeBase+'/snapshot','outsider','POST',snapshot)).status,403);
  assert.equal((await eventRequest(intakeBase+'/watch','author','GET')).status,403);
  const observed=await eventRequest(intakeBase+'/snapshot','boss','POST',snapshot);
  assert.equal(observed.status,200);assert.equal((await observed.json()).existing,1);
  const revised=await eventRequest(intakeBase+'/snapshots','boss','POST',[{sourceId:stamp,events:[{...watched,cost:'500 THB'}]}]);
  assert.equal(revised.status,200);assert.equal((await revised.json()).results[0].changed,1);
  const watch=await eventRequest(intakeBase+'/watch','boss','GET');
  const alert=(await watch.json()).alerts.find((a:any)=>a.articleId===imported.id);
  assert.ok(alert);assert.equal(alert.reason,'changed');
  assert.equal((await db.doc('lifestyleBooks/phuket/published/'+imported.id).get()).get('content.cost'),undefined);
  console.log('PASS approved source snapshot, private change alert and unchanged published article');
  const seed = spawn(process.execPath, ['--import', 'tsx', 'scripts/seedLifestyleIssue.ts'], { stdio: 'inherit', env: { ...process.env, GCLOUD_PROJECT: projectId } });
  assert.equal(await new Promise(resolve => seed.on('exit', resolve)), 0);
  for (const destination of ['phuket','bali']) {
    const listing = await request('/api/lifestyle/' + destination + '/articles');
    assert.equal(listing.status, 200);
    const articles = (await listing.json()).articles;
    assert.ok(articles.length >= 4);
    assert.ok(articles.every((a: any) => a.destination === destination && a.status === 'published'));
    for (const locale of ['ru','en']) {
      const article = articles.find((a: any) => a.locale === locale);
      assert.ok(article, destination + ' ' + locale);
      const htmlResponse = await fetch(api + '/lifestyle/' + destination + '/articles/' + article.slug + '?lang=' + locale);
      assert.equal(htmlResponse.status, 200);
      const html = await htmlResponse.text();
      assert.ok(html.includes(article.title));
      assert.match(html, /rel=["']canonical["']/);
      assert.ok(html.includes('Article'));
    }
  }
  const unknown = await fetch(api + '/lifestyle/phuket/articles/does-not-exist');
  assert.equal(unknown.status, 404);
  assert.match(unknown.headers.get('x-robots-tag') || '', /noindex/);
  console.log('PASS actual emulator seed, RU/EN destination isolation, direct SSR/metadata and unknown404');
  vite = await createServer({ cacheDir: tmpdir()+'/lifestyle-acceptance-vite', server: { hmr: false, watch: null, host: '127.0.0.1', port: 5387, strictPort: true, proxy: { '/api': { target: api } } }, plugins: [{
    name: 'lifestyle-emulator-only', enforce: 'pre', transform(code, id) {
      if (!id.endsWith('/src/firebase.ts')) return;
      const local = code.replace('initializeApp(firebaseConfig)', "initializeApp({projectId:'demo-onestop',apiKey:'demo',appId:'demo'})")
        .replace('getFirestore(app, firebaseConfig.firestoreDatabaseId)', "getFirestore(app);connectFirestoreEmulator(db,'127.0.0.1',8585)")
        .replace('getAuth(app);', "getAuth(app);connectAuthEmulator(auth,'http://127.0.0.1:9595',{disableWarnings:true});");
      assert.ok(local.includes('8585') && local.includes('9595'));
      return local + "\nimport {connectFirestoreEmulator} from 'firebase/firestore';import {connectAuthEmulator,signInWithEmailAndPassword,signOut} from 'firebase/auth';export {signInWithEmailAndPassword,signOut};";
    },
  }] });
  await vite.listen();
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const eventAdmin=await login('boss',390);
  await eventAdmin.getByRole('button',{name:'Афиша',exact:true}).click();
  await eventAdmin.getByRole('heading',{name:'Актуальность событий',exact:true}).waitFor();
  const alertCard=eventAdmin.locator('article').filter({hasText:fixtureEvent.title}).filter({hasText:'500 THB'});
  await alertCard.getByRole('button',{name:'Зафиксировать редакционное решение',exact:true}).waitFor();
  assert.ok(await eventAdmin.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Events desk must fit mobile');
  eventAdmin.once('dialog',d=>void d.accept('Checked synthetic source; test only'));
  await Promise.all([eventAdmin.waitForResponse(r=>r.url().includes('/watch/'+alert.id+'/review')&&r.status()===200),alertCard.getByRole('button',{name:'Зафиксировать редакционное решение',exact:true}).click()]);
  await alertCard.waitFor({state:'detached'});
  await eventAdmin.close();
  console.log('PASS mobile event monitoring desk and editorial decision');
  for (const width of [360, 390, 1440]) {
    const id = 'acceptance-' + stamp + '-' + width, title = 'Synthetic editorial ' + width;
    const path = '/api/editorial/lifestyle/phuket/articles/' + id;
    const content = { locale: 'en', slug: id, title, summary: 'Emulator fixture only; never a real story.', body: 'Synthetic editorial acceptance text. This fixture validates storage and permissions, not editorial facts.', topic: 'places', audience: ['visitor'], kind: 'guide', area: 'Phuket', author: 'Synthetic author', checkedAt: '2026-12-15', sources: [{ title: 'Synthetic primary source', url: 'https://www.tourismthailand.org/' }], media: [], relatedCategories: [] };
    const created = await request(path, 'author', { expectedRevision: 0, action: 'draft', content });
    assert.equal(created.status, 200, await created.text());
    const author = await login('author', width);
    if (width === 360) {
      await author.getByRole('button', {name:'Создать материал',exact:true}).click();
      const autosaved=author.waitForResponse(r=>r.request().method()==='PUT' && r.url().includes('/articles/'));
      await author.getByLabel('Заголовок',{exact:true}).fill('Unfinished idea');
      const draftResponse=await autosaved;
      assert.equal(draftResponse.status(),200);
      const incomplete=(await draftResponse.json()).article;
      assert.equal(incomplete.body,'');
      assert.equal((await request('/api/lifestyle/phuket/articles/'+incomplete.id)).status,404);
      await author.reload();
      await author.getByRole('button',{name:'Unfinished idea',exact:true}).click();
      assert.equal(await author.getByLabel('Заголовок',{exact:true}).inputValue(),'Unfinished idea');
      assert.ok(await author.getByRole('button',{name:'На проверку',exact:true}).isDisabled());
      await author.reload();
      console.log('PASS incomplete autosave, private resume and blocked review');
    }
    await author.getByRole('button', { name: title, exact: true }).click();
    await author.getByLabel('Заголовок', { exact: true }).fill(title + ' saved');
    await Promise.all([author.waitForResponse(r => r.url().includes(path) && r.request().method() === 'PUT' && r.status() === 200), author.getByRole('button', { name: 'Сохранить черновик', exact: true }).click()]);
    const feedback = author.locator('[role=status]');
    await feedback.waitFor({state:'attached'});
    await author.waitForFunction(() => document.querySelector('[role=status]')?.textContent?.includes('Сохранено'));
    await feedback.scrollIntoViewIfNeeded();
    console.log('Save feedback', await feedback.evaluate(el => ({text:el.textContent,display:getComputedStyle(el).display,rect:el.getBoundingClientRect().toJSON()})));
    assert.ok(await feedback.isVisible(), 'Save feedback must be visible');
    await author.reload();
    await author.getByRole('button', { name: title + ' saved', exact: true }).click();
    assert.equal(await author.getByLabel('Заголовок', { exact: true }).inputValue(), title + ' saved');
    assert.ok(await author.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    const draft = (await db.doc('lifestyleBooks/phuket/drafts/' + id).get()).data()!;
    assert.equal(draft.content.title, title + ' saved');
    assert.ok(draft.revision >= 2);
    await author.getByRole('button', { name: 'История изменений', exact: true }).click();
    await author.getByRole('list', { name: 'История изменений', exact: true }).waitFor();
    await author.getByRole('button', { name: 'Предпросмотр', exact: true }).click();
    await author.getByRole('article', { name: 'Предпросмотр материала', exact: true }).waitFor();
    const switchUser = async (actor: keyof typeof actors) => author.evaluate(async ({email,password}) => {
      const sdk = await import('/src/firebase.ts' as string);
      await sdk.signOut(sdk.auth);
      await sdk.signInWithEmailAndPassword(sdk.auth,email,password);
    }, credentials.get(actor)!);
    await switchUser('outsider');
    await author.getByText('Недостаточно редакционных прав.', {exact:true}).waitFor();
    const outsiderBody = await author.locator('body').textContent() || '';
    assert.equal(outsiderBody.includes(title + ' saved'),false,'Auth switch must clear private title');
    assert.equal(outsiderBody.includes(draft.content.body),false,'Auth switch must clear private body');
    assert.equal(await author.getByLabel('Заголовок',{exact:true}).count(),0,'Denied identity cannot retain editor');
    assert.equal(await author.getByRole('list',{name:'История изменений',exact:true}).count(),0,'Auth switch must clear private history');
    assert.equal(await author.getByRole('article',{name:'Предпросмотр материала',exact:true}).count(),0,'Auth switch must clear preview');
    await author.screenshot({path:tmpdir()+'/lifestyle-denied-'+width+'.png',fullPage:true});
    await switchUser('author');
    await author.getByRole('button',{name:title+' saved',exact:true}).click();
    assert.equal(await author.getByLabel('Заголовок',{exact:true}).inputValue(),title+' saved');
    console.log('PASS same-page author -> outsider clears private draft/preview/history -> author recovery at '+width);

    assert.equal((await db.doc('lifestyleBooks/phuket/published/' + id).get()).exists, false);
    assert.equal((await request(path, 'author', { expectedRevision: 1, action: 'draft', content })).status, 409);
    assert.equal((await request(path, 'author', { expectedRevision: draft.revision, action: 'publish', content: draft.content })).status, 403);
    await Promise.all([author.waitForResponse(r => r.url().includes(path) && r.request().method() === 'PUT' && r.status() === 200), author.getByRole('button', { name: 'На проверку', exact: true }).click()]);
    const publisher = await login('publisher', width);
    await publisher.getByRole('button', { name: title + ' saved', exact: true }).click();
    if (width === 360) {
      const feedback='Double check accessibility at the venue';
      await publisher.getByLabel('Что исправить · для автора',{exact:true}).fill(feedback);
      await Promise.all([publisher.waitForResponse(r => r.url().includes(path) && r.request().method()==='PUT' && r.status()===200), publisher.getByRole('button',{name:'Вернуть автору',exact:true}).click()]);
      await author.reload();
      await author.getByRole('button', {name:title+' saved',exact:true}).click();
      await author.getByText(new RegExp(feedback)).waitFor();
      await Promise.all([author.waitForResponse(r => r.url().includes(path) && r.request().method()==='PUT' && r.status()===200),author.getByRole('button',{name:'На проверку',exact:true}).click()]);
      await publisher.reload();
      await publisher.getByRole('button', {name: title+' saved',exact:true}).click();
      console.log('PASS private reviewer feedback and resubmission');
    }
    await publisher.getByRole('button', { name: 'Предпросмотр', exact: true }).click();
    await publisher.getByText(draft.content.body, { exact: true }).first().waitFor();
    assert.equal((await db.doc('lifestyleBooks/phuket/published/' + id).get()).exists, false);
    const revisions = await db.collection('lifestyleBooks/phuket/drafts/' + id + '/revisions').get();
    assert.ok(revisions.size >= 2, 'append-only revision history');
    const reviewed = (await db.doc('lifestyleBooks/phuket/drafts/' + id).get()).data()!;
    const published = await request(path, 'publisher', { expectedRevision: reviewed.revision, action: 'publish', content: reviewed.content });
    assert.equal(published.status, 200, await published.text());
    const projection = await request('/api/lifestyle/phuket/articles/' + id);
    assert.equal(projection.status, 200);
    const publicArticle = (await projection.json()).article;
    assert.equal(publicArticle.title, title + ' saved');
    for (const field of ['lastEditor','actor','events','revisions']) assert.equal(field in publicArticle, false, 'private field: ' + field);
    assert.equal((await request('/api/lifestyle/bali/articles/' + id)).status, 404);
    const history = await request(path + '/history', 'publisher');
    assert.equal(history.status, 200);
    assert.ok((await history.json()).events.length >= 4);
    const liveDraft = (await db.doc('lifestyleBooks/phuket/drafts/' + id).get()).data()!;
    assert.equal((await request(path, 'publisher', { expectedRevision: liveDraft.revision, action: 'archive', content: liveDraft.content })).status, 200);
    assert.equal((await request('/api/lifestyle/phuket/articles/' + id)).status, 404);
    await publisher.screenshot({path:tmpdir()+'/lifestyle-editorial-'+width+'.png',fullPage:true});
    await author.close(); await publisher.close();
    const reader = await browser.newPage({ viewport: { width, height: 900 }, serviceWorkers: 'block' });
    await reader.route('**/*', route => { const u = new URL(route.request().url()); return u.hostname === '127.0.0.1' && ['5387','8585','9595'].includes(u.port) ? route.continue() : route.abort(); });
    reader.on('pageerror', e => errors.push(e.message));
    await reader.goto(base + '/lifestyle/phuket?lang=en&section=civic');
    const magazine = reader.getByRole('main');
    await reader.getByRole('button', {name:'Search Lifestyle',exact:true}).click();
    await reader.getByRole('searchbox', { name:'Search Lifestyle',exact:true }).fill('car');
    await reader.getByRole('button', { name: 'Search', exact: true }).click();
    await reader.waitForURL(url=>url.pathname==='/lifestyle/phuket/category/civic' && url.searchParams.get('q')==='car');
    const story = magazine.locator('a[href*="/articles/phuket-life-without-a-car"]').first();
    await story.waitFor();
    const storyTitle = 'Can you live in Phuket without a car? Test three routes';
    await story.click();
    await magazine.getByRole('heading', { name: storyTitle, exact: true }).waitFor();
    const directUrl = reader.url();
    assert.ok(new URL(directUrl).searchParams.get('q') === 'car');
    await reader.goBack();
    await story.waitFor();
    assert.equal(await reader.locator('#edition-search input[name=q]').inputValue(), 'car');
    await reader.goForward();
    await magazine.getByRole('heading', { name: storyTitle, exact: true }).waitFor();
    await magazine.getByRole('link', { name: /Back to results/ }).click();
    await reader.waitForURL(url=>url.pathname==='/lifestyle/phuket/category/civic' && url.searchParams.get('q')==='car');
    await story.waitFor();
    assert.equal(await reader.locator('#edition-search input[name=q]').inputValue(), 'car');
    await reader.goto(directUrl);
    await magazine.getByRole('heading', { name: storyTitle, exact: true }).waitFor();
    await reader.reload();
    await magazine.getByRole('heading', { name: storyTitle, exact: true }).waitFor();
    assert.ok(await reader.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'public reader overflow');
    await reader.screenshot({path:tmpdir()+'/lifestyle-reader-'+width+'.png',fullPage:true});
    await reader.goto(base + '/lifestyle/phuket/category/events?lang=en&eventDate=2099-12-26&family=1&free=1&eventCategory=event%3Aworkshop');
    await magazine.getByRole('heading',{name:fixtureEvent.title,exact:true}).waitFor();
    assert.equal(await magazine.locator('[data-guide-id]').count(),0);
    assert.ok(await reader.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'event calendar overflow');
    await magazine.getByRole('link',{name:new RegExp(fixtureEvent.title)}).first().click();
    await magazine.getByRole('button',{name:'Add to trip plan'}).click();
    await magazine.getByRole('link',{name:'Open my plan'}).waitFor();
    await reader.goto(base + '/lifestyle/bali?lang=en');
    await magazine.getByRole('link', { name: /Bali family ideas/i }).first().waitFor();
    assert.equal(await magazine.getByRole('link', { name: /without a car/i }).count(), 0);
    await reader.close();
    console.log('PASS public search/return/direct/reload and island isolation at ' + width);
    console.log('PASS author save/reload, separate publisher preview, private draft, stale revision and roles at ' + width);
  }
  // One administrator writes, edits and publishes without a second person, inside the form's limits.
  for (const width of [390, 1280]) {
    const id = 'solo-' + stamp + '-' + width, title = 'Solo story ' + width, path = '/api/editorial/lifestyle/phuket/articles/' + id;
    const content = { locale: 'en', slug: id, title, summary: 'Fixture only; never a real story.', body: 'Synthetic text for the solo publishing check.', topic: 'places', audience: ['visitor'], kind: 'guide', area: 'Phuket', author: 'Synthetic author', checkedAt: '2026-12-15', sources: [{ title: 'Synthetic primary source', url: 'https://www.tourismthailand.org/' }], media: [], relatedCategories: [] };
    const made = await request(path, 'boss', { expectedRevision: 0, action: 'draft', content });
    assert.equal(made.status, 200, await made.text());
    const page = await login('boss', width);
    page.on('dialog', d => void d.accept());
    await page.getByRole('button', { name: title, exact: true }).click();
    const publish = page.getByRole('button', { name: 'Опубликовать', exact: true });
    assert.equal(await page.getByRole('button', { name: 'На проверку', exact: true }).count(), 0);
    await page.getByLabel('Заголовок', { exact: true }).fill('T'.repeat(101));
    await page.getByText('Не помещается. Сократите знаков на 1').waitFor();
    assert.ok(await publish.isDisabled(), 'an oversized title cannot be published');
    if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/story-' + width + '.png', fullPage: true });
    await page.getByLabel('Заголовок', { exact: true }).fill(title + ' edited');
    const saved = page.waitForResponse(r => r.request().method() === 'PUT' && r.url().endsWith(id) && r.request().postDataJSON().action === 'publish');
    await publish.click();
    assert.equal((await saved).status(), 200);
    const live = await request('/api/lifestyle/phuket/articles/' + id);
    assert.equal(live.status, 200);
    assert.ok((await live.text()).includes(title + ' edited'));
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'editor overflow');
    await page.close();
    console.log('PASS administrator writes, edits and publishes alone at ' + width);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser?.close(); await vite?.close(); server.kill('SIGTERM'); await deleteApp(app);
}
