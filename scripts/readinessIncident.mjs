// Only fixed public-safe messages leave the runner. Never include endpoint data or error bodies.
import { pathToFileURL } from 'node:url';

const title = '[Operations] Readiness check failed';
const marker = '<!-- onestopshop:readiness-monitor:v1 -->';
const bot = 'github-actions[bot]';

export async function updateIncident(state, repository, token, send = fetch) {
  if (
    !['down', 'up'].includes(state) ||
    !/^[\w.-]+\/[\w.-]+$/.test(repository || '') ||
    repository.split('/').some((part) => /^\.+$/.test(part)) ||
    !token
  )
    throw Error('Invalid monitor configuration');
  const base = 'https://api.github.com/repos/' + repository + '/issues';
  async function api(path, method = 'GET', body) {
    const response = await send(base + path, {
      method,
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
      headers: {
        Authorization: 'Bearer ' + token,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json',
        'X-GitHub-Api-Version': '2022-11-28',
      },
      body: body && JSON.stringify(body),
    });
    if (!response.ok) throw Error('Issue API failed');
    return response.json();
  }

  for (let page = 1; page <= 10; page++) {
    const rows = await api('?state=open&creator=github-actions%5Bbot%5D&per_page=100&page=' + page);
    if (!Array.isArray(rows)) throw Error('Invalid issue list');
    const active = rows.find(
      (row) =>
        !row.pull_request &&
        row.user?.login === bot &&
        row.title === title &&
        typeof row.body === 'string' &&
        row.body.startsWith(marker),
    );
    if (active) {
      if (state === 'down') return 'already_open';
      if (!Number.isSafeInteger(active.number) || active.number < 1) throw Error('Invalid issue');
      // A single PATCH both publishes recovery and closes the outstanding incident.
      const result = await api('/' + active.number, 'PATCH', {
        state: 'closed',
        state_reason: 'completed',
        title: '[Operations] Readiness restored',
        body:
          marker +
          '\nThe automated readiness checks have recovered. Confirm business operations and record the incident review.',
      });
      if (result?.state !== 'closed') throw Error('Recovery not confirmed');
      return 'restored';
    }
    if (rows.length < 100) {
      if (state === 'up') return 'healthy';
      const result = await api('', 'POST', {
        title,
        body:
          marker +
          '\nAutomated availability checks failed twice. Review the Readiness monitor run and follow docs/commercial-launch-audit/38-READINESS.md. Keep this issue open until automatic recovery.',
      });
      if (result?.state !== 'open') throw Error('Alert not confirmed');
      return 'opened';
    }
  }
  throw Error('Issue search limit reached');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    console.log(
      await updateIncident(process.env.PROBE_STATE, process.env.GITHUB_REPOSITORY, process.env.GITHUB_TOKEN),
    );
  } catch {
    console.error('Readiness notification failed. Check issue permissions and delivery.');
    process.exitCode = 1;
  }
}
