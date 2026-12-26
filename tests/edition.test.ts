import assert from 'node:assert/strict'
import {test} from 'node:test'
import {
  editionDay, editionFilters, editionHref, editionLink, guideItem, isArticle,
  matchItem, readableDate, routeState, sectionFor, storyItem, withinPeriod
} from '../src/domain/edition'
import {editionAction, savedItems, savedKey, sensitiveArticle} from '../src/domain/editionActions'
import {lifestyleGuides} from '../src/domain/lifestyleGuides'
import type {LifestyleArticle} from '../src/domain/lifestyle'
import {marketParams} from '../src/domain/marketHubs'

const story: LifestyleArticle = {
  id:'abcdef01234567890123456789abcdef', destination:'phuket', locale:'en',
  slug:'market-walk', title:'A market walk', summary:'Where to start',
  body:'Choose a meeting point', topic:'food', audience:['Families'], kind:'guide',
  area:'Bang Tao', author:'Editor', checkedAt:'2026-12-10', tags:['Indoor','Free'],
  sources:[], media:[], relatedCategories:[], revision:1, status:'published', updatedAt:null
}
const event=(startsAt:string,endsAt=startsAt)=>storyItem({...story,kind:'event',event:{startsAt,endsAt}})
const asUrl=(url:string)=>new URL(url,'https://example.test')

test('dates follow the island at the same instant and at local midnight',()=>{
  const instant=new Date('2026-12-18T16:30:00Z')
  assert.equal(editionDay('phuket',instant),'2026-12-18')
  assert.equal(editionDay('bali',instant),'2026-12-19')
  assert.equal(editionDay('phuket',new Date('2026-12-18T17:00:00Z')),'2026-12-19')
  assert.match(readableDate(instant.toISOString(),'en','phuket'),/23:30/)
  assert.match(readableDate(instant.toISOString(),'en','bali'),/00:30/)
  assert.doesNotMatch(readableDate('2026-12-18','ru','phuket'),/\d:\d/)
  assert.equal(readableDate('invalid','en','phuket'),'')
  assert.equal(withinPeriod(event(instant.toISOString()),'today','2026-12-18','phuket'),true)
  assert.equal(withinPeriod(event(instant.toISOString()),'today','2026-12-18','bali'),false)
})

test('Phuket weekend includes overlapping events, advances on Monday and spans New Year',()=>{
  const weekend=(day:string,start:string,end?:string)=>withinPeriod(event(start,end),'weekend',day,'phuket')
  assert.equal(weekend('2026-12-18','2026-12-18'),false)
  assert.equal(weekend('2026-12-18','2026-12-18','2026-12-19'),true)
  assert.equal(weekend('2026-12-19','2026-12-20'),true)
  assert.equal(weekend('2026-12-20','2026-12-19'),false)
  assert.equal(weekend('2026-12-20','2026-12-20'),true)
  assert.equal(weekend('2026-12-20','2026-12-26'),false)
  assert.equal(weekend('2026-12-21','2026-12-26'),true)
  assert.equal(weekend('2022-12-31','2023-01-01'),true)
  const expired=storyItem({...story,kind:'event',event:{startsAt:'2026-12-19',endsAt:'2026-12-19'},eventPast:true})
  assert.equal(withinPeriod(expired,'weekend','2026-12-19','phuket'),false)
  assert.equal(withinPeriod(storyItem(story),'today','2026-12-19','phuket'),false)
  assert.equal(withinPeriod(event('2026-12-22','2026-12-24'),'2026-12-23','2026-12-18','phuket'),true)
  assert.equal(withinPeriod(event('2026-12-22','2026-12-24'),'2026-12-25','2026-12-18','phuket'),false)
})

test('edition routes keep only public filters and distinguish guide bookmarks, articles, categories and archive',()=>{
  const filters=new URLSearchParams({q:'  ตลาด  ',area:'Bang Tao',when:'weekend',kind:'event',audience:'Families',saved:'1',
    token:'private',role:'admin',dest:'bali',read:'kamala',section:'food',lang:'en'})
  const url=asUrl(editionHref('phuket','ru','Еда и напитки',filters))
  const parsed=routeState(url.pathname+'/',url.search)
  assert.equal(parsed.topic,'Еда и напитки')
  assert.equal(parsed.slug,undefined)
  assert.equal(parsed.archive,false)
  assert.deepEqual(Object.fromEntries(parsed.params),{q:'ตลาด',area:'Bang Tao',when:'weekend',kind:'event',audience:'Families',saved:'1',lang:'ru'})
  assert.equal(editionFilters(new URLSearchParams({q:'x'.repeat(300)})).get('q')?.length,100)
  assert.equal(filters.get('lang'),'en')
  assert.equal(routeState('/lifestyle/phuket','?read=bang&section=food').topic,'')
  assert.equal(routeState('/lifestyle/phuket','?view=photos&section=food').topic,'')
  assert.equal(routeState('/lifestyle/phuket/category/%FF','').topic,'')
  assert.equal(routeState('/lifestyle/phuket/articles/market-walk','?section=food').topic,'food')
  assert.equal(routeState('/lifestyle/phuket/articles/market-walk','').slug,story.slug)
  const archive=asUrl(editionHref('bali','en','',filters,true))
  assert.equal(archive.pathname,'/lifestyle/bali/archive')
  assert.ok(routeState(archive.pathname,archive.search).archive)
})

test('published story cards respect destination and language and choose the first usable image',()=>{
  assert.ok(isArticle(story,'phuket','en'))
  assert.equal(isArticle(story,'bali','en'),false)
  assert.equal(isArticle(story,'phuket','ru'),false)
  for(const overrides of [{status:'draft'},{slug:'not/a/slug'},{id:undefined},{slug:null},{media:null}]){
    assert.equal(isArticle({...story,...overrides},'phuket','en'),false,JSON.stringify(Object.keys(overrides)))
  }
  const card=storyItem({...story,media:[
    {kind:'image',url:'http://example.test/photo.jpg',alt:'Ignored',license:'Fixture'},
    {kind:'image',url:'/guides/rawai.webp',alt:'Rawai',license:'Fixture'}
  ]})
  assert.equal(card.image,'/guides/rawai.webp')
  assert.equal(card.alt,'Rawai')
  assert.equal(card.href,'/lifestyle/phuket/articles/market-walk?lang=en')
  assert.equal(card.key,'article-'+story.id)
  assert.equal(sectionFor('restaurants','event'),'today')
  assert.equal(sectionFor('restaurants','review'),'food')
  assert.equal(sectionFor('neighborhoods','guide'),'areas')
  assert.equal(sectionFor('schools','guide'),'living')
})

test('section, area aliases, search, audience and format intersect without claiming unsupported features',()=>{
  const item=storyItem(story)
  const matches=(changes:Record<string,string>,topic='food')=>matchItem(item,topic,new URLSearchParams({
    q:'meeting',area:'Банг Тао',audience:'Families',kind:'guide',when:'indoor',...changes
  }),'2026-12-18','phuket')
  assert.ok(matches({}))
  assert.ok(matches({q:'บางเทา',area:'Bangtao',when:'free'}))
  assert.ok(matches({q:'bang-tao',when:'family'}))
  assert.equal(matches({},'areas'),false)
  for(const filters of [{area:'Rawai'},{q:'surf'},{audience:'Investors'},{kind:'review'},{when:'today'}]){
    assert.equal(matches(filters),false)
  }
  const cards=lifestyleGuides('en').map(guideItem)
  for(const id of ['phuket-school-shortlist','phuket-kata-morning']){
    const guide=cards.find(c=>c.guideId===id)!
    assert.ok(withinPeriod(guide,'family','2026-12-18','phuket'),id)
    assert.equal(withinPeriod(guide,'free','2026-12-18','phuket'),false)
  }
})

test('editorial actions land on canonical customer and supplier surfaces without importing arbitrary targets',()=>{
  for(const [key,tab,niche,value] of [
    ['stays','stays','area','Bangtao'],['property','investments'],['experiences','experiences'],['services','services'],
    ['yachts','experiences','exp','hub:yachts'],['restaurants','experiences','exp','restaurants'],
    ['events','experiences','exp','events'],['cars','services','svc','auto_rental'],
    ['flowers','services','svc','flowers'],['transfers','services','svc','transfer'],
    ['owners','become-partner','supply','stays'],['managed','become-partner','supply','managed'],['sales','become-partner','supply','sales']
  ]){
    const action=editionLink(key,'phuket','ru','Bang Tao')!
    assert.ok(action.label.trim())
    const url=asUrl(action.href)
    const params=marketParams(url.pathname,url.search)
    assert.equal(url.origin,'https://example.test')
    assert.equal(params.get('dest'),'phuket')
    assert.equal(params.get('lang'),'ru')
    assert.equal(params.get('tab'),tab,key)
    if(niche)assert.equal(params.get(niche),value,key)
    if(key!=='stays')assert.equal(params.has('area'),false)
  }
  assert.equal(asUrl(editionLink('stays','bali','en')!.href).searchParams.get('dest'),'bali')
  for(const unknown of ['https://example.test/checkout','constructor','__proto__','admin'])assert.equal(editionLink(unknown,'phuket','en'),undefined)
})

test('editorial telemetry respects privacy signals, sensitive subjects and opaque article identifiers',t=>{
  const fake=(key:string,value:unknown)=>{
    const original=Object.getOwnPropertyDescriptor(globalThis,key)
    Object.defineProperty(globalThis,key,{value,configurable:true})
    t.after(()=>{if(original)Object.defineProperty(globalThis,key,original);else Reflect.deleteProperty(globalThis,key)})
  }
  const privacy={doNotTrack:'0',globalPrivacyControl:false}
  const requests:RequestInit[]=[]
  fake('navigator',privacy)
  fake('window',{sessionStorage:{getItem:()=>'sample-session'}})
  fake('document',{documentElement:{lang:'en'}})
  fake('location',{pathname:'/lifestyle/phuket',search:'?q=private-text'})
  fake('fetch',async(_url:string,options:RequestInit)=>{requests.push(options);return new Response()})
  privacy.doNotTrack='1'
  editionAction('phuket','read',story)
  privacy.doNotTrack='0'
  privacy.globalPrivacyControl=true
  editionAction('phuket','read',story)
  privacy.globalPrivacyControl=false
  for(const change of [{topic:'Health'},{tags:['visa']},{title:'Как найти юриста'},{title:'Медицинские услуги'},{title:'Врач на Пхукете'},{title:'Hospital admission'}]){
    const article={...story,...change}
    assert.ok(sensitiveArticle(article),JSON.stringify(change))
    editionAction('phuket','read',article)
  }
  assert.equal(requests.length,0)
  assert.equal(sensitiveArticle({...story,title:'Локальный спорт'}),false)
  editionAction('phuket','read',story)
  editionAction('phuket','market',{...story,id:'readable-title'})
  assert.equal(requests.length,2)
  assert.equal(JSON.parse(String(requests[0].body)).props.project,story.id)
  assert.equal(JSON.parse(String(requests[1].body)).props.project,undefined)
  for(const request of requests){
    assert.equal(request.referrerPolicy,'no-referrer')
    assert.doesNotMatch(String(request.body),/private-text|market-walk|meeting point|readable-title/)
  }
  fake('localStorage',{getItem:(key:string)=>key===savedKey('phuket')?'["guide-bang",false,42]':'invalid JSON'})
  assert.deepEqual(savedItems('phuket'),['guide-bang'])
  assert.deepEqual(savedItems('bali'),[])
})

test('only relevant itinerary facts reach the live category, with actual Stay filters',()=>{
  const context = new URLSearchParams({arrival:'2098-12-30',departure:'2099-01-03',guests:'3',date:'2099-01-01',party:'4',token:'private',notes:'private'})
  const link=(category:string)=>asUrl(editionLink(category,'phuket','en','Bang Tao',context)!.href).searchParams
  const stays=link('stays')
  assert.deepEqual(JSON.parse(stays.get('stayAreas')!), ['Bangtao'])
  assert.equal(stays.get('arrival'),'2098-12-30')
  assert.equal(stays.get('departure'),'2099-01-03')
  assert.equal(stays.get('guests'),'3')
  assert.equal(stays.has('date'),false)
  assert.equal(link('yachts').get('date'),'2099-01-01')
  assert.equal(link('yachts').get('party'),'4')
  assert.equal(link('yachts').has('arrival'),false)
  assert.equal(link('property').has('guests'),false)
  for(const category of ['yachts','stays','managed']) assert.doesNotMatch(link(category).toString(),/private/)
  context.set('arrival','2099-02-31')
  context.set('party','999')
  assert.equal(link('stays').has('arrival'),false)
  assert.equal(link('yachts').has('party'),false)
})

test('event calendar excludes evergreen guides, combines date, family, free, area and category',()=>{
  const a=storyItem({...story,kind:'event',event:{startsAt:'2026-12-19T09:00:00+07:00',endsAt:'2026-12-19T10:00:00+07:00'},
    tags:['event:family','free'],audience:['family'],topic:'events'});
  const filters=new URLSearchParams({when:'today',eventDate:'2026-12-19',family:'1',free:'1',eventCategory:'event:family',area:'Банг Тао'});
  assert.ok(matchItem(a,'events',filters,'2026-12-18','phuket'),'explicit date overrides quick date');
  assert.equal(matchItem(storyItem(story),'events',filters,'2026-12-18','phuket'),false);
  for(const [key,value] of [['eventDate','2026-12-20'],['eventCategory','event:sport'],['area','Rawai'],['indoor','1'],['free','0'],['eventDate','2026-02-30']]){
    const p=new URLSearchParams(filters);p.set(key,value);
    assert.equal(matchItem(a,'events',p,'2026-12-18','phuket'),false,key);
  }
  assert.equal(matchItem({...a,article:{...a.article!,eventPast:true}},'events',filters,'2026-12-18','phuket'),false);
  assert.deepEqual(Object.fromEntries(editionFilters(filters)),Object.fromEntries(filters));
});
