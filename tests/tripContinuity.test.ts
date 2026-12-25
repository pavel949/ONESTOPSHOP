import assert from 'node:assert/strict';
import {test} from 'node:test';
import {AIRPORT_REQUEST_SERVICE_ID, isAirportRequest, tripDateLabel} from '../src/domain/tripContinuity';

const enquiry={id:'enquiry',userId:'guest',destinationId:'phuket',enquiryType:'service_enquiry' as const,
  serviceId:AIRPORT_REQUEST_SERVICE_ID,subjectTitle:'Transport',status:'new' as const};
test('recognizes existing HKT transfer requests',()=>{
  assert.equal(isAirportRequest(enquiry),true);
  assert.equal(isAirportRequest({...enquiry,serviceId:undefined,subjectTitle:'Трансфер · HKT → Bangtao'}),true);
  assert.equal(isAirportRequest({...enquiry,serviceId:undefined,subjectTitle:'Transfer · Bangtao → HKT'}),true);
  assert.equal(isAirportRequest({...enquiry,serviceId:undefined,subjectTitle:'Transfer · Other route'}),false);
});

test('presents a local calendar date without a day shift or invented invalid dates',()=>{
  assert.match(tripDateLabel('2030-07-04','ru'),/^4 июл/u);
  assert.match(tripDateLabel('2030-07-04','en'),/Jul.*4.*2030/u);
  assert.equal(tripDateLabel('2030-02-30','en'),'');
  assert.equal(tripDateLabel(undefined,'en'),'');
});
