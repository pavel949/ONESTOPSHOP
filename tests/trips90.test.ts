import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {trips,findTrips} from '../src/data/phuketTrips';
import {photos} from '../src/data/photos';
import {phuketServices} from '../src/data/phuketServices';
import {flowers} from '../src/data/bangFlowers';
import {dining} from '../src/data/bangDining';
const all={destination:'phuket',niche:'all',query:'',sub:'All',trail:[],duration:'all',pricing:'all',order:'featured',blocked:false,transfer:false};
test('every public Phuket enquiry has its own ID and local image, no direct booking contacts',()=>{
 const rows=[...trips,...phuketServices,...flowers,...dining];
 assert.equal(new Set(rows.map(r=>r.id)).size,50);
 for(const row of rows){
   assert.doesNotMatch(JSON.stringify(row),/https?:|wa\.me|@|\+66\d|businessPhone|menuUrl/i);
   for(const img of 'images' in row?row.images:['/demo/'+('photo' in row?row.photo:photos[row.leaf])+'.webp'])
     assert.ok(existsSync('public'+img),row.id);
 }
});
test('request cards follow niche, budget, duration, search and unavailable inventory state',()=>{
 assert.equal(findTrips(all).length,11);
 for(const f of [{destination:'bali'},{blocked:true},{niche:'restaurants'},{query:'zz-unknown'},{limit:100}])
   assert.deepEqual(findTrips({...all,...f}),[]);
 assert.equal(findTrips({...all,niche:'hub:yachts',duration:'half_day',pricing:'private_group'})[0].price,17900);
 assert.equal(findTrips({...all,query:'рача-ЯЙ',niche:'hub:tours'})[0].price,4000);
 assert.deepEqual(findTrips({...all,limit:500}).map(r=>r.id),['hkt_trip_massage']);
 assert.equal(findTrips({...all,transfer:true})[0].id,'hkt_trip_islands');
});
