import assert from 'node:assert/strict'
import test from 'node:test'
import {caseFromNote,caseFromSearch,consoleSection,consoleUrl} from '../src/domain/consoleRoute'
test('desk deep links require the current role and destination',()=>{
 for(const key of ['customers','results','signals']){
   assert.equal(consoleSection(key,'admin',true,false,'phuket'),'overview')
   assert.equal(consoleSection(key,'admin',true,true,'phuket'),key)
 }
 for(const key of ['listings','access','admin','tasks','customers','__proto__','content']){
   assert.equal(consoleSection(key,'provider',false,false,'phuket'),'provider')
 }
 assert.equal(consoleSection('content','admin',true,true,'bali'),'overview')
 assert.equal(consoleSection('content','admin',true,true,'phuket'),'content')
 assert.equal(consoleSection('listings','admin',true,false,'phuket'),'listings')
 assert.equal(consoleSection(null,'admin',false,false,'phuket'),'owner')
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
