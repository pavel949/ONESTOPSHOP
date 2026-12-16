import assert from 'node:assert/strict';
import { test } from 'node:test';
import { federatedSearch, type SearchSources } from '../src/utils/federatedSearch';

const src = {
  complexes: [{ id: 'c1', destinationId: 'phuket', title: 'Bangtao Beach Villas', area: 'Bangtao', minPricePerNight: 180 }],
  stays: [{ id: 's1', destinationId: 'phuket', title: 'Kata Condo', type: 'condo', area: 'Kata', pricePerMonth: 1500, image: '', description: 'near beach' }],
  offerings: [{ id: 'o1', destinationId: 'phuket', verticalId: 'yachts', title: 'Sunset Yacht Cruise', area: 'Chalong', priceAmount: 400, image: '', description: 'yacht' }],
  charters: [],
  providers: [{ id: 'p1', destinationId: 'phuket', name: 'Visa Desk', category: 'visa', priceAmount: 120, description: 'DTV visa support' }],
  investments: [{ id: 'i1', destinationId: 'bali', title: 'Bangtao Investment Villa', area: 'Bangtao', purchasePrice: 900000, image: '', description: '' }],
  situations: [{ id: 'sit1', titleRu: 'Подбор школы', titleEn: 'School matching', problemRu: 'школа', problemEn: 'school', category: 'family_kids' }],
} as unknown as SearchSources;

test('groups hits by marketplace and ranks title prefix first', () => {
  const r = federatedSearch('bangtao', src, { isRu: false });
  assert.equal(r.totals.rentals, 1);
  assert.equal(r.totals.buy, 1);
  assert.equal(r.groups.rentals[0].id, 'c1');
});

test('scopes to the active destination', () => {
  const r = federatedSearch('bangtao', src, { isRu: false, destinationId: 'phuket' });
  assert.equal(r.totals.buy, 0);
});

test('matches descriptions and both languages', () => {
  assert.equal(federatedSearch('dtv', src, { isRu: false }).totals.services, 1);
  assert.equal(federatedSearch('школ', src, { isRu: true }).groups.situations[0].title, 'Подбор школы');
});

test('ignores one-letter queries', () => {
  assert.equal(federatedSearch('b', src, { isRu: false }).totals.rentals, 0);
});

test('localized catalog search separates services, tours, cars and sale projects', () => {
  const data: SearchSources = {
    ...src,
    complexes: [{...src.complexes[0],dealModes:['rent_short','buy_resale'],minSalePrice:290000}],
    saleIds: new Set(['c1']),
    serviceIds: new Set(['clean']),
    offerings: [
      {...src.offerings[0], titleRu: 'Катамаран'},
      {...src.offerings[0], id: 'clean', title: 'Cleaning', titleRu: 'Генеральная уборка'},
    ],
    charters: [{id:'car', category:'car', title:'Minivan', titleRu:'Микроавтобус'} as SearchSources['charters'][number]],
  };
  const search = (q: string) => federatedSearch(q, data, {isRu: true});
  assert.equal(search('катамаран').groups.experiences[0].id, 'o1');
  assert.equal(search('Генеральная уборка').groups.services[0].id, 'clean');
  assert.equal(search('Cleaning').totals.experiences, 0);
  assert.equal(search('микроавтобус').groups.services[0].id, 'car');
  assert.equal(search('Bangtao').groups.buy.some(hit => hit.id === 'c1'), true);
});

test('stale sale membership cannot list a rental-only villa',()=>{
 const data:SearchSources={...src,complexes:[{...src.complexes[0],dealModes:['rent_short'],minSalePrice:290000}],saleIds:new Set(['c1'])}
 const result=federatedSearch('Bangtao',data,{isRu:true})
 assert.ok(result.groups.rentals.some(h=>h.id==='c1'))
 assert.ok(!result.groups.buy.some(h=>h.id==='c1'))
})

test('dual listing matches guest capacity and rate on the same available rental unit',()=>{
 const property={...src.complexes[0],dealModes:['rent_short','buy_resale'],unitSummaries:[
   {availableCount:1,maxGuests:8,salePrice:350000,pricePerNight:0},
   {availableCount:0,maxGuests:6,pricePerNight:20},
   {availableCount:1,maxGuests:2,pricePerNight:90},
   {availableCount:1,maxGuests:4,pricePerNight:180}
 ]} as unknown as SearchSources['complexes'][number]
 const find=(guests:number)=>federatedSearch('bangtao',{...src,complexes:[property],saleIds:new Set(['c1'])},{isRu:false,destinationId:'phuket',guests}).groups
 assert.equal(find(2).rentals[0].priceUsd,90)
 assert.equal(find(4).rentals[0].priceUsd,180)
 assert.equal(find(6).rentals.some(hit=>hit.id==='c1'),false)
 assert.equal(find(6).buy[0].priceUsd,350000)
})
test('stale search sources cannot surface rejected listings or sold investments',()=>{
 const result=federatedSearch('',{...src,complexes:[{...src.complexes[0],approvalStatus:'rejected',dealModes:['buy_resale','rent_short']}],saleIds:new Set(['c1']),stays:[{...src.stays[0],approvalStatus:'pending'}],investments:[{...src.investments[0],status:'sold'}]},{isRu:false,browse:true})
 assert.equal(result.totals.rentals,0)
 assert.equal(result.totals.buy,0)
})

test('managed unpriced nightly units remain discoverable by request without suggesting free or sold stock',()=>{
 const find=(availableCount:number,salePrice:number)=>{
   const property={...src.complexes[0],managedByTeam:true,dealModes:['rent_short'],minPricePerNight:0,
    unitSummaries:[{availableCount,salePrice,maxGuests:2,pricePerNight:0}]} as unknown as SearchSources['complexes'][number]
   return federatedSearch('bangtao',{...src,complexes:[property]},{isRu:false,destinationId:'phuket',guests:2}).groups.rentals.find(x=>x.id==='c1')
 }
 assert.equal(find(1,0)?.priceUnit,'night')
 assert.equal(find(1,0)?.priceUsd,undefined)
 assert.equal(find(0,0),undefined)
 assert.equal(find(1,200000),undefined)
})
