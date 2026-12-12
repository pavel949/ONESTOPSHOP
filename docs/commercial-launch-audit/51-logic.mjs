// Execute the original expressions with explicit inputs. This is not a DOM test.
import ts from 'typescript';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { financialSummary } from '../../src/domain/financialSummary.ts';

function extract(file, names, scope) {
  const path = 'src/' + (file === 'App' ? '' : 'components/') + file + '.tsx';
  const source = ts.createSourceFile(path, readFileSync(path,'utf8'), ts.ScriptTarget.Latest, true);
  const expressions = [];
  function visit(node) {
    if (ts.isVariableDeclaration(node) && names.includes(node.name.getText(source)))
      expressions.push('const '+node.getText(source)+';');
    ts.forEachChild(node, visit);
  }
  visit(source);
  assert.equal(expressions.length, names.length);
  const js = ts.transpile(expressions.join('\n'), {target:ts.ScriptTarget.ES2022});
  return Function(...Object.keys(scope), js+'\nreturn '+names.at(-1))( ...Object.values(scope) );
}

test('OSS-02 empty, spaces and one letter trigger hint and focus',()=>{
  for (const query of ['', '  ', 'a', ' я ']) {
    let hint, focused;
    extract('FirstScreenConcierge',['handleSubmitSearch'],{
      marketMode:'all',query,setHint:v=>hint=v,
      document:{getElementById:id=>({focus:()=>focused=id})},
    })({preventDefault(){}});
    assert.equal(hint,true);
    assert.equal(focused,'hero-search-query');
  }
});
test('OSS-03 route payload holds dates and capacity',()=>{
  const captures={};
  const nextSearch={};
  const route = extract('App',['routeHeroSearch'],{nextSearch,window:{scrollTo(){}},
    ...Object.fromEntries(['setRealEstateView','setRealEstateDealIntent','setActiveProjectId','setHeroSearchRequest','setActiveTab','setHeroExpSearch','setExperienceVerticalFilter'].map(k=>[k,v=>captures[k]=v]))});
  const rent={marketMode:'rent',guests:4,checkInDate:'2030-03-21',checkOutDate:'2030-03-27'};
  route(rent);
  assert.deepEqual(captures.setHeroSearchRequest,rent);
  route({...rent,marketMode:'experiences'});
  assert.equal(captures.setHeroExpSearch.date,rent.checkInDate);
  assert.equal(captures.setHeroExpSearch.guests,4);
});
test('OSS-07 invoice creation period and status each affect totals',()=>{
  const invoices=Array.from({length:101},(_,i)=>({dateCreated:i===100?'2030-02-01':'2030-01-31',
    status:['paid','escrow','unpaid','refunded'][i%4],amount:10.25,providerPayout:9,platformCommission:1.25}));
  const summary=invoiceMonth=>financialSummary(extract('AdminPlatformGrowthPanels',['periodInvoices'],{invoiceMonth,invoices}));
  assert.deepEqual(summary('2030-01'), {paid:256.25,escrow:256.25,unpaid:256.25,refunded:256.25,commission:31.25,payable:225});
  assert.equal(summary('2030-02').paid,10.25);
  assert.equal(summary('').commission,32.5);
});
test('OSS-10 diagnostics hide synthetic details',async()=>{
  const {handleFirestoreError,OperationType} = await import('../../src/firebase.ts');
  const logged=[];
  const original=console.error;
  try {
    console.error=(...args)=>logged.push(args);
    for (const code of ['permission-denied','secret51']) {
      assert.throws(()=>handleFirestoreError(Object.assign(Error('permission denied client@example.test secret51'),{code}),OperationType.CREATE,'users/secret51'),e=>!(/secret51|@/.test(e.message)));
    }
  } finally {console.error=original}
  assert.deepEqual(logged,[['Firestore','create','permission-denied'],['Firestore','create','unknown']]);
});
test('OSS-18 totals and lowest positive price use the selected market inputs',()=>{
  const market={projects:[{minPricePerNight:0},{minPricePerNight:99}],sales:[{minSalePrice:40000}],tours:[{priceAmount:44}],yachts:[{pricePerDay:245}],providers:[{priceAmount:26}],services:[],cars:[{pricePerDay:15}]};
  const stats=extract('App',['marketplaceStats'],{market,useMemo:f=>f(),LIFE_SITUATIONS_CATALOG:[]});
  assert.deepEqual(['stays','investments','experiences','services'].map(key=>[stats[key].count,stats[key].fromUsd]),[[2,99],[1,40000],[2,44],[2,15]]);
});
test('OSS-24 zero, one, two reviews and unrelated provider',()=>{
  const reviews=[{targetId:'other',rating:1}];
  const rating=()=>extract('ServicesMarketplace',['provReviews','avgReview'],{provider:{id:'a'},reviews});
  assert.equal(rating(),null);
  reviews.push({targetId:'a',rating:5});
  assert.equal(rating(),'5.0');
  reviews.push({targetId:'a',rating:4});
  assert.equal(rating(),'4.5');
});
test('OSS-25 completed external item leaves queue without deleting history',()=>{
  const bookings=['pending','cancelled','completed'].map(status=>({status,calendarOwnership:'partner_external'}));
  bookings.push({status:'pending',calendarOwnership:'internal'});
  const queue=()=>extract('AdminPlatformGrowthPanels',['pendingPartnerBookings'],{bookings});
  assert.deepEqual(queue(),[bookings[0]]);
  bookings[0].status='completed';
  assert.equal(queue().length,0);
  assert.equal(bookings.length,4);
});
test('HIST-27-P1 receipt action requires matching customer, booking and paid invoice',()=>{
  let clicks=0;
  const receipt=extract('CrmProfileHub',['handleDownloadBookingReceipt'],{document:{createElement:()=>({click:()=>clicks++})},enumLabel:()=>'',t:()=>''});
  const booking={id:'booking', userId:'buyer'};
  const invoice={referenceId:'booking', userId:'buyer',status:'paid',amount:23};
  for(const override of [{userId:'other'},{referenceId:'other'},{status:'escrow'},{status:'unpaid'},{status:'refunded'}]) receipt(booking,{...invoice,...override});
  assert.equal(clicks,0);
  receipt(booking,invoice);
  assert.equal(clicks,1);
});
test('OSS-04 five draft payloads and history restoration for each routed marketplace',()=>{
  const fields=['setHeroSearchRequest','setHeroBuySearch','setHeroExpSearch','setHeroServiceSearch'];
  const controls=['setServiceCategoryFilter','setExperienceVerticalFilter','setInvestmentSection','setRealEstateDealIntent','setActiveTab','setActiveProjectId','setRealEstateView'];
  for(const [i, marketMode] of ['rent','buy','experiences','services','all'].entries()) {
    const draft=extract('FirstScreenConcierge',['criteria'],{query:' Test ',checkInDate:'2030-01-01',checkOutDate:'2030-01-03',guests:4,marketMode,mode:'night',buy:{areas:['Kata']}})();
    assert.equal(draft.query,'Test');
    assert.equal(draft.marketMode,marketMode);
    if(marketMode==='all') continue;
    const values={};
    extract('App',['onPop'],{
      getInitialUrlParams:()=>({}),restoringHistoryRef:{},window:{history:{state:{search:draft}},scrollTo(){}},
      ...Object.fromEntries([...fields,...controls].map(k=>[k,v=>values[k]=v])),
    })();
    assert.equal(values[fields[i]].query,'Test');
    assert.equal(values[fields[i]].guests,4);
    assert.equal(fields.filter(k=>values[k]).length,1);
  }
});
