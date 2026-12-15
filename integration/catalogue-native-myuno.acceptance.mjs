import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createNativeMyunoTestWriter} from './catalogue-native-myuno.mjs';
export async function exerciseNativeMyuno(admin,worker,ref,receipt){
 await admin.unsafe(readFileSync('integration/catalogue-native-myuno.fixture.sql','utf8'));
 const write=createNativeMyunoTestWriter(worker),request={...ref,actorId:'robot',digest:receipt.digest};
 assert.equal((await write({...request,actorId:'owner'})).code,'forbidden');
 assert.equal((await write({...request,digest:'0'.repeat(64)})).code,'stale');
 const result=await write(request);assert.equal(result.code,'created');
 assert.equal((await write(request)).code,'noop');
 const [service]=await admin`select * from public.services where id=${result.serviceId}`;
 const [provider]=await admin`select * from public.providers where id=${result.providerId}`;
 assert.equal(service.provider_id,provider.id);assert.equal(provider.commission_rate,null);
 assert.equal(service.description_en,'Source programme');assert.equal(service.description_ru,'');
 assert.equal(service.price,null);assert.equal(service.currency,'THB');assert.equal(service.is_active,false);assert.equal(service.approval_status,'pending');
 for(const role of ['anon','authenticated'])await admin.begin(async tx=>{
  await tx.unsafe('set local role '+role);
  assert.equal((await tx`select * from public.providers`).length,0);
  assert.equal((await tx`select * from public.services`).length,0);
  assert.equal((await tx`select * from public.public_provider_catalog`).length,0);
  assert.equal((await tx`select * from public.public_service_catalog`).length,0);
 });
 await admin`update public.services set name_en='Owner edited draft' where id=${result.serviceId}`;
 assert.equal((await write(request)).code,'native_changed');
 const [edited]=await admin`select name_en from public.services where id=${result.serviceId}`;assert.equal(edited.name_en,'Owner edited draft');
 return {write,request,result};
}
