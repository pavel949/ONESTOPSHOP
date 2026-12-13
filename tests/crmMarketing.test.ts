import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  lifecycle,
  tags,
  audience,
  attributed,
} from '../src/domain/crmMarketing';
test('client status survives a later loss and reflects repeated wins', () => {
  assert.equal(lifecycle([], false), 'Новый контакт');
  assert.equal(lifecycle([], true), 'Есть обращение');
  assert.equal(lifecycle(['lost'], true), 'Отказ');
  assert.equal(lifecycle(['lost', 'a'], true), 'В работе');
  assert.equal(lifecycle(['lost', 'won'], true), 'Клиент');
  assert.equal(lifecycle(['won', 'won', 'a'], true), 'Повторный клиент');
});
test('exact segment, canonical tags and unique registered recipients', () => {
  const filter = { status: 'Клиент', role: 'Агент', tag: 'vip' };
  const m = {
    uid: 'a',
    status: 'Клиент',
    roles: ['Агент'],
    tags: 'Vip, VIP; Пхукет',
    caseId: 'abc',
    name: 'A',
  };
  assert.deepEqual(tags(m.tags), ['vip', 'пхукет']);
  assert.deepEqual(
    audience(
      [
        m,
        m,
        { ...m, uid: '' },
        { ...m, uid: 'b', tags: 'vip2' },
        { ...m, uid: 'c', caseId: '' },
        { ...m, uid: 'd', roles: [] },
      ],
      filter,
    ),
    [m],
  );
});
test('only exact campaign attribution from valid touch', () => {
  const touch = 'inbox:spring:-:' + 'a'.repeat(32);
  assert.ok(attributed('spring', touch));
  assert.ok(!attributed('spr', touch));
  assert.ok(!attributed('spring', touch + '!'));
});
