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
