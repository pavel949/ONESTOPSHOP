// Private CRM projection only. Shared contract in both repositories.
// No source document URLs, identities of guests, addresses or permissions are imported.
export const offerHeaders=['ID услуги','ID поставщика','Направление','Название EN','Название RU','Программа / состав','Режим оказания','ID локации','Язык','Возраст / вместимость','Длительность / расписание','Минимум / SLA','Безопасность / страхование','Условия отмены','ID коммерческих условий','Материалы','Источник предложения','Права Layantara','Права OSS','Права myUNO','Статус','Недостающие данные','Дата проверки','Версия'];
export const tariffHeaders=['ID тарифа','ID услуги','Вариант EN','Вариант RU','Цена','Валюта','Единица','Нетто-тариф'];
export const termHeaders=['ID условий','ID поставщика','Область действия','Комиссия %','Статус комиссии','База / исключения'];
const present=v=>v!==null&&v!==undefined&&v!=='';
const id=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,95}$/.test(v);
const safeText=(v,n=350)=>typeof v==='string'?v.replace(/https?:\/\/\S+|www\.\S+|mailto:\S+|[^\s@]+@[^\s@]+\.[^\s@]+|\+\d[\d ().-]{7,}\d/gi,'[private]').replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,n):'';
const unknown=v=>!present(v)||(typeof v==='string'&&/^(?:не подтверждено|не получено|не применимо|unknown|unconfirmed|n\/a)$/iu.test(v.trim()));
const observedText=v=>typeof v==='string'&&!unknown(v)&&!!v.trim()&&!/^(?:[-—–]+|tbd|pending|нет данных|неизвестно|уточнить|not available)$/iu.test(v.trim());
const observationFlags=(r,c,tariffs,commissionMinor)=>({title:observedText(r[3])||observedText(r[4]),category:observedText(r[2]),description:observedText(r[5]),mode:observedText(r[6]),locationReference:observedText(r[7])&&id(r[7]),schedule:observedText(r[10]),cancellation:observedText(r[13]),mediaReference:observedText(r[15]),tariffs:tariffs.length>0,pricingUnit:tariffs.length>0&&tariffs.every(t=>observedText(t.unit)),retail:tariffs.length>0&&tariffs.every(t=>t.retailMinor!==null),netOrCommission:(tariffs.length>0&&tariffs.every(t=>t.netMinor!==null))||commissionMinor!==null,commissionTerms:!!c&&observedText(c[4])&&observedText(c[5])});
function numeric(v,max,code){
 if(unknown(v))return null;
 if(typeof v!=='number'&&!(typeof v==='string'&&/^\d+(?:\.\d{1,2})?$/.test(v)))throw Error(code);
 const x=Number(v),m=Math.round(x*100);
 if(!Number.isSafeInteger(m)||m<0||m>max*100||Math.abs(m-x*100)>1e-5)throw Error(code);
 return m;
}
function table(range,headers,limit){
 if(!Array.isArray(range)||range.length>limit+1||!Array.isArray(range[0])||range[0].length!==headers.length||!headers.every((h,i)=>h===range[0][i]))throw Error('source_schema');
 const result=new Map();
 for(const r of range.slice(1)){
  if(!Array.isArray(r)||r.length>headers.length)throw Error('source_schema');
  if(!r.some(present))continue;
  if(!id(r[0])||result.has(r[0]))throw Error('duplicate_or_missing_id');
  result.set(r[0],r);
 }
 return result;
}
export function projectCatalogueQueue(offers,tariffs,terms,channel){
 if(channel!==undefined&&!['oss','myuno'].includes(channel))throw Error('channel_configuration');
 const source=table(offers,offerHeaders,500),rates=table(tariffs,tariffHeaders,3000),agreements=table(terms,termHeaders,500);
 const prices=new Map();
 for(const r of rates.values()){
  if(!id(r[1])||!source.has(r[1])||r[5]!=='THB')throw Error('tariff_identity');
  const retailMinor=numeric(r[4],100000000,'tariff_price'),netMinor=numeric(r[7],100000000,'tariff_net');
  const a=prices.get(r[1])??[];
  a.push({id:r[0],label:safeText(r[3])||safeText(r[2])||r[0],currency:'THB',unit:safeText(r[6],96),retailMinor,netMinor,price:retailMinor===null?null:retailMinor/100,net:netMinor===null?null:netMinor/100});prices.set(r[1],a);
 }
 for(const r of agreements.values())if(!id(r[1]))throw Error('terms_identity');
 return [...source.values()].map(r=>{
  const raw=r[23],version=Number(raw),c=agreements.get(r[14]);
  if(!id(r[1])||!(typeof raw==='number'||typeof raw==='string'&&/^\d+$/.test(raw))||!Number.isSafeInteger(version)||version<1||present(r[14])&&(!c||c[1]!==r[1]))throw Error('offer_identity');
  const commissionMinor=c?numeric(c[3],100,'commission_rate'):null;
  const tariffs=prices.get(r[0])??[];
  const details={description:safeText(r[5],2000),minimumOrSla:safeText(r[11],350),safety:safeText(r[12],350),cancellation:safeText(r[13],350),channelRights:channel===undefined?'':safeText(r[channel==='oss'?18:19],350)};
  return {details,observed:observationFlags(r,c,tariffs,commissionMinor),id:r[0],supplierId:r[1],version,category:safeText(r[2]),title:safeText(r[4])||safeText(r[3])||r[0],mode:safeText(r[6]),language:safeText(r[8]),capacity:safeText(r[9]),schedule:safeText(r[10]),status:'pending_review',reviewStatus:safeText(r[20])||'Не проверено',missing:safeText(r[21],1000),tariffs,commission:c?{rate:commissionMinor===null?null:commissionMinor/100,status:safeText(c[4]),basis:safeText(c[5]),scope:safeText(c[2])}:null};
 });
}
