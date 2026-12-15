import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LIFE_SITUATION_CATEGORIES as categories, LIFE_SITUATIONS_CATALOG as items } from '../src/components/LifeSituationsHub';
import { matchesSituation } from '../src/domain/arrivalSituations';

test('every situation belongs to an existing category, IDs are unique',()=>{
  assert.equal(new Set(items.map(i=>i.id)).size,items.length);
  assert.ok(items.every(i=>categories.some(c=>c.id===i.category)));
  assert.ok(categories.every(c=>items.some(i=>i.category===c.id)));
});
test('arrival routes keep Fast Track, transfers, rentals, and legal advice distinct',()=>{
  const route=(id:string)=>items.find(i=>i.id===id)?.linkedMarketplace;
  assert.equal(route('sit_vacation_stay')?.staysDealIntent,'rent_short');
  assert.equal(route('sit_airport_transfer')?.serviceFilter,'transfer');
  assert.equal(route('sit_vacation_car')?.serviceFilter,'auto_rental');
  assert.equal(route('sit_arrival_fasttrack')?.serviceFilter,'fast_track');
  assert.equal(route('sit_entry_advice')?.serviceFilter,'fast_track');
  assert.equal(items.find(i=>i.id==='sit_entry_advice')?.priceGuideRu,'От 5 000 ฿ на человека');
  assert.equal(items.find(i=>i.id==='sit_entry_help')?.urgency,'urgent');
  assert.equal(route('sit_entry_help'),undefined);
});
test('situation matching supports mixed case, punctuation, multiple terms and reordered words',()=>{
  assert.ok(matchesSituation('Жильё на отпуск', 'ОТПУСК жилье'));
  assert.ok(matchesSituation('Fast Track','fast-track'));
  assert.ok(matchesSituation('въезд после бордер-рана','бордерран'));
  assert.ok(!matchesSituation('Трансфер','жилье'));
});
