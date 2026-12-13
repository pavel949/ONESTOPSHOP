import test from 'node:test';
import assert from 'node:assert/strict';
import {tableRequest,localMarkets} from '../src/domain/localMarkets';
import {buildExperience} from '../src/domain/supplierExperience';
import {catalogServicePath} from '../src/domain/storefrontSearch';
import type {CatalogOffering} from '../src/types';
test('Phuket table requests validate local day, time and capacity',()=>{
 const now=new Date('2030-05-01T18:30Z');
 const request=(time:string,n:number,date='2030-05-02')=>tableRequest('phuket',date,time,n,6,now);
 assert.ok(request('01:31',6));
 for(const time of ['01:30','00:00','24:00','12:60',''])assert.equal(request(time,2),null);
 for(const n of [0,7,1.5])assert.equal(request('10:00',n),null);
 assert.equal(request('10:00',2,'2030-02-30'),null);
});
test('restaurant and flower templates enforce units, both flower types have a route',()=>{
 for(const v of localMarkets)for(const subcategory of v.subcategories){
 const flower=v.id==='flowers';
 const build=(unit:'per_person'|'per_visit')=>buildExperience({verticalId:v.id,subcategory,title:'QA',description:'Example',area:'Kata',pricingUnit:unit,priceAmount:20,capacity:4,durationLabel:'2 hours'},localMarkets,'phuket',false,'quick',flower?'services':'experiences');
 const item=build(flower?'per_visit':'per_person');
 assert.ok(item);
 assert.equal(build(flower?'per_person':'per_visit'),null);
 if(flower)assert.equal(catalogServicePath(item as CatalogOffering,v)[0].id,'flowers');
 }
});
