// Guest requests without an account and the pilot storefront, on the compiled client with a mocked API.
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path')
const {chromium}=require('playwright')
const root=path.join(process.cwd(),'dist'),shots=process.env.GUEST_SHOTS
const type={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.jpg':'image/jpeg','.svg':'image/svg+xml','.woff2':'font/woff2'}
let pilot=false
const posts=[]
const villa={code:'V1',total:9000000,fit:'fits'}
const server=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://x')
  if(url.pathname.startsWith('/api/')){
    let body='';req.on('data',c=>body+=c).on('end',()=>{
      const json=(value,status=200)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify(value))}
      const input=body?JSON.parse(body):{}
      if(url.pathname==='/api/storefront')return json({pilot})
      if(url.pathname==='/api/transfers/estimate')return json({night:false,price:{base:980,min:980,max:980}})
      if(url.pathname==='/api/layantara/search')return json({minimum:1,options:[villa],alternative:null})
      if(url.pathname==='/api/layantara/request'||url.pathname==='/api/guest/transfer'){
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

    // Layantara: choose a villa, leave a phone, get the reply channel back.
    page=await open('/?tab=stays&project=layantara-villa-resort&lang=ru&villaIn=2032-06-20&villaOut=2032-06-23')
    await page.getByRole('button',{name:/^V1 · /}).first().click()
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

    // Pilot off: the full storefront is untouched.
    page=await open('/?tab=home&lang=ru')
    await page.locator('[data-support]').waitFor()
    assert.equal(await page.locator('[data-pilot-home]').count(),0)
    assert.equal(await page.locator('[data-edition]').count(),1)
    await page.context().close()

    // Pilot on: two offers, and a direct link to a closed section leads home.
    pilot=true
    for(const width of [390,1440]){
      page=await open('/?tab=home&lang=ru',width)
      await page.locator('[data-pilot-home]').waitFor()
      assert.equal(await page.locator('[data-edition]').count(),0)
      await shot(page,'pilot-home-'+width)
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width)
      await page.getByRole('button',{name:/Трансфер из аэропорта/}).click()
      await page.locator('[data-transfer]').waitFor()
      await page.goBack()
      await page.locator('[data-pilot-home]').waitFor()
      await page.getByRole('button',{name:/Layantara Villa Resort/}).click()
      await page.locator('#villa-dates').waitFor()
      await page.context().close()
    }
    for(const url of ['/phuket/experiences?lang=ru','/phuket/real-estate/sale?lang=ru','/?tab=relocation&lang=ru','/phuket/services?lang=ru']){
      page=await open(url)
      await page.locator('[data-pilot-home]').waitFor()
      await page.context().close()
    }
    console.log('PASS guest requests and pilot storefront')
  }finally{await browser.close();server.close()}
})().catch(error=>{console.error(error);process.exit(1)})
