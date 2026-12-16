import {hubs,niches,salesHub} from './marketHubs'
import {primaryServices,tourRoots} from './marketTree'

const labels=new Map<string,string>([
  ...[...hubs,salesHub].map(h=>[h.id,h.ru] as [string,string]),
  ['situations','Помощь и безопасность'],['monthly','Помесячная аренда'],
  ...niches.map(n=>[n[1],n[2]] as [string,string]),
  ...[...primaryServices,...tourRoots].map(n=>[n.id,n.ru] as [string,string])
])
export const shopLabel=(id:string)=>labels.get(id)
export function shopFor(p:URLSearchParams){
  const tab=p.get('tab')||''
  const root=p.get('shop')
  if(root&&(tab==='services'?primaryServices:tab==='experiences'?tourRoots:[]).some(r=>r.id===root))return root
  if(tab==='stays'&&p.get('reMode')==='rent_long')return 'monthly'
  return niches.find(n=>n[0]===tab&&n[5]===p.get(n[4]))?.[1]||
    (['stays','services','experiences','investments','situations'].includes(tab)?tab:undefined)
}
type Row={name:string;sessionId?:string;props?:Record<string,unknown>}
export function shopTotals(rows:Row[],destination:string){
  const byShop=new Map<string,Map<string,Set<string>>>()
  for(const {name,sessionId,props} of rows){
    const id=props?.storefront
    if(!sessionId||props?.destination!==destination||typeof id!=='string'||!labels.has(id))continue
    let sessions=byShop.get(id)
    if(!sessions){sessions=new Map();byShop.set(id,sessions)}
    let actions=sessions.get(sessionId)
    if(!actions){actions=new Set();sessions.set(sessionId,actions)}
    actions.add(name)
  }
  return Array.from(byShop,([id,sessions])=>{
    const views=[...sessions.values()].filter(s=>s.has('tab_view'))
    const count=(...names:string[])=>views.filter(s=>names.some(n=>s.has(n))).length
    return {id,visits:views.length,filters:count('filter_apply'),requests:count('enquiry_submit'),orders:count('order_submit'),converted:count('enquiry_submit','order_submit')}
  }).filter(s=>s.visits).sort((a,b)=>b.visits-a.visits||a.id.localeCompare(b.id))
}
