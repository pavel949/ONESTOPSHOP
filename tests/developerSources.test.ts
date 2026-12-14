import {test} from 'node:test'
import assert from 'node:assert/strict'
import {extractPage,previewSources,publicAddress} from '../server/developerSources'
import {publicLink,safeMaterials} from '../src/domain/developerSources'
test('Only public HTTPS references and safe network destinations',()=>{
 for(const ip of ['127.0.0.1','169.254.169.254','10.0.1.1','192.168.1.1','::1','100.64.1.1','0.0.0.0'])assert.equal(publicAddress(ip),false)
 for(const link of ['https://127.0.0.1/','javascript:alert(1)','https://user:pass@example.org','https://example.org?token=a','http://dev.example'])assert.equal(publicLink(link),'')
 assert.equal(safeMaterials([{kind:'overview',url:'javascript:x',title:'x'}]).length,0)
})
test('Drive folders are classified, deduplicated, partial reads do not grant approval',async()=>{
 const html='<tr data-id="123456789012"><td aria-label="Construction Update Shared folder"></td></tr>'
 const url='https://drive.google.com/drive/folders/abcdefghijk'
 const preview=await previewSources({salesKit:url},async link=>{if(link!==url)throw Error();return html+html})
 assert.equal(preview.materials.length,1)
 assert.equal(preview.materials[0].kind,'construction')
 assert.equal(preview.incomplete.length,1)
 assert.equal(extractPage('https://example.com','<a href="/plans.pdf">Floor plans</a>').materials[0].kind,'plans')
 await assert.rejects(previewSources({website:'https://example.com'},async()=>'<body>Loading...</body>'))
})
import {reviewedFacts} from '../src/domain/developerSources'
test('PDF claims require evidence, a page and all translations, source comes from server',()=>{
 const row={kind:'terms',page:2,quote:'THB 95',url:'javascript:fake',text:{ru:'95',en:'95',de:'95',th:'95',fr:'95',zh:'95'}}
 assert.deepEqual(reviewedFacts([row]),[])
 const facts=reviewedFacts([row,row,{...row,page:0},{...row,text:{}}],'https://drive.google.com/file/d/abcdef012345/view')
 assert.equal(facts.length,1)
 assert.equal(facts[0].page,2)
})
import {approvedRedirect} from '../server/developerSources'
import {materialChange} from '../src/domain/developerSources'
test('redirects remain scoped and embedded scripts cannot stage documents',()=>{
 const url='https://example.org'
 assert.equal(approvedRedirect(url,'https://www.example.org/kit'),'https://www.example.org/kit')
 assert.throws(()=>approvedRedirect(url,'https://unapproved.example/kit'))
 assert.throws(()=>approvedRedirect(url,'http://example.org/kit'))
 assert.deepEqual(extractPage(url,'<template><a href="/floor">Layout</a></template><script><a href="/terms">Pricing</a></script>').materials,[])
})
test('preview flags missing and changed documents without deleting approved records',()=>{
 const a={url:'https://example.org/list',kind:'pricing' as const,title:'Price list',version:'1'}
 const b={...a,version:'2'}
 assert.equal(materialChange(a,[a],[]),'missing')
 assert.equal(materialChange(b,[a],[b]),'changed')
 assert.equal(materialChange(a,[a],[a]),'same')
 assert.equal(materialChange(a,[],[a]),'added')
})
import {inventoryColumns,stageDeveloperInventory} from '../src/domain/developerInventory'
test('developer sheet compares exact matches, quarantines conflicting rows and never infers sale on omission',()=>{
 const old=[{unitCode:'A',areaSqm:55,salePrice:1000,availableCount:1},{unitCode:'B',areaSqm:51,salePrice:990,availableCount:1}]
 const run=(row:string)=>stageDeveloperInventory(inventoryColumns+'\n'+row,old)
 assert.equal(run('A,55,USD,1000,1').rows[0].state,'same')
 assert.equal(run('A,55,USD,1000,0').rows[0].state,'changed')
 assert.equal(run('A,55,USD,,1').rows[0].state,'unknown')
 assert.equal(run('A,55,THB,98000,1').rows[0].state,'currency')
 assert.equal(run('A,55,USD,=12,1').rows[0].state,'invalid')
 assert.deepEqual(run('A,55,USD,1000,1\nA,55,USD,1200,1').rows.map(r=>r.state),['duplicate','duplicate'])
 assert.deepEqual(run('A,55,USD,1000,1').missing,['B'])
 assert.equal(old[0].availableCount,1)
})
import {applyInventoryReview} from '../src/domain/developerInventory'
test('only reviewed changes reach an unsaved developer draft, with original inventory retained for undo',()=>{
 const sheet=inventoryColumns+'\nA,55,USD,800,0\nB,51,THB,22200,12\nC,50,USD,530,5001\nD,50,USD,,1'
 const initial=['A','B','C','D'].map((unitCode,i)=>({unitCode,salePrice:1000,availableCount:1,areaSqm:[55,51,50,50][i],title:'Original'}))
 const edit=applyInventoryReview(sheet,initial,[2],['buy_new'])
 assert.equal(edit.after[0].salePrice,800)
 assert.equal(edit.after[0].availableCount,0)
 assert.equal(edit.after[0].title,'Original')
 assert.equal(edit.before[0].salePrice,1000)
 assert.equal(edit.before[0].availableCount,1)
 assert.equal(edit.after[1],initial[1])
 for(const row of [3,4,5,6])assert.throws(()=>applyInventoryReview(sheet,initial,[2,row],['buy_new']))
 assert.throws(()=>applyInventoryReview(sheet,initial,[2],['buy_new','buy_assignment']))
 assert.throws(()=>applyInventoryReview(sheet,edit.after,[2],['buy_new']))
})
import {completePreview} from '../src/domain/developerSources'
test('staging ignores document order and quarantines conflicting classifications, preserving source references',async()=>{
 const website='https://example.com'
 const a='<a href="/a">Construction progress</a>',b='<a href="/b">Floor plans</a>'
 const first=await previewSources({website},async()=>a+b)
 const reordered=await previewSources({website},async()=>b+a)
 assert.equal(first.digest,reordered.digest)
 assert.equal(first.reports?.[0].url,website)
 assert.equal(completePreview(first),true)
 const conflict=await previewSources({website},async()=>a+b+'<a href="/a">Price list</a>')
 assert.deepEqual(conflict.conflicts,[website+'/a'])
 assert.deepEqual(conflict.materials.map(m=>m.url),[website+'/b'])
 assert.equal(completePreview(conflict),false)
})
test('over-limit sources cannot report a complete check',async()=>{
 const draft=await previewSources({website:'https://example.com'},async()=>Array.from({length:81},(_,i)=>'<a href="/'+i+'">Floor plans</a>').join(''))
 assert.equal(completePreview(draft),false)
 assert.equal(draft.truncated,true)
})
