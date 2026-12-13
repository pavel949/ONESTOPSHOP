import {initializeApp,deleteApp} from 'firebase-admin/app';
import {getFirestore} from 'firebase-admin/firestore';
import test from 'node:test';
import assert from 'node:assert/strict';
import {pullCalendar,validateFeed,type Feed} from '../server/channelCalendar';
import {calendarExport} from '../server/calendarExport';

const feed:Feed={property:'demo65',unit:'room1',owner:'host65',channel:'Airbnb',url:'https://www.airbnb.com/calendar/ical/test.ics'};
test('only supported channel URLs',()=>{
  assert.throws(()=>validateFeed({...feed,url:'https://example.com/test.ics'}));
  assert.throws(()=>validateFeed({...feed,channel:'Booking'}));
});
test('calendar preview, repeat, conflicting edit, empty response and external feed privacy',async()=>{
  assert.match(process.env.FIRESTORE_EMULATOR_HOST??'',/^127\.0\.0\.1:\d+$/);
  const app=initializeApp({projectId:'demo-onestop'});
  try{
    const db=getFirestore(app);
    const ref=db.collection('properties').doc(feed.property);
    const day=(n:number)=>new Date(Date.now()+n*86400000).toISOString().slice(0,10).replaceAll('-','');
    const input=async()=>['BEGIN:VCALENDAR','VERSION:2.0','BEGIN:VEVENT','SUMMARY:PRIVATE','DTSTART;VALUE=DATE:'+day(5),'DTEND;VALUE=DATE:'+day(7),'END:VEVENT','END:VCALENDAR'].join('\r\n');
    await ref.set({ownerId:feed.owner,approvalStatus:'approved',destinationId:'phuket',rateCard:{securityDeposit:50,dateOverrides:[]}});
    await ref.collection('unitTypes').doc(feed.unit).set({availableCount:1});
    assert.equal((await pullCalendar(db,feed,false,input)).applied,false);
    assert.deepEqual((await ref.get()).get('rateCard.dateOverrides'),[]);
    await assert.rejects(pullCalendar(db,feed,true,async()=>{await ref.update({title:'edit'});return input()}));
    assert.equal((await pullCalendar(db,feed,true,input)).applied,true);
    assert.equal((await pullCalendar(db,feed,true,input)).changed,false);
    await assert.rejects(pullCalendar(db,feed,true,async()=> 'BEGIN:VCALENDAR\nVERSION:2.0\nEND:VCALENDAR'));
    const card=(await ref.get()).get('rateCard');
    assert.equal(card.securityDeposit,50);
    assert.equal(card.dateOverrides.length,1);
    assert.ok(!JSON.stringify(card).includes('PRIVATE'));
    const exported=await calendarExport(db,feed.property,true,feed.unit);
    assert.ok(exported?.includes('DTSTART;VALUE=DATE:'+day(5)));
    assert.ok(!exported.includes('PRIVATE'));
    assert.equal((await db.collection('auditLog').where('propertyId','==',feed.property).get()).size,1);
    const slot=day(6).replace(/(....)(..)(..)/,'$1-$2-$3');
    const resourceId=feed.property+'_'+feed.unit;
    const lock=db.collection('inventoryLocks').doc(resourceId+'__'+slot);
    await lock.set({slot,resourceId});
    const repeated=await pullCalendar(db,feed,true,input);
    assert.equal(repeated.conflicts,1);
    assert.equal(repeated.changed,false);
    await assert.rejects(pullCalendar(db,feed,true,async()=>{throw Error('timeout')}),/timeout/);
    assert.deepEqual((await ref.get()).get('rateCard'),card);
    const updated=async()=> (await input()).replace('SUMMARY:PRIVATE','STATUS:CANCELLED')
      .replace('END:VCALENDAR',['BEGIN:VEVENT','DTSTART;VALUE=DATE:'+day(9),
        'DTEND;VALUE=DATE:'+day(11),'END:VEVENT','END:VCALENDAR'].join('\r\n'));
    const result=await pullCalendar(db,feed,true,updated);
    assert.equal(result.conflicts,0);
    assert.equal(result.applied,true);
    const remaining=(await ref.get()).get('rateCard.dateOverrides');
    assert.equal(remaining.length,1);
    assert.equal(remaining[0].startDate.replaceAll('-',''),day(9));
    assert.equal((await lock.get()).exists,true);
    await lock.delete();
  }finally{await deleteApp(app)}
});
