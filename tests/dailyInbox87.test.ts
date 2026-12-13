import { test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import DailyInbox from '../src/components/DailyInbox';
import { dailyInbox } from '../src/domain/dailyInbox';
import type { CustomerEnquiry } from '../src/types';

const item: CustomerEnquiry = {
  id: 'a',
  userId: 'client',
  destinationId: 'phuket',
  enquiryType: 'service_enquiry',
  subjectTitle: 'Аренда',
  clientName: 'Тест',
  clientEmail: 'qa@example.test',
  clientPhone: '+00 123-456',
  message: 'Автомобиль',
  status: 'new',
  recipientEmail: '',
  recipientWhatsApp: '',
  createdAtText: '2026-01-01',
};
const rows: CustomerEnquiry[] = [
  item,
  { ...item, id: 'b', urgency: 'urgent', createdAtText: '2026-01-05' },
  { ...item, id: 'd', status: 'closed', subjectTitle: 'closed' },
  {
    ...item,
    id: 'c',
    status: 'scheduled',
    messages: [
      {
        senderRole: 'client',
        senderName: 'Test',
        text: 'Где?',
        sentAtText: '2026-01-04',
      },
    ],
  },
  { ...item, id: 'e', destinationId: 'samui', subjectTitle: 'secret' },
  {
    ...item,
    id: 'f',
    status: 'scheduled',
    messages: [
      {
        senderRole: 'admin',
        senderName: 'Test',
        text: 'Здесь',
        sentAtText: '2026-01-04',
      },
    ],
  },
];
test('Daily inbox prioritises urgent messages, preserves scheduled follow-up and isolates regions', () => {
  assert.deepEqual(
    dailyInbox(rows, 'phuket').map((x) => x.row.id),
    ['b', 'a', 'c'],
  );
  assert.deepEqual(
    dailyInbox(rows, 'phuket', 'где').map((x) => x.row.id),
    ['c'],
  );
  assert.deepEqual(
    dailyInbox(rows, 'phuket', '+00 (123) 456', true).map((x) => x.row.id),
    ['b'],
  );
});
test('Admin overview renders only pending threads in scope and hides reply controls without callback', () => {
  const render = (reply?: () => Promise<void>) =>
    renderToStaticMarkup(
      React.createElement(DailyInbox, {
        rows,
        destination: 'phuket',
        open: () => {},
        reply,
      }),
    );
  assert.doesNotMatch(render(), /secret|closed|Ответить клиенту/);
  assert.equal(render(async () => {}).match(/Ответить клиенту/g)?.length, 3);
});
