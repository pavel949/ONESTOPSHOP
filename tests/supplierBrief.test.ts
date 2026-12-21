import {test} from 'node:test'
import assert from 'node:assert/strict'
import {supplierBrief,initialProduct} from '../src/domain/supplierBrief'
const row={enquiryType:'experience_enquiry' as const,subjectTitle:'Table request · PRIVATE',message:'PRIVATE',userId:'PRIVATE',clientEmail:'PRIVATE@example.com',unitName:'PRIVATE',note:'PRIVATE',partnerId:'PRIVATE',amount:785643,guests:3,checkInDate:'2030-02-02',checkOutDate:'2030-02-05'}
test('supplier request discloses only fixed product, dates and party in both languages',()=>{
 assert.equal(initialProduct(row),'table')
 for(const lang of ['th','en'] as const){
  const text=supplierBrief(row,'villa2',lang)
  assert.doesNotMatch(text,/PRIVATE|785643/)
  assert.match(text,/2030-02-02 – 2030-02-05/)
  assert.match(text,/: 3\n/)
  assert.match(text,/THB/)
  assert.match(text,lang==='th'?/อย่าเพิ่งจอง/:/do not book yet/)
 }
})
test('invalid dates, reversed range and malformed party never leave the preview',()=>{
 assert.doesNotMatch(supplierBrief({...row,checkInDate:'2030-02-30',guests:-10},'car','th'),/2030|-10/)
 assert.doesNotMatch(supplierBrief({...row,checkOutDate:'2030-01-01'},'service','en'),/2030-01-01/)
})
