import assert from 'node:assert/strict'
import test from 'node:test'
import {consoleSection,consoleUrl} from '../src/domain/consoleRoute'
test('desk deep links require the current role and destination',()=>{
 for(const key of ['customers','results','signals']){
   assert.equal(consoleSection(key,'admin',true,false,'phuket'),'overview')
   assert.equal(consoleSection(key,'admin',true,true,'phuket'),key)
 }
 for(const key of ['access','admin','tasks','customers','__proto__','content']){
   assert.equal(consoleSection(key,'provider',false,false,'phuket'),'provider')
 }
 assert.equal(consoleSection('content','admin',true,true,'bali'),'overview')
 assert.equal(consoleSection('content','admin',true,true,'phuket'),'content')
 assert.equal(consoleSection(null,'admin',false,false,'phuket'),'owner')
})
test('section selection preserves destination, role and language',()=>{
 const url=consoleUrl('https://example.org/?dest=phuket&role=admin&tab=consoles&lang=ru&desk=overview','crm')
 assert.equal(url.search,'?dest=phuket&role=admin&tab=consoles&lang=ru&desk=crm')
})
