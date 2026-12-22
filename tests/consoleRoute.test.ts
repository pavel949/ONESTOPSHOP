import assert from 'node:assert/strict'
import test from 'node:test'
import {consoleSection,consoleUrl,roleAfterAccountLoad} from '../src/domain/consoleRoute'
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
test('a role from the link survives the account load',()=>{
 // A new supplier opens ?tab=consoles&role=provider; the stored profile role is still 'tourist'.
 // Before the role was pinned, the late account load replaced it and the console jumped to the
 // owner desk, unmounting the order the supplier was working on.
 const role=roleAfterAccountLoad<string>('provider',false,'tourist')
 assert.equal(role,'provider')
 assert.equal(consoleSection(null,role,false,false,'phuket'),'provider')
 assert.equal(consoleSection(null,'tourist',false,false,'phuket'),'owner')
 // Nothing pinned: the profile decides.
 assert.equal(roleAfterAccountLoad<string>(null,false,'owner'),'owner')
 // Staff roles stay pinned only for a verified administrator.
 for(const staff of ['admin','finance','crm']){
   assert.equal(roleAfterAccountLoad<string>(staff,false,'tourist'),'tourist')
   assert.equal(roleAfterAccountLoad<string>(staff,true,'tourist'),staff)
 }
})
