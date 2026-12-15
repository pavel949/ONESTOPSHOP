const schema = [
 ['ID услуги','ID поставщика','Направление','Название EN','Название RU'],
 ['ID тарифа','ID услуги','Вариант EN','Вариант RU','Цена','Валюта','Единица','Нетто-тариф'],
 ['ID условий','ID поставщика','Область действия','Комиссия %','Статус комиссии']
];
const ident = v => typeof v === 'string' && /^[A-Z0-9_-]{2,80}$/.test(v);
const clean = (v, length=350) => typeof v === 'string' ? v.replace(/https?:\/\/\S+|www\.\S+|[^\s@]+@[^\s@]+\.[^\s@]+/gi,'[private]').trim().slice(0,length) : '';
const amount = v => {
  const n = typeof v === 'string' && /^\d+(?:\.\d+)?$/.test(v.trim()) ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : null;
};
export function projectCatalogueHub(result) {
 const ranges = result?.valueRanges;
 if (!Array.isArray(ranges) || ranges.length !== 3) throw Error('schema');
 const [offers, tariffs, terms] = ranges.map(({values}, i) => {
   if (!Array.isArray(values) || values.length >= 2000 || !schema[i].every((k,j)=>values[0]?.[j] === k)) throw Error('schema');
   return values.slice(1).filter(r=>r.some(v=>v!=='' && v!=null));
 });
 if (ranges[0].values[0]?.[23] !== 'Версия' || ranges[0].values[0]?.[20] !== 'Статус' || ranges[0].values[0]?.[14] !== 'ID коммерческих условий') throw Error('schema');
 function index(rows){
   const byId=new Map();
   for (const row of rows){
     if(!ident(row[0])||byId.has(row[0])) throw Error('identity');
     byId.set(row[0],row);
   }
   return byId;
 }
 const drafts=index(offers), byTerms=index(terms), byTariff=index(tariffs);
 const prices=new Map();
 for (const t of byTariff.values()) {
   if(!drafts.has(t[1])) throw Error('orphan');
   const entries=prices.get(t[1])??[];
   entries.push({id:t[0], label:clean(t[3])||clean(t[2]), price:amount(t[4]), currency:clean(t[5],8), unit:clean(t[6],80), net:amount(t[7])});
   prices.set(t[1],entries);
 }
 return offers.map(r=>{
   const version=Number(r[23]), c=byTerms.get(r[14]);
   if(!ident(r[1])||!Number.isSafeInteger(version)||version<1||(r[14]&&(!c||c[1]!==r[1]))) throw Error('identity');
   return {id:r[0],supplierId:r[1],version,category:clean(r[2]),title:clean(r[4])||clean(r[3]),
     reviewStatus:clean(r[20])||'Не проверено', missing:clean(r[21],1000), tariffs:prices.get(r[0])??[],
     commission: c ? {rate:amount(c[3]),status:clean(c[4]),basis:clean(c[5])} : null};
 });
}
