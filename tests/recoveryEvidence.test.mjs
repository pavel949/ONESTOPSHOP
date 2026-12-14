import {test} from 'node:test'
import assert from 'node:assert/strict'
import {verifyRecovery} from '../scripts/recovery-evidence.mjs'
test('recovery evidence rejects unsafe targets, bad readbacks and impossible timelines',()=>{
 const early='2025-01-01T00:00:00Z',late='2025-01-01T00:10:00Z'
 const input={sourceProject:'demo-source',restoreProject:'demo-drill',owner:'test-team',
  backup:{id:'fixture',completed:early,documents:3},
  restore:{started:early,finished:late,documents:3,readback:true},
  rollback:{from:'demo-new',to:'demo-old',completed:late,trafficPercent:100,readback:true},
  scheduler:{job:'demo-sync',lastSuccess:late},alert:{route:'demo-alert',sent:early,received:late},
  remainingRisk:'Synthetic records only'}
 assert.equal(verifyRecovery(input).restoreSeconds,600)
 for(const change of [{restoreProject:input.sourceProject},{restore:{...input.restore,documents:2}},
  {rollback:{...input.rollback,readback:false}},{scheduler:{...input.scheduler,lastSuccess:early}},
  {alert:{...input.alert,received:undefined}},{remainingRisk:''}]){
  assert.throws(()=>verifyRecovery({...input,...change}))
 }
})
