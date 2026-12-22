import {test} from 'node:test'
import assert from 'node:assert/strict'
import {detectInitialLang,matchesBilingualQuery} from '../src/i18n'
import {dictionary,language,localText} from '../src/locales'
test('locale precedence, script and region aliases',()=>{
 const browser={location:{search:'?lang=zh-Hans'},localStorage:{getItem:()=> 'fr'},navigator:{language:'de-AT'}} as any
 assert.equal(detectInitialLang(browser),'zh')
 browser.location.search=''
 assert.equal(detectInitialLang(browser),'fr')
 browser.localStorage=null
 assert.equal(detectInitialLang(browser),'de')
 assert.equal(language('th-TH'),'th')
 assert.equal(language('constructor'),undefined)
})
test('localized search synonyms',()=>{
 for (const q of ['邦涛','บางเทา','Bang Tao'])assert.ok(matchesBilingualQuery('Bangtao',q))
 for (const q of ['hôtel','โรงแรม','酒店'])assert.ok(matchesBilingualQuery('Hotel',q))
})
test('each bundle localizes all four markets and preserves unknown user copy',async()=>{
 for(const code of ['fr','de','th','zh'] as const){
 const dict=await dictionary(code)
 assert.ok(Object.keys(dict).length>4500)
 for(const label of ['Places to stay','Tours and activities','Local services','Help and safety','Special situations','Resolution center'])assert.ok(dict[label])
 assert.equal(localText(dict,'  Stays '),'  '+dict.Stays+' ')
 assert.equal(localText(dict,'Booking QZ-09'),'Booking QZ-09')
 }
})

test('translation preserves amounts, currencies, percentages and provider identities',async()=>{
 const tokens=(s:string)=>(s.match(/\d+|THB|USD|EUR|RUB|%|฿|\$|Stripe|Google|Gemini|Airbnb|Booking\.com|WhatsApp|OneStopShop|myUNO/g)??[]).sort()
 for(const code of ['fr','de','th','zh'] as const){
 const dict=await dictionary(code)
 for(const [k,v] of Object.entries(dict))assert.deepEqual(tokens(v),tokens(k),code+' '+k)
 for(const [a,b] of [['Freehold','Leasehold'],['Booking request sent','Booking confirmed'],['Record full refund','Record partial refund'],['Check-in','Check-out'],['Refund recorded','Refunded'],['Price: High to Low','Price: Low to High']]){
 assert.ok(dict[a]&&dict[b]);assert.notEqual(dict[a],dict[b])
 }
 }
})
