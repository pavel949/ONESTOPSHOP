const assert=require('node:assert/strict')
const app=require('express')(),{chromium}=require('playwright')
app.use(require('express').static('dist'));app.use((req,res)=>req.url.startsWith('/api/')?res.sendStatus(503):res.sendFile(process.cwd()+'/dist/index.html'))
const server=app.listen(3395,'127.0.0.1')
;(async()=>{const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']})
try{
for(const width of [390,320,768,1440]){
 await Promise.all(['stays','experiences','services','situations'].map(async tab=>{
 const page=await b.newPage({viewport:{width,height:844}})
 page.setDefaultTimeout(6500)
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.goto('http://127.0.0.1:3395/?lang=ru&tab='+tab)
 const search=page.locator('input[placeholder]:visible').first()
 await search.waitFor()
 await page.waitForTimeout(550)
 if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/'+tab+width+'.png'})
 assert.deepEqual(errors,[])
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width,tab)
 if(['experiences','services'].includes(tab)){
 const rail=page.getByRole('navigation',{name:'Подборки каталога'})
 await rail.waitFor()
 assert.equal(await rail.count(),1)
 await search.fill('noResultZz093')
 await page.waitForTimeout(650)
 assert.equal(await rail.count(),0)
 assert.equal(await page.locator('[data-discover]').count(),0)
 await search.fill('')
 await rail.getByRole('button',{name:tab==='services'?'Цветы':'Экскурсии'}).click()
 await page.waitForURL(u=>u.pathname.endsWith(tab==='services'?'/flowers':'/tours'))
 await page.goBack()
 await rail.waitFor()
 }
 await page.close()
 console.log(width,tab,'OK')
 }))
}
}finally{await b.close();server.close()}
})().catch(e=>{console.error(e);process.exit(1)})
