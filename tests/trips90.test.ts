import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {trips,findTrips} from '../src/data/phuketTrips';
import {NAMED,photoFor,photos} from '../src/data/photos';
import {phuketServices} from '../src/data/phuketServices';
import {flowers} from '../src/data/bangFlowers';
import {dining} from '../src/data/bangDining';
const all={destination:'phuket',niche:'all',query:'',sub:'All',trail:[],duration:'all',pricing:'all',order:'featured',blocked:false,transfer:false};
test('every public Phuket enquiry has its own ID and local image, no direct booking contacts',()=>{
 const rows=[...trips,...phuketServices,...flowers,...dining];
 assert.equal(new Set(rows.map(r=>r.id)).size,64);
 for(const row of rows){
   assert.doesNotMatch(JSON.stringify(row),/https?:|wa\.me|@|\+66\d|businessPhone|menuUrl/i);
   // A named model never borrows a stock photo of another one: the card shows a drawing instead.
   if('leaf' in row&&NAMED.has(row.leaf)){
     assert.equal(photos[photoFor(row.leaf,row.path[1].id)],undefined,row.id);
     continue;
   }
   for(const img of 'images' in row?row.images:['/demo/'+('photo' in row?row.photo:photos[row.leaf])+'.webp'])
     assert.ok(existsSync('public'+img),row.id);
 }
});
test('request cards follow niche, budget, duration, search and unavailable inventory state',()=>{
 assert.equal(findTrips(all).length,14);
 for(const f of [{destination:'bali'},{blocked:true},{niche:'restaurants'},{query:'zz-unknown'},{limit:100}])
   assert.deepEqual(findTrips({...all,...f}),[]);
 assert.equal(findTrips({...all,niche:'hub:yachts',duration:'half_day',pricing:'private_group'})[0].price,17900);
 assert.equal(findTrips({...all,query:'рача-ЯЙ',niche:'hub:tours'})[0].price,4000);
 assert.deepEqual(findTrips({...all,limit:500}).map(r=>r.id),['hkt_trip_massage']);
 assert.equal(findTrips({...all,transfer:true})[0].id,'hkt_trip_islands');
});

import {offersChildFare,tourInfo} from '../src/domain/tourPrograms'
test('family tours require documented terms, duration facets exclude unknown durations',()=>{
 const f={...all,niche:'hub:tours',withKids:true}
 assert.deepEqual(findTrips(f).map(r=>r.id),['hkt_trip_islands','hkt_trip_family-kitchen','hkt_trip_elephant-care'])
 assert.deepEqual(findTrips({...f,duration:'full_day'}).map(r=>r.id),['hkt_trip_islands'])
 assert.deepEqual(findTrips({...f,withKids:false,duration:'half_day'}).map(r=>r.id),['hkt_trip_cooking','hkt_trip_elephant-care'])
 assert.deepEqual(findTrips({...f,withKids:false,duration:'short'}).map(r=>r.id),['hkt_trip_canopy'])
 assert.equal(offersChildFare('per_person',tourInfo({childUsd:0,maxAge:12})),true)
 assert.equal(offersChildFare('per_person',tourInfo({childUsd:0})),false)
 assert.equal(offersChildFare('per_trip',tourInfo({childUsd:15,maxAge:12})),false)
})
