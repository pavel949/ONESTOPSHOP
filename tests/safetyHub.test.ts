import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import LifeSituationsHub,{LIFE_SITUATIONS_CATALOG as catalogue} from '../src/components/LifeSituationsHub';

const noop = () => {};
const render = (initialQuery = '') => renderToStaticMarkup(createElement(LifeSituationsHub,{
  initialQuery, destinationId:'phuket', destinationName:'Phuket', profile:null, isAuthenticated:false,
  onRequireAuth:noop, onOpenSos:noop, onNavigateMarketplace:noop, onCreateEnquiry:async()=>{}
}));
const title = catalogue.find(item=>item.id==='sit_airport_transfer')!.titleRu;

test('guest safety entry has direct emergency links and topics before any offer',()=>{
  const html = render();
  assert.ok(html.includes('tel:1669') && html.includes('tel:191'));
  assert.ok(html.includes('Все ситуации') && html.includes('Выберите тему'));
  assert.ok(!html.includes(title));
});
test('specific query opens matching help and no match removes empty topics',()=>{
  assert.ok(render(title).includes(title));
  const empty = render('zzznomatch123');
  assert.ok(!empty.includes('aria-label="Все темы"'));
  assert.ok(empty.includes('Сбросить фильтры') && empty.includes('tel:1669'));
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
 const html=renderToStaticMarkup(createElement(LifeSituationsHub,{
   initialQuery:'fire guestPrivate123',destinationId:'bali',destinationName:'Bali',profile:null,isAuthenticated:false,
   onRequireAuth:noop,onOpenSos:noop,onNavigateMarketplace:noop,onCreateEnquiry:async()=>{}
 }))
 assert.ok(!html.includes('tel:199')&&!html.includes('tel:1669'))
 assert.doesNotMatch(html,/href="[^"]*guestPrivate123/)
})

import EmergencySosModal from '../src/components/EmergencySosModal'
test('SOS calls before login, scoped private tickets after login, no guaranteed response time',()=>{
 const modal=(isAuthenticated:boolean)=>renderToStaticMarkup(createElement(EmergencySosModal,{
   isOpen:true,onClose:noop,destinationId:'phuket',destinationName:'Phuket',isAuthenticated,
   userName:'Example',userPhone:'',staffRoster:[],onRequireAuth:noop,onSubmitEmergency:async()=>{},onCancelRequest:async()=>{},
   myRequests:['phuket','bali'].map(destinationId=>({id:destinationId,destinationId,description:'case-'+destinationId,category:'medical',status:'new',slaTargetMinutes:10})) as any
 }))
 const guest=modal(false)
 assert.ok(guest.includes('tel:1669')&&guest.includes('tel:199')&&guest.includes('tel:191'))
 assert.ok(!guest.includes('case-phuket'))
 const member=modal(true)
 assert.ok(member.includes('case-phuket')&&!member.includes('case-bali'))
 assert.ok(!member.includes('10 минут')&&!member.includes('SLA'))
 assert.ok(member.includes('role="dialog"')&&member.includes('id="sos-phone"'))
})
