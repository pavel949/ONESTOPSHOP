import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createNativeMyunoTestWriter} from './catalogue-native-myuno.mjs';
import {draftKey} from './catalogue-ingress.mjs';
export async function exerciseNativeMyuno(admin,worker,ref,receipt){
 await admin.unsafe(readFileSync('integration/catalogue-native-myuno.fixture.sql','utf8'));
 const write=createNativeMyunoTestWriter(worker),request={...ref,actorId:'robot',digest:receipt.digest};
 assert.equal((await write({...request,actorId:'owner'})).code,'forbidden');
 assert.equal((await write({...request,digest:'0'.repeat(64)})).code,'stale');
 const key=draftKey('myuno',ref.supplierId,ref.offerId);
 const [original]=await admin`select record from catalogue_hub_private.drafts where key=${key}`;
 // A valid receipt digest must not authorize a changed underlying payload.
 await admin`update catalogue_hub_private.drafts set record=jsonb_set(record,'{draft,title,en}',to_jsonb('Tampered synthetic title'::text)) where key=${key}`;
 assert.equal((await write(request)).code,'native_conflict');
 assert.equal((await admin`select id from public.services`).length,0);
 assert.equal((await admin`select id from public.providers`).length,0);
 await admin`update catalogue_hub_private.drafts set record=${admin.json(original.record)} where key=${key}`;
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
 // Match actual platform default/nullable columns. Do not silently accept
 // an owner classification or routing change as an unchanged receipt.
 assert.equal(provider.business_category,null);assert.equal(provider.city_id,null);
 assert.equal(provider.stripe_account_id,null);assert.equal(provider.stripe_charges_enabled,false);assert.equal(provider.stripe_payouts_enabled,false);
 assert.equal(service.category_id,null);assert.equal(service.location_id,null);
 assert.equal(service.availability_mode,'request');assert.equal(service.booking_flow,'call_provider');
 await admin`update public.providers set business_category='legal',commission_rate=12 where id=${result.providerId}`;
 assert.equal((await write(request)).code,'native_changed');
 const [classified]=await admin`select business_category,commission_rate from public.providers where id=${result.providerId}`;
 assert.equal(classified.business_category,'legal');assert.equal(Number(classified.commission_rate),12);
 await admin`update public.providers set business_category=null,commission_rate=null where id=${result.providerId}`;
 await admin`update public.services set availability_mode='instant' where id=${result.serviceId}`;
 assert.equal((await write(request)).code,'native_changed');
 const [routing]=await admin`select availability_mode from public.services where id=${result.serviceId}`;
 assert.equal(routing.availability_mode,'instant');
 await admin`update public.services set availability_mode='request' where id=${result.serviceId}`;
 assert.equal((await write(request)).code,'noop');
 await admin`update public.services set name_en='Owner edited draft' where id=${result.serviceId}`;
 assert.equal((await write(request)).code,'native_changed');
 const [edited]=await admin`select name_en from public.services where id=${result.serviceId}`;assert.equal(edited.name_en,'Owner edited draft');
 return {write,request,result};
}
