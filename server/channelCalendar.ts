import {FieldPath,FieldValue,type Firestore} from 'firebase-admin/firestore';
import {maxCalendarBytes, readIcal, replaceSnapshot} from '../src/domain/ical';
import {destinationDay} from '../src/domain/destinationClock';
import type {CalendarDateOverride} from '../src/types';

export type Feed={property:string; unit:string; owner:string; channel:'Airbnb'|'Booking'; url:string};
const hosts={Airbnb:['www.airbnb.com','airbnb.com'],Booking:['ical.booking.com','admin.booking.com']};

// Only operator-provisioned HTTPS exports. Never follow redirects or log URLs.
export function validateFeed(feed:Feed){
  const url=new URL(feed.url);
  if(![feed.property,feed.unit,feed.owner].every(s=>typeof s==='string'&&/^[\w-]{2,128}$/.test(s))||
     !Object.hasOwn(hosts,feed.channel)||!hosts[feed.channel].includes(url.hostname)||
     url.protocol!=='https:'||url.username||url.password||url.port||url.hash||
     !url.pathname.startsWith('/calendar/ical/')&&!url.pathname.startsWith('/ical/')&&!url.pathname.endsWith('.ics'))
    throw Error('Invalid channel configuration');
  return url;
}
async function download(url:URL){
  const r=await fetch(url,{signal:AbortSignal.timeout(15000),redirect:'error'});
  if(r.status!==200||!r.body)throw Error('Feed unavailable');
  const reader=r.body.getReader();
  const decoder=new TextDecoder('utf-8',{fatal:true});
  let bytes=0,content='';
  try{
    for(;;){
      const {done,value}=await reader.read();
      if(done)break;
      bytes+=value.byteLength;
      if(bytes>maxCalendarBytes)throw Error('Calendar too large');
      content+=decoder.decode(value,{stream:true});
    }
    return content+decoder.decode();
  }finally{await reader.cancel()}
}

export async function pullCalendar(db:Firestore,feed:Feed,apply=false,read=download){
  const url=validateFeed(feed);
  const ref=db.collection('properties').doc(feed.property);
  const before=await ref.get();
  if(!before.exists||before.get('ownerId')!==feed.owner||before.get('approvalStatus')!=='approved')
    throw Error('Property unavailable');
  const today=destinationDay(before.get('destinationId'));
  const text=await read(url);
  if(/@onestopabroad\.local/i.test(text))throw Error('Circular feed');
  const dates=readIcal(text,today);
  return db.runTransaction(async tx=>{
    const [property,unit]=await tx.getAll(ref,ref.collection('unitTypes').doc(feed.unit));
    if(!property.updateTime?.isEqual(before.updateTime!)||!unit.exists||unit.get('availableCount')!==1)
      throw Error('Listing changed or unavailable');
    const previous:CalendarDateOverride[]=property.get('rateCard')?.dateOverrides??[];
    const {removed,next}=replaceSnapshot(previous,feed.unit,feed.channel,dates,1);
    if(!dates.length&&removed.some(row=>row.endDate>=today))throw Error('Review empty feed manually');
    const changed=JSON.stringify(previous.map(row=>row.id).sort())!==JSON.stringify(next.map(row=>row.id).sort())||
      dates.some(d=>!removed.some(o=>o.blocked&&o.startDate===d.startDate&&o.endDate===d.endDate));
    // Keep both inventory locks and external blocks until an operator resolves the conflict.
    const key=feed.property.slice(0,80)+'_'+feed.unit.slice(0,30);
    const locks=dates.length ? await tx.get(db.collection('inventoryLocks').orderBy(FieldPath.documentId())
      .startAt(key+'__'+dates[0].startDate).endAt(key+'__'+dates[dates.length-1].endDate)
      .select('slot','resourceId')) : null;
    const conflicts=locks?.docs.filter(lock=>{
      const day=lock.get('slot');
      return lock.get('resourceId')===key && lock.id===key+'__'+day &&
        dates.some(range=>day>=range.startDate && day<=range.endDate);
    }).length??0;
    if(changed&&apply){
      const at=FieldValue.serverTimestamp();
      tx.update(ref,{'rateCard.dateOverrides':next,updatedAt:at});
      tx.create(db.collection('auditLog').doc(),{action:'calendar_import',propertyId:ref.id,unitId:unit.id,channel:feed.channel,blocks:dates.length,at});
    }
    return {changed,conflicts,blocks:dates.length,applied:changed&&apply};
  });
}
