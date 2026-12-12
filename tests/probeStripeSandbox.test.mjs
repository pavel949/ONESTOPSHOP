import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { probe, events } from '../scripts/probeStripeSandbox.mjs';

const args = ['--read-test-webhook'];
const env = {
  STRIPE_SANDBOX_READ_KEY: 'rk_test_' + randomBytes(16).toString('hex'),
  STRIPE_SANDBOX_WEBHOOK_ID: 'we_synthetic',
  APP_URL: 'https://staging.example.test',
};
const endpoint = {
  object: 'webhook_endpoint', id: env.STRIPE_SANDBOX_WEBHOOK_ID,
  livemode: false, status: 'enabled', url: env.APP_URL + '/api/stripe/webhook', enabled_events: [...events],
};
const run = patch => probe(args, env, async () => ({status: 200, json: async () => ({...endpoint, ...patch})}));

test('explicit consent, test-only restricted credentials and safe transport required before any I/O', async () => {
  let calls = 0;
  const spy = () => { calls++; };
  for (const argv of [[], ['--live'], [...args, '--verbose']]) assert.match(await probe(argv, env, spy), /^BLOCKED/);
  for (const patch of [
    {STRIPE_SANDBOX_READ_KEY: 'rk_live_' + 'x'.repeat(23)},
    {STRIPE_SANDBOX_READ_KEY: 'sk_test_' + 'x'.repeat(23)},
    {STRIPE_SANDBOX_READ_KEY: '', STRIPE_SECRET_KEY: env.STRIPE_SANDBOX_READ_KEY},
    {STRIPE_SANDBOX_WEBHOOK_ID: 'we_foo/other'}, {APP_URL: 'http://bad.test'},
    {APP_URL: 'https://user@bad.test'}, {APP_URL: 'https://bad.test/path'},
    {NODE_TLS_REJECT_UNAUTHORIZED:'0'}, {NODE_DEBUG:'http'}, {NODE_USE_ENV_PROXY:'1'},
  ]) assert.match(await probe(args, {...env, ...patch}, spy), /^BLOCKED/);
  assert.equal(calls, 0);
});

test('one authenticated GET to the fixed Stripe host, no redirects, no request body', async () => {
  const calls = [];
  const result = await probe(args, env, async (url, options) => {
    calls.push([url, options]);
    return {status:200, json:async () => endpoint};
  });
  assert.match(result, /^PASS/);
  assert.equal(calls.length, 1);
  const [[url, options]] = calls;
  assert.equal(url, 'https://api.stripe.com/v1/webhook_endpoints/we_synthetic');
  assert.equal(options.method, 'GET');
  assert.equal(options.body, undefined);
  assert.equal(options.redirect, 'error');
  assert.equal(options.cache, 'no-store');
  assert.ok(options.signal instanceof AbortSignal);
  assert.ok(options.headers.Authorization === 'Bearer ' + env.STRIPE_SANDBOX_READ_KEY);
});

test('requires test mode, matching id, exact active destination and full subscriptions', async () => {
  for (const patch of [
    {livemode:true}, {livemode:null}, {id:'we_other'}, {object:'account'}, {status:'disabled'},
    {url:endpoint.url + '?changed'}, {enabled_events:null}, {enabled_events:['charge.refunded']},
  ]) assert.match(await run(patch), /^FAIL/);
  assert.match(await run({enabled_events:['*']}), /^PASS/);
  assert.match(await run({enabled_events:events.slice(1)}), /^FAIL missing subscriptions: checkout.session.completed$/);
});

test('no error payload, URL, credential or provider response is surfaced', async () => {
  const marker = env.STRIPE_SANDBOX_READ_KEY;
  for (const transport of [
    async () => { throw Error(marker); },
    async () => ({status:403, json:async () => marker}),
    async () => ({status:200, json:async () => { throw Error(marker); }}),
    async () => ({status:200, json:async () => ({...endpoint, url: marker})}),
  ]) {
    const result = await probe(args, env, transport);
    assert.match(result, /^FAIL/);
    assert.ok(!result.includes(marker));
  }
});
