import {test} from 'node:test'
import assert from 'node:assert/strict'
import {customerContribution,economics,summarize,breakdown} from '../src/domain/unitEconomics'
import {nightlyPerformance} from '../src/domain/nightlyPerformance'
import type {Results} from '../src/domain/businessResults'
import type {BookingRecord,Invoice} from '../src/types'

const base={assetId:'house',assetSource:'properties',orderSource:'bookings',orderId:'a',date:'2030-01-01',source:'offline',state:'sent',grossUsd:100,feeUsd:20,refundedUsd:5,dueUsd:0,paidOutUsd:75}
const data={report:{rows:[base,{...base,orderSource:'directOrders',orderId:'b',assetId:'transfer',source:'direct',state:'approved',dueUsd:10,refundedUsd:0,paidOutUsd:0},
 {...base,orderId:'c',review:true},{...base,orderId:'d',source:'sale',state:'reversed',feeUsd:0,refundedUsd:20,paidOutUsd:0}],
 agents:{shares:[{key:'bookings_a',date:'2030-01-01',amount:200}],errors:[]},direct:{dueUsd:10},unassignedCount:0},
 contracts:[],costs:[{state:'paid',source:'bookings',refId:'a',date:'2030-01-02',amountCents:500},{state:'paid',source:'office',refId:'',date:'2030-01-01',amountCents:750}],
 orders:['bookings:a','directOrders:b','bookings:no-invoice'].map(key=>({key,customer:'u1',date:'2030-01-01',vertical:'transfer'}))} as unknown as Results

test('owner economics separates supplier debt, reversals, duplicated clients, unposted and shared costs',()=>{
 const a=economics(data,'2030-01','')
 assert.equal(a.unallocated,750)
 assert.deepEqual(summarize(a.rows),{orders:5,clients:1,value:30000,earned:4000,refunds:2500,due:1000,paidOut:7500,cost:700,margin:3300,review:1})
 assert.equal(breakdown(a.rows,'customer').find(x=>x.id==='u1')?.orders,3)
 assert.equal(economics(data,'2031-01','').rows.length,0)
 assert.equal(economics(data,'','owned').rows.length,0)
})
test('ambiguous duplicate financial lines cannot double earnings',()=>{
 const a=economics({...data,report:{...data.report,rows:[...data.report.rows,data.report.rows[0]]}},'','')
 assert.equal(a.rows.find(r=>r.id==='bookings:a')?.earned,0)
})
test('arrival cohort excludes other markets, unpaid commissions and duplicate receipts',()=>{
 const b={id:'1',userId:'u',destinationId:'phuket',stayId:'villa',verticalKey:'short_term_rental',durationUnit:'days',durationMonths:3,status:'completed',totalAmount:300,checkInDate:'2030-01-05'} as BookingRecord
 const i={destinationId:'phuket',userId:'u',billingType:'rental',referenceId:'1',status:'paid',platformCommission:60,providerPayout:240,amount:300} as Invoice
 const view=nightlyPerformance([b,{...b,destinationId:'bali'},{...b,id:'c',status:'cancelled'}],[i],'phuket','2030-01')
 assert.equal(view.commission,60)
 assert.equal(view.cancelled,1)
 assert.equal(view.nights,3)
 assert.equal(nightlyPerformance([b],[i,i],'phuket','').commission,0)
 assert.equal(nightlyPerformance([b],[{...i,status:'escrow'}],'phuket','').commission,0)
})

test('repeat customers require distinct recognized positive orders with known identity',()=>{
 const row=economics(data,'','').rows[0]
 const a={...row,customer:'a',recognized:true,earned:200}
 const snapshot=customerContribution([a,{...a,id:'second'},{...a,customer:'b',earned:400},
  {...a,customer:'b',recognized:false},{...a,customer:''},{...a,customer:'b',earned:0}])
 assert.deepEqual([...snapshot.repeat],['a'])
 assert.equal(snapshot.average,400)
 assert.equal(customerContribution([]).average,null)
})
