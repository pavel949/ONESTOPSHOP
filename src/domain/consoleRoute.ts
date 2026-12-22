// Only section names enter browser history. Contact, case and invoice IDs stay in memory.
const shared = ['owner','provider','dispatch','verticals','crm','finance'] as const
const staff = ['overview','tasks','contracts','costs','portfolio','access','partners','promos','commissions','developers','admin'] as const
const executive = ['customers','results','signals'] as const
export type ConsoleSection = typeof shared[number] | typeof staff[number] | typeof executive[number] | 'content'
export function consoleSection(value:string|null,role:string,admin:boolean,owner:boolean,destination:string):ConsoleSection{
  const found=shared.find(id=>id===value)
  if(found)return found
  if(admin){
    const internal=staff.find(id=>id===value)
    if(internal)return internal
    if(value==='content'&&destination==='phuket')return 'content'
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
