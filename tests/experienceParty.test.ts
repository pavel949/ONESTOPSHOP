import {test} from 'node:test'
import assert from 'node:assert/strict'
import {requestedParty} from '../src/components/SearchAssistance'

test('search party survives an enquiry with no age breakdown',()=>{
 assert.equal(requestedParty(5,{}),5)
 assert.equal(requestedParty(0,{}),undefined)
 assert.equal(requestedParty(undefined,{}),undefined)
 assert.equal(requestedParty(100,{}),100)
})
test('edited guest counts replace the search total without double counting',()=>{
 assert.equal(requestedParty(6,{adults:'2',children:'1'}),3)
 assert.equal(requestedParty(5,{adults:'3'}),3)
 assert.equal(requestedParty(5,{children:'1'}),null)
 assert.equal(requestedParty(5,{adults:'1.2'}),null)
 assert.equal(requestedParty(5,{adults:'100',children:'1'}),null)
})
