const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const base=process.env.E2E_BASE_URL||'http://localhost:5199'
assert(['localhost','127.0.0.1'].includes(new URL(base).hostname))
// Every masthead control stays on screen in both languages, so the menu and sign-in are always reachable.
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1']})
 try{
  for(const lang of ['ru','en'])for(const w of [1024,1280,1366,1440,1536]){
   const p=await (await b.newContext({viewport:{width:w,height:800}})).newPage()
   await p.goto(base+'/?tab=stays&lang='+lang,{waitUntil:'domcontentloaded'})
   const menu=p.getByRole('button',{name:lang==='ru'?'Меню и вход':'Menu & Sign In'}).first()
   await menu.waitFor()
   const off=await p.evaluate(()=>[...document.querySelectorAll('.site-header .masthead :is(a,button)')]
     .filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&(r.right>innerWidth+0.5||r.left<-0.5)})
     .map(e=>(e.getAttribute('aria-label')||e.textContent||'').trim().slice(0,30)))
   assert.deepEqual(off,[],`${lang} ${w}: masthead controls off screen`)
   await p.close()
  }
  console.log('masthead fits 1024–1536 in Russian and English')
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exit(1)})
