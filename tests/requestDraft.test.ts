import {test} from 'node:test'
import assert from 'node:assert/strict'
import {cleanSchedule,storeSchedule,readSchedule,clearSchedules} from '../src/domain/requestDraft'
test('store only scheduling parameters, isolate keys and clear on logout',()=>{
 const today='2030-03-01'
 const input={date:today,adults:'2',children:'0',phone:'private',address:'private',total:'500',note:'private',flight:'private'}
 assert.deepEqual(cleanSchedule(input,today),{date:today,adults:'2',children:'0'})
 const store:Record<string,unknown>={setItem(k:string,v:string){store[k]=v},getItem(k:string){return store[k]},removeItem(k:string){delete store[k]}}
 Object.defineProperty(globalThis,'sessionStorage',{value:store,configurable:true})
 try{
 assert(storeSchedule('a',input,today))
 assert(!JSON.stringify(store).includes('private'))
 assert.equal(readSchedule('b',today),undefined)
 assert.equal(readSchedule('a',today)?.adults,'2')
 clearSchedules()
 assert.equal(readSchedule('a',today),undefined)
 }finally{Reflect.deleteProperty(globalThis,'sessionStorage')}
})
test('reject stale and invalid dates, bad times and reversed ranges',()=>{
 for(const d of ['2029-12-31','2030-02-30','bad']) assert.deepEqual(cleanSchedule({date:d,adults:'3'},'2030-01-01'),{})
 assert.deepEqual(cleanSchedule({date:'2030-05-01',returnDate:'2030-04-01'},'2030-01-01'),{})
 assert.deepEqual(cleanSchedule({start:'24:99',end:'07:30',adults:'-1'},'2030-01-01'),{end:'07:30'})
})
