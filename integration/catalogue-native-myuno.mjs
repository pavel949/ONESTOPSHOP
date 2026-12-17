// Native provider/service materialization candidate. Disposable PG only.
// No production migration, live credentials, payment or publication operation.
import {createHash} from 'node:crypto';
import {draftKey,hasCatalogueRecordIntegrity} from './catalogue-ingress.mjs';
const uuid=(kind,id)=>{const s=createHash('sha256').update(JSON.stringify(['myuno-native-v1',kind,id])).digest('hex').slice(0,32);return [s.slice(0,8),s.slice(8,12),s.slice(12,16),s.slice(16,20),s.slice(20)].join('-')};
const clean=(v,max)=>typeof v==='string'&&v.trim().length<=max&&!/https?:|mailto:|www\.|[^\s@]+@[^\s@]+\.[^\s@]+|\[private\]|[\u0000-\u001f\u007f]/iu.test(v)?v.trim():'';
const ident=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,95}$/.test(v);
const digest=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
export function projectNativeDraft(record,ref){
 const key=draftKey('myuno',ref.supplierId,ref.offerId),d=record?.draft;
 if(!hasCatalogueRecordIntegrity(record)||!d||record.key!==key||record.channel!=='myuno'||record.id!==ref.offerId||record.supplierId!==ref.supplierId||record.version!==ref.version||record.digest!==ref.digest||!digest(ref.digest)||record.visibility!=='private'||record.active!==false||record.verified!==false||record.publicationAllowed!==false||d.id!==ref.offerId||d.supplierId!==ref.supplierId||d.version!==ref.version||d.digest!==ref.digest||!Array.isArray(d.tariffs)||d.tariffs.some(t=>t.currency!=='THB'))throw Error('invalid_private_record');
 const name=clean(d.supplierName,160),en=clean(d.title?.en,160),ru=clean(d.title?.ru,160);
 if(!name||(!en&&!ru))throw Error('missing_native_identity');
 // The CRM programme is source text, not a translation or verified description.
 // Copy only unambiguous Latin/Cyrillic text into an empty matching language field.
 const programme=clean(d.attributes?.programme,2000);
 const letters=[...programme].filter(c=>/\p{L}/u.test(c));
 const latin=letters.length>0&&letters.every(c=>/\p{Script=Latin}/u.test(c));
 const cyrillic=letters.length>0&&letters.every(c=>/\p{Script=Cyrillic}/u.test(c));
 return {providerId:uuid('supplier',ref.supplierId),serviceId:uuid('offer',key),name,en,ru,descriptionEn:clean(d.description?.en,2000)||(latin?programme:''),descriptionRu:clean(d.description?.ru,2000)||(cyrillic?programme:'')};
}
const privateProvider=(p,expected)=>p?.id===expected.providerId&&p.name===expected.name&&p.is_active===false&&p.is_verified===false&&p.approval_status==='pending'&&p.user_id===null&&p.business_category===null&&p.commission_rate===null&&p.city_id===null&&p.booking_flow==='call_provider'&&p.is_demo===false&&p.created_by_uno_team===true&&p.stripe_account_id===null&&p.stripe_charges_enabled===false&&p.stripe_payouts_enabled===false&&p.stripe_onboarded_at===null;
const privateService=(s,expected)=>s?.id===expected.serviceId&&s.provider_id===expected.providerId&&s.name_en===expected.en&&s.name_ru===expected.ru&&s.description_en===expected.descriptionEn&&s.description_ru===expected.descriptionRu&&s.price===null&&s.currency==='THB'&&s.commission_rate===null&&s.is_active===false&&s.is_verified===false&&s.approval_status==='pending'&&s.category_id===null&&s.location_id===null&&s.availability_mode==='request'&&s.booking_flow==='call_provider'&&s.created_by_uno_team===true;
 // Read-only verification in the SAME serializable transaction as owner review.
 // No new privileges and no publication mutation. Exact native receipt is mandatory.
 export async function readNativeMyunoRevision(tx,record){
  if(process.env.CATALOGUE_HUB_TEST_ONLY!=='1')throw Error('isolated_only');
  if(!hasCatalogueRecordIntegrity(record))return false;
  const [boundary]=await tx`select current_database() as db,current_user as actor`;
  if(boundary?.db!=='catalogue_hub_test'||boundary.actor!=='catalogue_hub_worker')throw Error('isolated_only');
  const m=projectNativeDraft(record,{supplierId:record.supplierId,offerId:record.id,version:record.version,digest:record.digest});
  const [receipt]=await tx`select * from catalogue_hub_private.native_receipts where key=${record.key}`;
  if(!receipt||receipt.provider_id!==m.providerId||receipt.service_id!==m.serviceId||receipt.supplier_id!==record.supplierId||Number(receipt.version)!==record.version||receipt.digest!==record.digest)return false;
  const [p]=await tx`select id,name,is_active,is_verified,approval_status,user_id,business_category,commission_rate,city_id,booking_flow,is_demo,created_by_uno_team,stripe_account_id,stripe_charges_enabled,stripe_payouts_enabled,stripe_onboarded_at from public.providers where id=${m.providerId}`;
  const [s]=await tx`select id,provider_id,name_en,name_ru,description_en,description_ru,price,currency,commission_rate,is_active,is_verified,approval_status,category_id,location_id,availability_mode,booking_flow,created_by_uno_team from public.services where id=${m.serviceId}`;
  return privateProvider(p,m)&&privateService(s,m);
 }
export function createNativeMyunoTestWriter(sql){
 if(process.env.CATALOGUE_HUB_TEST_ONLY!=='1')throw Error('isolated_only');
 return async function materialize(ref){
  if(!ident(ref?.actorId)||!ident(ref?.supplierId)||!ident(ref?.offerId)||!Number.isSafeInteger(ref.version)||ref.version<1||!digest(ref.digest))throw Error('invalid_reference');
  const key=draftKey('myuno',ref.supplierId,ref.offerId);
  return sql.begin('isolation level serializable',async tx=>{
   const [boundary]=await tx`select current_database() as db,current_user as actor`;
   if(boundary?.db!=='catalogue_hub_test'||boundary.actor!=='catalogue_hub_worker')throw Error('isolated_only');
   await tx`select pg_advisory_xact_lock(hashtextextended(${'catalogue-hub-actor:'+ref.actorId},0))`;
   const [grant]=await tx`select active,roles,channels,suppliers from catalogue_hub_private.principals where actor_id=${ref.actorId}`;
   if(grant?.active!==true||!grant.roles.includes('intake')||!grant.channels.includes('myuno')||!grant.suppliers.includes(ref.supplierId))return {code:'forbidden'};
   await tx`select pg_advisory_xact_lock(hashtextextended(${'native-supplier:'+ref.supplierId},0))`;
   await tx`select pg_advisory_xact_lock(hashtextextended(${key},0))`;
   const [stored]=await tx`select record from catalogue_hub_private.drafts where key=${key}`;
   if(!stored||stored.record.version!==ref.version||stored.record.digest!==ref.digest)return {code:'stale'};
   if(!hasCatalogueRecordIntegrity(stored.record))return {code:'native_conflict'};
   const m=projectNativeDraft(stored.record,ref);
   const [receipt]=await tx`select * from catalogue_hub_private.native_receipts where key=${key} for update`;
   const readProvider=async()=> (await tx`select id,name,is_active,is_verified,approval_status,user_id,business_category,commission_rate,city_id,booking_flow,is_demo,created_by_uno_team,stripe_account_id,stripe_charges_enabled,stripe_payouts_enabled,stripe_onboarded_at from public.providers where id=${m.providerId}`)[0];
   const readService=async()=> (await tx`select id,provider_id,name_en,name_ru,description_en,description_ru,price,currency,commission_rate,is_active,is_verified,approval_status,category_id,location_id,availability_mode,booking_flow,created_by_uno_team from public.services where id=${m.serviceId} for update`)[0];
   const matchesProvider=(p,expected=m)=>privateProvider(p,expected);
   const matchesService=(s,expected=m)=>privateService(s,expected);
   if(receipt){
    const p=await readProvider(),s=await readService();
    if(receipt.provider_id!==m.providerId||receipt.service_id!==m.serviceId||receipt.supplier_id!==ref.supplierId)return {code:'native_conflict'};
    const previousVersion=Number(receipt.version);
    if(previousVersion===ref.version&&receipt.digest===ref.digest)return matchesProvider(p)&&matchesService(s)?{code:'noop',providerId:m.providerId,serviceId:m.serviceId}:{code:'native_changed'};
    if(!Number.isSafeInteger(previousVersion)||previousVersion>=ref.version)return {code:'revision_requires_review'};
    // Only refresh untouched pending service text. Historic source revisions
    // and decisions are immutable; shared supplier identity stays unchanged.
    const [decided]=await tx`select 1 from catalogue_hub_private.decisions where key=${key} and version<=${previousVersion} limit 1`;
    if(decided)return {code:'revision_requires_review'};
    const [prior]=await tx`select record from catalogue_hub_private.revisions where key=${key} and version=${previousVersion}`;
    if(!prior||!hasCatalogueRecordIntegrity(prior.record))return {code:'revision_requires_review'};
    const old=projectNativeDraft(prior.record,{...ref,version:previousVersion,digest:receipt.digest});
    if(old.name!==m.name||!matchesProvider(p,old)||!matchesService(s,old))return {code:'revision_requires_review'};
    const duplicates=await tx`select id from public.services where provider_id=${m.providerId} and id<>${m.serviceId} and ((${m.en}<>'' and lower(btrim(name_en))=lower(btrim(${m.en}))) or (${m.ru}<>'' and lower(btrim(name_ru))=lower(btrim(${m.ru})))) limit 1`;
    if(duplicates.length)return {code:'native_conflict'};
    await tx`update public.services set name_en=${m.en},name_ru=${m.ru},description_en=${m.descriptionEn},description_ru=${m.descriptionRu} where id=${m.serviceId}`;
    if(!matchesProvider(await readProvider())||!matchesService(await readService()))throw Error('native_readback_mismatch');
    await tx`update catalogue_hub_private.native_receipts set version=${ref.version},digest=${ref.digest} where key=${key}`;
    return {code:'updated',providerId:m.providerId,serviceId:m.serviceId};
   }
   const p=await readProvider(),s=await readService();
   const [binding]=await tx`select provider_id from catalogue_hub_private.native_receipts where supplier_id=${ref.supplierId} limit 1`;
   if(s||p&&(!binding||binding.provider_id!==m.providerId||!matchesProvider(p))||!p&&binding)return {code:'native_conflict'};
   if(!p){
    const names=await tx`select id from public.providers where lower(btrim(name))=lower(btrim(${m.name})) limit 1`;
    if(names.length)return {code:'supplier_match_requires_review'};
    await tx`insert into public.providers(id,name,user_id,business_category,commission_rate,is_active,is_verified,approval_status,created_by_uno_team) values(${m.providerId},${m.name},null,null,null,false,false,'pending',true)`;
   }
   const duplicates=await tx`select id from public.services where provider_id=${m.providerId} and ((${m.en}<>'' and lower(btrim(name_en))=lower(btrim(${m.en}))) or (${m.ru}<>'' and lower(btrim(name_ru))=lower(btrim(${m.ru})))) limit 1`;
   if(duplicates.length)throw Error('native_service_conflict');
   // Unknown or multiple rates remain in the immutable private source revision.
   await tx`insert into public.services(id,provider_id,name_en,name_ru,description_en,description_ru,price,currency,commission_rate,is_active,is_verified,approval_status,created_by_uno_team,availability_mode) values(${m.serviceId},${m.providerId},${m.en},${m.ru},${m.descriptionEn},${m.descriptionRu},null,'THB',null,false,false,'pending',true,'request')`;
   if(!matchesProvider(await readProvider())||!matchesService(await readService()))throw Error('native_readback_mismatch');
   await tx`insert into catalogue_hub_private.native_receipts(key,supplier_id,provider_id,service_id,version,digest) values(${key},${ref.supplierId},${m.providerId},${m.serviceId},${ref.version},${ref.digest})`;
   return {code:'created',providerId:m.providerId,serviceId:m.serviceId};
  });
 };
}
