import {test} from 'node:test';
import assert from 'node:assert/strict';
import {federatedSearch, type SearchSources} from '../src/utils/federatedSearch';

const empty = {complexes:[],stays:[],offerings:[],charters:[],providers:[],investments:[],situations:[]};
const opts = {destinationId:'phuket',isRu:false};
test('unpublished and other destination entries never affect search totals or browse',()=>{
  const rows = [{approvalStatus:'pending'},{approvalStatus:'rejected'},{isActive:false},{status:'draft'},{destinationId:'bali'}]
    .map((flags,i)=>({id:String(i),title:'Test',name:'Test',category:'car',minPricePerNight:50,...flags}));
  const src = {...empty,complexes:rows,stays:rows,offerings:rows,charters:rows,providers:rows,investments:rows} as unknown as SearchSources;
  for(const query of ['Test',''])assert.deepEqual(federatedSearch(query,src,{...opts,browse:true}).totals,{buy:0,rentals:0,services:0,experiences:0,situations:0});
});
test('Bangtao aliases, project and unit codes point to eligible units with matching prices',()=>{
  const src = {...empty,complexes:[
    {id:'prefix',title:'B245 and H01',minPricePerNight:80},
    {id:'project',title:'The Base',area:'Bang Tao',propertyCode:'H01',unitSummaries:[
      {unitCode:'B245',pricePerNight:100,maxGuests:2},{unitCode:'B230',pricePerNight:40,maxGuests:5}]}]} as unknown as SearchSources;
  const rentals=(q:string,guests=1)=>federatedSearch(q,src,{...opts,guests}).groups.rentals;
  for(const q of ['Bang Tao','Bangtao','Бангтао'])assert.ok(rentals(q).some(r=>r.id==='project'));
  for(const q of ['H01','B245','b-245'])assert.equal(rentals(q)[0].id,'project');
  assert.equal(rentals('B245')[0].priceUsd,100);
  assert.equal(rentals('B245',3).some(r=>r.id==='project'),false);
});
