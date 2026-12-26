import { commissionLedger } from '../../src/domain/commissionLedger.ts';
import { experienceCollection } from '../../src/domain/marketHubs.ts';
// Execute the original expressions with explicit inputs. This is not a DOM test.
import ts from 'typescript';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { needsCalendarReview, invoicePeriod, canDownloadBookingReceipt, invoiceUsd } from '../../src/domain/financialSummary.ts';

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

test('OSS-02 empty search opens categories and one letter triggers hint and focus',()=>{
  for (const showcase of [false, true])
  for (const query of ['', '  ', 'a', ' я ']) {
    let hint, focused, menu, step;
    extract('FirstScreenConcierge',['handleSubmitSearch'],{
      marketMode:'all',multi:false,query,showcase,intent:'stay',matchedSosTopics:[],submitStep:v=>step=v,showMenu:v=>menu=v,setHint:v=>hint=v,
      document:{getElementById:id=>({focus:()=>focused=id})},
    })({preventDefault(){}});
    // The Phuket home answers an empty search with its open step: all homes, not a menu.
    assert.equal(menu,showcase||query.trim()?undefined:true);
    assert.equal(step,showcase&&!query.trim()?'':undefined);
    if(!query.trim()){assert.equal(hint,undefined);continue}
    assert.equal(hint,true);
    assert.equal(focused,'hero-search-query');
  }
});
test('OSS-03 route payload holds dates and capacity',()=>{
  const captures={};
  const nextSearch={};
  const route = extract('App',['routeHeroSearch'],{nextSearch,experienceCollection,window:{scrollTo(){}},
    activeDestinationId:'phuket',track:(name,payload)=>{captures.signal={name,payload}},
    ...Object.fromEntries(['setRealEstateView','setRealEstateDealIntent','setActiveProjectId','setHeroSearchRequest','setActiveTab','setHeroExpSearch','setExperienceVerticalFilter'].map(k=>[k,v=>captures[k]=v]))});
  const rent={marketMode:'rent',query:'Yachts',guests:4,checkInDate:'2030-03-21',checkOutDate:'2030-03-27'};
  route(rent);
  assert.deepEqual(captures.signal,{name:'onboarding',payload:{kind:'stays',value:'intent',destination:'phuket'}});
  assert.deepEqual(captures.setHeroSearchRequest,rent);
  route({...rent,marketMode:'experiences'});
  assert.deepEqual(captures.signal,{name:'onboarding',payload:{kind:'experiences',value:'intent',destination:'phuket'}});
  assert.equal(captures.setHeroExpSearch.date,rent.checkInDate);
  assert.equal(captures.setHeroExpSearch.guests,4);
  assert.equal(captures.setExperienceVerticalFilter,'hub:yachts');
  assert.equal(captures.setHeroExpSearch.query,'');
  route({...rent,marketMode:'experiences',query:'Lagoon 42',vertical:'hub:yachts'});
  assert.equal(captures.setHeroExpSearch.query,'Lagoon 42');
});
function invoiceReport(invoices,monthBasis,invoiceMonth) {
  const ledger=extract('AdminPlatformGrowthPanels',['ledger'],{
    useMemo:read=>read(),mode:'commissions',synced:true,invoices,monthBasis,invoiceMonth,commissionLedger
  });
  return ledger.totals ?? {refunded:ledger.refunded};
}

test('OSS-07 invoice creation period and status each affect totals',()=>{
  const invoices=Array.from({length:101},(_,i)=>({dateCreated:i===100?'2030-02-01':'2030-01-31',
    status:['paid','escrow','unpaid','refunded'][i%4],amount:10.25,providerPayout:9,platformCommission:1.25}));
  const summary=invoiceMonth=>invoiceReport(invoices,'dateCreated',invoiceMonth);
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
  const market={projects:[{dealModes:['rent_long'],minPricePerNight:0},{dealModes:['rent_short'],minPricePerNight:99},{dealModes:['buy_new'],minPricePerNight:1}],sales:[{minSalePrice:40000}],tours:[{priceAmount:44}],yachts:[{pricePerDay:245}],providers:[{priceAmount:26}],services:[],cars:[{pricePerDay:15}]};
  const stats=extract('App',['marketplaceStats'],{market,useMemo:f=>f(),situations:[]});
  assert.deepEqual(['stays','investments','experiences','services'].map(key=>[stats[key].count,stats[key].fromUsd]),[[2,99],[1,40000],[2,44],[2,15]]);
});
test('OSS-24 zero, one, two reviews and unrelated provider',()=>{
  const reviews=[{targetType:'service',targetId:'other',rating:1},{targetType:'property',targetId:'a',rating:2}];
  const rating=()=>extract('ServicesMarketplace',['provReviews','avgReview'],{provider:{id:'a'},reviews});
  assert.equal(rating(),null);
  reviews.push({targetType:'service',targetId:'a',rating:5});
  assert.equal(rating(),'5.0');
  reviews.push({targetType:'service',targetId:'a',rating:4});
  assert.equal(rating(),'4.5');
});
test('OSS-25 completed external item leaves queue without deleting history',()=>{
  const bookings=['pending','cancelled','completed'].map(status=>({status,calendarOwnership:'partner_external'}));
  bookings.push({status:'pending',calendarOwnership:'internal'});
  const queue=()=>extract('AdminPlatformGrowthPanels',['pendingPartnerBookings'],{bookings,needsCalendarReview});
  assert.deepEqual(queue(),[bookings[0]]);
  bookings[0].status='completed';
  assert.equal(queue().length,0);
  assert.equal(bookings.length,4);
});
test('HIST-27-P1 receipt action requires matching customer, booking and paid invoice',()=>{
  let clicks=0;
  const receipt=extract('CrmProfileHub',['handleDownloadBookingReceipt'],{canDownloadBookingReceipt,invoiceUsd,profile:{userId:'buyer'},document:{createElement:()=>({click:()=>clicks++})},enumLabel:()=>'',t:()=>''});
  const booking={id:'booking', userId:'buyer',stayOwnerId:'partner',totalAmount:23};
  const invoice={id:'invoice',referenceId:'booking', userId:'buyer',status:'paid',amount:23,billingType:'rental',payeeId:'partner',providerPayout:20,platformCommission:3};
  for(const override of [{userId:'other'},{referenceId:'other'},{status:'escrow'},{status:'unpaid'},{status:'refunded'}]) receipt(booking,{...invoice,...override});
  receipt({...booking,userId:'other'},{...invoice,userId:'other'});
  receipt({...booking,directOrderId:'direct'},invoice);
  receipt({...booking,status:'cancelled'},invoice);
  for (const change of [{payeeId:'other'},{paymentReference:'wrong'},{reviewRequired:true},{billingType:'service'},{currency:'EUR'},{cancelledAt:true}]) receipt(booking,{...invoice,...change});
  assert.equal(clicks,0);
  receipt(booking,invoice);
  assert.equal(clicks,1);
});
test('OSS-04 six draft payloads and history restoration for each routed marketplace',()=>{
  const fields=['setHeroSearchRequest','setHeroBuySearch','setHeroExpSearch','setHeroServiceSearch'];
  const controls=['setSituationQuery','setChapter','setSituationId','setSosTopic','setServiceCategoryFilter','setExperienceVerticalFilter','setInvestmentSection','setRealEstateDealIntent','setActiveTab','setActiveProjectId','setRealEstateView'];
  for(const [i, marketMode] of ['rent','buy','experiences','services','situations','all'].entries()) {
    const rental={areas:['Kata'],classes:['villa'],bedrooms:3};
    const draft=extract('FirstScreenConcierge',['filteredRent','criteria'],{multi:false,rental,query:' Test ',checkInDate:'2030-01-01',checkOutDate:'2030-01-03',guests:4,marketMode,mode:'rent_short',buy:{areas:['Kata']}})();
    assert.equal(draft.query,'Test');
    assert.equal(draft.marketMode,marketMode);
    if(marketMode==='all'){
      assert.equal(draft.guests,1);
      assert.equal(draft.checkInDate,'');
      assert.equal(draft.checkOutDate,'');
      assert.equal(draft.rentalMode,undefined);
      continue;
    }
    assert.deepEqual(draft.rental,marketMode==='rent'?rental:undefined);
    const values={};
    const history={state:{search:structuredClone(draft)}};
    const historyStep={current:0};
    const tab={rent:'stays',buy:'investments',experiences:'experiences',services:'services',situations:'situations'}[marketMode];
    extract('App',['onPop'],{history,historyStep,setRenderedStep:v=>values.renderedStep=v,
      newMarketVisit:update=>values.marketVisit=update(values.marketVisit??0),
      readShopId:()=> 'local58',setShopId:v=>{values.shopId=v},
      destinationRef:{current:'phuket'},nextSearch:{},switchWorkspace:id=>values.dest=id,
      getInitialUrlParams:()=>({tab,dest:'bangkok',sit:'before',life:'entry'}),restoringHistoryRef:{},lastPageKeyRef:{current:''},marketPageKey:()=>'stays|',marketParams:()=>new URLSearchParams(),location:{pathname:'/',search:''},window:{history,scrollTo(){}},
      ...Object.fromEntries([...fields,...controls].map(k=>[k,v=>values[k]=v])),
    })();
    assert.equal(historyStep.current,1);
    assert.equal(values.renderedStep,1);
    assert.equal(values.marketVisit??0,['experiences','services'].includes(marketMode)?1:0);
    assert.equal(values.setActiveTab,tab);
    assert.equal(values.shopId,'local58');
    assert.equal(values.dest,'bangkok');
    assert.equal(values.setChapter,'before');
    assert.equal(values.setSituationId,'entry');
    assert.equal(values.setSituationQuery,marketMode==='situations'?'Test':'');
    if(marketMode==='situations'){
      assert.ok(fields.every(k=>values[k]===null));
      continue;
    }
    assert.equal(values[fields[i]].query,'Test');
    assert.equal(values[fields[i]].guests,4);
    assert.equal(fields.filter(k=>values[k]).length,1);
  }
});

test('OSS-07 invoice issue month, release and refund dates are distinct, foreign and malformed splits excluded',()=>{
  const example={status:'paid',amount:23.57,platformCommission:3.12,providerPayout:20.45,dateCreated:'2030-01-31',paidAtText:'2030-02-01'};
  const invoices=[example,{...example,status:'refunded',refundedAtText:'2030-03-01'},{...example,currencyCode:'EUR'},
    {...example,currency:'THB'},{...example,amount:NaN},{...example,amount:"23.57"},{...example,providerPayout:10},{...example,status:'unpaid',cancelledAt:true}];
  const report=(monthBasis,invoiceMonth)=>invoiceReport(invoices,monthBasis,invoiceMonth);
  assert.deepEqual(report('dateCreated','2030-01'), {paid:23.57,commission:3.12,payable:20.45,unpaid:0,refunded:23.57,escrow:0});
  assert.equal(report('paidAtText','2030-01').paid,0);
  assert.equal(report('paidAtText','2030-02').paid,23.57);
  assert.equal(report('refundedAtText','2030-03').refunded,23.57);
  assert.equal(invoicePeriod({...example,paidAtText:'2030-02-30'},'paidAtText'),'');
  assert.equal(invoiceUsd(23.5),'USD 23.50');
});

test('OSS-08 project monthly checkout uses the server minimum and calendar nights',async()=>{
  const {bookingNotice,depositUsd}=await import('../../src/domain/residenceTerms.ts');
  const {minAllowedStayDays,stayRange}=await import('../../src/domain/realEstate.ts');
  const quote=(checkInDate,legal)=>extract('ProjectProfilePage',['rentalRange','legalMinimum','bookingCalculation'],{
    bookingNotice,depositUsd,stayRange,minAllowedStayDays,checkInDate,project:{legal},durationMonths:1,durationNights:1,guestsCount:1,
    selectedUnit:{pricePerMonth:800},effectiveBookingMode:'rent_long',bookings:[],useMemo:fn=>fn(),
  });
  for(const date of ['2030-01-31','2030-02-01','2032-02-01']){
    assert.equal(quote(date).belowMinNights,true);
    assert.equal(quote(date,{rentalLicense:'hotel_licensed'}).belowMinNights,true);
    assert.equal(quote(date,{rentalLicense:'hotel_licensed',reviewedAt:'2026-03-03'}).belowMinNights,false);
  }
  for(const date of ['2030-03-01','2030-04-01']){
    assert.equal(quote(date).belowMinNights,false);
    assert.equal(quote(date).totalUsd,800);
  }
});
