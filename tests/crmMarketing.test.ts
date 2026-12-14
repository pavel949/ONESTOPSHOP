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

import {allowInboxOffer} from '../src/domain/crmMarketing';
test('inbox delivery fails closed after unsubscribe, re-opt-in, region mismatch, revision change or lost consent',()=>{
  const consent={seconds:300,nanoseconds:20};
  const expected={uid:'a',rev:2,consent};
  const opt={enabled:true,updated:consent};
  const source={userId:'a',destinationId:'phuket'};
  const approved={state:'active',rev:2,destinationId:'phuket'};
  assert.ok(allowInboxOffer(expected,opt,source,approved));
  for(const v of [undefined,{enabled:true},{...opt,enabled:false},
    {...opt,updated:{...consent,nanoseconds:21}}]){
    assert.equal(allowInboxOffer(expected,v,source,approved),false);
  }
  assert.ok(!allowInboxOffer(expected,opt,{...source,userId:'b'},approved));
  assert.ok(!allowInboxOffer(expected,opt,{...source,destinationId:'bali'},approved));
  assert.ok(!allowInboxOffer(expected,opt,source,{...approved,rev:3}));
  assert.ok(!allowInboxOffer(expected,opt,source,{...approved,state:'closed'}));
});
