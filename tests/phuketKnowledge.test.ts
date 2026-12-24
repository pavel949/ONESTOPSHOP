import {it} from 'node:test'
import assert from 'node:assert/strict'
import {defaults,indexEntry,field} from '../src/components/FieldGuide'
import {selectGuides,topics} from '../src/domain/guides'
import {phuketAreas} from '../src/data/phuketAreas'
import {phuketPlaybooks} from '../src/data/phuketPlaybooks'

it('each structured guide resolves once, has both languages and respects editorial overrides',()=>{
 const articles=[...phuketAreas,...phuketPlaybooks]
 assert.equal(new Set(articles.map(a=>a.id)).size,articles.length)
 for(const article of articles){
  const rows=defaults.filter(g=>g.id===article.id)
  assert.equal(rows.length,1)
  assert.ok(topics.includes(rows[0].topic))
  const page=field(rows[0])!
  assert.deepEqual(page.title,article.title)
  assert.deepEqual(page.intro,article.intro)
  assert.deepEqual(page.checklist,article.checklist)
  assert.deepEqual(page.sections.slice(0,article.sections.length),article.sections)
  assert.equal(field({...rows[0],title:'Published revision'})!.title[0],'Published revision')
  assert.ok(article.sections.length>=2 && article.checklist.length>=2)
  for(const pair of [article.title,article.intro,...article.sections.flatMap(s=>[s.heading,s.body]),...article.checklist]){
   assert.ok(pair[0].trim()&&pair[1].trim())
  }
 }
})
it('guide index matches both languages, topic, district aliases and format together',()=>{
 for(const lang of [0,1] as const){
  const list=defaults.map(g=>indexEntry(g,lang))
  for(const query of ['school','школу']){
   assert.ok(selectGuides(list,query,'Школы','','Инструкция','',[]).some(g=>g.id==='phuket-school-shortlist'))
  }
  for(const query of ['Bang Tao','Бангтао','Bangtao']){
   assert.deepEqual(selectGuides(list,query,'','','Район','',[]).map(g=>g.id),['bang'])
  }
 }
})
