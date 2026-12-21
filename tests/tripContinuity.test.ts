import assert from 'node:assert/strict';
import {test} from 'node:test';
import {AIRPORT_REQUEST_SERVICE_ID, forPhuketTrip, isAirportRequest, layantaraArrival, tripDateLabel} from '../src/domain/tripContinuity';

const now=new Date('2030-07-02T18:00Z'); // already 3 July in Phuket
const booking={
  id:'stay_qa',userId:'guest',destinationId:'phuket',stayId:'layantara-villa-resort',
  status:'active' as const,checkInDate:'2030-07-04',guestsCount:4,
};
test('pre-fills only the guest’s confirmed, upcoming Layantara stay, without rounding passenger counts',()=>{
  assert.deepEqual(layantaraArrival(booking,'guest','phuket',now),{arrival:'2030-07-04',people:4});
  assert.equal(layantaraArrival(booking,'other','phuket',now),undefined);
  assert.equal(layantaraArrival(booking,undefined,'phuket',now),undefined);
  assert.equal(layantaraArrival(booking,'guest','bali',now),undefined);
  for(const change of [{status:'pending' as const},{status:'cancelled' as const},{calendarDecision:'unavailable' as const},
    {checkInDate:'2030-07-02'},{checkInDate:'2030-02-31'},{guestsCount:9},{guestsCount:2.5},{stayId:'unrelated'}]){
    assert.equal(layantaraArrival({...booking,...change},'guest','phuket',now),undefined);
  }
});
const enquiry={id:'enquiry',userId:'guest',destinationId:'phuket',enquiryType:'service_enquiry' as const,
  serviceId:AIRPORT_REQUEST_SERVICE_ID,subjectTitle:'Transport',status:'new' as const,relatedBookingId:booking.id};
test('projects only owned records in the selected city and recognizes existing HKT transfer requests',()=>{
  assert.equal(isAirportRequest(enquiry),true);
  assert.equal(isAirportRequest({...enquiry,serviceId:undefined,subjectTitle:'Трансфер · HKT → Bangtao'}),true);
  assert.equal(isAirportRequest({...enquiry,serviceId:undefined,subjectTitle:'Transfer · Bangtao → HKT'}),true);
  assert.equal(isAirportRequest({...enquiry,serviceId:undefined,subjectTitle:'Transfer · Other route'}),false);
  const rows=[enquiry,{...enquiry,id:'hidden',userId:'stranger'},{...enquiry,id:'bali',destinationId:'bali'},
    {...enquiry,id:'villa',enquiryType:'booking_inquiry' as const,propertyId:'layantara-villa-resort'}];
  const tickets=[{id:'ticket',userId:'guest',destinationId:'phuket',relatedBookingId:booking.id,category:'airport_transfer',status:'assigned' as const}];
  const trip=forPhuketTrip(rows,tickets,'guest','phuket');
  assert.deepEqual(trip.stays.map(r=>r.id),['villa']);
  assert.deepEqual(trip.transfers.map(r=>r.id),['enquiry']);
  assert.deepEqual(trip.tickets.map(r=>r.id),['ticket']);
  assert.deepEqual(forPhuketTrip(rows,tickets,'guest','bali'),{stays:[],transfers:[],tickets:[]});
});

test('presents a local calendar date without a day shift or invented invalid dates',()=>{
  assert.match(tripDateLabel('2030-07-04','ru'),/^4 июл/u);
  assert.match(tripDateLabel('2030-07-04','en'),/Jul.*4.*2030/u);
  assert.equal(tripDateLabel('2030-02-30','en'),'');
  assert.equal(tripDateLabel(undefined,'en'),'');
});
