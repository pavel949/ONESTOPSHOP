import {test} from 'node:test'
import assert from 'node:assert/strict'
import {hasStayTransfer} from '../src/domain/arrivalTransfer'

test('stay upsell respects matching active transfers and reappears after cancellation',()=>{
 const linked={relatedBookingId:'stay_a',category:'airport_transfer',status:'assigned'} as const
 for(const status of ['pending','assigned','in_progress','completed'] as const)
   assert.equal(hasStayTransfer([{...linked,status}],'stay_a'),true)
 assert.equal(hasStayTransfer([{...linked,status:'cancelled'}],'stay_a'),false)
 assert.equal(hasStayTransfer([{...linked,category:'cleaning'}],'stay_a'),false)
 assert.equal(hasStayTransfer([linked],'stay_b'),false)
 assert.equal(hasStayTransfer([{...linked,relatedBookingId:undefined}],undefined),false)
})
