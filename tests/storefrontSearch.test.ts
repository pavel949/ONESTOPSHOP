import test from 'node:test';
import assert from 'node:assert/strict';
import type {CatalogVertical,CatalogOffering,CharterListing} from '../src/types';
import {experienceVertical,serviceOfferings} from '../src/domain/market';
import {catalogServicePath,catalogTourRoot,matchesStorefront,activeFleet,groupMinimum,sameFleetQuote,sortPrices} from '../src/domain/storefrontSearch';

const vertical={id:'arts',title:'Arts and crafts',titleRu:'Ремёсла',isActive:true,group:'services'} as CatalogVertical;
const row={verticalId:'arts',subcategory:'Pottery',approvalStatus:'approved',destinationId:'phuket'} as CatalogOffering;
test('custom active service vertical keeps its own path and both admin captions',()=>{
  assert.deepEqual(catalogServicePath(row,vertical)[0],{id:'catalog:arts',en:vertical.title,ru:vertical.titleRu});
  assert.equal(catalogServicePath({...row,subcategory:'AC Repair'},vertical)[0].id,'repairs');
  assert.equal(matchesStorefront('Studio Kata','ремесла ката',vertical),true);
  assert.equal(matchesStorefront('Studio Kata','Crafts Kamala',vertical),false);
  assert.equal(serviceOfferings([row],[{...vertical,isActive:false}],'phuket').length,0);
  assert.equal(serviceOfferings([row],[vertical],'bali').length,0);
});
test('renamed experience root is searchable while legacy diving retains its branch',()=>{
  const sea={...vertical,group:'experiences',id:'sea_programs'} as CatalogVertical;
  const offer={...row,verticalId:sea.id};
  assert.equal(catalogTourRoot(offer,sea).ru,vertical.titleRu);
  assert.equal(catalogTourRoot({...offer,subcategory:'Diving & Snorkeling'},sea).id,'diving');
  assert.equal(experienceVertical({...sea,isActive:false}),false);
});
test('mixed searches match transfer and district aliases in either order',()=>{
  assert.ok(matchesStorefront('Fast-Track Bang Tao','бангтао фаст трек'));
  assert.ok(matchesStorefront('Phi Phi · Katamaran','Пхи-Пхи'));
  assert.ok(matchesStorefront('Аренда авто Kata','ката авто'));
  assert.ok(!matchesStorefront('Kata airport','Ката авто'));
});
test('approved local fleet only and stale pricing rejected',()=>{
  const car={id:'1',destinationId:'phuket',category:'car',approvalStatus:'approved',capacity:4,pricePerDay:120} as CharterListing;
  const available=activeFleet([car,{...car,approvalStatus:'pending'},{...car,category:'yacht'},{...car,destinationId:'bali'}],'phuket','car');
  assert.deepEqual(available,[car]);
  assert.ok(sameFleetQuote(car,available));
  assert.ok(!sameFleetQuote({...car,pricePerDay:90},available));
});
test('couples require two seats, entered guest count wins and sorting preserves source order',()=>{
  assert.equal(groupMinimum(0,'1-2'),2);
  assert.equal(groupMinimum(0,'7-12'),7);
  assert.equal(groupMinimum(9,'7-12'),9);
  const cars=[{pricePerDay:40},{pricePerDay:25}];
  assert.equal(sortPrices(cars,'price_asc')[0].pricePerDay,25);
  assert.equal(cars[0].pricePerDay,40);
  assert.equal(sortPrices([{priceAmount:5},{priceAmount:100}],'price_desc')[0].priceAmount,100);
});

import {federatedSearch,type SearchSources} from '../src/utils/federatedSearch';
test('hero search accepts shelf overrides, active vertical titles and district aliases',()=>{
  const source:SearchSources={verticals:[vertical],serviceIds:new Set(['a']),offerings:[{...row,title:'Demo',area:'Bang Tao',id:'a'}],charters:[],providers:[],investments:[],situations:[],complexes:[],stays:[],shelfText:()=> 'Керамика'};
  const hits=(q:string)=>federatedSearch(q,source,{isRu:true}).totals.services;
  assert.equal(hits('керамика бангтао'),1);
  assert.equal(hits('ремёсла'),1);
  source.verticals=[{...vertical,isActive:false}];
  assert.equal(hits('керамика'),0);
});

import {destinationDay} from '../src/domain/destinationClock';
test('today follows destination time across local midnight',()=>{
  const instant=new Date('2026-12-31T16:30:00Z');
  assert.equal(destinationDay('phuket',instant),'2026-12-31');
  assert.equal(destinationDay('bali',instant),'2027-01-01');
  assert.equal(destinationDay('phuket',new Date('2026-12-31T17:00:00Z')),'2027-01-01');
});

import { services as serviceTree } from '../src/domain/marketTree';
import { localMatches, phuketScope } from '../src/domain/phuketReferences';

const local = phuketScope('phuket','All');
const base = {trail:[], query:'', billing:'all', team:'all', car:'all', date:'', area:'', order:'featured' as const, only:false, ids:[], captions:()=>''};
test('each service leaf has a unique enquiry reference, without supplier contacts or settlement fields',()=>{
  assert.equal(local.length, serviceTree.length);
  assert.equal(new Set(local.map(row=>row.id)).size, local.length);
  assert.equal(phuketScope('bali','All').length,0);
  assert.doesNotMatch(JSON.stringify(local), /https?:|@|supplier|partnerId|ownerId|serviceProviderId|\+66/i);
  for(const {path} of serviceTree){
    const found = localMatches(local,{...base,trail:path.map(b=>b.id)});
    assert.equal(found.length,1);
    assert.equal(found[0].leaf,path[2].id);
    assert.ok(found[0].detailEn.length>25&&found[0].detailRu.length>25);
  }
});
test('reference enquiry cards respect search, favorites, price, destination and inventory-only filters',()=>{
  assert.equal(localMatches(local,{...base,query:'Скутеры'}).length,1);
  assert.equal(localMatches(local,{...base,query:'аренда Yaris'})[0]?.leaf,'rental');
  assert.equal(localMatches(local,{...base,query:'dtv'})[0]?.leaf,'dtv');
  assert.equal(localMatches(local,{...base,query:'Ninja',maxTHB:1299}).length,0);
  assert.equal(localMatches(local,{...base,query:'Ninja',maxTHB:1300}).length,1);
  assert.equal(localMatches(local,{...base,only:true,ids:[local[0].id]}).length,1);
  const ordered=localMatches(local,{...base,order:'price_desc'});
  assert.deepEqual(ordered.slice(0,2).map(r=>[r.leaf,r.price]),[['dtv',45000],['contract',19900]]);
  assert.equal(localMatches(local,{...base,order:'price_desc',maxTHB:19900})[0].leaf,'contract');
  assert.ok(ordered.every((r,i)=>!i || (ordered[i-1].price??-1)>=(r.price??-1)));
  assert.equal(localMatches(local,{...base,billing:'monthly'})[0].leaf,'accounts');
  for (const filter of [{team:'partner'},{team:'inhouse'},{date:'2030-01-01'},{area:'Bang Tao'}]) {
    assert.equal(localMatches(local,{...base,...filter}).length,0);
  }
});

test('price on request follows priced results in either sort direction',()=>{
  for(const order of ['price_asc','price_desc'] as const){
    const rows=sortPrices([{priceAmount:0},{priceAmount:15},{priceAmount:7}],order);
    assert.deepEqual(rows.map(row=>row.priceAmount),order==='price_asc'?[7,15,0]:[15,7,0]);
  }
});
