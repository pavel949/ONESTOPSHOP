// Offline catalog and synthetic rates. Never send a booking or contact WhatsApp.
const assert=require('node:assert/strict')
const express=require('express'),{chromium}=require('playwright')
const app=express()
app.use(express.static('dist'))
app.use((req,res)=>req.url.startsWith('/api/')?res.sendStatus(503):res.sendFile(process.cwd()+'/dist/index.html'))
const server=app.listen(3193,'127.0.0.1')
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']})
 try{
  for(const width of [390,320,430]){
   const height=width===320?640:844
   const p=await b.newPage({viewport:{width,height},isMobile:true,hasTouch:true})
   p.setDefaultTimeout(9000)
   await p.goto('http://127.0.0.1:3193/?tab=home&lang=ru')
   await p.locator('[data-support]').waitFor()
   await p.route('**/api/layantara/search',r=>r.fulfill({json:{minimum:5,options:[
     {code:'V1',fit:'review',total:6000000},{code:'B23',fit:'review',total:7800000},{code:'G6',fit:'review',total:null}
   ]}}))
   await p.locator('[data-shelf=rentals] button').filter({hasText:'Layantara'}).tap()
   for(const [beds,code,price] of [[2,'V1','60000'],[3,'B23','78000']]){
    await p.getByRole('button',{name:beds+' спальни',exact:true}).first().tap()
    const unit=p.getByRole('button',{name:new RegExp('^'+code+' ·')}).first()
    await unit.waitFor()
    assert.equal(await p.getByText(/Подходят по вместимости · 0/).count(),0)
    await unit.evaluate(e=>e.scrollIntoView({block:'center'}))
    await p.waitForTimeout(500)
    await unit.tap()
    await p.waitForTimeout(550)
    assert.equal(await unit.getAttribute('aria-pressed'),'true')
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width)
    if(process.env.SNAPS)await p.screenshot({path:process.env.SNAPS+width+code+'.jpg'})
    const wa=p.getByRole('link',{name:/Открыть запрос в WhatsApp/}).first()
    const next=p.getByRole('button',{name:'Продолжить',exact:true})
    if(await next.isVisible())await next.tap()
    await p.waitForTimeout(600)
    const rect=await wa.boundingBox()
    console.log(width,code,rect?.y,height)
    assert(rect&&rect.y>=0&&rect.y+rect.height<=height)
    const msg=decodeURIComponent(await wa.getAttribute('href')).replace(/\s/g,'')
    assert(msg.includes(code)&&msg.includes(price))
    await unit.tap()
   }
   await p.close()
  }
 }finally{await b.close();server.close()}
})()
