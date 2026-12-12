import {chromium} from 'playwright'
import fs from 'node:fs'
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost']})
const base='http://localhost:3199'
const dir=new URL('../evidence/',import.meta.url)
const save=(name,obj)=>fs.writeFileSync(new URL(name+'.json',dir),JSON.stringify(obj,null,2))
async function pageFor(w){
const p=await browser.newPage({viewport:{width:w,height:w<768?844:900},serviceWorkers:'block'})
await p.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort())
return p
}
let rows=[]
for(let w of [390,1440,360,430,768,1024,1280,1920]){
const p=await pageFor(w)
let errors=0
p.on('pageerror',()=>errors++)
for(const tab of ['home','stays','services','investments','experiences','relocation','situations','become-partner','consoles','crm-profile','destination-config']){
await p.goto(base+'/?tab='+tab+'&lang=ru')
await p.waitForTimeout(950)
const row=await p.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,h1:document.querySelectorAll('h1').length,route:location.search,broken:[...document.images].filter(i=>i.complete&&!i.naturalWidth).length,small:[...document.querySelectorAll('button')].filter(b=>b.offsetHeight&&b.offsetHeight<24).length,resources:performance.getEntriesByType('resource').length,fcp:performance.getEntriesByName('first-contentful-paint')[0]?.startTime}))
rows.push({tab,...row,errors})
save('renders',rows)
if([390,1440].includes(w)&&['home','stays','services','investments','experiences','relocation'].includes(tab)){
await p.screenshot({path:new URL(tab+w+'.png',dir).pathname})
await p.addScriptTag({path:'/tmp/qa/node_modules/axe-core/axe.min.js'})
save('axe-'+tab+w,await p.evaluate(async()=> (await axe.run({runOnly:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']})).violations.map(v=>[v.id,v.impact,v.nodes.length,v.nodes[0].target])))
}
}
await p.close()
}
await browser.close()
