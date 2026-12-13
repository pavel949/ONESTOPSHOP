import test from 'node:test';
import assert from 'node:assert/strict';
import { attribution } from '../src/domain/attribution';
import { sanitizeEvent } from '../server/analytics';
test('Campaign and referral survive navigation and match the event click, no raw contact strings', () => {
  const store = new Map<string, string>();
  Object.assign(globalThis, {
    window: {},
    location: {
      search:
        '?utm_source=partner&utm_campaign=winter&ref=tour7&email=guest@example.test',
    },
    sessionStorage: {
      getItem: (k: string) => store.get(k),
      setItem: (k: string, v: string) => store.set(k, v),
    },
  });
  try {
    const touch = attribution().touch!;
    assert.match(touch, /^partner:winter:tour7:[a-f0-9]{32}$/);
    location.search = '';
    assert.equal(attribution().touch, touch);
    const click = touch.split(':')[3];
    assert.equal(
      sanitizeEvent({
        name: 'tab_view',
        sessionId: 'session82',
        props: { click },
      })?.props.click,
      click,
    );
  } finally {
    for (const k of ['window', 'location', 'sessionStorage'])
      Reflect.deleteProperty(globalThis, k);
  }
});
