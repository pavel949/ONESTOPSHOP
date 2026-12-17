import test from 'node:test';
import assert from 'node:assert/strict';
import {projectCatalogueQueue,offerHeaders,tariffHeaders,termHeaders} from '../server/catalogueHubQueue.mjs';
function fixture(){
 const row=Array(24).fill('');Object.assign(row,{0:'DEMO-S01',1:'DEMO',2:'Tour',3:'Tour',4:'Экскурсия',6:'On site',9:'4 guests',10:'2 hours',14:'DEMO-C01',16:'https://mail.google.com/private',20:'Pending',21:'Confirm payment host@example.invalid',23:1});
 return [[offerHeaders,row],[tariffHeaders,['T01',row[0],'Adult','',null,'THB','per person',1100.5],['T02',row[0],'Child','',0,'THB','per person','Не подтверждено']],[termHeaders,['DEMO-C01','DEMO','offer',0,'None','basis']]];
}
test('consistent read model preserves exact THB, zero versus unknown, commission and version',()=>{
 const [r]=projectCatalogueQueue(...fixture());assert.equal(r.version,1);assert.equal(r.status,'pending_review');assert.equal(r.tariffs[0].retailMinor,null);assert.equal(r.tariffs[0].netMinor,110050);assert.equal(r.tariffs[1].retailMinor,0);assert.equal(r.tariffs[1].netMinor,null);assert.equal(r.commission.rate,0);assert.equal(r.reviewStatus,'Pending');assert.match(r.missing,/Confirm payment/);assert.doesNotMatch(JSON.stringify(r),/mail.google|example.invalid/);
});
test('rejects foreign currency, excessive precision, negative prices and commission over 100',()=>{
 for(const edit of [f=>f[1][1][5]='USD',f=>f[1][1][4]=0.001,f=>f[1][1][4]=-1,f=>f[2][1][3]=101]){
  const f=fixture();edit(f);assert.throws(()=>projectCatalogueQueue(...f));
 }
});
test('rejects mismatched header, missing version, blank ID, duplicates and orphan rates',()=>{
 for(const edit of [f=>f[0][0]=['wrong'],f=>f[0][1][23]='',f=>f[0][1][0]='',f=>f[0].push(f[0][1]),f=>f[1][1][1]='OTHER',f=>f[2][1][1]='OTHER']){
  const f=fixture();edit(f);assert.throws(()=>projectCatalogueQueue(...f));
 }
});
test('rejects overflowing source instead of silently showing truncated queue',()=>{
 const f=fixture();f[0]=[offerHeaders,...Array.from({length:501},(_,i)=>{const r=[...f[0][1]];r[0]='S'+i;return r})];
 assert.throws(()=>projectCatalogueQueue(...f),/source_schema/);
});
test('source status cannot approve a private offer; valid empty source is explicit',()=>{
 const f=fixture();f[0][1][20]='Approved';const [r]=projectCatalogueQueue(...f);assert.equal(r.status,'pending_review');assert.deepEqual(projectCatalogueQueue([offerHeaders],[tariffHeaders],[termHeaders]),[]);
});

test('source presence flags do not mistake fallback IDs, placeholders, or missing units for completed fields',()=>{
 const f=fixture();const r=f[0][1];r[3]='';r[4]='Не подтверждено';r[5]='  ';r[7]='unknown';r[13]='—';r[15]='https://example.invalid/private-material';f[1][1][6]='';f[1][2][4]=0;
 const [p]=projectCatalogueQueue(...f);assert.equal(p.observed.title,false);assert.equal(p.observed.description,false);assert.equal(p.observed.locationReference,false);assert.equal(p.observed.cancellation,false);assert.equal(p.observed.mediaReference,true);assert.equal(p.observed.pricingUnit,false);assert.equal(p.observed.retail,false);assert.equal(p.observed.netOrCommission,true);assert.equal(p.status,'pending_review');assert.doesNotMatch(JSON.stringify(p),/private-material/);
});

import {readStableCatalogueSource,queueRanges} from '../server/catalogueHubSource.mjs';

function sourceFixture(){const f=fixture();return {spreadsheetId:'synthetic_sheet_identity_12345',valueRanges:queueRanges.map((range,i)=>({range:range+'1000',majorDimension:'ROWS',values:f[i]}))}}
function sourceOptions(fetchImpl){return {spreadsheetId:'synthetic_sheet_identity_12345',accessToken:'synthetic_token_only',project:projectCatalogueQueue,fetchImpl}}
test('runtime source reads only fixed exact Sheets ranges twice and retains private queue',async()=>{
 let reads=0;
 const rows=await readStableCatalogueSource(sourceOptions(async(url,options)=>{
  reads++;const u=new URL(url);assert.equal(u.origin,'https://sheets.googleapis.com');assert.equal(u.pathname,'/v4/spreadsheets/synthetic_sheet_identity_12345/values:batchGet');
  assert.deepEqual(u.searchParams.getAll('ranges'),queueRanges);assert.equal(options.redirect,'error');assert.equal(options.headers.Authorization,'Bearer synthetic_token_only');
  return Response.json(sourceFixture());
 }));
 assert.equal(reads,2);assert.equal(rows[0].status,'pending_review');
});
test('runtime source rejects mismatched workbook, reordered range, wrong column or dimension',async()=>{
 for(const edit of [b=>b.spreadsheetId='wrong_sheet',b=>b.valueRanges.reverse(),b=>b.valueRanges[0].range="'Предложения'!A1:XX1000",b=>b.valueRanges[0].majorDimension='COLUMNS']){
  const b=sourceFixture();edit(b);await assert.rejects(readStableCatalogueSource(sourceOptions(async()=>Response.json(b))),/queue_source_schema/);
 }
});
test('runtime source detects drift before disclosure, even if only redacted fields changed',async()=>{
 let reads=0;await assert.rejects(readStableCatalogueSource(sourceOptions(async()=>{
  const b=sourceFixture();if(++reads===2)b.valueRanges[0].values[1][16]='https://example.invalid/changed';return Response.json(b);
 })),/queue_source_changed/);
});
test('runtime source rejects overflow and upstream denial without returning partial rows',async()=>{
 await assert.rejects(readStableCatalogueSource(sourceOptions(async()=>new Response('denied',{status:403}))),/queue_source_unavailable/);
 await assert.rejects(readStableCatalogueSource(sourceOptions(async()=>new Response('x'.repeat(4*1024*1024+1)))),/queue_source_overflow/);
});

// Actual private admin projection must carry review context, not infer approval.
test('review context exposes sanitized service description and only the selected channel rights',()=>{
 const f=fixture();const row=f[0][1];row[5]='Private review description https://example.invalid/source';row[11]='Minimum 2 guests';row[12]='Insurance pending';row[13]='Cancellation on request';row[17]='LAYANTARA_ONLY';row[18]='OSS_REVIEW_PENDING';row[19]='MYUNO_REVIEW_PENDING';row[20]='Approved';
 for(const [channel,expected,other] of [['oss','OSS_REVIEW_PENDING','MYUNO_REVIEW_PENDING'],['myuno','MYUNO_REVIEW_PENDING','OSS_REVIEW_PENDING']]){
  const [p]=projectCatalogueQueue(...f,channel);
  assert.deepEqual(p.details,{description:'Private review description [private]',minimumOrSla:'Minimum 2 guests',safety:'Insurance pending',cancellation:'Cancellation on request',channelRights:expected});
  assert.equal(p.status,'pending_review');assert.ok(!JSON.stringify(p).includes(other));assert.doesNotMatch(JSON.stringify(p),/LAYANTARA_ONLY|example.invalid/);
 }
 assert.equal(projectCatalogueQueue(...f)[0].details.channelRights,'');assert.throws(()=>projectCatalogueQueue(...f,'other'),/channel_configuration/);
});
