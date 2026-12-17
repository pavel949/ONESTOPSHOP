import assert from 'node:assert/strict';
import {test} from 'node:test';
import {catalogIssues, canonicalCatalog, canonicalProvider, canonicalCharter, canonicalUnitOffer, money, offerRefKey, partnerIssues, providerIssues, unitOfferIssues, validDealModes} from '../src/domain/inventoryContract';
import {buildSeedCatalogVerticals,buildSeedProviders,buildSeedCharters} from '../src/data/seedCatalog';
import type {CatalogOffering,PartnerAccount,UnitOffer} from '../src/types';

const source={id:'sample',propertyId:'p',destinationId:'phuket',ownerId:'vendor',publication:'approved' as const};
const rent={mode:'rent',minStayDays:30,pricePerMonth:1000} as const;
const sale={mode:'sale',kind:'resale',price:100000,tenures:['freehold']} satisfies UnitOffer;

test('canonical funds, currency, source identity and offer purpose',()=>{
 assert.deepEqual(money(12.34,'THB'),{currency:'THB',amountMinor:1234});
 for(const value of [0,-1,NaN,Infinity,1.001])assert.throws(()=>money(value,'USD'));
 const physical=canonicalUnitOffer({...source,source:'physicalUnit',offer:sale});
 const seller=canonicalUnitOffer({...source,source:'sellerListing',offer:sale});
 assert.notEqual(offerRefKey(physical.ref),offerRefKey(seller.ref));
 assert.deepEqual(physical.price,{kind:'fixed',rates:[{money:{currency:'USD',amountMinor:10000000},unit:'sale'}]});
 assert.deepEqual(seller.price,{kind:'fixed',rates:[{money:{currency:'THB',amountMinor:10000000},unit:'sale'}]});
 assert.equal(canonicalUnitOffer({...source,source:'sellerListing',offer:rent}).kind,'lease');
 assert.equal(validDealModes(['buy_new','buy_resale']),true);
 for(const modes of [[],['rent_short','rent_short'],['sell'],['rent_short',1]])assert.equal(validDealModes(modes),false);
});
test('every nested offer validates currency, price, rental law and minimum',()=>{
 assert.deepEqual(unitOfferIssues([rent,sale],30,undefined,'propertyUnit'),[]);
 for(const bad of [{...sale,price:-1},{...sale,tenures:['freehold','freehold']},{...sale,currency:'THB'},{...rent,maxStayDays:5},{...rent,minStayDays:1},null,{...sale,extra:1}]){
   assert.ok(unitOfferIssues([rent,bad],30,undefined,'propertyUnit').length);
 }
 assert.ok(unitOfferIssues([rent],1,undefined,'propertyUnit').length);
 assert.ok(unitOfferIssues([sale],30,undefined,'physicalUnit').length);
 assert.deepEqual(unitOfferIssues([{...rent,currency:'THB'}],30,undefined,'sellerListing'),[]);
});
for(const vertical of buildSeedCatalogVerticals()){
 test('canonical taxonomy and fulfillment: '+vertical.id,()=>{
   const customAttributes=Object.fromEntries(vertical.attributeSchema.map(f=>[f.key,f.type==='text'?'Confirmed':f.type==='boolean'?true:2]));
   const row:CatalogOffering={id:'a',ownerId:'vendor',destinationId:'phuket',approvalStatus:'approved',
     title:'Example offer',area:'Kata',description:'Verified fixture',image:'https://example.test/a.jpg',verticalId:vertical.id,
     subcategory:vertical.subcategories[0]??'Featured',pricingUnit:vertical.id==='flowers'?'per_visit':'per_person',priceAmount:25,capacity:2,
     durationLabel:'1 hour',highlights:[],customAttributes,managedByInHouseTeam:false};
   assert.deepEqual(catalogIssues(row,vertical),[]);
   const canonical=canonicalCatalog(row,vertical);
   assert.equal(canonical.schemaVersion,1);
   if(vertical.id==='restaurants')assert.equal(canonical.price.kind,'venue_pay');
   if(vertical.id==='flowers')assert.equal(canonical.availability.kind,'stock');
   for(const bad of [{...row,subcategory:'not-a-category'},{...row,capacity:1.5},{...row,customAttributes:{invalid:'x'}},{...row,priceAmount:NaN}]){
     assert.ok(catalogIssues(bad,vertical).length);
   }
   assert.throws(()=>canonicalCatalog(row,{...vertical,isActive:false}));
 });
}
test('all seeded provider and fleet offers preserve explicit units and categories',()=>{
 for(const provider of buildSeedProviders('vendor')){
   assert.deepEqual(providerIssues(provider),[],provider.id);
   assert.equal(canonicalProvider(provider).schemaVersion,1);
   assert.throws(()=>canonicalProvider({...provider,priceRate:'$999 / Session'}));
 }
 for(const charter of buildSeedCharters('vendor')){
   assert.equal(canonicalCharter(charter).availability.kind,'calendar');
   assert.throws(()=>canonicalCharter({...charter,capacity:1.2}));
 }
});
test('partner scope is not inferred from a partner ID',()=>{
 const partner={id:'partner',userId:'vendor',destinationId:'phuket',track:'service_provider',status:'approved'} as PartnerAccount;
 const row={...source,partnerId:partner.id};
 assert.deepEqual(partnerIssues(row,partner,'service_provider'),[]);
 assert.ok(partnerIssues(row,undefined,'service_provider').length);
 assert.ok(partnerIssues(row,{...partner,destinationId:'bali'},'service_provider').length);
 assert.ok(partnerIssues(row,{...partner,status:'suspended'},'service_provider').length);
 assert.ok(partnerIssues(row,partner,'experience_operator').length);
});
