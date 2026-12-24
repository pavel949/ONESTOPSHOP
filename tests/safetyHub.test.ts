import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import IslandLife from '../src/components/IslandLife';
import {defaultSituations} from '../src/domain/situations';
import {CurrencyProvider} from '../src/currency';

const noop = () => {};
const saved = async () => {};
const render = (initialQuery = '', situationId?: string, destinationId = 'phuket') => renderToStaticMarkup(createElement(CurrencyProvider,null,createElement(IslandLife,{
  initialQuery, situationId, destinationId, destinationName:destinationId, profile:null, isAuthenticated:false, tasks:[],
  onOpen:noop, onChapter:noop, onOpenHomes:noop, onOpenSos:noop, onOpenPlan:noop, onAddSteps:saved,
  onRequireAuth:noop, onCreateEnquiry:saved
})));

test('the section lists every situation as a link and leaves emergencies to SOS',()=>{
  const html = render();
  for(const s of defaultSituations) assert.ok(html.includes('/phuket/life/'+s.id+'?lang=ru'),s.id);
  assert.ok(!html.includes('tel:'));
});
test('a query finds situations, guides and services; an empty result still offers the team',()=>{
  const found = render('залог');
  assert.ok(found.includes('data-situation="deposit"') && !found.includes('data-situation="school"'));
  assert.ok(found.includes('aria-label="Гиды"'));
  const empty = render('zzznomatch123');
  assert.ok(empty.includes('Показать все ситуации') && empty.includes('Описать ситуацию'));
  assert.ok(!empty.includes('data-situation='));
});
test('a situation shows steps, guides and priced services, and always a way to ask',()=>{
  for(const s of defaultSituations){
    const html = render('',s.id);
    assert.ok(html.includes('data-situation-page="'+s.id+'"') && html.includes('Написать команде'),s.id);
    assert.equal(html.includes('aria-label="Гиды"'),s.guides.length>0,s.id);
    assert.equal(html.includes('aria-label="Кто поможет"'),s.services.length>0,s.id);
  }
  assert.ok(render('','lease').includes('Добавить шаги в мой план'));
});
test('another destination gets no Phuket guides or prices',()=>{
  const html = render('','lease','bali');
  assert.ok(html.includes('data-situation-page="lease"') && !html.includes('aria-label="Гиды"') && !html.includes('฿'));
  assert.ok(!render('','','bali').includes('/bali/life/tm30'));
});

import {emergencyMatches} from '../src/components/Safety'
test('urgent intent exposes a direct relevant hotline even without a catalogue match',()=>{
 for(const [query,number] of [['пожар','199'],['fire','199'],['Feuerwehr','199'],['incendie','199'],['ไฟไหม้','199'],['火灾','199'],['1199',''],['โรงพยาบาล','1669'],['потерял паспорт','1155'],['191','191'],['immigration','1178']]){
   const matches=emergencyMatches(query)
   if(!number){assert.equal(matches.length,0);continue}
   assert.equal(matches[0][0],number)
   const html=render(query)
   assert.ok(html.split('data-urgent-calls=""')[1]?.includes('href="tel:'+number+'"'),query)
 }
})
test('another destination does not inherit Thai hotlines or leak a personal search to WhatsApp',()=>{
 const html=render('fire guestPrivate123','','bali')
 assert.ok(!html.includes('tel:199')&&!html.includes('tel:1669'))
 assert.doesNotMatch(html,/href="[^"]*guestPrivate123/)
})

import SosEmergencyHub from '../src/components/SosEmergencyHub'
import {marketParams,marketPath} from '../src/domain/marketHubs'
test('SOS calls before login, scoped private tickets after login, no guaranteed response time',()=>{
 const page=(isAuthenticated:boolean,destinationId='phuket')=>renderToStaticMarkup(createElement(SosEmergencyHub,{
   selectedTopicId:'medical',onSelectTopic:noop,onBackHome:noop,destinationId,destinationName:destinationId,isAuthenticated,
   userName:'Example',userPhone:'',onRequireAuth:noop,onSubmitEmergency:async()=>{},onCancelRequest:async()=>{},
   myRequests:['phuket','bali'].map(id=>({id,destinationId:id,description:'case-'+id,category:'medical',status:'new',slaTargetMinutes:10,dispatchNotes:'note-'+id})) as any
 }))
 const guest=page(false)
 assert.ok(guest.includes('tel:1669')&&guest.includes('tel:199')&&guest.includes('tel:191'))
 assert.ok(!guest.includes('case-phuket'))
 const member=page(true)
 assert.ok(member.includes('case-phuket')&&member.includes('note-phuket')&&!member.includes('case-bali'))
 assert.ok(!member.includes('10 минут')&&!member.includes('SLA'))
 assert.ok(member.includes('id="sos-hub-phone"'))
 // Thai numbers are useless in Indonesia: the page keeps the team contact and says to call local services.
 const bali=page(true,'bali')
 assert.doesNotMatch(bali,/tel:1\d\d/)
 assert.ok(bali.includes('местные экстренные службы')&&bali.includes('case-bali')&&bali.includes('data-sos-team'))
})
test('every former emergency address opens the one page',()=>{
 for(const [path,search] of [['/phuket/sos','?topic=medical'],['/phuket/safety','?lang=th'],['/','?tab=sos'],['/','?read=safety'],['/','?tab=situations&sit=emergency_24_7&dest=phuket']]){
   const p=marketParams(path,search)
   assert.equal(p.get('tab'),'sos',path+search)
   assert.equal(marketPath(p),'/phuket/sos')
   assert.ok(!p.has('sit')&&!p.has('read'))
 }
 assert.equal(marketPath(marketParams('/bali/sos','')),'/bali/sos')
 assert.equal(marketParams('/','?tab=situations&sit=family_kids').get('tab'),'situations')
})
