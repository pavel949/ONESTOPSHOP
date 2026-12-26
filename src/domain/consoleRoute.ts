// Only section names enter browser history. Contact, case and invoice IDs stay in memory.
const shared = ['owner','provider','dispatch','verticals','crm','finance'] as const
const staff = ['overview','tasks','contracts','costs','access','partners','promos','commissions','developers','admin','listings','offers','content'] as const
const executive = ['customers','results','signals'] as const
export type ConsoleSection = typeof shared[number] | typeof staff[number] | typeof executive[number]

/** The six questions an operator asks. Every section belongs to exactly one, and the first one opens with the group. */
export const deskGroups = {
  today: ['overview','admin','tasks','dispatch'],
  clients: ['crm','customers'],
  catalogue: ['listings','offers','owner','provider','developers'],
  partners: ['partners','contracts'],
  money: ['finance','commissions','costs','results','signals'],
  site: ['promos','verticals','content','access'],
} as const satisfies Record<string, readonly ConsoleSection[]>
export type DeskGroup = keyof typeof deskGroups
export const deskGroupOf=(section:ConsoleSection)=>
  (Object.keys(deskGroups) as DeskGroup[]).find(g=>(deskGroups[g] as readonly string[]).includes(section))!
/** Sections that were folded into another one. Their old links keep working. */
const moved:Record<string,ConsoleSection>={portfolio:'listings'}

export function consoleSection(link:string|null,role:string,admin:boolean,owner:boolean,destination:string):ConsoleSection{
  const value=link&&Object.hasOwn(moved,link)?moved[link]:link
  const found=shared.find(id=>id===value)
  if(found)return found
  if(admin){
    const internal=staff.find(id=>id===value)
    if(internal)return internal
    const restricted=executive.find(id=>id===value)
    if(owner&&restricted)return restricted
  }
  if(role==='provider'||role==='owner'||role==='crm'||role==='finance')return role
  return admin?'overview':'owner'
}
export function consoleUrl(href:string,section:ConsoleSection){
  const url=new URL(href)
  url.searchParams.set('desk',section)
  return url
}

/** One record to show inside a console section. Held in memory only, never in browser history. */
export type CaseTarget={desk:string,id:string,dest:string}
const recordId=(v:unknown):v is string=>typeof v==='string'&&/^[\w-]{1,160}$/.test(v)
/** Reads the record from an alert link such as `/?tab=consoles&desk=admin&thread=…`. */
export function caseFromSearch(search:string):CaseTarget|null{
  const p=new URLSearchParams(search),id=p.get('thread')??''
  return p.get('tab')==='consoles'&&recordId(id)?{desk:p.get('desk')??'',id,dest:p.get('dest')??''}:null
}
type Note={kind?:string,referenceId?:string,desk?:string,destinationId?:string}
/** Where an operator's notification leads. `null` keeps the personal account page. */
export function caseFromNote(n:Note,uid:string,threads:readonly {id:string,userId:string}[]):CaseTarget|null{
  const id=recordId(n.referenceId)?n.referenceId:'',dest=n.destinationId??''
  if(n.kind==='owner_alert')return n.desk?{desk:n.desk,id,dest}:null
  if(n.kind==='enquiry_new')return id.startsWith('enq_prt_')?{desk:'partners',id:id.slice(4),dest}:{desk:'admin',id,dest}
  // The same kind is used for replies to the operator's own questions, which stay in the account.
  if(n.kind==='enquiry_message'){const row=threads.find(r=>r.id===id);return row&&row.userId!==uid?{desk:'admin',id,dest}:null}
  if(n.kind==='booking_new')return {desk:'owner',id,dest}
  if(['payout_queued','payout_sent','payout_change'].includes(n.kind??''))return {desk:'finance',id:'',dest}
  return null
}

/** Roles that only a verified administrator may hold. */
export const STAFF_ROLES = ['admin','finance','crm'] as const
export const isStaffRole=(role:string)=>(STAFF_ROLES as readonly string[]).includes(role)
/**
 * The role to show once the account has loaded. A role named in the link (?role=provider) or chosen
 * in this visit stays pinned over the role stored in the profile; otherwise a new supplier, whose
 * profile still says 'tourist', is moved to the owner desk seconds after the page opened.
 * Staff roles stay pinned only for a verified administrator.
 */
export function roleAfterAccountLoad<R extends string>(pinned:R|null,verifiedAdmin:boolean,stored:R):R{
  return pinned&&(verifiedAdmin||!isStaffRole(pinned))?pinned:stored
}
