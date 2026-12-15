import { it } from 'node:test';
import assert from 'node:assert/strict';
import { activeAssistanceRequests } from '../src/domain/crmRequests';

it('CRM active assistance excludes resolved, cancelled and other customers’ cases', () => {
  const statuses = ['new', 'dispatched', 'on_site', 'resolved', 'cancelled'] as const;
  const requests = ['a', 'b'].flatMap((userId) => statuses.map((status) => ({ userId, status })));
  assert.deepEqual(activeAssistanceRequests(requests, 'a'), requests.slice(0, 3));
  assert.deepEqual(activeAssistanceRequests(requests, 'c'), []);
});

import { staySummary } from '../src/domain/crmRequests';

it('stay enquiry preserves dates across year boundaries without implying confirmation', () => {
  const row = {enquiryType:'booking_inquiry',unitName:'D201',checkInDate:'2031-12-30',checkOutDate:'2032-01-02',guests:3} as const
  assert.equal(staySummary(row),'D201 · Заезд 2031-12-30 · Выезд 2032-01-02 · Ночей 3 · Гостей 3')
  assert.match(staySummary(row,(_,en)=>en),/Nights 3 · Guests 3/)
  assert.doesNotMatch(staySummary({...row,checkInDate:'2031-02-29'}),/Ночей/)
  assert.doesNotMatch(staySummary({...row,checkOutDate:row.checkInDate}),/Ночей/)
  assert.equal(staySummary({...row,enquiryType:'service_enquiry'}),'')
})
