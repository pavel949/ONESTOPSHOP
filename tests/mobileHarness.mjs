import {createServer} from 'vite';
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const base='http://127.0.0.1:5385';
export async function mobileRun(check, localPort, {desktop=false, inventoryPort, listingPort, offersPort, hotelPort, placesPort}={}){
const proxy={};
for(const [path,port] of [['/api/admin/sale-finance',localPort],['/api/inventory/availability',inventoryPort],['/api/admin/listings',listingPort],['/api/admin/offers',offersPort],['/api/admin/hotels',hotelPort],['/api/hotels',hotelPort],['/api/places',placesPort],['/api/admin/places',placesPort]]){
  if(port===undefined)continue;
  assert.ok(Number.isInteger(port)&&port>0&&port<65536);
  proxy[path]='http://127.0.0.1:'+port;
}
const vite=await createServer({
  cacheDir:(process.env.TMPDIR||'/tmp')+'/oss-mobile55',
  server:{proxy,host:'127.0.0.1',port:5385,strictPort:true,hmr:false,watch:null},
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
            "\nimport {connectFirestoreEmulator} from 'firebase/firestore'; import {connectAuthEmulator,signInWithEmailAndPassword,signInWithCredential} from 'firebase/auth'; export {signInWithEmailAndPassword,signInWithCredential,GoogleAuthProvider};"
          );
        },
      },
    ],
});
await vite.listen();
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']});
try {
const ctx=await browser.newContext({isMobile:!desktop,hasTouch:!desktop,viewport:desktop?{width:1440,height:950}:{width:360,height:740},locale:'ru-RU',serviceWorkers:'block',deviceScaleFactor:+(process.env.DSF||1)});
await ctx.route('**/*',r=>[base,'http://127.0.0.1:8585','http://127.0.0.1:9595'].includes(new URL(r.request().url()).origin)?r.continue():r.abort());
const p=await ctx.newPage();
// FAIL_SHOT=/tmp/failed.png keeps the screen on which a journey stopped.
try{await check(p,base)}catch(error){if(process.env.FAIL_SHOT)await p.screenshot({path:process.env.FAIL_SHOT,fullPage:true}).catch(()=>{});throw error}
} finally {await browser.close();await vite.close()}
}
