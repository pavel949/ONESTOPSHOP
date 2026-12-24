import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {defaults,field,indexEntry} from '../src/components/FieldGuide'
import {phuketOutings} from '../src/data/phuketOutings'
import {guideDestination, topics} from '../src/domain/guides'
import {lifestyleGuides} from '../src/domain/lifestyleGuides'
import {marketRoute} from '../src/domain/marketHubs'

test('each evergreen card resolves to one full bilingual checklist and its local image',()=>{
  const structured=defaults.filter(field)
  for(const lang of ['en','ru'] as const) {
    const index=lang==='ru'?0:1
    const cards=lifestyleGuides(lang)
    assert.equal(cards.length,structured.length)
    assert.equal(new Set(cards.map(c=>c.id)).size,structured.length)
    assert.deepEqual(new Set(cards.map(c=>c.section)),new Set(['today','things','food','areas','living']))
    for(const card of cards) {
      const target=new URL(card.href,'https://example.test')
      assert.equal(target.pathname,'/lifestyle/phuket')
      assert.equal(target.searchParams.get('lang'),lang)
      assert.equal(target.searchParams.get('read'),card.id)
      assert.equal(target.hash,'#lifestyle-library')
      assert.match(card.image,/^\/(guides|bang)\/[\w/-]+\.webp$/)
      assert.equal(readFileSync('public'+card.image).toString('ascii',8,12),'WEBP')
      assert.ok(card.alt.trim()&&card.area.trim())
      const rows=structured.filter(row=>row.id===card.id)
      assert.equal(rows.length,1)
      assert.equal(indexEntry(rows[0],index).title,card.title)
      assert.equal(field(rows[0])?.intro[index],card.summary)
      assert.equal(lifestyleGuides('ru',[{...rows[0],title:'Правка редакции'}])[0].title,'Правка редакции','a card repeats the published title')
    }
  }
})
test('outings use real area records and relevant commercial destinations without fabricated publication dates',()=>{
  for(const article of phuketOutings){
    const row=defaults.find(g=>g.id===article.id)!
    assert.equal(row.published,0)
    assert.equal(row.updated,0)
    assert.equal(row.area,defaults.find(g=>g.id===article.district)?.area)
    assert.ok(topics.includes(row.topic))
    const url=guideDestination(row.topic)?.[0]
    assert.equal(url,article.category==='food'?'/phuket/experiences/restaurants':'/phuket/experiences/tours')
    assert.ok(marketRoute(url))
    assert.ok(article.checklist.length>=3&&article.sections.length>=3)
    for(const pair of [article.title,article.intro,...article.sections.flatMap(s=>[s.heading,s.body]),...article.checklist]){
      assert.ok(pair[0].trim()&&pair[1].trim())
      assert.doesNotMatch(pair[1],/[а-яё]/i)
    }
  }
})
