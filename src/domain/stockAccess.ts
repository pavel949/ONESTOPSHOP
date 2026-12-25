import apartments from '../data/managedHomes.json'
import {villaIds,type Stock,type Change} from './managedStock'
export const resort='layantara-villa-resort'
export const projects=[...new Set([...apartments.map(a=>a.project),resort])]
export const rights=['rate','block','profile','guest','finance','task'] as const
export type Scope={projects:string[];rights:string[];admin?:boolean}
export const projectOf=(id:string)=>villaIds.has(id)?resort:apartments.find(a=>a.id===id)?.project
export const permission=(action:string)=>['minimum','clearMinimum','reset','rate','monthly'].includes(action)?'rate':['block','release','import'].includes(action)?'block':action
export function canEdit(scope:Scope,c:Change){
 return !!scope&&!!c&&Array.isArray(c.ids)&&c.ids.length>0&&c.ids.every(id=>scope.projects.includes(projectOf(id)??''))&&scope.rights.includes(permission(c.action))
}
export function visibleStock(stock:Stock,scope:Scope):Stock{
 return Object.fromEntries(Object.entries(stock).filter(([id])=>scope.projects.includes(projectOf(id)??'')).map(([id,u])=>[id,scope.rights.includes('rate')?u:{...u,rates:undefined,longRates:undefined,monthly:undefined}]))
}
