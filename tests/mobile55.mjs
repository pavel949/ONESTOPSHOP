import {createServer} from 'vite';
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
const dir='docs/commercial-launch-audit/evidence/mobile55/';
const base='http://127.0.0.1:5385';
const vite=await createServer({
  cacheDir:'/tmp/oss-mobile55',
  server:{host:'127.0.0.1',port:5385,strictPort:true,hmr:false,watch:null},
    plugins: [
      {
        name: 'local-sdk',
        enforce: 'pre',
        transform(code, id) {
          if (!id.endsWith('/src/firebase.ts')) return;
          const local = code
            .replace(
              'initializeApp(firebaseConfig)',
              "initializeApp({projectId:'demo-onestop',apiKey:'demo',authDomain:'demo-onestop.firebaseapp.com',appId:'demo'})",
            )
            .replace(
              'getFirestore(app, firebaseConfig.firestoreDatabaseId)',
              "getFirestore(app);connectFirestoreEmulator(db,'127.0.0.1',8585)",
            )
            .replace(
              'getAuth(app);',
              "getAuth(app);connectAuthEmulator(auth,'http://127.0.0.1:9595',{disableWarnings:true});",
            );
          assert.ok(local.includes('8585') && local.includes('9595') && local.includes('demo-onestop'));
          return (
            local +
            "\nimport {connectFirestoreEmulator} from 'firebase/firestore'; import {connectAuthEmulator,signInWithCredential} from 'firebase/auth'; export {signInWithCredential,GoogleAuthProvider};"
          );
        },
      },
    ],
});
await vite.listen();
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']});
try {
const ctx=await browser.newContext({isMobile:true,hasTouch:true,viewport:{width:360,height:740},locale:'ru-RU',serviceWorkers:'block'});
await ctx.route('**/*',r=>[base,'http://127.0.0.1:8585','http://127.0.0.1:9595'].includes(new URL(r.request().url()).origin)?r.continue():r.abort());
const p=await ctx.newPage();
const errors=[];
p.on('pageerror',e=>errors.push(e.name));
p.setDefaultTimeout(12000);
const open=async(tab='home',lang='ru')=>{
 await p.goto(base+'/?tab='+tab+'&lang='+lang,{waitUntil:'domcontentloaded'});
 await p.locator('header button').first().waitFor({timeout:40000});
 await p.waitForTimeout(950);
};
const shot=async name=>p.screenshot({path:dir+name+'.png',animations:'disabled'});
const results=[];
const login=p.locator('header').getByRole('button',{name:/Войти через Google|Sign in with Google/});
const menu=p.getByRole('button',{name:/Меню и вход|Menu & Sign In/});
for(const [width,height] of [[360,740],[390,844],[430,932]]) {
 await p.setViewportSize({width,height});
 await open();
 await shot('home-'+width);
 const rect=await login.boundingBox();
 assert.ok(rect && rect.height>=44 && rect.x+rect.width<=width);
 await menu.tap();
 await p.waitForTimeout(280);
 await shot('menu-'+width);
 const box=await p.locator('header').getByText('Гостевой доступ').evaluate(el=>el.parentElement.parentElement.parentElement.getBoundingClientRect().toJSON());
 assert.ok(box.left>=0 && box.right<=width && box.bottom<=height);
 await menu.tap();
 await p.waitForTimeout(250);
 for(const tab of ['home','stays','experiences','services','relocation','investments','crm-profile']) {
   if(tab!=='home') await open(tab);
   const layout=await p.evaluate(()=>({scrollWidth:document.documentElement.scrollWidth,viewport:innerWidth,h1:document.querySelectorAll('h1').length}));
   console.log(width,tab,layout);
   results.push({width,height,tab,...layout});
   if(width===390 && tab!=='home') await shot(tab+'-390');
 }
}
await p.setViewportSize({width:390,height:844});
await open('home','en');
assert.equal(await login.innerText(),'Sign in');
await open();
await login.tap();
const retry=p.getByRole('button',{name:'Повторить вход'});
await retry.waitFor();
await retry.tap();
await retry.waitFor();
await shot('auth-offline');
await p.getByRole('button',{name:'Закрыть',exact:true}).last().tap();
// Separate from popup: use the Firebase Auth emulator's synthetic Google credential.
await p.evaluate(async()=>{
 const sdk=await import('/src/firebase.ts');
 if(sdk.auth.app.options.projectId!=='demo-onestop'||sdk.auth.emulatorConfig?.port!==9595) throw Error('Expected emulator');
 const token=JSON.stringify({sub:'demoMobile55',email:'mobile55@example.test',email_verified:true,name:'Mobile Test'});
 await sdk.signInWithCredential(sdk.auth,sdk.GoogleAuthProvider.credential(token));
});
const account=p.getByRole('button',{name:'Меню и личный кабинет'});
await account.waitFor();
await p.waitForTimeout(1400);
await shot('signed');
await p.reload();
await account.waitFor();
await account.tap();
await p.locator('header').getByText('Личный кабинет',{exact:true}).tap();
await p.waitForTimeout(1400);
await p.getByRole('heading',{name:'Личный кабинет',exact:true}).waitFor();
await shot('account');
await account.tap();
await p.getByText('Выйти',{exact:true}).first().tap();
await login.waitFor();
console.log('Session PASS', errors);
assert.deepEqual(errors,[]);
assert.ok(results.every(row=>row.viewport===row.width && row.scrollWidth===row.width && row.h1===1));
writeFileSync(dir+'layouts.json',JSON.stringify(results,null,2)+'\n');
}finally{await browser.close();await vite.close()}
