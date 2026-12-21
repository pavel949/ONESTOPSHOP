import test from 'node:test';
import assert from 'node:assert/strict';
import { reconcile, results, type Results } from '../src/domain/businessResults';
import { followUpFilters, inFollowUp } from '../src/domain/crmQueue';
import type { Opportunity } from '../src/domain/crm';
const jan='2030-01-10', feb='2030-02-14';

test('open CRM queues follow reassignment, handoff expiry, missed dates and closure',()=>{
  const d={stage:'a',action:'Confirm',due:'',assigned:'',
    handoff:{expires:jan,outcome:'available'}} as Opportunity;
  const queue=()=>followUpFilters.filter(filter=>inFollowUp(d,filter,feb));
  assert.deepEqual(queue(),['Без менеджера','Шаг без срока','Истёк срок поставщика']);
  d.assigned='staff';d.due=jan;d.handoff!.expires=feb;
  assert.deepEqual(queue(),['Просрочены']);
  d.due=feb;
  assert.deepEqual(queue(),['На сегодня']);
  d.action=' '; d.due='';
  assert.deepEqual(queue(),['Без следующего шага']);
  d.stage='lost';
  assert.deepEqual(queue(),[]);
});

const sale={orderId:'A',orderSource:'deals',source:'sale',date:jan,state:'reversed',feeUsd:0,
  movements:[{day:jan,category:'sale',amount:1005},{day:feb,category:'reversal',amount:-1005}]};
const saleData=(rows:unknown[])=>({contracts:[],costs:[],report:{rows,direct:{},unassignedCount:0}} as unknown as Results);
test('cash is separate from accrual, credits use the actual reversal period and scoped order',()=>{
  const data=saleData([sale,
    {orderId:'B',orderSource:'bookings',source:'offline',date:jan,state:'sent',feeUsd:12.25,originalFeeCents:1500,
      movements:[{day:jan,category:'receipt',amount:7500},{day:feb,category:'refund',amount:-1375}]},
    {orderId:'C',orderSource:'directOrders',source:'direct',date:jan,state:'approved',feeUsd:5,
      movements:[{day:feb,category:'collection',amount:500}]}]);
  const check=(month='',id='')=>reconcile(results(data,month,'').journal,id);
  assert.equal(check('2030-01').earned,3005);
  assert.equal(check('2030-02').earned,-1280);
  assert.equal(check('2030-02','deals:A').net,-1005);
  assert.equal(check('2030-02','B').credits,275);
  assert.equal(check('2030-02','B').outflow,1375);
  assert.equal(check('2030-02','C').earned,0);
  assert.equal(check('2030-02','C').net,500);
  assert.equal(check().earned,1725);
  assert.equal(check().earned,results(data,'','').income);
  assert.deepEqual(results(saleData([{...sale,movements:[]}]),'','').missingEvidence,['deals:A']);
  assert.deepEqual(results(saleData([sale,sale]),'','').journal,[]);
});

import { shiftPlan, shiftGaps } from '../src/domain/crmQueue';

test('a shift includes pending post-sale work and flags unavailable administrators',()=>{
  const team={alice:'Alice'};
  const deal={stage:'won',action:'Prepare check-in',due:jan,assigned:'former'} as Opportunity;
  assert.deepEqual(shiftGaps(deal, team, feb), ['Просрочены','Проверить доступ менеджера']);
  assert.deepEqual(shiftGaps({...deal,action:''},team,feb),[]);
  assert.deepEqual(shiftGaps({...deal,stage:'lost'},team,feb),[]);
  assert.deepEqual(shiftGaps({...deal,assigned:'alice',due:''},team,feb),['Шаг без срока']);
  assert.deepEqual(shiftGaps({...deal,stage:'a',assigned:'',due:'',action:''},team,feb),['Без следующего шага','Без менеджера']);
});

test('handover requires an owner, actionable step and valid local day',()=>{
  assert.deepEqual(shiftPlan('alice',' Call ',feb,feb),{assigned:'alice',action:'Call',due:feb});
  for(const day of [jan,'2030-02-31','2030-13-01','',undefined])assert.throws(()=>shiftPlan('alice','Call',day,feb));
  for(const name of ['','a/b',null])assert.throws(()=>shiftPlan(name,'Call',feb,feb));
  for(const action of ['  ','!'.repeat(241)])assert.throws(()=>shiftPlan('alice',action,feb,feb));
});

import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { CrmShift } from '../src/components/CrmShift';
import type { CustomerEnquiry } from '../src/types';

test('shift view sorts urgent guest follow-up first and shows post-sale work, without expired cases or mismatched deals',()=>{
  const row={id:'regular',userId:'guest',destinationId:'phuket',status:'replied',subjectTitle:'Regular'} as CustomerEnquiry;
  const rows:CustomerEnquiry[]=[
    row,{...row,id:'urgent',subjectTitle:'Urgent',status:'new',urgency:'urgent'},
    {...row,id:'lost',subjectTitle:'Lost'}, {...row,id:'wrong',subjectTitle:'Wrong region'},
    {...row,id:'wrong_client',subjectTitle:'Wrong client'},
  ];
  const deal={userId:'guest',destinationId:'phuket',stage:'won',action:'Check in',due:jan,assigned:'former',rev:1} as Opportunity;
  const html=renderToStaticMarkup(React.createElement(CrmShift,{
    actor:'alice',today:feb,team:{alice:'Alice'},rows,open:()=>{},edit:()=>{},
    deals:{regular:deal,urgent:{...deal,stage:'a',assigned:'alice'},lost:{...deal,stage:'lost'},
      wrong:{...deal,destinationId:'bali'},wrong_client:{...deal,userId:'other'}},
  }));
  assert.ok(html.indexOf('Urgent')>=0 && html.indexOf('Urgent')<html.indexOf('Regular'));
  assert.match(html,/Проверить доступ менеджера/);
  assert.match(html,/Ждёт ответа/);
  assert.doesNotMatch(html,/Wrong region|Wrong client|Lost/);
});
