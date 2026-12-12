import { SERVICE_GROUPS_META } from '../src/utils/platformRegistries';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { matchesBilingualQuery } from '../src/i18n';
import { EMPTY_BUY_CRITERIA, isForSale } from '../src/domain/buySearch';
import { matchesSaleSearch } from '../src/utils/federatedSearch';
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
    const result = runInNewContext(code + '\n' + target, {
      SERVICE_GROUPS_META, promotions: [], destinationId:'phuket', useMemo: (compute: () => unknown) => compute(), matchesBilingualQuery,
      isForSale, matchesSaleSearch, getPropertyDisplayCode, ...defaults, ...criteria,
    }, { timeout: 1000, contextCodeGeneration: {strings:false, wasm:false} });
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
const rentals = catalog('RealEstateHub', ['filteredItems'], {
  unifiedItems:[
    {...home,id:'a'},
    {...home,id:'b',maxGuests:3,bedrooms:1,propertyClass:'condo',ownershipType:'leasehold',
      minPricePerMonth:1800,minPricePerNight:60,instantBook:false,projectedYield:9},
    {...home,id:'c',dealModes:['rent_short'],minPricePerMonth:0,minPricePerNight:50},
    {...home,id:'d',dealModes:['buy_new'],minSalePrice:300000},
    {...home,id:'e',dealModes:['buy_assignment'],minSalePrice:180000},
  ],
  marketMode:'rent_long', searchArea:'', categoryTab:'all', guestsCount:1, minBedrooms:0,
  maxMonthlyBudget:0, ownershipFilter:'all', instantBookOnly:false, sortBy:'featured',
});
cases('rentals', rentals, [
  ['monthly ascending uses monthly price',{sortBy:'price_asc'},['a','b']],
  ['monthly descending uses monthly price',{sortBy:'price_desc'},['b','a']],
  ['nightly ascending',{marketMode:'rent_short',sortBy:'price_asc'},['c','b','a']],
  ['monthly budget inclusive',{maxMonthlyBudget:1500},['a']],
  ['below budget + missing monthly rate',{marketMode:'rent_short',maxMonthlyBudget:1499},[]],
  ['guests at capacity',{guestsCount:4},['a']],
  ['guests above capacity',{guestsCount:5},[]],
  ['bedrooms minimum',{minBedrooms:2},['a']],
  ['instant booking',{instantBookOnly:true},['a']],
  ['condo + leasehold',{categoryTab:'condo',ownershipFilter:'leasehold'},['b']],
  ['mixed quota + freehold',{ownershipFilter:'freehold'},['a']],
  ['yield ordering',{sortBy:'yield_desc'},['b','a']],
  ['Russian aliases + guests + instant + budget',{searchArea:'вилла бассейн',guestsCount:4,instantBookOnly:true,maxMonthlyBudget:1500},['a']],
  ['ready-only purchase excludes off-plan',{marketMode:'buy'},['e']],
]);

const base = {title:'Beach trip',destinationId:'phuket',area:'Kata',description:'',verticalId:'sea',subcategory:'boat',pricingUnit:'per_person'};
const inventory = declarations('services/inventory.ts', ['safeKey','inventoryResourceId']);
const tours = catalog('ExperiencesAndCatalog',
  ['parseDurationHours','hasIncludedTransfer','scopedCharters','filteredOfferings'], {
    scopedOfferings:[
      {...base,id:'x',capacity:3,durationLabel:'3 h',priceAmount:40,managedByInHouseTeam:true,customAttributes:{transferIncluded:true}},
      {...base,id:'y',capacity:7,durationLabel:'5.5 h',priceAmount:25,description:'No transfer',customAttributes:{transferIncluded:false}},
      {...base,id:'z',capacity:12,durationLabel:'6 h',priceAmount:250,pricingUnit:'per_trip',titleRu:'Круиз'},
    ],
    charters:[{...base,id:'boat',category:'yacht',capacity:7},{...base,id:'car',category:'car',capacity:8}],
    destinationId:'phuket',selectedVerticalId:'all',selectedSubcategory:'All',inHouseOnly:false,transferOnly:false,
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

const services = catalog('ServicesMarketplace',
  ['matchesOfferingFilter','q','areaOptions','effectiveAreaFilter','scopedCars','filteredProviders','filteredOfferings'], {
    scopedOfferings:[{...base,id:'care',subcategory:'Cleaning',verticalId:'property_care',pricingUnit:'monthly',titleRu:'Уборка'},
      {...base,id:'visa',area:'Rawai',subcategory:'Visa',managedByInHouseTeam:true,pricingUnit:'per_visit'}],
    scopedProviders:[{id:'move',priceRate:'$40 per move'},{id:'month',priceRate:'$90 / mo'},{id:'ru',priceRate:'$120 / мес'}],
    carCharters:[{...base,id:'sedan',category:'car',capacity:5},{...base,id:'van',category:'car',capacity:6},
      {...base,id:'far',category:'car',capacity:6,destinationId:'bali'},{...base,id:'yacht',category:'yacht',capacity:8}],
    destinationId:'phuket',selectedCategory:'All',areaFilter:'All',billingFilter:'all',teamFilter:'all',searchQuery:'',carCapacityFilter:'all',
  });
cases('services', services, [
  ['monthly localized provider rates',{billingFilter:'monthly'},['month','ru'],'filteredProviders'],
  ['per move is one-off',{billingFilter:'one_off'},['move'],'filteredProviders'],
  ['home category + partner + area + RU',{selectedCategory:'group:home_care',teamFilter:'partner',areaFilter:'Kata',searchQuery:'уборка'},['care']],
  ['visa + in-house + one off',{selectedCategory:'visa',teamFilter:'inhouse',billingFilter:'one_off'},['visa']],
  ['area + recurring mismatch',{areaFilter:'Rawai',billingFilter:'monthly'},[]],
  ['unknown area resets',{areaFilter:'missing'},['care','visa']],
  ['5 seats maximum',{carCapacityFilter:'up_to_5'},['sedan'],'scopedCars'],
  ['6 seats minimum + location',{carCapacityFilter:'mpv_6_plus',areaFilter:'Kata'},['van'],'scopedCars'],
  ['monthly excludes cars',{billingFilter:'monthly'},[],'scopedCars'],
]);

const sales = catalog('InvestmentRealEstate',['filteredProperties'], {
  saleComplexes:[149999,150000,299999,300000,599999,600000,1199999,1200000].map((price,i)=>({
    ...home,id:'p'+i,minSalePrice:price,dealModes:[i % 2 ? 'buy_resale':'buy_new'],developerOrBrand:'Acme',
    newDevelopmentSpecs:{downPaymentPct:i===1 ? 10 : 100},
  })),
  criteriaActive:true,criteria:EMPTY_BUY_CRITERIA,activeSection:'all',searchIdOrTitle:'',
  effectiveSelectedArea:'All',selectedDeveloperFilter:'All',
});
for (const [id, expected] of Object.entries({b1:['p0'],b2:['p1','p2'],b3:['p3','p4'],b4:['p5','p6'],b5:['p7']})) {
  test('buy / '+id+' price bounds',()=>assert.deepEqual(sales({criteria:{...EMPTY_BUY_CRITERIA,priceBands:[id]}}),expected));
}
cases('buy',sales,[
  ['resale + area + developer + installment',{activeSection:'resale',selectedDeveloperFilter:'ACME',effectiveSelectedArea:'Kata',criteria:{...EMPTY_BUY_CRITERIA,installment:true}},['p1']],
  ['new builds + multiple price bands',{activeSection:'new_builds',criteria:{...EMPTY_BUY_CRITERIA,priceBands:['b2','b4']}},['p2','p6']],
  ['area mismatch',{effectiveSelectedArea:'Rawai'},[]],
]);

const situation={titleEn:'Help',titleRu:'Помощь',problemRu:'',problemEn:'',deliverablesRu:['План'],deliverablesEn:['Plan']};
const situations = catalog('LifeSituationsHub',['filteredSituations'],{
  LIFE_SITUATIONS_CATALOG:[{...situation,id:'family',category:'family_kids',urgency:'planned'},
    {...situation,id:'sos',category:'health_safety',urgency:'urgent'}],
  selectedCategory:'all',urgencyFilter:'all',searchQuery:'',
});
cases('situations',situations,[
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
