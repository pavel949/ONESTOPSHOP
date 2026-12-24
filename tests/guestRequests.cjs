// Guest requests without an account in every section, on the compiled client with a mocked API.
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path')
const {chromium}=require('playwright')
const root=path.join(process.cwd(),'dist'),shots=process.env.GUEST_SHOTS
const type={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.jpg':'image/jpeg','.svg':'image/svg+xml','.woff2':'font/woff2'}
const posts=[]
const villa={code:'V1',total:9000000,fit:'fits'}
const server=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://x')
  if(url.pathname.startsWith('/api/')){
    let body='';req.on('data',c=>body+=c).on('end',()=>{
      const json=(value,status=200)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify(value))}
      const input=body?JSON.parse(body):{}
      if(url.pathname==='/api/transfers/estimate')return json({night:false,price:{base:980,min:980,max:980}})
      if(url.pathname==='/api/layantara/search')return json({minimum:1,options:[villa],alternative:null})
      if(url.pathname==='/api/layantara/request'||url.pathname.startsWith('/api/guest/')){
        posts.push({path:url.pathname,input,auth:req.headers.authorization})
        return json(url.pathname.includes('guest')?{ok:true,reference:'ABCD1234'}:{id:'enq_'+'a'.repeat(40),existing:false})
      }
      json({},503)
    })
    return
  }
  const file=path.join(root,path.normalize(url.pathname)),found=file.startsWith(root)&&fs.existsSync(file)&&fs.statSync(file).isFile()?file:path.join(root,'index.html')
  res.writeHead(200,{'content-type':type[path.extname(found)]||'application/octet-stream'});fs.createReadStream(found).pipe(res)
})
;(async()=>{
  await new Promise(done=>server.listen(3178,'127.0.0.1',done))
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']})
  const open=async(url,width=390)=>{
    const page=await(await browser.newContext({viewport:{width,height:844},isMobile:width<600,hasTouch:width<600})).newPage()
    page.setDefaultTimeout(15000)
    await page.goto('http://127.0.0.1:3178'+url)
    return page
  }
  const shot=async(page,name)=>{if(shots)await page.screenshot({path:path.join(shots,name+'.png')})}
  const contact=async(page,id)=>{
    await page.locator('#'+id+'-name').fill('Анна')
    await page.locator('#'+id+'-phone').fill('+7 916 123-45-67')
    await page.locator('[data-guest-contact] input[type=radio]').nth(1).check()
  }
  try{
    // Transfer: no Google sign-in anywhere on the way.
    let page=await open('/phuket/services/transfers?lang=ru')
    const form=page.locator('[data-transfer]')
    await form.locator('select').nth(2).selectOption({index:1})
    await form.locator('input[type=date]').first().fill('2032-06-20')
    await form.locator('input[type=time]').first().fill('10:30')
    const next=form.locator('button[type=submit]')
    await next.click();await next.click()
    await form.locator('input').last().fill('Test hotel')
    await form.getByText(/980 ฿/).first().waitFor()
    await next.click()
    await page.locator('[data-guest-contact]').waitFor()
    await shot(page,'transfer-form')
    await contact(page,'transfer-guest')
    await page.getByRole('button',{name:'Отправить запрос',exact:true}).click()
    await page.getByText(/Telegram \+79161234567/).waitFor()
    await page.getByText(/ABCD1234/).waitFor()
    await shot(page,'transfer-sent')
    const transfer=posts.pop()
    assert.equal(transfer.path,'/api/guest/transfer')
    assert.equal(transfer.auth,undefined)
    assert.equal(transfer.input.review.outbound.date,'2032-06-20')
    assert.match(transfer.input.message,/Test hotel/)
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),390)
    await page.context().close()

    // A service from the list: contacts typed in the form are not asked for again, and details are optional.
    page=await open('/phuket/services/cleaning?lang=ru')
    await page.locator('main').getByText('Проверить даты',{exact:true}).first().click()
    await contact(page,'transfer-guest')
    await shot(page,'service-form')
    await page.locator('form:has(#transfer-guest-name) button[type=submit]').click()
    await page.getByText(/ABCD1234/).first().waitFor()
    await shot(page,'service-sent')
    assert.equal(await page.locator('#guest-request-name').count(),0)
    const service=posts.pop()
    assert.equal(service.path,'/api/guest/enquiry')
    assert.equal(service.auth,undefined)
    assert.match(JSON.stringify(service.input),/Анна/)
    await page.context().close()

    // Layantara: choose a villa, leave a phone, get the reply channel back.
    page=await open('/?tab=stays&project=layantara-villa-resort&lang=ru&villaIn=2032-06-20&villaOut=2032-06-23')
    // One villa of this category is free, so its card adds it straight to the request.
    await page.locator('#villa-types').getByRole('button',{name:'Выбрать',exact:true}).click()
    await page.locator('#villa-request').scrollIntoViewIfNeeded()
    const send=page.locator('#villa-request button[type=submit]')
    assert.equal(await send.innerText(),'Запросить бронирование')
    await contact(page,'villa-guest')
    await page.locator('#villa-request').scrollIntoViewIfNeeded()
    await shot(page,'villa-form')
    await send.click()
    await page.getByText(/Telegram \+79161234567/).waitFor()
    await shot(page,'villa-sent')
    const stay=posts.pop()
    assert.equal(stay.path,'/api/layantara/request')
    assert.equal(stay.input.guest.phone,'+7 916 123-45-67')
    assert.deepEqual(stay.input.selected.map(v=>v.code),['V1'])
    await page.context().close()

    // Real estate: the buyer brief asks for a contact instead of Google, survives Cancel and sends once.
    for(const width of [390,1440]){
      page=await open('/phuket/real-estate/sale?lang=ru',width)
      const brief=page.locator('[data-buyer-brief]').first()
      await brief.locator('summary').waitFor()
      if(!await brief.locator('[name=area]').isVisible())await brief.locator('summary').click()
      await brief.locator('[name=area]').fill('Bang Tao')
      await brief.locator('[name=permission]').check()
      await brief.locator('button[type=submit]').click()
      const dialog=page.locator('[data-guest-request]')
      await dialog.locator('#guest-request-name').waitFor()
      await dialog.getByRole('button',{name:'Отмена',exact:true}).click()
      await dialog.locator('#guest-request-name').waitFor({state:'hidden'})
      assert.equal(await brief.locator('[name=area]').inputValue(),'Bang Tao')
      assert.equal(posts.length,0)
      await brief.locator('button[type=submit]').click()
      await contact(page,'guest-request')
      await shot(page,'brief-contact-'+width)
      assert(await page.evaluate(()=>document.documentElement.scrollWidth)<=width)
      await dialog.locator('button[type=submit]').click()
      await dialog.getByText(/ABCD1234/).waitFor()
      await shot(page,'brief-sent-'+width)
      await dialog.getByRole('button',{name:'Готово',exact:true}).click()
      await brief.getByText(/Ответим по указанному контакту/).waitFor()
      const purchase=posts.pop()
      assert.equal(posts.length,0)
      assert.equal(purchase.path,'/api/guest/enquiry')
      assert.equal(purchase.auth,undefined)
      assert.equal(purchase.input.enquiry.buyerBrief.area,'Bang Tao')
      assert.equal(purchase.input.enquiry.enquiryType,'purchase_inquiry')
      assert.equal('targetOwnerId' in purchase.input.enquiry,false)
      await page.context().close()
    }

    // Every section stays on the storefront.
    page=await open('/?tab=home&lang=ru')
    await page.locator('[data-support]').waitFor()
    assert.equal(await page.locator('footer a[href^="/lifestyle/phuket"]').count(),1)
    await page.context().close()
    console.log('PASS guest requests without an account')
  }finally{await browser.close();server.close()}
})().catch(error=>{console.error(error);process.exit(1)})
