import {createHash} from 'node:crypto';
import {draftKey} from './catalogue-ingress.mjs';
const hash=v=>createHash('sha256').update(v).digest('hex');
const id=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,95}$/.test(v);
const positive=v=>(typeof v==='number'||typeof v==='string'&&/^\d+$/.test(v))&&Number.isSafeInteger(Number(v))&&Number(v)>0;
const present=v=>v!==null&&v!==undefined&&v!=='';
const known=v=>typeof v==='string'&&v.trim().length>0&&!/^(?:unknown|unconfirmed|not confirmed|not applicable|n\/a|не подтвержден[оаы]?|не получен[оаы]?|не указано|не применимо|запрошено)$/iu.test(v.trim());
const safe=(v,n=2000)=>known(v)?v.replace(/https?:\/\/\S+|mailto:\S+|www\.\S+|[^\s@]+@[^\s@]+\.[^\s@]+|\+\d[\d ().-]{7,}\d/gi,'[private]').replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,n):'';
const date=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const minor=(v,max=100000000)=>{
 if(!present(v)||typeof v==='string'&&!known(v))return null;
 if(typeof v!=='number'&&!(typeof v==='string'&&/^\d+(?:\.\d{1,2})?$/.test(v)))throw Error('crm_amount');
 const n=Number(v),m=Math.round(n*100);
 if(!Number.isSafeInteger(m)||m<0||m>max*100||Math.abs(n*100-m)>1e-5)throw Error('crm_amount');
 return m/100;
};
const fields=(object)=>Object.fromEntries(Object.entries(object).filter(([,v])=>v!==undefined&&v!==''));
export const CRM_TABLES=Object.freeze([
 ['Поставщики','X',2000,['ID','Направление','Компания','Очередь','Email или официальный канал','Официальный источник','Формат / где работает','Питчинг','Письмо или черновик','Дата последнего касания','Ответ / итог','Ссылка на ответ','Ссылка на материалы','Тарифы / срок','Права OneStopShop','Права myUNO','Допуск к размещению','Следующий шаг','Папка поставщика','Доставка / стоп-лист','Альтернативный официальный канал','Google / 5','Отзывы Google','Google Maps']],
 ['Предложения','X',2000,['ID услуги','ID поставщика','Направление','Название EN','Название RU','Программа / состав','Режим оказания','ID локации','Язык','Возраст / вместимость','Длительность / расписание','Минимум / SLA','Безопасность / страхование','Условия отмены','ID коммерческих условий','Материалы','Источник предложения','Права Layantara','Права OSS','Права myUNO','Статус','Недостающие данные','Дата проверки','Версия']],
 ['Тарифы','O',10000,['ID тарифа','ID услуги','Вариант EN','Вариант RU','Цена','Валюта','Единица','Нетто-тариф','НДС / доплаты','Даты оказания с','Даты оказания по','Срок бронирования / цены','Источник','Статус','Дата проверки']],
 ['Коммерческие условия','Q',2000,['ID условий','ID поставщика','Область действия','Комиссия %','Статус комиссии','База / исключения','Нетто / скидка','Получатель оплаты','Методы оплаты','Депозит / остаток','Взаиморасчёты / срок','Документы / налоги','Отмена / возврат','Срок действия','Источник','Что уточнить','Дата проверки']],
 ['Локации','N',2000,['ID локации','ID поставщика','Тип','Место оказания / адрес','Район','Страна','Широта','Долгота','Google Maps URL','Place ID','Источник адреса','Статус проверки','Комментарий','Дата проверки']],
 ['Материалы','L',5000,['ID поставщика','Компания','Тип','Ссылка','Источник / письмо','Дата получения','Срок цены','Условия прав / кредиты','OneStopShop','myUNO','Проверил','Примечание']],
 ['Синхронизация','N',10000,['ID услуги','Версия','Поставщик','Статус подготовки','OSS ID','OSS статус','myUNO ID','myUNO статус','Права OSS','Права myUNO','Последняя попытка','Ошибка / блокер','Следующее действие','Источник']]
].map(([name,last,limit,headers])=>Object.freeze([name,last,limit,Object.freeze(headers)])));
function rows(table,index){
 const [, ,limit,headers]=CRM_TABLES[index];
 if(!Array.isArray(table)||table.length>limit+1||!Array.isArray(table[0])||table[0].length!==headers.length||!headers.every((h,i)=>h===table[0][i]))throw Error('crm_schema');
 return table.slice(1).filter(r=>{
  if(!Array.isArray(r)||r.length>headers.length||r.some(v=>present(v)&&!['string','number','boolean'].includes(typeof v)))throw Error('crm_schema');
  return r.some(present);
 });
}
function indexed(list,key){
 const out=new Map();
 for(const row of list){const k=key(row);if(!k||out.has(k))throw Error('crm_identity');out.set(k,row)}
 return out;
}
function indexTables(tables){
 if(!Array.isArray(tables)||tables.length!==CRM_TABLES.length)throw Error('crm_schema');
 const r=tables.map(rows),simple=x=>id(x[0])?x[0]:null;
 const suppliers=indexed(r[0],simple),offers=indexed(r[1],simple),tariffs=indexed(r[2],simple),terms=indexed(r[3],simple),locations=indexed(r[4],simple);
 const sync=indexed(r[6],x=>id(x[0])&&positive(x[1])?x[0]+':'+Number(x[1]):null);
 for(const o of offers.values())if(!suppliers.has(o[1])||!positive(o[23])||present(o[7])&&(!locations.has(o[7])||locations.get(o[7])[1]!==o[1])||present(o[14])&&(!terms.has(o[14])||terms.get(o[14])[1]!==o[1]))throw Error('crm_join');
 for(const t of tariffs.values())if(!offers.has(t[1]))throw Error('crm_join');
 for(const c of terms.values())if(!suppliers.has(c[1]))throw Error('crm_join');
 for(const l of locations.values())if(!suppliers.has(l[1]))throw Error('crm_join');
 for(const m of r[5])if(!suppliers.has(m[0]))throw Error('crm_join');
 for(const s of sync.values())if(!offers.has(s[0])||offers.get(s[0])[1]!==s[2]||Number(s[1])>Number(offers.get(s[0])[23]))throw Error('crm_join');
 return {suppliers,offers,tariffs,terms,locations,materials:r[5],sync};
}
// A server job discovers references from the same validated source, not from
// client-provided offers. Authorization must be checked before reading tables.
export function listCrmSupplierReferences(tables,supplierId){
 if(!id(supplierId))throw Error('crm_identity');
 const x=indexTables(tables);
 if(!x.suppliers.has(supplierId))throw Error('crm_supplier');
 return [...x.offers.values()].filter(o=>o[1]===supplierId)
  .map(o=>({supplierId,offerId:o[0],version:Number(o[23])}))
  .sort((a,b)=>a.offerId<b.offerId?-1:a.offerId>b.offerId?1:0);
}
// Bind the traversal to source contents, not only offer IDs and declared versions.
// Conservative: any edit to this supplier's input rows requires a restart.
// Synchronization rows are derived output and must not invalidate the source cursor.
// Only a digest and scoped references leave this function, never raw source fields.
export function readCrmSupplierManifest(tables,supplierId){
 if(!id(supplierId))throw Error('crm_identity');
 const x=indexTables(tables);
 if(!x.suppliers.has(supplierId))throw Error('crm_supplier');
 const byId=(a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0;
 const offers=[...x.offers.values()].filter(o=>o[1]===supplierId).sort(byId);
 const offerIds=new Set(offers.map(o=>o[0]));
 const refs=offers.map(o=>({supplierId,offerId:o[0],version:Number(o[23])}));
 const input=[
  x.suppliers.get(supplierId),
  offers,
  [...x.tariffs.values()].filter(t=>offerIds.has(t[1])).sort(byId),
  [...x.terms.values()].filter(c=>c[1]===supplierId).sort(byId),
  [...x.locations.values()].filter(l=>l[1]===supplierId).sort(byId),
  x.materials.filter(m=>m[0]===supplierId).map(m=>JSON.stringify(m)).sort()
 ];
 return {refs,sourceDigest:hash(JSON.stringify(input))};
}
const opaque=v=>'src_'+hash(String(v));
function observation(field,source,checked){
 // The date records the CRM observation, not independent verification.
 if(!known(source)||!date(checked))return null;
 return {field,sourceId:opaque(source),observedAt:checked};
}
function googleLink(v){
 if(!known(v))return undefined;
 try{const u=new URL(v);if(u.protocol!=='https:'||u.username||u.password)return undefined;
  if(u.hostname==='maps.app.goo.gl'||u.hostname==='maps.google.com'||['google.com','www.google.com'].includes(u.hostname)&&u.pathname.startsWith('/maps'))return u.href;
 }catch{/* unavailable */}
 return undefined;
}
function coords(v,limit){
 if(!present(v)||typeof v!=='number'&&!(typeof v==='string'&&/^-?\d+(?:\.\d+)?$/.test(v)))return undefined;
 const n=Number(v);return Number.isFinite(n)&&Math.abs(n)<=limit?n:undefined;
}
function locate(l){
 if(!l)return {status:'unverified'};
 const kind=String(l[2]??'').trim().toLowerCase();
 if(['выезд','mobile','выездная услуга'].includes(kind))return fields({mode:'mobile',serviceArea:safe(l[4]),status:'unverified'});
 if(['online','онлайн'].includes(kind))return {mode:'online',status:'unverified'};
 // An office is not evidence of the actual service venue. Never stage its pin as a fixed venue.
 if(!['площадка','fixed','причал','место встречи'].includes(kind))return {status:'unverified'};
 const lat=coords(l[6],90),lng=coords(l[7],180);
 return fields({mode:'fixed',address:safe(l[3]),mapsUrl:googleLink(l[8]),lat:lat!==undefined&&lng!==undefined?lat:undefined,lng:lat!==undefined&&lng!==undefined?lng:undefined,placeId:typeof l[9]==='string'&&/^[A-Za-z0-9_-]{8,200}$/.test(l[9])?l[9]:undefined,status:'unverified'});
}
// A supplier-wide withdrawal dominates every offer in that channel. Neither source can grant approval.
function rights(...values){return {status:values.some(v=>typeof v==='string'&&/^(?:отозвано|отозваны|отозван|отозвана|revoked|withdrawn)$/iu.test(v.trim()))?'revoked':'pending'}}
function normalizeTables(tables,ref,resolveCategory){
 const x=indexTables(tables),o=x.offers.get(ref.offerId);
 if(!o||o[1]!==ref.supplierId||Number(o[23])!==ref.version)throw Error('crm_version');
 const s=x.suppliers.get(o[1]),c=x.terms.get(o[14]),l=x.locations.get(o[7]);
 const main=observation('offer',o[16],o[22]);if(!main)throw Error('crm_source');
 const evidence=[main,observation('commercial',c?.[14],c?.[16]),observation('location',l?.[10],l?.[13])].filter(Boolean);
 const policy=resolveCategory(o[2]);
 if(policy!=null&&(!id(policy.category)||!Array.isArray(policy.requiredFields)||!policy.requiredFields.every(id)))throw Error('crm_category_policy');
 const tariffs=[...x.tariffs.values()].filter(t=>t[1]===o[0]).sort((a,b)=>a[0].localeCompare(b[0])).map(t=>{
  if(t[5]!=='THB')throw Error('crm_currency');
  const e=observation('tariffs.'+t[0],t[12],t[14]);if(e)evidence.push(e);
  // Source price and booking cutoff are distinct from service dates and verified validity.
  return fields({id:t[0],label:safe(t[3])||safe(t[2]),amount:minor(t[4]),netAmount:minor(t[7]),currency:'THB',unit:safe(t[6]),taxes:safe(t[8]),from:date(t[9])?t[9]:undefined,to:date(t[10])?t[10]:undefined,bookingCutoff:safe(t[11]),sourceStatus:safe(t[13]),status:'pending'});
 });
 const percent=c?minor(c[3],100):null;
 const commercial=c?fields({model:percent===null?undefined:percent===0?'none':'commission',percent,status:'pending',scope:safe(c[2]),base:safe(c[5]),netTerms:safe(c[6]),paymentRecipientText:safe(c[7]),paymentMethodsText:safe(c[8]),deposit:safe(c[9]),settlement:safe(c[10]),documents:safe(c[11]),cancellationRefundText:safe(c[12]),validityText:safe(c[13]),sourceStatus:safe(c[4])}):{status:'pending'};
 const draft={id:o[0],supplierId:o[1],version:ref.version,category:policy?.category??'unmapped',supplierName:safe(s[2],160),
  ...fields({supplierContact:typeof s[4]==='string'&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s[4])?s[4]:undefined}),
  title:fields({en:safe(o[3]),ru:safe(o[4])}),description:{},location:locate(l),tariffs,commercial,
  rights:{oss:rights(s[14],o[18]),myuno:rights(s[15],o[19])},safety:{status:'unverified'},
  attributes:fields({sourceCategory:safe(o[2]),programme:safe(o[5]),serviceMode:safe(o[6]),language:safe(o[8]),capacity:safe(o[9]),schedule:safe(o[10]),bookingSla:safe(o[11]),safetyText:safe(o[12]),cancellationText:safe(o[13]),locationKind:safe(l?.[2]),locationCheck:safe(l?.[11]),locationNote:safe(l?.[12]),sourceReviewStatus:safe(o[20]),sourceMissing:safe(o[21]),sourceRightsOss:safe(o[18]),sourceRightsMyuno:safe(o[19]),sourceSupplierRightsOss:safe(s[14]),sourceSupplierRightsMyuno:safe(s[15])}),evidence,
  sourceState:'observed'};
 if(!draft.supplierName)throw Error('crm_supplier');
 return {draft,policy:policy??{category:'unmapped',requiredFields:['categoryMapping']}};
}
// A read-only runtime reader can be configured with a dedicated server identity.
// No caller-supplied spreadsheet, ranges or URL. No live credentials are bundled.
export function createSheetsCrmReader({spreadsheetId,getAccessToken,fetchImpl=fetch}){
 if(typeof spreadsheetId!=='string'||!/^[-\w]{20,100}$/.test(spreadsheetId)||typeof getAccessToken!=='function'||typeof fetchImpl!=='function')throw Error('crm_configuration');
 return async function readTables(){
  const token=await getAccessToken();if(typeof token!=='string'||!token||token.length>4096||/[\r\n]/.test(token))throw Error('crm_authorization');
  const url=new URL('https://sheets.googleapis.com/v4/spreadsheets/'+spreadsheetId+'/values:batchGet');
  url.searchParams.set('valueRenderOption','UNFORMATTED_VALUE');url.searchParams.set('dateTimeRenderOption','FORMATTED_STRING');
  for(const [name,last] of CRM_TABLES)url.searchParams.append('ranges',"'"+name+"'!A1:"+last);
  const r=await fetchImpl(url.toString(),{headers:{Authorization:'Bearer '+token},redirect:'error',signal:AbortSignal.timeout(10000),cache:'no-store'});
  if(!r.ok||!r.body)throw Error('crm_unavailable');
  // Bound the response before parsing, including responses without Content-Length.
  const reader=r.body.getReader(),chunks=[];let size=0;
  try{for(;;){const part=await reader.read();if(part.done)break;size+=part.value.byteLength;if(size>8*1024*1024){await reader.cancel();throw Error('crm_overflow')}chunks.push(Buffer.from(part.value))}}finally{reader.releaseLock()}
  const out=JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if(out.spreadsheetId!==spreadsheetId||!Array.isArray(out.valueRanges)||out.valueRanges.length!==CRM_TABLES.length)throw Error('crm_schema');
  return out.valueRanges.map((v,i)=>{
   const [name,last]=CRM_TABLES[i],range=typeof v.range==='string'?v.range.replaceAll("'",""):'';
   if(!range.startsWith(name+'!A1:'+last)||!/^\d*$/.test(range.slice((name+'!A1:'+last).length))||!Array.isArray(v.values))throw Error('crm_schema');
   return v.values;
  });
 };
}
export function createCrmSnapshotLoader({readTables,resolveCategory}){
 if(typeof readTables!=='function'||typeof resolveCategory!=='function')throw Error('crm_configuration');
 return async function loadSnapshot(ref){
  if(!id(ref?.supplierId)||!id(ref?.offerId)||!Number.isSafeInteger(ref?.version)||ref.version<1)throw Error('crm_identity');
  // Two consecutive normalized reads detect drift across tabs. Not a claim of
  // atomic Google Sheets transactions; the stable source version is mandatory.
  const a=normalizeTables(await readTables(),ref,resolveCategory),b=normalizeTables(await readTables(),ref,resolveCategory);
  if(JSON.stringify(a)!==JSON.stringify(b))throw Error('crm_changed_during_read');
  return b;
 };
}
export function planCrmReceipt(tables,{channel,offerId,supplierId,version,digest,key,verified}){
 const x=indexTables(tables),o=x.offers.get(offerId),s=x.sync.get(offerId+':'+version);
 if(!['oss','myuno'].includes(channel)||!id(offerId)||!id(supplierId)||!positive(version)||typeof digest!=='string'||!/^[a-f0-9]{64}$/.test(digest)||typeof key!=='string'||!/^ch_[a-f0-9]{64}$/.test(key)||verified!==true||key!==draftKey(channel,supplierId,offerId))return {action:'blocked'};
 if(!o||o[1]!==supplierId||Number(o[23])!==Number(version)||!s)return {action:'stale'};
 const col=channel==='oss'?4:6;
 if(present(s[col])&&s[col]!==key)return {action:'conflict'};
 // Output is a plan, never a CRM write. Requires independently read-back native receipt.
 return {action:'record_private_receipt',channel,offerId,supplierId,version:Number(version),key,digest};
}
