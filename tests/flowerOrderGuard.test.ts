import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createDirectOrder} from '../server/directOrder'
import {marketAvailability} from '../server/marketAvailability'
import {flowerStockKey} from '../server/flowerCutoff'

// Drive the real transaction read paths without a payment provider or a database.
for(const source of ['serviceProviders','catalogOfferings'] as const){
 test(source+' managed bouquets require a capacity reservation even with enough stock',async()=>{
  const listingId='freshFlowers',date='2098-02-03'
  const listing={id:listingId,approvalStatus:'approved',ownerId:'florist',destinationId:'phuket',
   ...(source==='catalogOfferings'?{verticalId:'flowers'}:{category:'household',offerType:'bouquet'})}
  const key=flowerStockKey(listing.ownerId,listing.destinationId,source,listingId)
  const docs=new Map<string,Record<string,unknown>>([
   [source+'/'+listingId,listing],['slotFlowerStock/'+key,{available:2,parts:[{free:4,per:2}]}],
   ['serviceTickets/ticket',{providerId:listingId,dateScheduled:date,quantity:1}],
   ['catalogVerticals/flowers',{isActive:true,group:'services'}]
  ])
  const doc=(path:string)=>({path,parent:{id:path.split('/')[0]},collection:(name:string)=>collection(path+'/'+name)})
  const collection=(name:string)=>({doc:(id:string)=>doc(name+'/'+id)})
  const get=(ref:ReturnType<typeof doc>)=>({
   id:ref.path.split('/').at(-1),exists:docs.has(ref.path),ref,data:()=>docs.get(ref.path),get:(field:string)=>docs.get(ref.path)?.[field]
  })
  const tx={get,getAll:(...refs:ReturnType<typeof doc>[])=>refs.map(get)}
  const db={doc,collection,runTransaction:(fn:(tx:unknown)=>unknown)=>fn(tx)} as any
  const input={source,listingId,date,amountUsd:10,requestId:'order1',quantity:1,deliveryAddress:'hotel lobby'}
  await assert.rejects(createDirectOrder(db,'buyer',input,7),/Choose a delivery slot/)
  const settle=()=>marketAvailability(db,get(doc('serviceTickets/ticket')) as any,tx as any)
  assert.match(String(await settle()),/Choose a delivery slot/)
  docs.set('slotFlowerStock/'+key,{available:0})
  assert.equal(await settle(),'Insufficient flower stock')
  docs.delete('slotFlowerStock/'+key)
  assert.equal(await settle(),null)
 })
}
