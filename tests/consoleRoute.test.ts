import assert from 'node:assert/strict'
import test from 'node:test'
import {caseFromNote,caseFromSearch,consoleSection,consoleUrl,deskGroupOf,deskGroups,roleAfterAccountLoad} from '../src/domain/consoleRoute'
test('desk deep links require the current role and destination',()=>{
 for(const key of ['customers','results','signals']){
   assert.equal(consoleSection(key,'admin',true,false,'phuket'),'overview')
   assert.equal(consoleSection(key,'admin',true,true,'phuket'),key)
 }
 for(const key of ['listings','access','admin','tasks','customers','__proto__','content']){
   assert.equal(consoleSection(key,'provider',false,false,'phuket'),'provider')
 }
 assert.equal(consoleSection('content','admin',true,true,'bali'),'content')
 assert.equal(consoleSection('content','admin',true,true,'phuket'),'content')
 assert.equal(consoleSection('listings','admin',true,false,'phuket'),'listings')
 assert.equal(consoleSection(null,'admin',false,false,'phuket'),'owner')
})
test('six groups hold every section once, and old links still open',()=>{
 const all=Object.values(deskGroups).flat()
 assert.equal(Object.keys(deskGroups).length,6)
 assert.equal(new Set(all).size,all.length)
 for(const id of ['overview','admin','tasks','dispatch','crm','customers','listings','offers','owner','provider','developers','partners','contracts',
   'finance','commissions','costs','results','signals','promos','verticals','content','access']){
   const section=consoleSection(id,'admin',true,true,'phuket')
   assert.equal(section,id)
   assert.ok(deskGroupOf(section),id)
 }
 assert.equal(consoleSection('portfolio','admin',true,true,'phuket'),'listings')
 assert.equal(consoleSection('portfolio','provider',false,false,'phuket'),'provider')
})
test('section selection preserves destination, role and language',()=>{
 const url=consoleUrl('https://example.org/?dest=phuket&role=admin&tab=consoles&lang=ru&desk=overview','crm')
 assert.equal(url.search,'?dest=phuket&role=admin&tab=consoles&lang=ru&desk=crm')
})
test('alert links name one record and ignore anything malformed',()=>{
 assert.deepEqual(caseFromSearch('?tab=consoles&role=admin&dest=phuket&desk=admin&thread=enq_1'),{desk:'admin',id:'enq_1',dest:'phuket'})
 assert.equal(caseFromSearch('?tab=crm-profile&thread=enq_1'),null)
 assert.equal(caseFromSearch('?tab=consoles&desk=admin&thread=%22%5D%3Cb%3E'),null)
})
test('the bell opens the operator’s record and leaves personal replies in the account',()=>{
 const threads=[{id:'mine',userId:'me'},{id:'guest',userId:'g'}]
 const open=(n:object)=>caseFromNote(n,'me',threads)
 assert.deepEqual(open({kind:'owner_alert',desk:'dispatch',referenceId:'sos1',destinationId:'phuket'}),{desk:'dispatch',id:'sos1',dest:'phuket'})
 assert.deepEqual(open({kind:'enquiry_new',referenceId:'enq_prt_1'}),{desk:'partners',id:'prt_1',dest:''})
 assert.equal(open({kind:'enquiry_message',referenceId:'guest'})?.desk,'admin')
 assert.equal(open({kind:'enquiry_message',referenceId:'mine'}),null)
 assert.equal(open({kind:'booking_status',referenceId:'b'}),null)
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
