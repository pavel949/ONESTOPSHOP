import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resolveCalendarUnits} from '../src/domain/calendarUnits';
test('new unit calendars follow persisted IDs, global and existing scope stay intact',()=>{
  const entry={id:'a',startDate:'2027-01-01',endDate:'2027-01-02',blocked:true};
  const card={dateOverrides:[entry,{...entry,unitId:'existing'},{...entry,unitId:'unit_1'}]};
  const ids=[{unitId:'existing'},{unitId:'unit_123_1'}];
  assert.deepEqual(resolveCalendarUnits(card,ids).dateOverrides?.map(e=>e.unitId),[undefined,'existing','unit_123_1']);
  assert.throws(()=>resolveCalendarUnits(card,ids.slice(0,1)));
});
