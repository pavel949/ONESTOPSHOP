// Read-only. Never print identifiers, tokens, rule sources or upstream errors.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const root = new URL('../', import.meta.url);
function read(path) {
  if (!/^[\w.-]+(?:\/[\w.-]+)*$/.test(path) || path.split('/').includes('..')) throw Error();
  return readFileSync(new URL(path, root), 'utf8');
}

function signature(group, item) {
  const fields = item.fields.map(f => {
    if (!f.fieldPath || !['ASCENDING','DESCENDING','CONTAINS'].includes(f.order ?? f.arrayConfig)) throw Error();
    return [f.fieldPath, f.order ?? f.arrayConfig];
  });
  // Firestore appends the key field in the last sort direction automatically.
  const last = fields.at(-1);
  if (last?.[0] === '__name__' && last[1] === (fields.at(-2)?.[1] === 'DESCENDING' ? 'DESCENDING' : 'ASCENDING')) fields.pop();
  if (!group || !fields.length) throw Error();
  return JSON.stringify([group, item.queryScope ?? 'COLLECTION', item.apiScope ?? 'ANY_API', fields]);
}

// Only explicit, single-field index configurations. TTL and vector settings
// need separate checks and must never be reported as verified by this comparison.
function fieldModes(indexes, path, remote = false) {
  if (!Array.isArray(indexes)) throw Error();
  const modes = indexes.map(index => {
    if (!['COLLECTION','COLLECTION_GROUP'].includes(index.queryScope)) throw Error();
    if (!remote && Object.keys(index).some(k => !['queryScope','order','arrayConfig'].includes(k))) throw Error();
    if (remote && index.apiScope && index.apiScope !== 'ANY_API') throw Error();
    const fields = remote ? index.fields : [index];
    if (!Array.isArray(fields) || !fields.length || fields.length > 2) throw Error();
    const field = fields[0];
    if (remote && field.fieldPath !== path) throw Error();
    if (fields[1] && (fields[1].fieldPath !== '__name__' ||
        fields[1].order !== (field.order === 'DESCENDING' ? 'DESCENDING' : 'ASCENDING'))) throw Error();
    const mode = field.order ?? field.arrayConfig;
    if (field.order !== undefined ? !['ASCENDING','DESCENDING'].includes(field.order) ||
        field.arrayConfig !== undefined : field.arrayConfig !== 'CONTAINS') throw Error();
    return index.queryScope + ':' + mode;
  });
  if (new Set(modes).size !== modes.length) throw Error();
  return modes.sort();
}

function manifestOverrides(rows) {
  if (!Array.isArray(rows)) throw Error();
  const overrides = new Map();
  for (const row of rows) {
    if (Object.keys(row).some(k => !['collectionGroup','fieldPath','indexes'].includes(k))) throw Error();
    for (const key of [row.collectionGroup, row.fieldPath]) {
      if (typeof key !== 'string' || !/^[a-zA-Z_][a-zA-Z0-9_-]*$/.test(key)) throw Error();
    }
    const suffix = row.collectionGroup + '/fields/' + row.fieldPath;
    if (overrides.has(suffix)) throw Error();
    overrides.set(suffix, fieldModes(row.indexes, row.fieldPath));
  }
  return overrides;
}

export async function inspect(args, env, request = fetch, file = read) {
  const flags = new Map();
  for (let i = 0; i < args.length; i++) {
    const key = args[i];
    if (!['--config','--project','--database','--cloud'].includes(key) || flags.has(key)) throw Error();
    flags.set(key, key === '--cloud' ? true : args[++i]);
  }
  const project = flags.get('--project');
  const db = flags.get('--database');
  if (!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(project || '') ||
      !/^[a-z][a-z0-9-]{2,61}[a-z0-9]$/.test(db || '') ||
      (flags.has('--config') && !flags.get('--config'))) throw Error();
  const web = JSON.parse(file('firebase-applet-config.json'));
  const cfg = JSON.parse(file(flags.get('--config') || 'firebase.json'));
  const targets = [cfg.firestore].flat().filter(t => t?.database === db);
  const checks = {};
  const check = (label, ok) => { checks[label] = ok ? 'PASS' : 'FAIL'; };
  check('project', project === web.projectId && (!env.LEDGER_PROJECT_ID || env.LEDGER_PROJECT_ID === project));
  check('database', web.firestoreDatabaseId === db);
  check('cliTarget', targets.length === 1);
  const target = targets[0];
  const storage = cfg.storage ?? JSON.parse(file('firebase.json')).storage;
  const bucket = web.storageBucket;
  const selected = [storage].flat().filter(t => t?.rules && !t.target && (!t.bucket || t.bucket === bucket));
  check('storageTarget', selected.length === 1 && /^[a-z0-9][a-z0-9.-]+$/.test(bucket || ''));
  const rules = target?.rules && file(target.rules);
  const storageRules = selected[0]?.rules && file(selected[0].rules);
  check('rulesFiles', rules?.trim() && storageRules?.trim());
  let expected, overrides;
  if (target?.indexes) {
    const manifest = JSON.parse(file(target.indexes));
    expected = manifest.indexes.map(i => signature(i.collectionGroup, i)).sort();
    check('compositeManifest', new Set(expected).size === expected.length);
    if (manifest.fieldOverrides !== undefined) {
      try {
        overrides = manifestOverrides(manifest.fieldOverrides);
        check('fieldOverrides', true);
      } catch { check('fieldOverrides', false); }
    }
  } else checks.compositeManifest = 'BLOCKED';
  const cloud = flags.has('--cloud');
  const result = { mode: cloud ? 'cloud' : 'local', checks };
  if (!cloud) return result;
  const token = env.FIREBASE_AUDIT_ACCESS_TOKEN;
  if (Object.values(checks).includes('FAIL') || !token?.trim() || env.FIRESTORE_EMULATOR_HOST ||
      env.NODE_TLS_REJECT_UNAUTHORIZED === '0') {
    checks.remote = 'BLOCKED';
    return result;
  }
  const parent = 'projects/' + project;
  const database = parent + '/databases/' + db;
  async function get(api, path) {
    const res = await request('https://' + api + '.googleapis.com/v1/' + path, {
      method:'GET', redirect:'error', signal:AbortSignal.timeout(10000),
      headers:{Authorization:'Bearer ' + token, Accept:'application/json'},
    });
    if (res.status !== 200) throw Error();
    return res.json();
  }
  async function list(api, path, key) {
    const rows = [];
    let page = '';
    for (let n = 0; n < 100; n++) {
      const body = await get(api, path + (page ? '?pageToken=' + encodeURIComponent(page) : ''));
      if (body[key] !== undefined && !Array.isArray(body[key])) throw Error();
      rows.push(...(body[key] ?? []));
      if (!body.nextPageToken) return rows;
      page = body.nextPageToken;
    }
    throw Error();
  }
  async function verify(label, fn) {
    try { check(label, await fn()); } catch { checks[label] = 'BLOCKED'; }
  }
  await verify('remoteDatabase', async () => {
    const actual = await get('firestore', database);
    return actual.name === database && actual.type === 'FIRESTORE_NATIVE';
  });
  let indexes;
  await verify('readyCompositeIndexes', async () => {
    indexes = await list('firestore', database + '/collectionGroups/-/indexes', 'indexes');
    return indexes.every(i => i.state === 'READY');
  });
  if (expected) await verify('compositeParity', async () => {
    const prefix = database + '/collectionGroups/';
    const actual = indexes.map(i => {
      if (!i.name.startsWith(prefix)) throw Error();
      const parts = i.name.slice(prefix.length).split('/');
      if (parts.length !== 3 || parts[1] !== 'indexes') throw Error();
      return signature(parts[0], i);
    }).sort();
    return JSON.stringify(expected) === JSON.stringify(actual);
  });
  if (overrides?.size) await verify('declaredFieldParity', async () => {
    for (const [suffix, modes] of overrides) {
      const name = database + '/collectionGroups/' + suffix;
      const field = await get('firestore', name);
      const config = field.indexConfig;
      if (field.name !== name || !config || config.usesAncestorConfig || config.reverting ||
          field.ttlConfig || config.indexes?.some(i => i.state !== 'READY')) return false;
      const actual = fieldModes(config.indexes ?? [], suffix.split('/').at(-1), true);
      if (JSON.stringify(actual) !== JSON.stringify(modes)) return false;
    }
    return true;
  });
  let releases;
  try { releases = await list('firebaserules', parent + '/releases', 'releases'); } catch { /* blocked below */ }
  for (const [label, service, source] of [
    ['publishedFirestore', 'cloud.firestore/' + db, rules],
    ['publishedStorage', 'firebase.storage/' + bucket, storageRules],
  ]) {
    await verify(label, async () => {
      const release = releases.find(r => r.name === parent + '/releases/' + service);
      if (!release) return false;
      const name = release.rulesetName;
      if (!name.startsWith(parent + '/rulesets/') || !/^[\w-]+$/.test(name.split('/rulesets/')[1]) || name.split('/').length !== 4) return false;
      const active = await get('firebaserules', name);
      const files = active.source.files;
      return active.name === name && files.length === 1 && files[0].content.replaceAll('\r\n','\n') === source.replaceAll('\r\n','\n');
    });
  }
  return result;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const args = process.argv.slice(2);
    if (args.length === 2 && args[0] === '--config' && args[1] === 'firebase.target.json') {
      // Defaults are local only. Remote inspection always needs an explicit target.
      const web = JSON.parse(read('firebase-applet-config.json'));
      args.push('--project', web.projectId, '--database', web.firestoreDatabaseId);
    }
    const result = await inspect(args, process.env);
    console.log(JSON.stringify(result));
    if (Object.values(result.checks).some(v => v !== 'PASS')) process.exitCode = 1;
  } catch {
    console.error('Invalid arguments or configuration. Required: --project ID --database ID [--config FILE] [--cloud]');
    process.exitCode = 2;
  }
}
