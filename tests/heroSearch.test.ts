import assert from 'node:assert/strict';
import { test } from 'node:test';
import { demandAlias, demandNicheForVertical, prioritizePhuketDemand, searchPhuketDemand } from '../src/domain/phuketDemand';
import { EMPTY_BUY_CRITERIA } from '../src/domain/buySearch';
import { federatedSearch, publishedSalePrice, rentalIntent, matchesSaleSearch, type SearchSources } from '../src/utils/federatedSearch';

const project = {
  id: 'sale', title: 'Ocean Point', area: 'Kata', propertyClass: 'condo',
  destinationId: 'phuket', dealModes: ['buy_new'], minSalePrice: 150000,
  minPricePerNight: 0, minPricePerMonth: 0, maxGuests: 2,
};
const catalog = {
  complexes: [
    project,
    { ...project, id: 'mixed', dealModes: ['buy_resale', 'rent_short'], minPricePerNight: 85, minSalePrice: 149999 },
    { ...project, id: 'monthly', dealModes: ['rent_long'], minPricePerNight: 80, minPricePerMonth: 1200, maxGuests: 5 },
  ],
  saleIds: new Set(['sale', 'mixed']),
  stays: [], providers: [], situations: [], investments: [],
  offerings: [
    {id:'tour', title:'Ocean Point trip', capacity:2, highlightsRu:['Ужин на берегу']},
    {id:'svc', title:'Ocean Point cleaning', capacity:1, subcategory:'Housekeeping'},
  ],
  serviceIds: new Set(['svc']),
  charters: [
    {id:'boat', title:'Ocean Point boat', category:'yacht', capacity:3, specs:'Catamaran'},
    {id:'car', title:'Ocean Point car', category:'car', capacity:2},
  ],
} as unknown as SearchSources;
const search = (opts: Partial<Parameters<typeof federatedSearch>[2]> = {}) =>
  federatedSearch('Ocean Point', catalog, { isRu:false, ...opts });

test('sale-only listings are not rentals, mixed listings retain both routes, long stays show monthly rates', () => {
  const {groups} = search();
  assert.deepEqual(groups.rentals.map(h => [h.id, h.priceUsd, h.priceUnit]), [['mixed', 85, 'night'], ['monthly', 1200, 'month']]);
  assert.deepEqual(groups.buy.map(h => h.id), ['sale', 'mixed']);
});

test('guest limits apply to stays and experiences before pagination, without removing services or sales', () => {
  const { groups, totals } = search({ guests:3, perGroup:1 });
  assert.equal(groups.rentals[0].id, 'monthly');
  assert.equal(groups.experiences[0].id, 'boat');
  assert.deepEqual(totals, {rentals:1, experiences:1, services:2, situations:0, buy:2});
});

test('buyer price bands, areas, kinds and installment combine before counting and slicing', () => {
  const buy = { ...EMPTY_BUY_CRITERIA, priceBands:['b2'], areas:['Kata'] };
  assert.deepEqual(search({buy}).groups.buy.map(h => h.id), ['sale']);
  assert.equal(search({buy:{...buy, kinds:['resale']}}).totals.buy, 0);
  assert.equal(search({buy:{...buy, installment:true}}).totals.buy, 0);
  assert.equal(search({buy:{...buy, areas:['Patong']}}).totals.buy, 0);
  assert.equal(search({buy:{...buy, homeTypes:['villa']}}).totals.buy, 0);
  assert.equal(search({buy:{...buy, priceBands:['b1']}, perGroup:1}).groups.buy[0].id, 'mixed');
});

test('search covers localized highlights, service subcategories and charter specifications', () => {
  const find = (term:string) => federatedSearch(term,catalog,{isRu:true}).groups;
  assert.equal(find('ужин на берегу').experiences[0]?.id, 'tour');
  assert.equal(find('housekeeping').services[0]?.id, 'svc');
  assert.equal(find('catamaran').experiences[0]?.id, 'boat');
  assert.equal(find('undefined').experiences.length, 0);
});

test('see all selects monthly mode for a month-only search or at the 30-night threshold', () => {
  const monthly = search({ guests: 4 }).groups.rentals;
  assert.equal(rentalIntent('2027-01-01','2027-01-07',monthly), 'rent_long');
  assert.equal(rentalIntent('2027-01-01','2027-01-30',search().groups.rentals), 'rent_short');
  assert.equal(rentalIntent('2027-01-01','2027-01-31',search().groups.rentals), 'rent_long');
});

test('resale search retains unpriced projects but never invents a budget match from their rent', () => {
  const resale = {...catalog.complexes[1], minSalePrice:0, minPricePerMonth:1200};
  assert.equal(publishedSalePrice(resale), 0);
  assert.equal(matchesSaleSearch(resale, {...EMPTY_BUY_CRITERIA, kinds:['resale']}), true);
  assert.equal(matchesSaleSearch(resale, {...EMPTY_BUY_CRITERIA, priceBands:['b1']}), false);
  const units = [{salePrice:210000}, {salePrice:0}, {salePrice:170000}] as typeof resale.unitSummaries;
  assert.equal(publishedSalePrice({...resale,unitSummaries:units}), 170000);
});

test('Regional browsing without a query is opt-in and excludes other regions',()=>{
  const sources={...catalog,complexes:[...catalog.complexes,{...catalog.complexes[1],id:'bali-home',destinationId:'bali'}]}
  const options={destinationId:'bali',isRu:true}
  assert.equal(federatedSearch('',sources,options).totals.rentals,0)
  const results=federatedSearch('',sources,{...options,browse:true})
  assert.deepEqual(results.groups.rentals.map(hit=>hit.id),['bali-home'])
  assert.equal(federatedSearch('absent',sources,{...options,browse:true}).totals.rentals,0)
})

test('Purchase criteria combine developer alternatives with area and budget',()=>{
  const criteria={...EMPTY_BUY_CRITERIA,areas:['Kamala','Kata'],developers:['A','B'],priceBands:['b2','b3']}
  const item={...catalog.complexes[0],developerOrBrand:'B'}
  assert.ok(matchesSaleSearch(item,criteria))
  assert.ok(!matchesSaleSearch({...item,developerOrBrand:'C'},criteria))
  assert.ok(!matchesSaleSearch({...item,area:'Layan'},criteria))
})

import {heroDestinations,heroDestinationUrl} from '../src/domain/heroDestinations'
import {marketRoute} from '../src/domain/marketHubs'
test('hero shortcuts keep category, destination and language across public routes',()=>{
 for(const [term,id] of [['букет','flowers'],['аренда авто','car-rental'],['афиша','events'],['шоу','shows'],['яхта','yachts'],['туры','tours'],['новостройка','new-developments'],['вторичка','resale'],['жилье','rentals']]){
  const match=heroDestinations(term).find(n=>n[1]===id)
  assert.ok(match,term)
  const url=new URL(heroDestinationUrl(match,'phuket','ru'),'https://preview.local')
  assert.equal(marketRoute(url.pathname)?.niche?.[1],id)
  assert.equal(url.searchParams.get('lang'),'ru')
  assert.equal(url.searchParams.get(match[4]),match[5])
 }
 assert.deepEqual(heroDestinations('а'),[])
})

test('active translated labels including custom terminology match the same public route',()=>{
 for(const [lang,label] of [['de','Blumen'],['fr','Fleurs'],['th','ดอกไม้'],['zh','鲜花'],['en','Custom florist']]){
  const [match]=heroDestinations(label,(_,en)=>en==='Flowers'?label:en)
  assert.equal(match?.[1],'flowers')
  const url=new URL(heroDestinationUrl(match,'phuket',lang),'https://preview.local')
  assert.equal(url.searchParams.get('lang'),lang)
  assert.equal(url.pathname,'/phuket/services/flowers')
 }
})

test('Phuket homepage ranks measured anchors without mutating original order or estimating unknown demand',()=>{
  const rows=['rentals','neighbourhoods','suggestions','popular-services','how-we-work','sale'];
  assert.deepEqual(prioritizePhuketDemand(true,rows,x=>x),['rentals','suggestions','sale','neighbourhoods','popular-services','how-we-work']);
  assert.deepEqual(prioritizePhuketDemand(false,rows,x=>x),rows);
  assert.deepEqual(rows,['rentals','neighbourhoods','suggestions','popular-services','how-we-work','sale']);
  assert.deepEqual(prioritizePhuketDemand(true,['experiences','services'],x=>x),['services','experiences']);
  assert.deepEqual(prioritizePhuketDemand(true,['transfers','car-rental','flowers','tours','cleaning'],x=>x),['car-rental','tours','transfers','flowers','cleaning']);
  assert.deepEqual(prioritizePhuketDemand(true,['flowers','auto_rental','transfer','tours_excursions'],demandNicheForVertical),['auto_rental','tours_excursions','flowers','transfer']);
});

test('reviewed generic Phuket aliases support four languages and do not strip qualifiers',()=>{
  for(const phrase of ['phuket car rental','пхукет аренда авто','普 吉 岛 租车','เช่ารถภูเก็ต']){
    assert.equal(demandAlias(phrase,'phuket')?.group,'services');
    assert.equal(demandAlias(phrase,'phuket')?.alias,'car rental');
  }
  assert.equal(demandAlias('phuket car rental with driver','phuket'),undefined);
  assert.equal(demandAlias('phuket car rental 2000 THB','phuket'),undefined);
  assert.equal(demandAlias('phuket car rental','bali'),undefined);
});

test('generic alias only supplements intended group and preserves moderation, destination and capacity',()=>{
  const base={id:'h',title:'Surin Hotel',area:'Surin',propertyClass:'hotel',
    destinationId:'phuket',dealModes:['rent_short'],minPricePerNight:100,
    minPricePerMonth:0,maxGuests:2};
  const src={complexes:[base,{...base,id:'hidden',approvalStatus:'pending'},{...base,id:'bali',destinationId:'bali'},{...base,id:'layantara-villa-resort',approvalStatus:'pending'}],
    stays:[],offerings:[],providers:[],charters:[],situations:[],investments:[]} as unknown as SearchSources;
  const opts={destinationId:'phuket',isRu:false};
  const fallback=searchPhuketDemand('普 吉 岛 酒店',src,opts,true);
  assert.deepEqual(fallback.groups.rentals.map(h=>h.id),['h']);
  assert.equal(fallback.totals.buy,0);
  assert.equal(searchPhuketDemand('phuket hotels near airport',src,opts,true).totals.rentals,0);
  assert.equal(searchPhuketDemand('phuket hotels',src,{...opts,guests:5},true).totals.rentals,0);
  assert.equal(searchPhuketDemand('phuket hotels',src,opts,false).totals.rentals,0);
});
