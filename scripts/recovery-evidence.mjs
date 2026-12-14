// Offline evidence gate. Never invokes cloud commands or reads customer records.
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
export function verifyRecovery(record,now=Date.now()){
 const id=value=>assert.match(value,/^[a-zA-Z0-9][a-zA-Z0-9_.-]{1,126}$/)
 const time=value=>{
  assert.match(value,/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/)
  const t=Date.parse(value)
  assert.ok(Number.isFinite(t)&&t<=now&&new Date(t).toISOString().replace('.000Z','Z')===value)
  return t
 }
 const {sourceProject,restoreProject,backup,restore,rollback,alert,scheduler,owner,remainingRisk}=record
 for(const value of [sourceProject,restoreProject,owner,backup.id,rollback.from,rollback.to,alert.route,scheduler.job])id(value)
 assert.notEqual(sourceProject,restoreProject,'Isolated restore project required')
 assert.notEqual(rollback.from,rollback.to)
 const start=time(restore.started),end=time(restore.finished)
 assert.ok(time(backup.completed)<=start&&start<end)
 assert.ok(Number.isSafeInteger(backup.documents)&&backup.documents>0&&restore.documents===backup.documents)
 assert.equal(restore.readback,true)
 assert.equal(rollback.readback,true)
 assert.equal(rollback.trafficPercent,100)
 assert.ok(time(scheduler.lastSuccess)>=time(rollback.completed))
 assert.ok(time(alert.received)>=time(alert.sent))
 assert.ok(typeof remainingRisk==='string'&&remainingRisk.trim().length>0)
 return {restoreSeconds:(end-start)/1000,evidenceConsistent:true}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{console.log(verifyRecovery(JSON.parse(readFileSync(process.argv[2],'utf8'))))}
 catch{console.error('Recovery evidence missing, invalid or inconsistent. Review the operator record.');process.exitCode=1}
}
