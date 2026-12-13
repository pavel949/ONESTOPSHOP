import test from 'node:test';
import assert from 'node:assert/strict';
import {categorySales,type SalesScope} from '../src/domain/categorySales';
import {experienceVertical,serviceOfferings} from '../src/domain/market';
import {catalogServicePath} from '../src/domain/storefrontSearch';
import {buildExperience} from '../src/domain/supplierExperience';
import type {CatalogOffering,CatalogVertical} from '../src/types';

const vertical={id:'mob',title:'Fleet',group:'mobility',subcategories:['Scooters'],isActive:true} as CatalogVertical;
const item={id:'s',destinationId:'phuket',approvalStatus:'approved',verticalId:'mob',subcategory:'Scooters'} as CatalogOffering;
test('mobility is published through services only, with its own pricing contract',()=>{
  assert.equal(experienceVertical(vertical),false);
  assert.deepEqual(serviceOfferings([item],[vertical],'phuket'),[item]);
  assert.deepEqual(serviceOfferings([item],[{...vertical,isActive:false}],'phuket'),[]);
  assert.equal(catalogServicePath(item,vertical)[0].id,'bikes');
  assert.equal(catalogServicePath({...item,subcategory:'Car Rental'},vertical)[0].id,'cars');
  const input={...item,priceAmount:20,pricingUnit:'per_day' as const,capacity:2,title:'Scooter',area:'Kata',durationLabel:'1 day',description:'Rental'};
  assert.equal(buildExperience(input,[vertical],'phuket',false),null);
  assert.equal(buildExperience(input,[vertical],'phuket',false,'quick','services')?.verticalId,'mob');
});
test('category performance excludes refunds, unmatched, duplicates and other destinations',()=>{
  const shared={userId:'a',destinationId:'phuket',paymentReference:'ref'};
  const invoice={...shared,status:'paid',amount:50,payeeId:'b',referenceId:'id',platformCommission:8,providerPayout:42,billingType:'rental'};
  const scope={destination:'phuket',catalogOfferings:[item],catalogVerticals:[vertical],providers:[],charters:[],tickets:[],
    bookings:[{...shared,id:'id',status:'completed',stayId:'s',stayOwnerId:'b',totalAmount:50}],invoices:[invoice]} as unknown as SalesScope;
  assert.equal(categorySales(scope)[0].cents,800);
  assert.deepEqual(categorySales({...scope,invoices:[...scope.invoices,...scope.invoices]}),[]);
  for(const patch of [{status:'refunded'},{reviewRequired:true},{payeeId:'wrong'},{destinationId:'bali'},{providerPayout:39}]){
    assert.deepEqual(categorySales({...scope,invoices:[{...scope.invoices[0],...patch} as SalesScope['invoices'][number]]}),[]);
  }
});

import {buildSeedCatalogVerticals} from '../src/data/seedCatalog';
import {primaryServices,services,tourRoots,serviceNode} from '../src/domain/marketTree';
import {catalogTourRoot} from '../src/domain/storefrontSearch';
test('every built-in catalog subcategory and service type resolves to a storefront',()=>{
  for(const row of services){
    assert.ok(primaryServices.some(s=>s.id===row.path[0].id));
    for(const alias of row.aliases)assert.equal(serviceNode({subcategory:alias} as CatalogOffering),row);
  }
  for(const v of buildSeedCatalogVerticals()){
    for(const subcategory of v.subcategories){
      const o={subcategory,verticalId:v.id} as CatalogOffering;
      if(v.group==='services')assert.ok(serviceNode(o),subcategory);
      else assert.ok(tourRoots.some(n=>n.id===catalogTourRoot(o,v).id),subcategory);
    }
  }
});
