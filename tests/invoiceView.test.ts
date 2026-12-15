import test from 'node:test'
import assert from 'node:assert/strict'
import {invoiceView,netPaidUsd} from '../src/domain/financialSummary'
import type {Invoice} from '../src/types'
const paid={id:'a',destinationId:'phuket',amount:100.01,partialRefundUsd:12.03,platformCommission:10,providerPayout:77.98,status:'paid'} as Invoice
const other={...paid,id:'b',destinationId:'bali',reviewRequired:true}
test('sync loss hides both stale and cleared invoice data',()=>{
 for(const rows of [[],[paid]])assert.equal(invoiceView(rows,false),null)
 assert.equal(invoiceView([],true)?.totals.paid,0)
})
test('regional detail agrees with totals after refunds and separates review issues',()=>{
 const rows=[paid,other,{...other,id:'c',amount:1}]
 const local=invoiceView(rows,true,'phuket')!
 assert.deepEqual(local.rows,[paid])
 assert.equal(local.totals.paid,87.98)
 assert.equal(netPaidUsd(paid),local.totals.paid)
 assert.equal(local.review+local.invalid,0)
 const all=invoiceView(rows,true)!
 assert.equal(all.totals.paid,175.96)
 assert.equal(all.review,1)
 assert.equal(all.invalid,1)
})
