import { readFileSync, mkdtempSync, cpSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import {checkMarket,readRails,preserveRails} from './market-accept.mjs';
import { sourceId } from './release.mjs';
import assert from 'node:assert/strict';

const json = file => JSON.parse(readFileSync(file, 'utf8'));
const { projectId, firestoreDatabaseId, storageBucket } = json('firebase-applet-config.json');
const cfg = json('firebase.target.json').firestore;
assert.equal(cfg.database, firestoreDatabaseId);
assert.match(cfg.database, /^[a-z][a-z0-9-]+$/);
assert.equal(cfg.rules, 'firestore.rules');
const content = readFileSync(cfg.rules, 'utf8');
const id = sourceId();
assert.ok(readFileSync('dist/index.html','utf8').includes(id));
assert.ok(readFileSync('dist/server.cjs','utf8').includes(id));
const dir = (process.argv[2] === '--check' && process.env.OSS_STAGE) || mkdtempSync(join(tmpdir(), 'oss-release-'));
cpSync('dist', join(dir,'dist'), {recursive:true});
cpSync('scripts/container-start.mjs',join(dir,'container-start.mjs'));
for (const file of ['package.json','package-lock.json']) cpSync(file, join(dir,file));
writeFileSync(join(dir,'Dockerfile'), `FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends poppler-utils ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --chown=node:node package*.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY --chown=node:node dist ./dist
COPY --chown=node:node container-start.mjs ./
ENV NODE_ENV=production
ENV LIFESTYLE_CMS_ENABLED=true
USER node
RUN node container-start.mjs
CMD ["node","dist/server.cjs"]
`);
console.log('Checked build', id, projectId, cfg.database);
if (process.argv[2] === '--check') process.exit(0);
assert.equal(process.argv[2], '--publish');
const { PROJECT, REGION, SERVICE, GITHUB_SHA } = process.env;
assert.equal(PROJECT, projectId);
for (const key of [REGION,SERVICE]) assert.match(key, /^[a-z][a-z0-9-]+$/);
assert.match(GITHUB_SHA, /^[a-f0-9]{40}$/);
const run = (...args) => JSON.parse(execFileSync('gcloud',
  ['run', ...args, '--project',PROJECT,'--region',REGION,'--quiet','--format=json'],
  {encoding:'utf8',stdio:['ignore','pipe','inherit']}));
const describe = () => run('services','describe',SERVICE).status;
const base = 'projects/'+PROJECT;
const release = base+'/releases/cloud.firestore/'+cfg.database;
async function api(path, method='GET', body) {
  assert.ok(path.startsWith(base+'/'));
  const token = execFileSync('gcloud',['auth','print-access-token'],{encoding:'utf8'}).trim();
  const res = await fetch('https://firebaserules.googleapis.com/v1/'+path,{
    method, headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
    body:JSON.stringify(body),signal:AbortSignal.timeout(30000)
  });
  if (!res.ok) throw Error(method+' '+path+' HTTP '+res.status);
  return res.json();
}
const current = async () => (await api(release)).rulesetName;
const matches = async name => {
  const files = (await api(name)).source.files;
  return files.length===1 && files[0].content===content;
};
const setRules = name => api(release,'PATCH',{release:{name:release,rulesetName:name}});
// Storage releases are separate. Refuse to switch traffic under unverified rules.
async function verifyStorage() {
  assert.match(storageBucket, /^[a-z0-9.-]+$/);
  const name = (await api(base+'/releases/firebase.storage/'+storageBucket)).rulesetName;
  const files = (await api(name)).source.files;
  assert.ok(files.length===1 && files[0].content===readFileSync('storage.rules','utf8'),
    'Publish reviewed Storage rules for the configured bucket before switching traffic');
}
await verifyStorage();
const before = describe();
const old = before.traffic.find(t=>t.percent===100)?.revisionName;
assert.ok(old,'Expected one live revision');
const previous = await current();
const next = await matches(previous) ? previous : (await api(base+'/rulesets','POST',
  {source:{files:[{name:cfg.rules,content}]}})).name;
console.log('Rollback targets',old,previous);
const tag='candidate';
run('deploy',SERVICE,'--source',dir,'--no-traffic','--tag',tag,'--labels','commit-sha='+GITHUB_SHA);
const candidate = describe().traffic.find(t=>t.tag===tag);
assert.ok(candidate?.revisionName && candidate.url);
const preflight=await checkMarket(candidate.url,id,'',fetch,candidate.revisionName);
preserveRails(await readRails(before.url),preflight);
const traffic = revision => run('services','update-traffic',SERVICE,'--to-revisions',revision+'=100');
assert.equal(await current(),previous);
assert.ok(describe().traffic.some(t=>t.percent===100 && t.revisionName===old));
try {
  if (next!==previous) await setRules(next);
  assert.ok(await matches(await current()));
  if (process.env.GITHUB_ACTIONS==='true') execFileSync('bash',['scripts/require-ci.sh'],{stdio:'inherit'});
  const latest=describe().traffic;
  assert.ok(latest.some(t=>t.percent===100&&t.revisionName===old),'Live revision changed');
  assert.ok(latest.some(t=>t.tag===tag&&t.revisionName===candidate.revisionName),'Candidate tag moved');
  traffic(candidate.revisionName);
  const served=await checkMarket(before.url,id,'',fetch,candidate.revisionName);
  preserveRails(preflight,served);
  assert.ok(await matches(await current()));
  await verifyStorage();
  console.log('Verified client, API and active Firestore rules',id);
} catch (error) {
  const live = describe().traffic.find(t=>t.percent===100)?.revisionName;
  if (live===candidate.revisionName) traffic(old);
  else assert.equal(live,old,'Concurrent release, inspect manually');
  if (next!==previous && await current()===next) await setRules(previous);
  throw error;
}
