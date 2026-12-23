import {matchesStayType} from '../src/domain/residenceOffers';
import {areaKey,homeInDistricts,inDistricts} from '../src/domain/areaNames';
import { anyBoat, yachtMatches } from '../src/domain/yachtOptions';
import { departureTimes } from '../src/domain/tourPrograms';
import {hasPool,shortStayMatch} from '../src/domain/shortStaySearch';
import { matchesSituation } from '../src/domain/arrivalSituations';
import { LIFE_SITUATION_CATEGORIES } from '../src/components/LifeSituationsHub';
import {activeFleet,groupMinimum,matchesVesselType,matchesStorefront,sortPrices,catalogServicePath} from '../src/domain/storefrontSearch';
import {districtFilter,serviceNode,servicePath,carPath,privateYacht,yachtPath,pathText} from '../src/domain/marketTree';
import { getBestPromoForTarget, SERVICE_GROUPS_META } from '../src/utils/platformRegistries';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { matchesBilingualQuery } from '../src/i18n';
import { adviseRank, EMPTY_BUY_CRITERIA, isBuyCriteriaEmpty, isForSale } from '../src/domain/buySearch';
import { matchesSaleSearch, publishedSalePrice } from '../src/utils/federatedSearch';
import { getPropertyDisplayCode } from '../src/utils/contactRouting';

// The catalog predicates live inside React components. Execute those declarations verbatim,
// not a second implementation. No component mount, SDK initialization or browser required.
type Inputs = Record<string, unknown>;
function declarations(file: string, names: string[]) {
  const path = new URL('../src/' + file, import.meta.url);
  const source = ts.createSourceFile(file, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true);
  const selected = new Map<string, string>();
  function visit(node: ts.Node) {
    if (ts.isFunctionDeclaration(node) && node.name && names.includes(node.name.text)) {
      selected.set(node.name.text, node.getText(source).replace(/^export /, ''));
    }
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && names.includes(node.name.text)) {
      selected.set(node.name.text, 'const ' + node.getText(source) + ';');
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  return names.map(name => {
    assert.ok(selected.has(name), file + ' missing ' + name);
    return selected.get(name);
  }).join('\n');
}

function catalog(component: string, names: string[], defaults: Inputs, extra = '') {
  const code = ts.transpileModule(extra + '\n' + declarations('components/' + component + '.tsx', names),
    {compilerOptions:{target: ts.ScriptTarget.ES2022}}).outputText;
  return (criteria: Inputs, target = names[names.length-1]) => {
    assert.ok(names.includes(target));
    const input={...defaults,...criteria};
    const districts=districtFilter([...(input.scopedProviders||[]) as any[],...(input.scopedOfferings||[]) as any[],...(input.carCharters||[]) as any[]],Array.isArray(input.areaFilter)?input.areaFilter:[String(input.areaFilter)]);
    const result = runInNewContext(code + '\n' + target, {
      activeFleet,groupMinimum,matchesVesselType,matchesStorefront,sortPrices,catalogServicePath,verticalById:new Map(),shelf:{text:()=>""},fleetPath:yachtPath,sortBy:"featured",
      SERVICE_GROUPS_META,inDistricts,homeInDistricts,serviceNode,servicePath,carPath,privateYacht,yachtPath,pathText,
      topics:[],areas:[],classes:[],browse:{matches:districts.matches,count:Number(input.browseCount??0)},tourPath:(o:any)=>[ {ru:o.subcategory,en:o.subcategory} ], promotions: [], destinationId:'phuket', useMemo: (compute: () => unknown) => compute(), matchesBilingualQuery,
      isForSale, matchesSaleSearch, getPropertyDisplayCode, adviseRank, getEffectiveSalePrice: publishedSalePrice, getBestPromoForTarget, ...defaults, ...criteria,
    }, { timeout: 1000, contextCodeGeneration: {strings:false, wasm:false} });
    if (typeof result === 'boolean' || typeof result === 'number') return [String(result)];
    if (target === 'advised') return Array.from(result as {item:{id:string}}[], row => row.item.id);
    if (!Array.isArray(result)) throw new Error('Unexpected result from ' + target);
    return Array.from(result as {id:string}[], row => row.id);
  };
}

type Scenario = [string, Inputs, string[], string?];
function cases(label: string, run: ReturnType<typeof catalog>, rows: Scenario[]) {
  for (const [name, criteria, expected, output] of rows) {
    test(label + ' / ' + name, () => assert.deepEqual(run(criteria, output), expected));
  }
}

const home = {
  title:'Kata Garden', area:'Kata', propertyClass:'villa', dealModes:['rent_short','rent_long'],
  maxGuests:4, bedrooms:2, ownershipType:'mixed_quota', instantBook:true, amenities:['pool'],
  minPricePerMonth:1500, minPricePerNight:140, projectedYield:6,
};
const rentals = catalog('RealEstateHub', ['stayMatches','filteredItems'], {
  shortStayMatch,hasPool,matchesStayType,checkInDate:'2030-03-01',checkOutDate:'2030-03-31',bookings:[],
  unifiedItems:[
    {...home,id:'a'},
    {...home,id:'b',maxGuests:3,bedrooms:1,propertyClass:'condo',ownershipType:'leasehold',
      minPricePerMonth:1800,minPricePerNight:60,instantBook:false,projectedYield:9},
    {...home,id:'c',dealModes:['rent_short'],minPricePerMonth:0,minPricePerNight:50},
    {...home,id:'d',dealModes:['buy_new'],minSalePrice:300000},
    {...home,id:'e',dealModes:['buy_assignment'],minSalePrice:180000},
  ].map(item=>({...item,kind:'complex',complex:{...item,destinationId:'phuket'}})),
  marketMode:'rent_long', searchArea:'', categoryTab:'all', guestsCount:1, minBedrooms:0,
  maxMonthlyBudget:0, ownershipFilter:'all', instantBookOnly:false, poolOnly:false, sortBy:'featured',
});
const lodgings = ['hotel','resort','villa'].map(propertyClass=>({...home,id:propertyClass,propertyClass}));
cases('rentals', rentals, [
  ['rental overview excludes sale-only properties',{marketMode:'all'},['a','b','c']],
  ['hotels exclude resorts',{unifiedItems:lodgings,categoryTab:'hotel'},['hotel']],
  ['resorts exclude hotels',{unifiedItems:lodgings,categoryTab:'resort'},['resort']],
  ['pool and two bedrooms',{poolOnly:true,minBedrooms:2},['a']],
  ['monthly ascending uses monthly price',{sortBy:'price_asc'},['a','b']],
  ['monthly descending uses monthly price',{sortBy:'price_desc'},['b','a']],
  ['nightly ascending',{marketMode:'rent_short',sortBy:'price_asc'},['c','b','a']],
  ['monthly budget inclusive',{maxMonthlyBudget:1500},['a']],
  ['nightly budget independent of missing monthly rate',{marketMode:'rent_short',maxMonthlyBudget:1499},['a','b','c']],
  ['below monthly budget',{marketMode:'rent_long',maxMonthlyBudget:1499},[]],
  ['below all nightly rates',{marketMode:'rent_short',maxMonthlyBudget:49},[]],
  ['guests at capacity',{guestsCount:4},['a']],
  ['guests above capacity',{guestsCount:5},[]],
  ['bedrooms minimum',{minBedrooms:2},['a']],
  ['instant booking',{instantBookOnly:true},['a']],
  ['condo + leasehold',{categoryTab:'condo',ownershipFilter:'leasehold'},['b']],
  ['mixed quota + freehold',{ownershipFilter:'freehold'},['a']],
  ['obsolete yield sort cannot promote a property',{sortBy:'yield_desc'},['a','b']],
  ['Russian aliases + guests + instant + budget',{searchArea:'вилла бассейн',guestsCount:4,instantBookOnly:true,maxMonthlyBudget:1500},['a']],
  ['ready-only purchase excludes developer sales and assignments',{marketMode:'buy'},[]],
  ['ready-only purchase accepts a resale',{marketMode:'buy',unifiedItems:[{...home,id:'ready',dealModes:['buy_resale'],kind:'complex',complex:{...home,destinationId:'phuket'}}]},['ready']],
]);

const base = {approvalStatus:'approved',title:'Beach trip',destinationId:'phuket',area:'Kata',description:'',verticalId:'sea',subcategory:'boat',pricingUnit:'per_person'};
const inventory = declarations('services/inventory.ts', ['safeKey','inventoryResourceId']);
const tours = catalog('ExperiencesAndCatalog',
  ['parseDurationHours','hasIncludedTransfer','guests','nicheOfferings','fleetNiche','localYachts','boatOnly','toursOnly','scopedCharters','showChartersSection','activeCriteria','filteredOfferings'], {
  withKids:false,restaurantNiche:false,diningFilters:{},diningCount:0,ratesPerUsd:{THB:35},
    boatFilter:anyBoat,boatTerms:{},yachtMatches,programs:{},guideLang:'',freeCancel:false,departureTimes,
    scopedOfferings:[
      {...base,id:'x',capacity:3,durationLabel:'3 h',priceAmount:40,managedByInHouseTeam:true,customAttributes:{transferIncluded:true}},
      {...base,id:'y',capacity:7,durationLabel:'5.5 h',priceAmount:25,description:'No transfer',customAttributes:{transferIncluded:false}},
      {...base,id:'z',capacity:12,durationLabel:'6 h',priceAmount:250,pricingUnit:'per_trip',titleRu:'Круиз'},
    ],
    charters:[{...base,id:'boat',category:'yacht',capacity:7},{...base,id:'car',category:'car',capacity:8}],
    destinationId:'phuket',includeFleet:true,selectedVerticalId:'all',selectedSubcategory:'All',inHouseOnly:false,transferOnly:false,
    pricingScopeFilter:'all',dateFilter:'',busyOnDate:null,minGuests:0,capacityFilter:'all',
    durationFilter:'all',searchQuery:'',sortBy:'featured',
  },inventory);
const dateFilter = '2028-02-29';
cases('experiences', tours, [
  ['explicitly excluded transfer',{transferOnly:true},['x']],
  ['3 hours inclusive',{durationFilter:'short'},['x']],
  ['5.5 hours inclusive',{durationFilter:'half_day'},['y']],
  ['longer than 5.5 hours',{durationFilter:'full_day'},['z']],
  ['per guest + price ascending',{pricingScopeFilter:'per_guest',sortBy:'price_asc'},['y','x']],
  ['private group + localized title',{pricingScopeFilter:'private_group',searchQuery:' круИЗ '},['z']],
  ['3+ capacity descending',{capacityFilter:'3-6',sortBy:'capacity_desc'},['z','y','x']],
  ['7+ price descending',{capacityFilter:'7-12',sortBy:'price_desc'},['z','y']],
  ['12+ boundary',{capacityFilter:'12+'},['z']],
  ['over capacity',{minGuests:13},[]],
  ['subcategory + vertical + own team',{selectedVerticalId:'sea',selectedSubcategory:'boat',inHouseOnly:true},['x']],
  ['unmatched category',{selectedSubcategory:'trek'},[]],
  ['unknown availability',{dateFilter},[]],
  ['leap day + blocked + min guests',{dateFilter,busyOnDate:new Set(['y']),minGuests:4},['z']],
  ['marine only',{minGuests:7},['boat'],'scopedCharters'],
  ['yacht not sold per person',{pricingScopeFilter:'per_guest'},[],'scopedCharters'],
  ['yacht locked',{dateFilter,busyOnDate:new Set(['boat'])},[],'scopedCharters'],
]);

import {vehicleInventory} from '../src/domain/vehicleInventory';
import {vehicleKey,vehicleMatches} from '../src/domain/vehicleTerms';
// The supplied provider and offering fixtures are already scoped. Execute the real
// fleet discovery and destructuring initializer so its identity-based visibility is retained.
const serviceComponent='components/ServicesMarketplace.tsx';
const serviceSource=readFileSync(new URL('../src/'+serviceComponent,import.meta.url),'utf8');
const serviceAst=ts.createSourceFile(serviceComponent,serviceSource,ts.ScriptTarget.Latest,true);
let inventoryBinding='';
function findVehicleInventory(node:ts.Node){
  if(ts.isVariableDeclaration(node)&&ts.isObjectBindingPattern(node.name)&&
    node.initializer&&ts.isCallExpression(node.initializer)&&node.initializer.expression.getText(serviceAst)==='vehicleInventory'){
    inventoryBinding='const '+node.getText(serviceAst)+';';
  }
  ts.forEachChild(node,findVehicleInventory);
}
findVehicleInventory(serviceAst);
assert.ok(inventoryBinding,'Missing vehicleInventory binding');
const serviceInventorySetup=[
  declarations(serviceComponent,['offeringPath','carKey','offerKey','providerKey','rawCars']),
  'const rawOffers=scopedOfferings,rawProviders=scopedProviders;',
  inventoryBinding,
].join('\n');
const services = catalog('ServicesMarketplace',
  ['matchesOfferingFilter','matchesProviderFilter','q','localCars','nicheProviders','nicheOffers','nicheCars','effectiveAreaFilter','areaMatchesText','scopedCars','filteredProviders','filteredOfferings'], {
    vehicleInventory,vehicleKey,vehicleMatches,termRegistry:{},gear:'all',
    scopedOfferings:[{...base,id:'care',subcategory:'Cleaning',verticalId:'property_care',pricingUnit:'monthly',titleRu:'Уборка'},
      {...base,id:'visa',area:'Rawai',subcategory:'Visa',managedByInHouseTeam:true,pricingUnit:'per_visit'}],
    scopedProviders:[{id:'move',area:' Chalong ',priceRate:'$40 per move'},{id:'month',priceRate:'$90 / mo'},{id:'ru',priceRate:'$120 / мес'}],
    carCharters:[{...base,id:'sedan',category:'car',capacity:5},{...base,id:'van',category:'car',capacity:6},
      {...base,id:'far',category:'car',capacity:6,destinationId:'bali'},{...base,id:'yacht',category:'yacht',capacity:8}],
    destinationId:'phuket',selectedCategory:'All',areaFilter:'All',serviceArea:'',billingFilter:'all',teamFilter:'all',searchQuery:'',carCapacityFilter:'all',
  }, serviceInventorySetup);
cases('services', services, [
  ['monthly localized provider rates',{billingFilter:'monthly'},['month','ru'],'filteredProviders'],
  ['per move is one-off',{billingFilter:'one_off'},['move'],'filteredProviders'],
  ['home category + partner + area + RU',{selectedCategory:'group:home_care',teamFilter:'partner',areaFilter:'Kata',searchQuery:'уборка'},['care']],
  ['visa + in-house + one off',{selectedCategory:'visa',teamFilter:'inhouse',billingFilter:'one_off'},['visa']],
  ['area + recurring mismatch',{areaFilter:'Rawai',billingFilter:'monthly'},[]],
  ['multiple districts',{areaFilter:['Kata','Rawai']},['care','visa']],
  ['multiple districts + team',{areaFilter:['Kata','Rawai'],teamFilter:'partner'},['care']],
  ['unknown area resets',{areaFilter:'missing'},['care','visa']],
  ['5 seats maximum',{carCapacityFilter:'up_to_5'},['sedan'],'scopedCars'],
  ['6 seats minimum + location',{carCapacityFilter:'mpv_6_plus',areaFilter:'Kata'},['van'],'scopedCars'],
  ['provider-only district + team + billing',{areaFilter:'Chalong',teamFilter:'partner',billingFilter:'one_off'},['move'],'filteredProviders'],
  ['district excludes providers with unknown coverage',{areaFilter:'Kata'},[],'filteredProviders'],
  ['in-house excludes vehicles without team assignment',{teamFilter:'inhouse'},[],'scopedCars'],
  ['district is exact for cars',{areaFilter:'Kata',carCharters:[{...base,id:'near',category:'car',area:'Kata Noi'}]},[],'scopedCars'],
  ['monthly excludes cars',{billingFilter:'monthly'},[],'scopedCars'],
]);

import {saleSlice,eligibleSales} from '../src/domain/projectShowcase'
const sales = catalog('InvestmentRealEstate',['eligibleProjects','saleRows','filteredProperties'], {
  saleSlice,eligibleSales,settings:new Map(),isBuyCriteriaEmpty,areaKey,inDistricts,homeInDistricts,
  saleComplexes:[149999,150000,299999,300000,599999,600000,1199999,1200000].map((price,i)=>({
    ...home,id:'p'+i,minSalePrice:price,dealModes:[i % 2 ? 'buy_resale':'buy_new'],developerOrBrand:'Acme',
    newDevelopmentSpecs:{downPaymentPct:i===1 ? 10 : 100},
  })),
  criteriaActive:true,criteria:EMPTY_BUY_CRITERIA,activeSection:'all',searchIdOrTitle:'',
  effectiveSelectedArea:'All',selectedDeveloperFilter:'All',savedOnly:false,savedHomeIds:[],minBedCount:0,
});
for (const [id, expected] of Object.entries({b1:['p0'],b2:['p1','p2'],b3:['p3','p4'],b4:['p5','p6'],b5:['p7']})) {
  test('buy / '+id+' price bounds',()=>assert.deepEqual(sales({criteria:{...EMPTY_BUY_CRITERIA,priceBands:[id]}}),expected));
}
cases('buy',sales,[
  ['resale + area + developer + installment',{activeSection:'resale',selectedDeveloperFilter:'ACME',effectiveSelectedArea:'Kata',criteria:{...EMPTY_BUY_CRITERIA,installment:true}},['p1']],
  ['new builds + multiple price bands',{activeSection:'new_builds',criteria:{...EMPTY_BUY_CRITERIA,priceBands:['b2','b4']}},['p2','p6']],
  ['area mismatch',{effectiveSelectedArea:'Rawai'},[]],
  ['assignment price band ignores cheaper developer inventory',{activeSection:'assignments',saleComplexes:[{
    ...home,id:'mixed',dealModes:['buy_new','buy_assignment'],unitSummaries:[
      {unitId:'A',salePrice:100000,availableCount:1},{unitId:'B',salePrice:190000,availableCount:1}]}],
    settings:new Map([['mixed',{saleKinds:{A:'buy_new',B:'buy_assignment'}}]]),
    criteria:{...EMPTY_BUY_CRITERIA,priceBands:['b2']}},['mixed']],
]);

const situation={titleEn:'Help',titleRu:'Помощь',problemRu:'',problemEn:'',deliverablesRu:['План'],deliverablesEn:['Plan']};
const situations = catalog('LifeSituationsHub',['matchingSituations','filteredSituations'],{
  t:(_ru:string,en:string)=>en, matchesSituation, LIFE_SITUATIONS_CATEGORY_LOOKUP:Object.fromEntries(LIFE_SITUATION_CATEGORIES.map(c=>[c.id,c])),
  LIFE_SITUATIONS_CATALOG:[{...situation,id:'family',category:'family_kids',urgency:'planned'},
    {...situation,id:'sos',category:'health_safety',urgency:'urgent'}],
  selectedCategory:'all',urgencyFilter:'all',searchQuery:'',
});
cases('situations',situations,[
  ['translated topic search',{searchQuery:'aide',t:()=> 'Aide'},['family','sos']],
  ['urgency + localized deliverable',{urgencyFilter:'planned',searchQuery:' ПЛАН '},['family']],
  ['category + urgency mismatch',{selectedCategory:'family_kids',urgencyFilter:'urgent'},[]],
  ['English title + category',{searchQuery:'help',selectedCategory:'health_safety'},['sos']],
]);

const transferCases: [string, boolean][] = [
  ['Optional transfer available for a fee', false],
  ['Hotel transfer is not included', false],
  ['Bank transfer accepted', false],
  ['No complimentary hotel pickup', false],
  ['Трансфер оплачивается отдельно', false],
  ['Hotel Transfer Included', true],
  ['Complimentary airport pickup', true],
  ['Трансфер включён', true],
];
for (const [description, expected] of transferCases) {
  test('legacy transfer / ' + description, () => {
    const scopedOfferings = [{...base, id:'test', description, capacity:2}];
    assert.deepEqual(tours({transferOnly:true, scopedOfferings}), expected ? ['test'] : []);
  });
}
cases('yacht filter compatibility',tours,[
  ['no evidence of transfer',{transferOnly:true},[],'scopedCharters'],
  ['unknown team',{inHouseOnly:true},[],'scopedCharters'],
  ['daily charter is not a short guided trip',{durationFilter:'short'},[],'scopedCharters'],
  ['unrelated subcategory',{selectedSubcategory:'kayak'},[],'scopedCharters'],
]);
const durations = ['90 Mins', '150 минут', '3,5 часа', '6 hours', 'Unspecified', '0 hours', '5.75 hours'].map((durationLabel,i) =>
  ({...base,id:'d'+i,durationLabel,capacity:4}));
cases('duration units', tours, [
  ['minutes and valid positive duration',{durationFilter:'short',scopedOfferings:durations},['d0','d1']],
  ['fractional hours and unknown duration',{durationFilter:'half_day',scopedOfferings:durations},['d2','d6']],
  ['minimum full day is six hours',{durationFilter:'full_day',scopedOfferings:durations},['d3']],
]);

// Acceptance matrix 185–218. Exercise the previously unresolved IDs with explicit oracles.
const ready = ['unknown','high','low'].map((id,index)=>({
  ...home, id, dealModes:['buy_resale'], minSalePrice:[0,450000,250000][index],
}));
const promoted = ['local','foreign','featured','inactive'].map((id,index)=>({
  ...home,id,kind:'complex',complex:{featuredPriority:index},
}));
cases('195 rental sorting', rentals, [
  ['featured priority without campaigns',{unifiedItems:promoted,sortBy:'recommended'},['inactive','featured','foreign','local']],
  ['active local promo only',{unifiedItems:promoted,sortBy:'recommended',promotions:[
    {isActive:true,destinationId:'phuket',targetId:'local',priority:1},
    {isActive:true,destinationId:'bali',targetId:'foreign',priority:100},
    {isActive:false,destinationId:'phuket',targetId:'inactive',priority:101},
  ]},['local','inactive','featured','foreign']],
  ['night descending',{marketMode:'rent_short',sortBy:'price_desc'},['a','b','c']],
  ['unknown prices last ascending',{marketMode:'buy',unifiedItems:ready,sortBy:'price_asc'},['low','high','unknown']],
  ['unknown prices last descending',{marketMode:'buy',unifiedItems:ready,sortBy:'price_desc'},['high','low','unknown']],
]);

const classes = ['villa','townhouse','condo','resort','serviced_apartment','land'].map((propertyClass,index)=>({
  ...home,id:propertyClass,propertyClass,dealModes:['buy_resale'],minSalePrice:110000+index*50000,
}));
cases('198 property classes', sales, [
  ['villa includes townhouse',{saleComplexes:classes,criteria:{...EMPTY_BUY_CRITERIA,homeTypes:['villa']}},['villa','townhouse']],
  ['condo includes resort and serviced apartment',{saleComplexes:classes,criteria:{...EMPTY_BUY_CRITERIA,homeTypes:['condo']}},['condo','resort','serviced_apartment']],
  ['both classes exclude land',{saleComplexes:classes,criteria:{...EMPTY_BUY_CRITERIA,homeTypes:['condo','villa']}},['villa','townhouse','condo','resort','serviced_apartment']],
  ['class plus second price band',{saleComplexes:classes,criteria:{...EMPTY_BUY_CRITERIA,homeTypes:['villa'],priceBands:['b2']}},['townhouse']],
  ['incompatible area',{saleComplexes:classes,criteria:{...EMPTY_BUY_CRITERIA,homeTypes:['condo'],areas:['Rawai']}},[]],
]);

const recommendations = catalog('InvestmentRealEstate',['eligibleProjects','saleRows','filteredProperties','advised'],{
  saleSlice,eligibleSales,settings:new Map(),isBuyCriteriaEmpty,areaKey,inDistricts,homeInDistricts,
  saleComplexes: [
    {...classes[0],id:'yield',projectedYield:9},
    {...classes[1],id:'plan',projectedYield:8,newDevelopmentSpecs:{downPaymentPct:25}},
    {...classes[2],id:'ready',projectedYield:7,newDevelopmentSpecs:{constructionStage:'handover_ready'}},
    {...classes[3],id:'other',area:'Rawai',projectedYield:10},
    {...classes[4],id:'no-price',minSalePrice:0,projectedYield:15},
  ],
  criteriaActive:true,criteria:{...EMPTY_BUY_CRITERIA,advise:true},activeSection:'all',searchIdOrTitle:'',
  effectiveSelectedArea:'All',selectedDeveloperFilter:'All',savedOnly:false,savedHomeIds:[],minBedCount:0,
});
cases('201 recommendations',recommendations,[
  ['published prices and weighted rank',{},['plan','ready','yield','other']],
  ['area applied before ranking',{effectiveSelectedArea:'Kata'},['plan','ready','yield']],
  ['no recommendations outside requested section',{activeSection:'new_builds'},[]],
  ['off by default',{criteria:EMPTY_BUY_CRITERIA,criteriaActive:false},[]],
  ['unmatched query',{searchIdOrTitle:'not-a-property'},[]],
]);

const tracks=[
  {...base,id:'sea',verticalId:'sea_programs',subcategory:'Sail',capacity:8,managedByInHouseTeam:true,durationLabel:'3 Hours',customAttributes:{transferIncluded:true}},
  {...base,id:'sail',verticalId:'sports',subcategory:'Sail',capacity:4,durationLabel:'3 h 30 min',customAttributes:{transferIncluded:false}},
  {...base,id:'dive',verticalId:'sports',subcategory:'Dive',capacity:7,managedByInHouseTeam:true,durationLabel:'6 ч',customAttributes:{transferIncluded:true}},
];
const marine=[{...tracks[0],id:'cat',subcategory:'Sailing Catamarans'},{...tracks[0],id:'island',subcategory:'Island Excursions'}];
cases('202-211 tracks',tours,[
  ['Restaurant tree excludes sea and show labels',{scopedOfferings:[...marine,{...base,id:'meal',verticalId:'restaurants'}],selectedVerticalId:'restaurants'},['meal'],'nicheOfferings'],
  ['Restaurant area choices exclude fleet',{selectedVerticalId:'restaurants'},[],'localYachts'],
  ['Shows exclude fleet',{selectedVerticalId:'shows_events'},[],'localYachts'],
  ['Tours include nature but never a yacht tour, restaurant or stage show',{selectedVerticalId:'hub:tours',scopedOfferings:[
    {...base,id:'r',verticalId:'restaurants',subcategory:'Tour menu'},
    {...base,id:'s',verticalId:'shows_events',subcategory:'Tour show'},
    {...base,id:'y',verticalId:'sea_programs',subcategory:'Private yacht tour'},
    {...base,id:'n',verticalId:'wellness_nature',subcategory:'Ethical Sanctuaries'},
  ]},['n']],
  ['Yachts only',{scopedOfferings:marine,selectedVerticalId:'hub:yachts'},['cat']],
  ['Tours only',{scopedOfferings:marine,selectedVerticalId:'hub:tours'},['island']],
  ['202 single vertical',{scopedOfferings:tracks,selectedVerticalId:'sports'},['sail','dive']],
  ['202 unknown vertical',{scopedOfferings:tracks,selectedVerticalId:'unknown'},[]],
  ['203 same subcategory in two tracks',{scopedOfferings:tracks,selectedVerticalId:'sports',selectedSubcategory:'Sail'},['sail']],
  ['203 incompatible subcategory',{scopedOfferings:tracks,selectedVerticalId:'sea_programs',selectedSubcategory:'Dive'},[]],
  ['204 default visible',{},['true'],'showChartersSection'],
  ['204 fleet off',{includeFleet:false},['false'],'showChartersSection'],
  ['204 fleet in marine track',{selectedVerticalId:'sea_programs'},['true'],'showChartersSection'],
  ['204 fleet not in unrelated category',{selectedVerticalId:'sports'},['false'],'showChartersSection'],
  ['209 compound hours plus minutes',{scopedOfferings:tracks,durationFilter:'half_day'},['sail']],
  ['209 fractional hour beyond short duration',{scopedOfferings:tracks,durationFilter:'short'},['sea']],
  ['210 transfer with subcategory',{scopedOfferings:tracks,selectedSubcategory:'Sail',transferOnly:true},['sea']],
  ['211 in-house only',{scopedOfferings:tracks,inHouseOnly:true},['sea','dive']],
  ['211 in-house plus category plus duration',{scopedOfferings:tracks,selectedVerticalId:'sports',inHouseOnly:true,durationFilter:'full_day'},['dive']],
  ['204 fleet only exposes reset',{includeFleet:false},['1'],'activeCriteria'],
  ['202 category step only exposes reset',{selectedVerticalId:'sports',browseCount:1},['1'],'activeCriteria'],
  ['206 day only exposes reset',{dateFilter},['1'],'activeCriteria'],
  ['no filters hides reset',{},['0'],'activeCriteria'],
]);
const yachts = [700,200,500].map((pricePerDay,i)=>({...base,category:'yacht',id:'y'+i,pricePerDay,capacity:[5,9,7][i]}));
cases('212 yacht sorting',tours,[
  ['route and fuel require matching yacht terms',{selectedVerticalId:'hub:yachts',charters:yachts,boatFilter:{...anyBoat,route:'Bay',fuel:true},boatTerms:{y0:{routes:['Bay'],fuel:false},y1:{routes:['Bay'],fuel:true},y2:{routes:['Pier'],fuel:true}}},['y1'],'scopedCharters'],
  ['marina excludes other areas',{selectedVerticalId:'hub:yachts',charters:yachts,boatFilter:{...anyBoat,marina:'Pier'}},[],'scopedCharters'],
  ['daily price ascending',{charters:yachts,sortBy:'price_asc'},['y1','y2','y0'],'scopedCharters'],
  ['daily price descending',{charters:yachts,sortBy:'price_desc'},['y0','y2','y1'],'scopedCharters'],
  ['capacity after booking filter',{charters:yachts,sortBy:'capacity_desc',dateFilter,busyOnDate:new Set(['y1'])},['y2','y0'],'scopedCharters'],
]);

test('202/204/206 reset restores the default track, fleet, day and all secondary filters', () => {
  const expected: Inputs = {
    GuideLang:'', FreeCancel:false, Boat:anyBoat,
    SelectedVerticalId:'all', IncludeFleet:true, SelectedSubcategory:'All', SearchQuery:'',
    WithKids:false,DiningFilters:{},
    MinGuests:0, CapacityFilter:'all', DateFilter:'', PricingScopeFilter:'all',
    DurationFilter:'all', TransferOnly:false, InHouseOnly:false, SortBy:'featured',
  };
  let cleared=false;
  const changes: Inputs = {};
  const setters = Object.fromEntries(Object.keys(expected).map(key =>
    ['set'+key, (value: unknown) => { changes[key] = value; }]));
  const code = declarations('components/ExperiencesAndCatalog.tsx', ['resetAllFilters']);
  runInNewContext(code+'\nresetAllFilters();', {...setters,anyDining:{},anyBoat,filterBoat:setters.setBoat,resetVertical(){cleared=true},browse:{reset(){}}}, {timeout:1000});
  assert.equal(cleared,true);
  assert.deepEqual(changes, expected);
});

for (const [category,sub,expected] of [
  ['visa','Legal',false], ['legal','Visa',false], ['cleaning','AC Repair',false],
  ['auto_rental','Airport Transfer',false], ['transfer','Трансфер',true],
  ['transfer','Executive Transfers',true],['visa','Визы',true],['legal','Юридические услуги',true],
  ['cleaning','Deep Cleaning',true],['cleaning','Pest Control',false],
] as const) {
  test('exact service path '+category+' / '+sub,()=>{
    const scopedOfferings=[{...base,id:'row',verticalId:'property_care',subcategory:sub}];
    assert.deepEqual(services({scopedOfferings,selectedCategory:category}),expected?['row']:[]);
  });
}
cases('marine path',tours,[
  ['private yachts include fleet',{selectedVerticalId:'sea_programs',selectedSubcategory:'Private Yachts'},['boat'],'scopedCharters'],
  ['translated yachts include fleet',{selectedVerticalId:'sea_programs',selectedSubcategory:'Частные яхты'},['boat'],'scopedCharters'],
]);

import {resolveShop} from '../src/components/ShopRoute'
test('custom shop links resolve only against the active registry for this marketplace',()=>{
 const active={id:'local58',title:'Local',titleRu:'Местное',isActive:true,group:'custom'} as import('../src/types').CatalogVertical
 assert.equal(resolveShop('experiences',active.id,[]),undefined)
 assert.deepEqual(resolveShop('experiences',active.id,[active]),{id:active.id,ru:'Местное',en:'Local'})
 assert.equal(resolveShop('services',active.id,[active]),undefined)
 assert.equal(resolveShop('experiences',active.id,[{...active,isActive:false}]),undefined)
 assert.equal(resolveShop('services','catalog:local58',[{...active,group:'services'}])?.en,'Local')
 assert.equal(resolveShop('services','catalog:local58',[{...active,group:'mobility'}]),undefined)
 assert.equal(resolveShop('services',active.id,[{...active,group:'mobility'}])?.ru,'Местное')
 assert.equal(resolveShop('experiences','nature',[])?.en,'Nature')
})
