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
