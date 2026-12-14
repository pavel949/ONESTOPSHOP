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
