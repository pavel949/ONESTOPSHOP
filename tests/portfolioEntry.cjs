const assert=require('node:assert/strict')
const app=require('express')(),{chromium}=require('playwright')
app.use(require('express').static('dist'));app.use((req,res)=>req.url.startsWith('/api/')?res.sendStatus(503):res.sendFile(process.cwd()+'/dist/index.html'))
const server=app.listen(3384,'127.0.0.1')
;(async()=>{const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']})
try{
for(const width of [320,390,1440]){
 const p=await b.newPage({viewport:{width,height:844}})
 p.setDefaultTimeout(9000)
 await p.goto('http://127.0.0.1:3384/?lang=ru&tab=home')
 await p.getByText('Партнёрам',{exact:true}).last().click()
 await p.getByText('Подключить объекты УК',{exact:true}).click()
 const select=p.locator('#partner-form select').first()
 await p.getByText('Подключите объекты под управлением',{exact:true}).waitFor()
 assert.equal(await select.inputValue(),'management_company')
 if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/management'+width+'.png'})
 await p.getByRole('button',{name:'Перейти к анкете'}).click()
 for(const track of ['property_owner','service_provider','experience_operator','management_company']){
   await select.selectOption(track)
   await p.reload()
   assert.equal(await select.inputValue(),track)
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width)
 }
 console.log(width,'partner routes OK')
 await p.close()
}
}finally{await b.close();server.close()}
})().catch(e=>{console.error(e);process.exit(1)})
