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

import {financialCoverage} from '../src/domain/unitEconomics'
test('supplier drilldown distinguishes received cash from accrued fee and missing expenses',()=>{
 const rows=economics({...data,report:{...data.report,rows:data.report.rows.map(r=>({...r,partnerId:'supplier1',receivedUsd:r.source==='direct'?10:0}))}},'','').rows
 const group=breakdown(rows,'supplier').find(g=>g.id==='supplier1')!
 assert.equal(group.orders,4)
 assert.equal(group.earned,4000)
 assert.deepEqual(financialCoverage(rows),{received:1000,unknownReceipts:2,missing:4})
 assert.equal(financialCoverage(rows.filter(r=>r.id==='bookings:a')).received,0)
 assert.equal(financialCoverage(rows.filter(r=>r.review)).received,null)
})
test('a duplicate in another month cannot be hidden by filtering before recognition',()=>{
 const rows=economics({...data,report:{...data.report,rows:[...data.report.rows,{...data.report.rows[0],date:'2030-02-01'}]}},'2030-01','').rows
 const first=rows.find(r=>r.id==='bookings:a')!
 assert.equal(first.review,true)
 assert.equal(first.received,null)
 assert.equal(first.earned,0)
})

import {settlement} from '../src/domain/unitEconomics'
test('O02 settlement excludes missing receipts, separates supplier debt and deducts refunds exactly once',()=>{
 const rows=economics({...data,report:{...data.report,rows:data.report.rows.map(r=>({...r,
   receivedUsd:r.source==='sale'?20:r.source==='direct'?10:100,
   payableUsd:0,heldUsd:0,
 }))}},'','').rows
 assert.deepEqual(settlement(rows),{netReceipts:10500,paidOut:7500,payable:0,held:0,retained:3000,excluded:2})
 const offline=rows.find(r=>r.channel==='offline'&&r.posted)!
 assert.equal(settlement([{...offline,paidOut:0,payable:7500}])?.retained,2000)
 assert.equal(settlement([{...offline,paidOut:0,held:9500}])?.retained,0)
 assert.equal(settlement([{...offline,received:null}]),null)
})

import {results} from '../src/domain/businessResults'
test('cash months reflect actual receipts, refunds, collections and recoveries, independent of accrual',()=>{
 const jan='2030-01-21',feb='2030-02-03'
 const events=(day:string,amount:number,category:string)=>({day,amount,category})
 const report={...data.report,rows:[
   {...base,state:'refunded',date:undefined,feeUsd:0,movements:[events(jan,10000,'receipt'),events(feb,-10000,'refund')]},
   {...base,orderId:'b',source:'direct',state:'approved',movements:[events(jan,1200,'collection'),events(feb,800,'collection')]},
   {...base,orderId:'c',movements:[events(jan,10000,'receipt'),events(jan,-8000,'payout'),events(feb,-2000,'refund'),events(feb,1600,'recovery')]},
   {...base,orderId:'d',review:true,movements:[events(jan,99999,'receipt')]},
 ]}
 const input={...data,report} as unknown as Results
 const first=results(input,'2030-01',''), second=results(input,'2030-02','')
 assert.equal(first.cashByDate.inflow,21200)
 assert.equal(first.cashByDate.outflow,8000)
 assert.equal(second.cashByDate.net,-9600)
 assert.equal(second.income,0)
 assert.equal(results(input,'','').cashByDate.net,3600)
 assert.equal(results(input,'','managed').cashByDate.net,0)
})
