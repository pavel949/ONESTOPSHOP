import { it } from 'node:test';
import assert from 'node:assert/strict';
import { activeAssistanceRequests } from '../src/domain/crmRequests';

it('CRM active assistance excludes resolved, cancelled and other customers’ cases', () => {
  const statuses = ['new', 'dispatched', 'on_site', 'resolved', 'cancelled'] as const;
  const requests = ['a', 'b'].flatMap((userId) => statuses.map((status) => ({ userId, status })));
  assert.deepEqual(activeAssistanceRequests(requests, 'a'), requests.slice(0, 3));
  assert.deepEqual(activeAssistanceRequests(requests, 'c'), []);
});
