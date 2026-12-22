import {results,type Results,type Model} from './businessResults'

export const verticalNames:Record<string,string>={
 short_term_rental:'Посуточная аренда',long_term_rental:'Долгосрочная аренда',property_sale:'Продажа недвижимости',
 local_service:'Услуги',experience_charter:'Досуг, экскурсии и чартеры',transfer:'Трансферы',flowers:'Цветы',yacht:'Яхты',
 restaurants:'Рестораны',tours:'Экскурсии',auto_rental:'Авто и байки',cleaning:'Уборка',legal:'Юристы',
}
export const verticalLabel=(id:string)=>Object.hasOwn(verticalNames,id)?verticalNames[id]:id||'Без вертикали'
export const measures=['orders','clients','value','earned','refunds','due','paidOut','cost','margin','review'] as const
export type Breakdown='supplier'|'vertical'|'customer'|'asset'|'unit'|'channel'
const money=(n:number)=>Math.round(n*100)
export function economics(data:Results,month:string,model:Model|''){
 const view=results(data,month,model)
 const index=new Map(data.orders?.map(r=>[r.key,r]))
 const linked=new Set(data.report.rows.map(r=>r.orderSource+':'+r.orderId))
 const agents=new Map<string,number>()
 for(const share of data.report.agents?.shares??[]){
  if(month&&share.date?.slice(0,7)!==month)continue
  agents.set(share.key,(agents.get(share.key)??0)+share.amount)
 }
 const costs=new Map<string,number>()
 for(const c of view.costs){
  const key=c.source+':'+c.refId
  if(!c.allocations?.length&&linked.has(key))costs.set(key,(costs.get(key)??0)+c.amountCents)
 }
 const byOrder=new Map<string,typeof view.lines>()
 for(const line of view.lines){
  const id=line.orderId?line.orderSource+':'+line.orderId:'review:'+line.id
  const group=byOrder.get(id)??[]
  group.push(line)
  byOrder.set(id,group)
 }
 if(!model)for(const o of data.orders??[]){
  if(!linked.has(o.key)&&(!month||o.date.slice(0,7)===month))byOrder.set(o.key,[])
 }
 const rows=Array.from(byOrder,([id,group])=>{
  const info=index.get(id),r=group[0]
  const customer=info?.customer||''
  const item=r?.assetId||info?.item||''
  const asset=item?(r?.assetSource||id.split(':')[0])+':'+item:''
  const vertical=info?.vertical||(r?.source==='sale'?'property_sale':'')
  const review=group.some(l=>l.review)||group.length>1
  const posted=!!r&&!review
  const value=posted?money(r.grossUsd):null
  const earned=posted?r.fee:0
  const key=r?r.orderSource+'_'+r.orderId:''
  const cost=(costs.get(id)??0)+(agents.get(key)??0)
  const state=review?'review':r?.state||info?.state||''
  const channel=r?.source??'unposted'
  return {id,customer,asset,supplier:group.length===1?r.partnerId||'':'',
    payable:posted&&Number.isFinite(r.payableUsd)?money(r.payableUsd):null,
    held:posted&&Number.isFinite(r.heldUsd)?money(r.heldUsd):null,
    received:posted&&Number.isFinite(r.receivedUsd)?money(r.receivedUsd):null,
    costRecorded:costs.has(id)||agents.has(key),unit:info?.unit&&asset?asset+'/'+info.unit:'',vertical,channel,state,
    name:info?.name||'',title:info?.title||r?.contract?.title||item,review,posted,recognized:posted&&r.earned,value,earned,cost,
    margin:earned-cost,due:posted?money(r.dueUsd):0,refunds:posted?money(r.refundedUsd):0,
    paidOut:posted?money(r.paidOutUsd):0,date:r?.date||info?.date||''}
 })
 return {rows,unallocated:view.out+view.partnerExpense-rows.reduce((n,r)=>n+r.cost,0)}
}
export type OrderRow=ReturnType<typeof economics>['rows'][number]
export function summarize(rows:OrderRow[]){
 const earned=rows.reduce((n,r)=>n+r.earned,0),cost=rows.reduce((n,r)=>n+r.cost,0)
 const sum=(key:'value'|'refunds'|'due'|'paidOut')=>rows.reduce((n,r)=>n+(r[key]??0),0)
 return {orders:rows.length,clients:new Set(rows.map(r=>r.customer).filter(Boolean)).size,value:sum('value'),earned,
  refunds:sum('refunds'),due:sum('due'),paidOut:sum('paidOut'),cost,margin:earned-cost,review:rows.filter(r=>r.review).length}
}
export function breakdown(rows:OrderRow[],by:Breakdown){
 const groups=new Map<string,OrderRow[]>()
 for(const r of rows){
  const group=groups.get(r[by])??[]
  group.push(r)
  groups.set(r[by],group)
 }
 return Array.from(groups,([id,items])=>({id,example:items[0],...summarize(items)}))
}

export function customerContribution(rows:OrderRow[]){
 const counts=new Map<string,number>()
 let earned=0
 for(const row of rows){
  if(!row.customer||!row.recognized||row.earned<=0)continue
  counts.set(row.customer,(counts.get(row.customer)??0)+1)
  earned+=row.earned
 }
 const repeat=new Set([...counts].filter(([,n])=>n>=2).map(([id])=>id))
 return {customers:counts.size,repeat,average:counts.size?Math.round(earned/counts.size):null}
}

// Receipts include guest payments on offline orders and only commissions
// collected on direct orders and sales. Keep reversals separate.
export function financialCoverage(rows:OrderRow[]){
 const missing=rows.filter(row=>!row.costRecorded).length
 const receipts=rows.filter(row=>row.received!==null)
 return {missing,received:receipts.length?receipts.reduce((n,row)=>n+row.received!,0):null,
   unknownReceipts:rows.length-receipts.length}
}


// All amounts are USD cents on the same set of reconciled rows. Outstanding
// direct commissions are receivables, not cash received or supplier payouts.
export function settlement(rows:OrderRow[]){
 const complete=rows.filter(r=>r.posted&&r.received!==null&&r.payable!==null&&r.held!==null)
 if(!complete.length)return null
 let netReceipts=0,paidOut=0,payable=0,held=0
 for(const r of complete){
   netReceipts+=r.received!-r.refunds
   paidOut+=r.paidOut
   payable+=r.payable!
   held+=r.held!
 }
 return {excluded:rows.length-complete.length,netReceipts,paidOut,payable,held,
   retained:netReceipts-paidOut-payable-held}
}
