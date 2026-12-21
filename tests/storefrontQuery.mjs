import {mobileRun} from './mobileHarness.mjs'
import assert from 'node:assert/strict'

await mobileRun(async(page,base)=>{
  page.setDefaultTimeout(15000)
  for(const [route,label] of [['services/flowers','Поиск услуг'],['experiences/yachts','Поиск впечатлений']]){
    await page.goto(base+'/phuket/'+route+'?lang=ru',{waitUntil:'domcontentloaded'})
    const search=page.getByRole('searchbox',{name:label,exact:true})
    await search.fill('test123')
    const clear=page.getByRole('button',{name:'Очистить поисковый запрос'})
    assert.ok((await clear.boundingBox()).width>=44)
    await clear.tap()
    assert.equal(await search.inputValue(),'')
    assert.ok(await search.evaluate(el=>el===document.activeElement))
    await search.fill('text')
    await search.press('Escape')
    assert.equal(await search.inputValue(),'')
    assert.equal(new URL(page.url()).pathname,'/phuket/'+route)
    await page.getByRole('button',{name:/^Фильтры/}).first().click()
    const dialog=page.getByRole('dialog',{name:'Фильтры'})
    await dialog.locator('[aria-live="polite"]').first().waitFor()
    await page.keyboard.press('Escape')
    await dialog.waitFor({state:'hidden'})
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
    console.log('PASS',route)
  }
})
