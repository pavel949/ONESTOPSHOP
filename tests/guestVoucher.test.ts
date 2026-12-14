import {test} from 'node:test'
import assert from 'node:assert/strict'
import {guestVoucher} from '../src/domain/guestVoucher'
const shared={userId:'guest',destinationId:'phuket'}
const booking:any={...shared,id:'bk',stayId:'ch_1',stayTitle:'Cruise',totalAmount:50,checkInDate:'2027-02-28',guestsCount:3,status:'escrow',notes:'private',clientEmail:'private',platformCommission:8}
const invoice:any={...shared,referenceId:'bk',amount:50,status:'escrow',billingType:'rental'}
test('order voucher contains no private notes or financial split',()=>{
 const v=guestVoucher(booking,invoice,'guest')
 assert.equal(v?.guests,3)
 assert.doesNotMatch(JSON.stringify(v),/private|Commission/)
})
test('pending, withdrawn, mismatched or refunded records cannot generate vouchers',()=>{
 for(const patch of [{status:'pending'},{status:'cancelled'},{checkInDate:'2027-02-29'},{calendarDecision:'unavailable'},{verticalKey:'short_stay'}])
  assert.equal(guestVoucher({...booking,...patch},invoice,'guest'),undefined)
 for(const patch of [{status:'unpaid'},{status:'refunded'},{amount:5},{reviewRequired:true},{userId:'other'},{referenceId:'other'},{billingType:'service'}])
  assert.equal(guestVoucher(booking,{...invoice,...patch},'guest'),undefined)
 assert.equal(guestVoucher(booking,invoice,'other'),undefined)
})
test('service voucher requires assigned service and matching invoice',()=>{
 const tk:any={...shared,id:'bk',providerName:'Rental',price:50,dateScheduled:'2027-03-01',status:'assigned'}
 const inv={...invoice,billingType:'service'}
 assert.equal(guestVoucher(tk,inv,'guest')?.title,'Rental')
 assert.equal(guestVoucher({...tk,status:'pending'},inv,'guest'),undefined)
})
