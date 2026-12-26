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
const app = initializeApp({ projectId }, 'lifestyle-publishing');
const db = getFirestore(app), auth = getAuth(app);
const api = 'http://127.0.0.1:3387', base = 'http://127.0.0.1:5587';
const stamp = Date.now().toString(), password = crypto.randomUUID();
const actors = { author: 'publish_author_' + stamp, publisher: 'publish_publisher_' + stamp, outsider: 'publish_outsider_' + stamp };
const credentials = new Map<string, { email: string; password: string; token: string }>();
const server = spawn(process.execPath, ['--import', 'tsx', 'server.ts'], {
  env: { ...process.env, PORT: '3387', NODE_ENV: 'production', LEDGER_PROJECT_ID: projectId,
    LIFESTYLE_MEDIA_MODE:'emulator', STRIPE_SECRET_KEY: '', ALLOW_SIMULATED_PAYMENTS: 'false', PAYMENT_SIGNING_SECRET: crypto.randomUUID() },
  stdio: 'inherit',
});
let vite: Awaited<ReturnType<typeof createServer>> | undefined;
let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
const errors: string[] = [];
async function waitForStart(gate:Promise<void>,label:string){
 let timer:ReturnType<typeof setTimeout>|undefined;
 try{await Promise.race([gate,new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(new Error(label+' request did not start within 20 seconds')),20000);})]);}
 finally{if(timer)clearTimeout(timer);}
}
const observedRequests:string[]=[];
async function deliverySnapshot(){return Promise.all(['mail','crmInboxJobs','paymentSessions','subscriptions','crmSubscriptions','lifestyleSubscriptions','islandPulseSubscriptions'].map(async name=>({name,docs:(await db.collection(name).get()).docs.map(d=>({id:d.id,data:d.data()}))})));}
async function request(path: string, actor?: keyof typeof actors, body?: unknown, method = body === undefined ? 'GET' : 'PUT') {
  return fetch(api + path, { method, headers: {
    ...(actor ? { Authorization: 'Bearer ' + credentials.get(actor)!.token } : {}),
    ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
  }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
}
async function login(actor: keyof typeof actors, width: number): Promise<Page> {
  const page = await browser!.newPage({ viewport: { width, height: 900 }, serviceWorkers: 'block' });
  page.setDefaultTimeout(20000);
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.hostname === '127.0.0.1' && ['5587', '8585', '9595'].includes(url.port) ? route.continue() : route.abort();
  });
  page.on('pageerror', e => errors.push(e.message));
  page.on('request',r=>observedRequests.push(r.url()));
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
    if (role !== 'outsider') await db.doc('editorGrants/' + uid).set({ uid, email, role, expiresAt: Timestamp.fromMillis(Date.now() + 86400000) });
    const signed = await fetch('http://127.0.0.1:9595/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password, returnSecureToken: true }),
    });
    assert.equal(signed.status, 200);
    credentials.set(role, { email, password, token: (await signed.json()).idToken });
  }
  assert.equal((await request('/api/editorial/lifestyle/phuket/articles')).status, 401);
  assert.equal((await request('/api/editorial/lifestyle/phuket/articles', 'outsider')).status, 403);
  assert.equal((await request('/api/editorial/lifestyle/bali/articles', 'author')).status, 403);
  vite = await createServer({cacheDir:tmpdir()+'/lifestyle-publishing-vite',server:{hmr:false,watch:null,host:'127.0.0.1',port:5587,strictPort:true,proxy:{'/api':{target:api}}},plugins:[{
    name:'publishing-emulator-only',enforce:'pre',transform(code,id){
      if(!id.endsWith('/src/firebase.ts'))return;
      const local=code.replace('initializeApp(firebaseConfig)',"initializeApp({projectId:'demo-onestop',apiKey:'demo',appId:'demo'})")
        .replace('getFirestore(app, firebaseConfig.firestoreDatabaseId)',"getFirestore(app);connectFirestoreEmulator(db,'127.0.0.1',8585)")
        .replace('getAuth(app);',"getAuth(app);connectAuthEmulator(auth,'http://127.0.0.1:9595',{disableWarnings:true});");
      assert.ok(local.includes('8585')&&local.includes('9595'));
      return local+"\nimport {connectFirestoreEmulator} from 'firebase/firestore';import {connectAuthEmulator,signInWithEmailAndPassword} from 'firebase/auth';export {signInWithEmailAndPassword};";
    },
  }]});
  await vite.listen();
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aN1cAAAAASUVORK5CYII=','base64');
  const uploadPath='/api/editorial/lifestyle/phuket/media';
  const upload={filename:'synthetic-1px.png',contentType:'image/png',base64:png.toString('base64'),alt:'Synthetic 1px acceptance image',license:'Created for synthetic emulator acceptance',rightsConfirmed:true};
  assert.equal((await request(uploadPath,undefined,upload,'POST')).status,401);
  assert.equal((await request(uploadPath,'outsider',upload,'POST')).status,403);
  assert.equal((await request('/api/editorial/lifestyle/bali/media','author',upload,'POST')).status,403);
  assert.equal((await request(uploadPath,'author',{...upload,rightsConfirmed:false},'POST')).status,400);
  assert.equal((await request(uploadPath,'author',{...upload,filename:'fake.jpg',contentType:'image/jpeg'},'POST')).status,415);
  assert.equal((await request(uploadPath,'author',{...upload,base64:Buffer.alloc(5*1024*1024+1).toString('base64')},'POST')).status,413);
  assert.equal((await request(uploadPath,'author',{...upload,license:''},'POST')).status,400);
  assert.equal((await request(uploadPath,'author',{...upload,contentType:'video/mp4',filename:'video.mp4'},'POST')).status,415);
  const quotaRef=db.doc('lifestyleBooks/phuket/mediaLimits/usage'),quotaBefore=await quotaRef.get();
  const filesBefore=(await db.collection('lifestyleBooks/phuket/media').get()).size;
  try{
    await quotaRef.set({count:100,bytes:0});assert.equal((await request(uploadPath,'author',upload,'POST')).status,413,'100-file island quota');
    await quotaRef.set({count:0,bytes:100*1024*1024});assert.equal((await request(uploadPath,'author',upload,'POST')).status,413,'100MB island quota');
    assert.equal((await db.collection('lifestyleBooks/phuket/media').get()).size,filesBefore,'Quota denial creates no media metadata');
  }finally{if(quotaBefore.exists)await quotaRef.set(quotaBefore.data()!);else await quotaRef.delete();}
  for(const width of [360,390,1440]){
    const title='Blank publishing '+stamp+' '+width,slug='blank-publishing-'+stamp+'-'+width;
    const author=await login('author',width);
    await author.getByRole('button',{name:'Создать материал',exact:true}).click();
    for(const [label,value]of [['Заголовок',title],['Адрес статьи',slug],['Краткое описание','Synthetic blank-created story; never editorial content.'],['Текст','Synthetic publishing acceptance content. This article exists only in local demo-onestop.'],['Автор','Synthetic author'],['Дата проверки','2026-12-15'],['Рубрика','civic'],['Район','Phuket']])await author.getByLabel(label,{exact:true}).fill(value);
    await author.getByRole('button',{name:/Добавить источник/}).click();
    await author.getByLabel('Название источника',{exact:true}).fill('Synthetic primary source');
    await author.getByLabel('Ссылка на источник',{exact:true}).fill('https://www.tourismthailand.org/');
    const saved=author.waitForResponse(r=>r.url().includes('/api/editorial/lifestyle/phuket/articles/')&&r.request().method()==='PUT');
    await author.getByRole('button',{name:'Сохранить черновик',exact:true}).click();
    const response=await saved;assert.equal(response.status(),200,await response.text());
    const initial=(await response.json()).article;
    assert.ok(initial.id);
    await author.reload();
    await author.getByRole('button',{name:title,exact:true}).click();
    assert.equal(await author.getByLabel('Текст',{exact:true}).inputValue(),'Synthetic publishing acceptance content. This article exists only in local demo-onestop.');
    await author.getByRole('button',{name:'Медиатека',exact:true}).first().click();
    const mediaDesk=author.getByRole('region',{name:'Редакционная медиатека',exact:true});
    await mediaDesk.getByLabel('Файл медиа',{exact:true}).setInputFiles({name:'synthetic-'+width+'.png',mimeType:'image/png',buffer:png});
    await mediaDesk.getByLabel('Описание медиа',{exact:true}).fill(upload.alt+' '+width);
    await mediaDesk.getByLabel('Лицензия медиа',{exact:true}).fill(upload.license);
    assert.equal(await mediaDesk.getByRole('button',{name:'Загрузить в карантин',exact:true}).isDisabled(),true,'Rights opt-in is mandatory');
    await mediaDesk.getByLabel('Права на файл подтверждены',{exact:true}).check();
    const uploaded=author.waitForResponse(r=>r.url().endsWith(uploadPath)&&r.request().method()==='POST');
    await mediaDesk.getByRole('button',{name:'Загрузить в карантин',exact:true}).click();
    const uploadResponse=await uploaded;assert.equal(uploadResponse.status(),201,await uploadResponse.text());
    const asset=(await uploadResponse.json()).asset;
    assert.equal(asset.status,'quarantine');assert.equal(asset.scanStatus,'unscanned');assert.equal(asset.productionEligible,false);
    const assetItem=author.getByTestId('media-asset-'+asset.id);
    await assetItem.getByRole('button',{name:'Предпросмотр медиа',exact:true}).click();
    await author.waitForFunction(id=>{const img=document.querySelector('[data-testid="media-asset-'+id+'"] img')as HTMLImageElement|null;return img?.complete&&img.naturalWidth===1;},asset.id);
    const privateBytes=await request(asset.downloadUrl,'author');assert.equal(privateBytes.status,200);assert.deepEqual(Buffer.from(await privateBytes.arrayBuffer()),png);
    assert.equal(privateBytes.headers.get('x-content-type-options'),'nosniff');
    assert.equal((await request(asset.downloadUrl)).status,401);
    assert.equal((await request(asset.downloadUrl,'outsider')).status,403);
    assert.equal((await request(uploadPath+'/'+asset.id+'/approve','author',{rightsConfirmed:true},'POST')).status,403);
    await assetItem.getByRole('button',{name:'Добавить в материал',exact:true}).click();
    await author.getByRole('button',{name:'Материалы',exact:true}).first().click();
    await author.getByRole('button',{name:'Сохранить черновик',exact:true}).click();
    await author.getByText('Сохранено на сервере',{exact:true}).waitFor();
    await author.reload();await author.getByRole('button',{name:title,exact:true}).click();
    assert.equal(await author.getByRole('button',{name:'Удалить медиа',exact:true}).count(),1,'Media attachment persisted after reload');
    await author.getByRole('button',{name:'Предпросмотр',exact:true}).click();
    await author.getByRole('article',{name:'Предпросмотр материала',exact:true}).getByAltText(upload.alt+' '+width,{exact:true}).waitFor();
    await Promise.all([author.waitForResponse(r=>r.url().endsWith('/articles/'+initial.id)&&r.request().method()==='PUT'&&r.status()===200),author.getByRole('button',{name:'На проверку',exact:true}).click()]);
    const publisher=await login('publisher',width);
    await publisher.getByRole('button',{name:'Медиатека',exact:true}).first().click();
    const publisherAsset=publisher.getByTestId('media-asset-'+asset.id);
    await publisherAsset.getByRole('button',{name:'Одобрить для staging',exact:true}).click();
    await publisherAsset.getByText(/staged.*unscanned/).waitFor();
    await publisher.getByRole('button',{name:'Материалы',exact:true}).first().click();await publisher.getByRole('button',{name:title,exact:true}).click();
    await publisher.getByRole('button',{name:'Предпросмотр',exact:true}).click();
    await publisher.getByRole('article',{name:'Предпросмотр материала',exact:true}).getByAltText(upload.alt+' '+width,{exact:true}).waitFor();
    const blocked=publisher.waitForResponse(r=>r.url().endsWith('/articles/'+initial.id)&&r.request().method()==='PUT');
    await publisher.getByRole('button',{name:'Опубликовать',exact:true}).click();assert.equal((await blocked).status(),409,'Unscanned uploaded bytes cannot be published');
    await publisher.getByText(/unscanned|непровер|доверенной проверки/i).first().waitFor();
    assert.equal((await request('/api/lifestyle/phuket/articles/'+initial.id)).status,404);
    await publisher.screenshot({path:tmpdir()+'/lifestyle-upload-blocked-'+width+'.png',fullPage:true});
    await author.getByRole('button',{name:'Изменить версию',exact:true}).click();
    await author.getByRole('button',{name:'Удалить медиа',exact:true}).click();
    await Promise.all([author.waitForResponse(r=>r.url().endsWith('/articles/'+initial.id)&&r.request().method()==='PUT'&&r.status()===200),author.getByRole('button',{name:'На проверку',exact:true}).click()]);
    await publisher.reload();await publisher.getByRole('button',{name:title,exact:true}).click();
    await Promise.all([publisher.waitForResponse(r=>r.url().endsWith('/articles/'+initial.id)&&r.request().method()==='PUT'&&r.status()===200),publisher.getByRole('button',{name:'Опубликовать',exact:true}).click()]);
    assert.equal((await request('/api/lifestyle/phuket/articles/'+initial.id)).status,200);
    console.log('PASS blank UI create/reload, binary upload/rights/private preview, truthful publication block and text-only two-person publish at '+width);
    await author.getByRole('button',{name:'Выпуски и подборки',exact:true}).first().click();
    const issueDesk=author.getByRole('region',{name:'Выпуски и реклама',exact:true});
    await issueDesk.getByRole('button',{name:'Новый выпуск',exact:true}).click();
    const issueTitle='Synthetic issue '+stamp+' '+width;
    await issueDesk.getByLabel('Название выпуска',{exact:true}).fill(issueTitle);
    await issueDesk.getByLabel('Адрес выпуска',{exact:true}).fill('synthetic-issue-'+stamp+'-'+width);
    await issueDesk.getByLabel('Описание выпуска',{exact:true}).fill('Synthetic emulator-only issue; notifications are disabled.');
    await issueDesk.getByRole('combobox',{name:'Добавить материал',exact:true}).selectOption(initial.id);
    await issueDesk.getByRole('button',{name:'Добавить материал',exact:true}).click();
    await issueDesk.getByLabel('Закрепить '+title,{exact:true}).check();
    const issueSaved=author.waitForResponse(r=>r.url().includes('/issues/')&&r.request().method()==='PUT');
    await issueDesk.getByRole('button',{name:'Сохранить черновик выпуска',exact:true}).click();
    const issueResponse=await issueSaved;assert.equal(issueResponse.status(),200,await issueResponse.text());const issue=(await issueResponse.json()).issue;
    await author.reload();await author.getByRole('button',{name:'Выпуски и подборки',exact:true}).first().click();
    await issueDesk.getByRole('button',{name:new RegExp('^'+issueTitle+' · ')}).click();
    assert.equal(await issueDesk.getByLabel('Закрепить '+title,{exact:true}).isChecked(),true,'Pinned order persisted');
    assert.equal((await request('/api/editorial/lifestyle/phuket/issues/'+issue.id,'outsider')).status,403);
    assert.equal((await request('/api/editorial/lifestyle/phuket/issues/'+issue.id,'author',{expectedRevision:issue.revision,action:'publish',content:issue.content})).status,403);
    await Promise.all([author.waitForResponse(r=>r.url().endsWith('/issues/'+issue.id)&&r.request().method()==='PUT'&&r.status()===200),issueDesk.getByRole('button',{name:'Выпуск на проверку',exact:true}).click()]);
    await publisher.getByRole('button',{name:'Выпуски и подборки',exact:true}).first().click();
    const publishingIssue=publisher.getByRole('region',{name:'Выпуски и реклама',exact:true});
    await publishingIssue.getByRole('button',{name:new RegExp('^'+issueTitle+' · ')}).click();
    await Promise.all([publisher.waitForResponse(r=>r.url().endsWith('/issues/'+issue.id)&&r.request().method()==='PUT'&&r.status()===200),publishingIssue.getByRole('button',{name:'Опубликовать выпуск',exact:true}).click()]);
    const publicIssues=await request('/api/lifestyle/phuket/issues');assert.equal(publicIssues.status,200);
    const projection=(await publicIssues.json()).issues.find((i:any)=>i.id===issue.id);assert.ok(projection);assert.deepEqual(projection.content.pinnedIds,[initial.id]);assert.equal('notificationMode'in projection.content,false);
    await publisher.reload();await publisher.getByRole('button',{name:'Выпуски и подборки',exact:true}).first().click();await publishingIssue.getByRole('button',{name:new RegExp('^'+issueTitle+' · ')}).click();
    assert.equal(await publishingIssue.getByLabel('Закрепить '+title,{exact:true}).isChecked(),true);
    await publisher.screenshot({path:tmpdir()+'/lifestyle-issue-pinned-'+width+'.png',fullPage:true});
    const deliveryBefore=await deliverySnapshot();
    const notification=await request('/api/editorial/lifestyle/phuket/issues/'+issue.id+'/notification-test','author',{},'POST');
    assert.equal(notification.status,200);const notificationResult=await notification.json();
    assert.equal(notificationResult.testOnly,true);assert.equal(notificationResult.delivered,false);
    assert.deepEqual(await deliverySnapshot(),deliveryBefore,'Notification test must not write subscriptions, mail, jobs or payments');

    await Promise.all([publisher.waitForResponse(r=>r.url().endsWith('/issues/'+issue.id)&&r.request().method()==='PUT'&&r.status()===200),publishingIssue.getByRole('button',{name:'Архивировать выпуск',exact:true}).click()]);
    assert.equal((await(await request('/api/lifestyle/phuket/issues')).json()).issues.some((i:any)=>i.id===issue.id),false);
    assert.ok(await publisher.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Issue desk horizontal overflow');
    console.log('PASS issue create/reload, pin, two-person publish, archive and unauthorized access at '+width);

    await author.getByRole('button',{name:'Выпуски и подборки',exact:true}).first().click();
    await issueDesk.getByRole('button',{name:'Новый выпуск',exact:true}).click();
    const choiceTitleA='Choice A synthetic issue '+stamp+' '+width,choiceTitleB='Choice B synthetic issue '+stamp+' '+width;
    const fillChoice=async(which:'a'|'b',choiceTitle:string)=>{
      await issueDesk.getByLabel('Название выпуска',{exact:true}).fill(choiceTitle);
      await issueDesk.getByLabel('Адрес выпуска',{exact:true}).fill('choice-'+which+'-'+stamp+'-'+width);
      await issueDesk.getByRole('textbox',{name:'Описание выпуска',exact:true}).fill('Synthetic record '+which+' late-save regression only.');
      await issueDesk.getByRole('combobox',{name:'Добавить материал',exact:true}).selectOption(initial.id);
      await issueDesk.getByRole('button',{name:'Добавить материал',exact:true}).click();
    };
    await fillChoice('a',choiceTitleA);
    let releaseChoice!:()=>void,startedChoice!:()=>void;
    const choiceGate=new Promise<void>(resolve=>{releaseChoice=resolve;}),choiceStarted=new Promise<void>(resolve=>{startedChoice=resolve;});
    const choicePattern='**/api/editorial/lifestyle/phuket/issues/*';
    const holdChoice=async(route:any)=>{if(route.request().method()==='PUT'){startedChoice();await choiceGate;}await route.continue();};
    await author.route(choicePattern,holdChoice);
    const responseChoiceA=author.waitForResponse(r=>r.url().includes('/issues/')&&r.request().method()==='PUT');
    await issueDesk.getByRole('button',{name:'Сохранить черновик выпуска',exact:true}).click();await waitForStart(choiceStarted,'Delayed record A save');
    await issueDesk.getByRole('button',{name:'Новый выпуск',exact:true}).click();await fillChoice('b',choiceTitleB);
    releaseChoice();const savedChoiceA=await responseChoiceA;assert.equal(savedChoiceA.status(),200);const choiceA=(await savedChoiceA.json()).issue;await savedChoiceA.finished();
    await author.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    await author.unroute(choicePattern,holdChoice);
    assert.equal(await issueDesk.getByLabel('Название выпуска',{exact:true}).inputValue(),choiceTitleB,'Late A response must preserve form B');
    await issueDesk.getByText('Новая запись',{exact:true}).waitFor();
    const responseChoiceB=author.waitForResponse(r=>r.url().includes('/issues/')&&r.request().method()==='PUT');
    await issueDesk.getByRole('button',{name:'Сохранить черновик выпуска',exact:true}).click();const savedChoiceB=await responseChoiceB;assert.equal(savedChoiceB.status(),200);const choiceB=(await savedChoiceB.json()).issue;
    assert.notEqual(choiceB.id,choiceA.id,'Saving new form B must create its own id');
    assert.deepEqual((await(await request('/api/editorial/lifestyle/phuket/issues/'+choiceA.id,'author')).json()).issue.content,choiceA.content,'A content must not be overwritten by B');
    assert.equal((await(await request('/api/editorial/lifestyle/phuket/issues/'+choiceB.id,'author')).json()).issue.content.title,choiceTitleB);
    let releaseHistory!:()=>void,startedHistory!:()=>void;
    const historyGate=new Promise<void>(resolve=>{releaseHistory=resolve;}),historyStarted=new Promise<void>(resolve=>{startedHistory=resolve;});
    const historyPattern='**/api/editorial/lifestyle/phuket/issues/'+choiceB.id+'/history';
    const holdHistory=async(route:any)=>{startedHistory();await historyGate;await route.continue();};await author.route(historyPattern,holdHistory);
    const lateHistory=author.waitForResponse(r=>r.url().endsWith('/issues/'+choiceB.id+'/history'));
    await issueDesk.getByRole('button',{name:'История версий',exact:true}).click();await waitForStart(historyStarted,'Delayed record B history');
    await issueDesk.getByRole('button',{name:'Новый выпуск',exact:true}).click();releaseHistory();const historyResponse=await lateHistory;assert.equal(historyResponse.status(),200);await historyResponse.finished();
    await author.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));await author.unroute(historyPattern,holdHistory);
    assert.equal(await issueDesk.getByLabel('Название выпуска',{exact:true}).inputValue(),'');
    assert.equal((await issueDesk.textContent())?.includes(actors.author),false,'Late B history must not populate a new record');
    console.log('PASS delayed A save preserves new B id/content and late history is discarded after choose at '+width);

    await author.getByRole('button',{name:'Выпуски и подборки',exact:true}).first().click();
    await issueDesk.getByRole('button',{name:'Новый выпуск',exact:true}).click();
    const delayedTitle='Delayed synthetic issue '+stamp+' '+width;
    await issueDesk.getByLabel('Название выпуска',{exact:true}).fill(delayedTitle);
    await issueDesk.getByLabel('Адрес выпуска',{exact:true}).fill('delayed-synthetic-'+stamp+'-'+width);
    await issueDesk.getByRole('textbox',{name:'Описание выпуска',exact:true}).fill('Synthetic delayed-save mode-switch regression only.');
    await issueDesk.getByRole('combobox',{name:'Добавить материал',exact:true}).selectOption(initial.id);
    await issueDesk.getByRole('button',{name:'Добавить материал',exact:true}).click();
    let releaseSave!:()=>void,startedSave!:()=>void;
    const saveGate=new Promise<void>(resolve=>{releaseSave=resolve;}),saveStarted=new Promise<void>(resolve=>{startedSave=resolve;});
    const issuePattern='**/api/editorial/lifestyle/phuket/issues/*';
    const holdIssue=async(route:any)=>{if(route.request().method()==='PUT'){startedSave();await saveGate;}await route.continue();};
    await author.route(issuePattern,holdIssue);
    const delayedResponse=author.waitForResponse(r=>r.url().includes('/issues/')&&r.request().method()==='PUT');
    await issueDesk.getByRole('button',{name:'Сохранить черновик выпуска',exact:true}).click();
    await waitForStart(saveStarted,'Delayed issue mode-switch save');
    await author.getByRole('button',{name:'Реклама',exact:true}).first().click();
    releaseSave();const late=await delayedResponse;assert.equal(late.status(),200);await late.finished();
    await author.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    await author.unroute(issuePattern,holdIssue);
    const switchedAdDesk=author.getByRole('region',{name:'Выпуски и реклама',exact:true});
    assert.equal(await switchedAdDesk.getByLabel('Название рекламы',{exact:true}).inputValue(),'','Late issue save cannot populate ad selection');
    assert.equal((await switchedAdDesk.textContent())?.includes(delayedTitle),false,'Late issue save must not enter advertising rows');
    console.log('PASS delayed issue save cannot cross parent mode switch into advertising at '+width);
    const adTitle='Synthetic metadata-only ad '+stamp+' '+width;
    const creativeUrl='https://storage.googleapis.com/demo-onestop/synthetic-not-real-ad-'+stamp+'-'+width+'.png';
    const targetUrl='https://example.invalid/synthetic-never-served-'+width;
    const adsDeliveryBefore=await deliverySnapshot();
    await author.getByRole('button',{name:'Реклама',exact:true}).first().click();
    const adDesk=author.getByRole('region',{name:'Выпуски и реклама',exact:true});
    await adDesk.getByRole('button',{name:'Новая реклама',exact:true}).click();
    for(const [label,value]of [['Название рекламы',adTitle],['Начало рекламы','2026-12-15'],['Конец рекламы','2026-12-22'],['URL изображения рекламы',creativeUrl],['Целевая ссылка',targetUrl],['Лимит показов','250']])await adDesk.getByLabel(label,{exact:true}).fill(value);
    assert.equal(await adDesk.locator('strong').innerText(),'Реклама','Explicit sponsorship label');
    const adSaved=author.waitForResponse(r=>r.url().includes('/ads/')&&r.request().method()==='PUT');
    await adDesk.getByRole('button',{name:'Сохранить черновик рекламы',exact:true}).click();
    const adResponse=await adSaved;assert.equal(adResponse.status(),200,await adResponse.text());const ad=(await adResponse.json()).ad;
    await author.reload();await author.getByRole('button',{name:'Реклама',exact:true}).first().click();
    await adDesk.getByRole('button',{name:new RegExp('^'+adTitle+' · ')}).click();
    assert.equal(await adDesk.getByLabel('Название рекламы',{exact:true}).inputValue(),adTitle);
    assert.equal(await adDesk.getByLabel('Лимит показов',{exact:true}).inputValue(),'250');
    assert.equal((await request('/api/editorial/lifestyle/phuket/ads/'+ad.id)).status,401);
    assert.equal((await request('/api/editorial/lifestyle/phuket/ads/'+ad.id,'outsider')).status,403);
    assert.equal((await request('/api/editorial/lifestyle/phuket/ads/'+ad.id,'author',{expectedRevision:ad.revision,action:'approve',content:ad.content})).status,403);
    await Promise.all([author.waitForResponse(r=>r.url().endsWith('/ads/'+ad.id)&&r.request().method()==='PUT'&&r.status()===200),adDesk.getByRole('button',{name:'Реклама на проверку',exact:true}).click()]);
    await publisher.getByRole('button',{name:'Реклама',exact:true}).first().click();
    const publisherAd=publisher.getByRole('region',{name:'Выпуски и реклама',exact:true});
    await publisherAd.getByRole('button',{name:new RegExp('^'+adTitle+' · ')}).click();
    const approved=publisher.waitForResponse(r=>r.url().endsWith('/ads/'+ad.id)&&r.request().method()==='PUT');
    await publisherAd.getByRole('button',{name:'Одобрить рекламу',exact:true}).click();const approvedResponse=await approved;assert.equal(approvedResponse.status(),200);assert.equal((await approvedResponse.json()).ad.status,'approved');
    await publisher.reload();await publisher.getByRole('button',{name:'Реклама',exact:true}).first().click();await publisherAd.getByRole('button',{name:new RegExp('^'+adTitle+' · approved')}).click();
    await publisher.screenshot({path:tmpdir()+'/lifestyle-ad-approved-'+width+'.png',fullPage:true});
    const publicAds=await request('/api/lifestyle/phuket/ads');const publicText=await publicAds.text();assert.equal(publicText.includes(adTitle),false);assert.equal(publicText.includes(creativeUrl),false);
    const publicPage=await(await fetch(api+'/lifestyle/phuket?lang=ru')).text();assert.equal(publicPage.includes(adTitle),false);assert.equal(publicPage.includes(creativeUrl),false);
    const paused=publisher.waitForResponse(r=>r.url().endsWith('/ads/'+ad.id)&&r.request().method()==='PUT');await publisherAd.getByRole('button',{name:'Приостановить рекламу',exact:true}).click();const pausedResponse=await paused;assert.equal(pausedResponse.status(),200);assert.equal((await pausedResponse.json()).ad.status,'paused');
    await publisher.reload();await publisher.getByRole('button',{name:'Реклама',exact:true}).first().click();await publisherAd.getByRole('button',{name:new RegExp('^'+adTitle+' · paused')}).click();
    const archived=publisher.waitForResponse(r=>r.url().endsWith('/ads/'+ad.id)&&r.request().method()==='PUT');await publisherAd.getByRole('button',{name:'Архивировать рекламу',exact:true}).click();const archivedResponse=await archived;assert.equal(archivedResponse.status(),200);assert.equal((await archivedResponse.json()).ad.status,'archived');
    assert.deepEqual(await deliverySnapshot(),adsDeliveryBefore,'Ad review must not activate delivery, payments or subscriptions');
    assert.equal(observedRequests.some(url=>url===creativeUrl||url===targetUrl||/googlesyndication|doubleclick\.net|\/api\/(?:stripe|payments)|\/api\/.*(?:send|delivery|impression)/.test(url)),false,'No creative fetch, advertising network, billing or send request');
    assert.ok(await publisher.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Advertising desk horizontal overflow');
    console.log('PASS metadata-only labelled ad create/reload/review/approve/pause/archive with no public delivery or network at '+width);
    await publisher.close();
    await author.close();
  }
  // Run after the editorial permission assertions, with a separate administrator.
  const owner=actors.outsider, email=credentials.get('outsider')!.email;
  const operator=await auth.createUser({email:'operator'+stamp+'@example.test',password,emailVerified:true});
  await db.doc('admins/'+operator.uid).set({active:true,uid:operator.uid});
  await db.doc('appMeta/seedState').set({seeded:true});
  const desk=await login('author',1280), supplier=await login('outsider',390);
  await desk.evaluate(async ({email,password})=>{
    const sdk=await import('/src/firebase.ts' as string);
    await sdk.signInWithEmailAndPassword(sdk.auth,email,password);
  },{email:operator.email!,password});
  const invite=await desk.evaluate(async email=>{
    const {invitation}=await import('/src/services/partnerInvites.ts' as string);
    return invitation('create',{dest:'phuket',lang:'ru',lane:'services',email});
  },email);
  assert.ok(invite.id);
  const ref=db.doc('partnerInvitations/'+invite.id);
  const path=await desk.evaluate(async id=>{
    const {supplierHref}=await import('/src/domain/invite.ts' as string);
    return supplierHref('phuket','ru','services')+'&invitation='+id;
  },invite.id);
  supplier.setDefaultTimeout(60000);
  await supplier.goto(base+path,{waitUntil:'domcontentloaded'});
  const form=supplier.locator('#partner-form');
  const fields=form.locator('input[type=text][required]');
  for(const [i,value] of ['Partner QA '+stamp,'QA Contact','+12025550123'].entries())await fields.nth(i).fill(value);
  await form.locator('input[type=email]').fill(email);
  await form.locator('textarea').fill('Synthetic test service in Kata');
  const submission=supplier.waitForResponse(r=>r.url().endsWith('/api/partner-invites')&&r.request().postDataJSON().action==='submitted');
  await form.locator('button[type=submit]').click();
  assert.equal((await submission).status(),200);
  const tracked=await ref.get(),partnerId=tracked.get('partnerId');
  for(const stage of ['opened','started','submitted','partnerId'])assert.ok(tracked.get(stage),'Missing invitation stage '+stage);
  const account=db.doc('partnerAccounts/'+partnerId);
  assert.equal((await account.get()).get('status'),'pending');
  assert.equal((await account.get()).get('userId'),owner);
  await desk.evaluate(async partnerId=>{
    const api=await import('/src/services/firestoreService.ts' as string);
    await api.updatePartnerAccountAdmin({partnerId,status:'approved',verificationTier:'verified_partner',commissionOverridePct:12});
  },partnerId);
  assert.equal((await account.get()).get('status'),'approved');
  const listing=await supplier.evaluate(async owner=>{
    const api=await import('/src/services/firestoreService.ts' as string);
    return api.createServiceProviderListing({destinationId:'phuket',name:'Invited QA Service',category:'legal',area:'Kata',priceAmount:135,description:'Synthetic test service in Kata'},owner,false);
  },owner);
  const card=db.doc('serviceProviders/'+listing);
  assert.equal((await card.get()).get('approvalStatus'),'pending');
  assert.equal((await card.get()).get('ownerId'),owner);
  await supplier.evaluate(async()=>{const sdk=await import('/src/firebase.ts' as string);await sdk.auth.signOut()});
  const visible=()=>supplier.evaluate(async id=>{
    const api=await import('/src/services/firestoreService.ts' as string);
    return (await api.fetchServiceProviders()).some((row:{id:string})=>row.id===id);
  },listing);
  assert.equal(await visible(),false);
  await desk.evaluate(async id=>{
    const api=await import('/src/services/firestoreService.ts' as string);
    await api.moderateListing('serviceProviders',id,'approved');
  },listing);
  assert.equal(await visible(),true);
  console.log('PASS personal link, 390px application, approval, same supplier service, guest hidden then published');
  await supplier.close();await desk.close();
  assert.deepEqual(errors,[]);
}catch(error){
 console.error('Publishing page errors:',errors);
 if(browser)for(const context of browser.contexts())for(const page of context.pages()){console.error('Publishing diagnostic DOM:',(await page.locator('body').innerText().catch(()=>'' )).slice(0,6000));await page.screenshot({path:tmpdir()+'/lifestyle-publishing-failure.png',fullPage:true}).catch(()=>{});}
 throw error;
}finally{await browser?.close();await vite?.close();server.kill('SIGTERM');await deleteApp(app);}
