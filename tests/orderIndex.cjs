const {build}=require('esbuild')
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const result=await build({bundle:true,write:false,define:{'process.env.NODE_ENV':'"production"'},stdin:{resolveDir:process.cwd(),loader:'tsx',contents:`
 import React from 'react'
 import {createRoot} from 'react-dom/client'
 import {OrderIndex} from './src/components/OrderIndex'
 import {LanguageProvider} from './src/i18n'
 const rows=['stay','ticket','direct','request','sale','help'].map((group,i)=>({group,key:group+'-'+i,title:'Item '+i,status:'Test',date:'2031-01-0'+(i+1)}))
 createRoot(document.body).render(<LanguageProvider><OrderIndex rows={rows} open={key=>document.title=key}/></LanguageProvider>)
 `}})
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
 try{
 const p=await browser.newPage({viewport:{width:320,height:640}})
 p.setDefaultTimeout(4000)
 await p.route('**/*',r=>r.fulfill({contentType:'text/html',body:'<html><body></body></html>'}))
 await p.goto('http://127.0.0.1/?lang=ru')
 await p.addScriptTag({content:result.outputFiles[0].text})
 await p.getByText('Item 5').waitFor()
 assert.equal(await p.locator('strong').count(),5)
 await p.locator('button').last().click()
 assert.equal(await p.locator('strong').count(),6)
 await p.locator('select').selectOption('sale')
 await p.getByText('Item 4').click()
 assert.equal(await p.title(),'sale-4')
 await p.locator('select').selectOption('')
 await p.locator('input').fill('direct-2')
 await p.locator('button').click()
 assert.equal(await p.title(),'direct-2')
 console.log('Order index search, paging, filters and selection passed')
 }finally{await browser.close()}
})()
