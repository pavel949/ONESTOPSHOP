import test from 'node:test';
import assert from 'node:assert/strict';
import {allowed,overdue,updateDeadline,type CaseRow} from '../src/domain/resolution';
const c:CaseRow={id:'case',destination:'phuket',issue:'housing',outcome:'refund',source:'',title:'test',creator:'guest',members:['guest','provider'],stage:'review',version:1,updated:0,assigned:'staff',mediated:true,author:'',proposal:'',amount:'',currency:'THB'};
test('only assigned non-participant staff can commit an update',()=>{
  assert.ok(allowed(c,'staff',true).includes('schedule'));
  for(const uid of ['guest','provider','other'])assert.ok(!allowed(c,uid,true).includes('schedule'));
  assert.ok(!allowed(c,'staff',false).includes('schedule'));
  assert.ok(!allowed({...c,stage:'closed'},'staff',true).includes('schedule'));
});
test('no guessed deadline, invalid durations rejected, boundary and closed state respected',()=>{
  for(const h of [0,-1,721,NaN,null,Infinity,'24',0.5])assert.equal(updateDeadline(h,0),undefined);
  assert.equal(updateDeadline(720,0),30*24*3600000);
  assert.equal(overdue(c),false);
  const scheduled={...c,nextUpdateAt:updateDeadline(1,0)};
  assert.equal(overdue(scheduled,3599999),false);
  assert.equal(overdue(scheduled,3600000),true);
  assert.equal(overdue({...scheduled,stage:'done'},3600001),false);
});
