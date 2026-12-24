// Isolated components. Popup and CRM are synthetic. Never contact a live host.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { build } from 'esbuild';
import { chromium } from 'playwright';

const bundle = await build({
  minify:true, write:false, bundle:true, format:'iife', target:'es2022', jsx:'automatic',
  loader: { '.jpg':'empty', '.png':'empty', '.css':'empty', '.webp':'empty', '.svg':'empty', '.mp4':'empty' },
  define: { 'process.env.NODE_ENV':'"production"', 'import.meta.env':'{}' },
  plugins:[{name:'demo', setup(b) {
    b.onLoad({filter:/firebase-applet-config\.json$/},()=>({
      contents:JSON.stringify({projectId:'demo-onestop',apiKey:'demo',appId:'demo',firestoreDatabaseId:'(default)'}),loader:'json',
    }));
  }}],
  stdin: {loader:'tsx',resolveDir:process.cwd(),contents:`
    import React from 'react';
    import {createRoot} from 'react-dom/client';
    import {LanguageContext} from './src/i18n';
    import {CurrencyProvider} from './src/currency';
    import {TripBundleProvider} from './src/tripBundle';
    import {RequestMember} from './src/components/RequestSignIn';
    import {SearchAssistance} from './src/components/SearchAssistance';
    import Services from './src/components/ServicesMarketplace';
    import Situations from './src/components/IslandLife';
    const lane = new URL(location.href).searchParams.get('lane');
    window.sent = [];
    function App() {
      const [id, setId] = React.useState(null);
      const [profile, setProfile] = React.useState(null);
      window.switchTo = setId;
      const login = () => new Promise(done => {
        window.finish = uid => {
          if(uid) setId(uid);
          done();
          if (uid) setTimeout(() => setProfile({userId:uid,name:'Fixture account',email:'qa@example.test'}), 50);
        };
      });
      const send = async ({onCreated,...details}) => {
        window.sent.push(details);
        onCreated('thread-123');
      };
      const common = {isAuthenticated:!!id, profile, destinationId:'phuket', destinationName:'Phuket',
        onRequireAuth:login, onCreateEnquiry:send, isAdmin:false};
      return <RequestMember.Provider value={id}>
        <LanguageContext.Provider value={{ t:(_,en)=>en, lang:'en', locale:'fr' }}>
          <CurrencyProvider><TripBundleProvider>
            {lane==='services' ? <Services {...common} providers={[]} tickets={[]}/> :
             lane==='situations' ? <Situations {...common} tasks={[]} onOpen={()=>{}} onChapter={()=>{}} onOpenHomes={()=>{}} onOpenSos={()=>{}} onOpenPlan={()=>{}} onAddSteps={async()=>{}}/> :
               <SearchAssistance authenticated={!!id} login={login} send={send}
                 destinationId="phuket" topic="Request details" criteria={['Kamala']}
                 {...(lane==='experiences' ? {type:'experience_enquiry',kind:'tour',serviceId:'t1',
                   owner:'p1',partner:'co1',initialGuests:3,initialDate:'2099-03-14'} :
                   lane==='stays' ? {type:'booking_inquiry',initialGuests:2,initialDate:'2099-05-05',departureDate:'2099-05-08'} : {type:'purchase_inquiry'})}/>}
          </TripBundleProvider></CurrencyProvider>
        </LanguageContext.Provider>
      </RequestMember.Provider>;
    }
    createRoot(document.getElementById('app')).render(<App/>);
  `},
});
const browser = await chromium.launch({
  executablePath:process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),
  args:['--no-sandbox'],
});
try {
  for (const [i,lane] of ['stays','experiences','investments','services','situations'].entries()) {
    const page = await browser.newPage({viewport:{width:[390,320,1440,390,390][i],height:850}});
    page.setDefaultTimeout(9000);
    const metrics = [], errors = [];
    page.on('pageerror', e=>errors.push(e.message));
    await page.route('**/*', async route => {
      const request = route.request(), url = new URL(request.url());
      if (url.hostname !== 'local.test') return route.abort();
      if (request.isNavigationRequest()) return route.fulfill({contentType:'text/html',body:'<div id="app"></div>'});
      if (url.pathname === '/api/events') {
        const event=request.postDataJSON();
        if (event.name==='onboarding') metrics.push(event.props);
      }
      return route.fulfill({json:{}});
    });
    try {
      await page.goto('https://local.test/?lane='+lane);
      await page.addScriptTag({content:bundle.outputFiles[0].text});
      const service=lane==='services', situation=lane==='situations', modal=service||situation;
      const formPath=situation?'section[aria-label="Ask our team"] form':'[role="dialog"] form';
      if (situation) await page.getByRole('button',{name:'Describe the situation', exact:true}).click();
      else if (modal) await page.getByRole('button',{name:'Send enquiry',exact:true}).last().click();
      else await page.locator('[data-assistance] summary').click();
      const form=page.locator(modal?formPath:'[data-assistance] form');
      const note=form.locator('textarea');
      const message='Private itinerary '+i;
      await note.fill(message);
      if (lane==='experiences') await page.getByLabel('Pickup hotel').fill('Example hotel');
      if (modal) await form.getByLabel('Your name').fill('Chosen name');
      const signIn=form.getByRole('button',{name:/Sign in/});
      await signIn.click();
      await page.evaluate(()=>window.finish(null));
      await signIn.waitFor();
      assert.equal(await note.inputValue(),message);
      await signIn.click();
      await page.evaluate(()=>window.finish('first'));
      await form.getByText(/Signed in\. Check/).waitFor();
      assert.equal(await note.inputValue(),message);
      if (modal) {
        await page.waitForFunction(()=>document.querySelector('form input[type="email"]')?.value==='qa@example.test');
        assert.equal(await form.getByLabel('Your name').inputValue(),'Chosen name');
      }
      assert.deepEqual(await page.evaluate(()=>window.sent),[]);
      assert(!await page.evaluate(msg=>JSON.stringify([sessionStorage,localStorage]).includes(msg),message));
      if (lane==='stays') {
        await page.evaluate(()=>window.switchTo('another'));
        await form.getByText(/Signed in\. Check/).waitFor({state:'detached'});
        assert.equal(await note.inputValue(),'');
        await note.fill(message);
      }
      await form.locator('button[type="submit"]').click();
      const receipt=page.locator('[data-request-receipt] a, a[data-request-receipt]');
      const link=new URL(await receipt.getAttribute('href'),'https://local.test');
      assert.equal(link.searchParams.get('thread'),'thread-123');
      assert.equal(link.searchParams.get('lang'),'fr');
      assert.equal(link.searchParams.get('dest'),'phuket');
      const sent=await page.evaluate(()=>window.sent);
      assert.equal(sent.length,1);
      assert(sent[0].message.includes(message));
      if (lane==='stays') {
        assert.equal(sent[0].guests,2);
        assert.equal(sent[0].checkInDate,'2099-05-05');
        assert.equal(sent[0].checkOutDate,'2099-05-08');
      }
      if (lane==='experiences') {
        assert.equal(sent[0].guests,3);
        assert.equal(sent[0].checkInDate,'2099-03-14');
        assert.equal(sent[0].targetOwnerId,'p1');
        assert.equal(sent[0].partnerId,'co1');
        assert(sent[0].message.includes('Example hotel'));
      }
      assert.deepEqual(metrics.map(m=>m.value),['intent','auth_gate','auth_gate','resume']);
      assert(metrics.every(m=>m.kind===lane && Object.keys(m).length===3));
      assert.deepEqual(errors,[]);
      console.log('PASS guest review and explicit send',lane);
    } catch (error) {
      console.error(lane, errors, (await page.locator('body').innerText()).slice(-450));
      throw error;
    } finally { await page.close(); }
  }
} finally {await browser.close();}
