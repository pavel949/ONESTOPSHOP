import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import type {CustomerEnquiry} from '../src/types'
import {experienceProposal, fareCents, proposalTotal, validProposalWindow} from '../src/domain/experienceProposal'
import {ExperienceTerms} from '../src/components/ExperienceTerms'

const row = {
  id:'enq_example',enquiryType:'experience_enquiry',status:'replied',targetOwnerId:'supplier',userId:'guest',
  checkInDate:'2099-02-20',destinationId:'phuket',guests:4,experienceParty:{children:2,departure:'09:30'}
} as CustomerEnquiry
const rates = {route:'West bay',adultCents:1025,childCents:350,expires:'2099-02-20'}
const revised = experienceProposal(row,rates,2)

test('rates preserve exact cents, free child seats and an explicit party split',()=>{
  assert.equal(fareCents('15.6'),1560)
  assert.equal(fareCents('15,06'),1506)
  for (const value of ['','-.1','100.011','1e5','+4','1,']) assert.equal(fareCents(value),undefined)
  assert.equal(revised.totalCents,2750)
  assert.equal(proposalTotal(4,2,1025,0),2050)
  for (const children of [-1,0.5,4,5]) assert.equal(proposalTotal(4,children,1025,0),undefined)
  for (const child of [NaN,1.2,-1,Infinity]) assert.equal(proposalTotal(4,2,1000,child),undefined)
  assert.equal(experienceProposal({...row,experienceParty:undefined},rates,1),undefined)
  assert.equal(experienceProposal(row,{...rates,route:' '},1),undefined)
})

test('offer expires on the supplier deadline or at local departure, whichever comes first',()=>{
  const now = new Date('2099-02-20T02:29:59Z')
  assert.ok(validProposalWindow(row,rates.expires,now))
  assert.ok(!validProposalWindow(row,rates.expires,new Date('2099-02-20T02:30:00Z')))
  for (const date of ['2099-02-19','2099-02-21','2099-02-29','']) assert.ok(!validProposalWindow(row,date,now))
})

test('reopened guest thread shows the current route, child rate and explicit consent only for a valid offer',()=>{
  const render = (extra:Partial<CustomerEnquiry>,role:'supplier'|'guest'|'admin'='guest')=>
    renderToStaticMarkup(createElement(ExperienceTerms,{row:{...row,experienceProposal:revised,...extra},role}))
  assert.equal(render({experienceProposal:undefined}),'')
  const html = render({})
  for (const text of ['Обновлённое предложение','West bay','2 × 3.50 USD','27.50 USD','Согласовать маршрут и сумму']) assert.ok(html.includes(text),text)
  assert.match(render({},'supplier'),/Изменить предложение/)
  assert.doesNotMatch(render({},'admin'),/<button|<form/)
  assert.doesNotMatch(render({status:'closed'}),/<button/)
  assert.doesNotMatch(render({experienceProposal:{...revised,expires:'2000-01-01'}}),/<button/)
  const accepted = render({experienceProposal:{...revised,acceptedAt:'2099-02-02T06:00:00Z'}})
  assert.match(accepted,/Гость согласовал условия/)
  assert.doesNotMatch(accepted,/<button/)
})
