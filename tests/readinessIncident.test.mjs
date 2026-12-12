import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { updateIncident } from '../scripts/readinessIncident.mjs';

const repo = 'sample/ONESTOPSHOP';
const token = randomUUID();
const url = 'https://api.github.com/repos/' + repo + '/issues';
const json = (data) => Response.json(data);
test('one open incident per outage, no initial recovery, no duplicate notifications, closure on recovery', async () => {
  const calls = [];
  let active;
  const api = async (path, options) => {
    assert.equal(options.redirect, 'error');
    assert.ok(options.signal instanceof AbortSignal);
    assert.ok(options.headers.Authorization === 'Bearer ' + token);
    assert.ok(!path.includes(token) && !(options.body || '').includes(token));
    if (options.method === 'GET') {
      assert.ok(path.startsWith(url + '?state=open&creator=github-actions%5Bbot%5D'));
      return json(active ? [active] : []);
    }
    calls.push(options.method);
    if (options.method === 'POST') {
      assert.equal(path, url);
      active = {
        ...JSON.parse(options.body),
        number: 19,
        user: { login: 'github-actions[bot]' },
        state: 'open',
      };
      return json(active);
    }
    assert.equal(path, url + '/19');
    const patch = JSON.parse(options.body);
    assert.equal(patch.state, 'closed');
    assert.match(patch.title, /restored/);
    active = undefined;
    return json(patch);
  };
  const notify = (state) => updateIncident(state, repo, token, api);
  assert.equal(await notify('up'), 'healthy');
  assert.equal(await notify('down'), 'opened');
  assert.equal(await notify('down'), 'already_open');
  assert.equal(await notify('up'), 'restored');
  assert.equal(await notify('up'), 'healthy');
  assert.equal(await notify('down'), 'opened');
  assert.deepEqual(calls, ['POST', 'PATCH', 'POST']);
});
test('looks beyond page one, ignores user-created copies and pull requests', async () => {
  const candidate = {
    title: '[Operations] Readiness check failed',
    body: '<!-- onestopshop:readiness-monitor:v1 -->',
    number: 3,
    user: { login: 'github-actions[bot]' },
  };
  const api = async (path, options) => {
    assert.equal(options.method, 'GET');
    if (path.endsWith('&page=1')) return json(Array(100).fill({ title: 'unrelated' }));
    assert.ok(path.endsWith('&page=2'));
    return json([
      { ...candidate, user: { login: 'other' } },
      { ...candidate, pull_request: {} },
    ]);
  };
  assert.equal(await updateIncident('up', repo, token, api), 'healthy');
});
test('blocks invalid targets, missing credentials and invalid states before sending', async () => {
  let contacted = false;
  for (const [state, name, key] of [
    ['other', repo, token],
    ['down', '../other', token],
    ['down', repo, ''],
    ['up', undefined, token],
  ]) {
    await assert.rejects(
      updateIncident(state, name, key, () => {
        contacted = true;
      }),
      /Invalid monitor/,
    );
  }
  assert.equal(contacted, false);
});
test('refuses to acknowledge errors or missing delivery confirmation', async () => {
  await assert.rejects(
    updateIncident('down', repo, token, async () => new Response(token, { status: 403 })),
    /Issue API failed/,
  );
  await assert.rejects(
    updateIncident('down', repo, token, async () => json({})),
    /Invalid issue list/,
  );
  await assert.rejects(
    updateIncident('down', repo, token, async (_, options) => json(options.method === 'GET' ? [] : {})),
    /Alert not confirmed/,
  );
});
