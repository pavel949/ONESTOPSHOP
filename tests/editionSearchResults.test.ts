import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import EditionSearchResults from '../src/components/EditionSearchResults'
import {guideItem,storyItem,type Item} from '../src/domain/edition'
import {lifestyleGuides} from '../src/domain/lifestyleGuides'
import type {LifestyleArticle} from '../src/domain/lifestyle'

const story:LifestyleArticle={
  id:'walk',slug:'walk',title:'Market walk',summary:'An outing',body:'Route',destination:'phuket',locale:'en',
  area:'Bang Tao',venue:'Market',topic:'food',kind:'guide',author:'Editorial',status:'published',updatedAt:null,
  revision:1,sources:[],checkedAt:'2026-03-01',media:[],audience:[],relatedCategories:['restaurants','javascript:alert(0)']
}
const render=(items:Item[],q='walk',destination:'phuket'|'bali'='phuket')=>renderToStaticMarkup(createElement(
  EditionSearchResults,{items,q,destination,locale:'en'}))
test('search groups deduplicate places and catalogue routes, and never trust authored links',()=>{
  const first=storyItem(story)
  const second=storyItem({...story,id:'other',slug:'other',area:'Bangtao'})
  const html=render([first,second,first])
  assert.match(html,/Stories <b>2/)
  assert.match(html,/Places · 1/)
  assert.match(html,/Catalogues · 1/)
  assert.match(html,/restaurants/)
  assert.doesNotMatch(html,/javascript:|available/i)
  assert.equal(render([first],'   '),'')
})
test('Phuket guide actions retain real links and stay isolated from other destinations',()=>{
  const guides=lifestyleGuides('en').filter(g=>['bang','phuket-home-bills'].includes(g.id)).map(guideItem)
  const html=render(guides)
  assert.match(html,/Practical help · 1/)
  assert.match(html,/area=Bangtao/)
  assert.match(html,/read=phuket-home-bills/)
  assert.doesNotMatch(render(guides,'walk','bali'),/phuket|Bangtao/)
})
test('urgent Phuket searches show assistance even without results and suppress upsells',()=>{
  assert.match(render([],'police'),/tel:191/)
  const html=render([storyItem(story)],'hospital')
  assert.match(html,/phuket\/safety/)
  assert.doesNotMatch(html,/restaurants/)
  assert.doesNotMatch(render([],'police','bali'),/tel:191/)
})
