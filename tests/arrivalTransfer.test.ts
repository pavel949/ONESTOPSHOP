import {test} from 'node:test'
import assert from 'node:assert/strict'
import {arrivalDraft,confirmedTransferStays,hasStayTransfer,latestConfirmedTransferStay,readArrivalDraft,resolveTransferBooking} from '../src/domain/arrivalTransfer'
import type {BookingRecord} from '../src/types'

test('stay upsell respects matching active transfers and reappears after cancellation',()=>{
 const linked={relatedBookingId:'stay_a',category:'airport_transfer',status:'assigned'} as const
 for(const status of ['pending','assigned','in_progress','completed'] as const)
   assert.equal(hasStayTransfer([{...linked,status}],'stay_a'),true)
 assert.equal(hasStayTransfer([{...linked,status:'cancelled'}],'stay_a'),false)
 assert.equal(hasStayTransfer([{...linked,category:'cleaning'}],'stay_a'),false)
 assert.equal(hasStayTransfer([linked],'stay_b'),false)
 assert.equal(hasStayTransfer([{...linked,relatedBookingId:undefined}],undefined),false)
})


test('confirmed resort arrival keeps its exact booking link for transfer review',()=>{
 const now=new Date('2030-01-01T00:00:00Z')
 assert.deepEqual(arrivalDraft('confirmed','2030-01-02',2,now,'stay_enq_123'),{
   arrival:'2030-01-02',people:2,expires:now.getTime()+60000,relatedBookingId:'stay_enq_123',
 })
})

test('restored arrival retains the exact booking and the original expiry, rejects tampering',()=>{
 const now=new Date('2030-01-01T00:00:00Z')
 const draft=arrivalDraft('confirmed','2030-01-02',2,now,'stay_enq_123')!
 assert.deepEqual(readArrivalDraft(JSON.stringify(draft),new Date(now.getTime()+1000)),draft)
 assert.equal(readArrivalDraft(JSON.stringify(draft),new Date(now.getTime()+60000)),undefined)
 assert.equal(readArrivalDraft(JSON.stringify({...draft,relatedBookingId:'../other'}),now),undefined)
 assert.equal(readArrivalDraft(JSON.stringify({...draft,relatedBookingId:null}),now),undefined)
 assert.equal(readArrivalDraft(JSON.stringify({...draft,expires:now.getTime()+60001}),now),undefined)
 assert.deepEqual(readArrivalDraft(JSON.stringify({...draft,relatedBookingId:undefined}),now),
  {arrival:draft.arrival,people:draft.people,expires:draft.expires})
})

test('only confirmed own stays may link a transfer; stale or inaccessible selections require an explicit choice',()=>{
 const own={id:'stay_enq_123',userId:'guest',destinationId:'phuket',status:'active'} as BookingRecord
 const other=(id:string,patch:Partial<BookingRecord>)=>({...own,id,...patch})
 const all=[
   own,other('other_guest',{userId:'foreign'}),other('other_region',{destinationId:'samui'}),
   other('pending',{status:'pending'}),other('escrow',{status:'escrow'}),
   other('cancelled',{status:'cancelled'}),other('completed',{status:'completed'}),
   other('unavailable',{calendarDecision:'unavailable'}),other('not_stay',{verticalKey:'local_service'}),
 ]
 const confirmed=confirmedTransferStays(all,'guest','phuket')
 assert.deepEqual(confirmed,[own])
 assert.deepEqual(resolveTransferBooking(confirmed,own.id),{kind:'linked',id:own.id})
 for(const row of all.slice(1))assert.deepEqual(resolveTransferBooking(confirmed,row.id),{kind:'invalid'})
 assert.deepEqual(resolveTransferBooking(confirmed,''),{kind:'standalone'})
 assert.deepEqual(resolveTransferBooking(confirmedTransferStays(all,undefined,'phuket'),own.id),{kind:'invalid'})
 assert.deepEqual(resolveTransferBooking(confirmedTransferStays(all,'foreign','phuket'),own.id),{kind:'invalid'})
})

test('the transfer shortcut ignores pending stays and other destinations', () => {
  const confirmed = {id: 'correct', userId: 'guest', destinationId: 'phuket', status: 'active', checkInDate: '2030-01-10'} as import('../src/types').BookingRecord;
  assert.equal(latestConfirmedTransferStay([
    {...confirmed, id: 'pending', status: 'pending', checkInDate: '2030-02-10'},
    {...confirmed, id: 'other-region', destinationId: 'bali', checkInDate: '2030-03-10'},
    {...confirmed, id: 'charter', verticalKey: 'experience_charter', checkInDate: '2030-04-10'},
    confirmed,
  ], 'guest', 'phuket')?.id, 'correct');
});
