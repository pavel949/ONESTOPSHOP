import {FieldValue,type Firestore,type Transaction} from 'firebase-admin/firestore'
import {projects,rights,projectOf,type Scope} from '../src/domain/stockAccess'
import {validDay,type Stock} from '../src/domain/managedStock'
import {isLedgerAdmin} from './ledger'
type Actor={uid:string;email?:string}
export async function scopeOf(db:Firestore,a:Actor,tx?:Transaction):Promise<Scope>{
 if(await isLedgerAdmin(a,tx))return {admin:true,projects,rights:[...rights]}
 const ref=db.collection('inventoryStaff').doc(a.uid)
 const d=await (tx?tx.get(ref):ref.get())
 return {projects:projects.filter(p=>d.get('projects')?.includes(p)),rights:rights.filter(r=>d.get('rights')?.includes(r))}
}
const clean=(s:unknown)=>typeof s==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(s)
export async function operations(db:Firestore,a:Actor,b:any){
 const ref=db.doc('layantaraConfig/rates')
 const scope=await scopeOf(db,a)
 if(!scope.projects.length)return null
 if(b.op==='history'&&scope.admin){
   const h=await ref.collection('inventoryHistory').orderBy('revision','desc').limit(25).get()
   return {rows:h.docs.map(d=>{const {actor,action,ids,revision,updated,from,until}=d.data();return {actor,action,ids,revision,time:updated?.toMillis(),from,until}})}
 }
 if(b.op==='staff'&&scope.admin&&clean(b.uid)){
   const d=await db.collection('inventoryStaff').doc(b.uid).get()
   return {projects:d.get('projects')??[],rights:d.get('rights')??[]}
 }
 if(b.op==='list'&&validDay(b.start)&&validDay(b.end)){
   const list=await db.collection('inventoryTasks').where('day','>=',b.start).where('day','<=',b.end).get()
   return {rows:list.docs.map(d=>({id:d.id,...d.data()} as any)).filter(t=>scope.projects.includes(projectOf(t.unit)??'')&&scope.rights.includes('task'))}
 }
 return db.runTransaction(async tx=>{
   const current=await scopeOf(db,a,tx)
   const stamp={actor:a.uid,updated:FieldValue.serverTimestamp()}
   if(b.op==='grant'&&current.admin&&clean(b.uid)&&Array.isArray(b.projects)&&Array.isArray(b.rights)){
     const grant={projects:projects.filter(p=>b.projects.includes(p)),rights:rights.filter(r=>b.rights.includes(r)),...stamp}
     tx.set(db.collection('inventoryStaff').doc(b.uid),grant)
     tx.create(db.collection('inventoryAccessHistory').doc(),{...grant,uid:b.uid})
     return {ok:true}
   }
   if(b.op==='cost'&&current.admin&&typeof b.id==='string'&&/^RES-\d+$/.test(b.id)&&Number.isSafeInteger(b.amount)&&b.amount>=0){
     const id=(await tx.get(db.doc('resortLinks/'+b.id))).get('id')
     if(!id||typeof id!=='string'||id.includes('/'))return null
     const order=await tx.get(db.doc('bookings/stay_'+id))
     if(!order.exists||order.get('externalReservation')!==b.id||order.get('status')==='cancelled')return null
     const doc=db.doc('inventoryCosts/'+id)
     if(((await tx.get(doc)).get('amount')??null)!==b.previous)return null
     const patch={amount:b.amount,...stamp}
     tx.set(doc,patch);tx.create(doc.collection('history').doc(),patch)
     return {ok:true}
   }
   if(b.op==='task'&&current.rights.includes('task')&&current.projects.includes(projectOf(b.unit)??'')&&validDay(b.day)&&['clean','repair','arrival','departure','event'].includes(b.kind)&&typeof b.note==='string'&&b.note.length<=200){
     const tasks=db.collection('inventoryTasks')
     const doc=b.id&&clean(b.id)?tasks.doc(b.id):tasks.doc()
     const prior=await tx.get(doc)
     if(b.id&&(!prior.exists||prior.get('unit')!==b.unit||prior.get('revision')!==b.revision))return null
     const task={...stamp,unit:b.unit,kind:b.kind,day:b.day,note:b.note,done:b.done===true,revision:(prior.get('revision')??0)+1}
     tx.set(doc,task);tx.create(doc.collection('history').doc(),task)
     return {ok:true}
   }
   if(b.op==='undo'&&current.admin&&Number.isSafeInteger(b.revision)&&b.revision>0){
     const snap=await tx.get(ref)
     if(snap.get('revision')!==b.revision)return null
     const history=ref.collection('inventoryHistory')
     const prev=await tx.get(history.doc(String(b.revision)))
     if(!prev.exists)return null
     const {ids,before,after}=prev.data()!
     const managed:Stock=snap.get('managed')??{}
     ids.forEach((id:string,i:number)=>managed[id]=before[i])
     const revision=b.revision+1
     tx.update(ref,{managed,revision,...stamp})
     tx.create(history.doc(String(revision)),{...stamp,revision,ids,before:after,after:before,action:'undo'})
     return {ok:true}
   }
   return null
 })
}
