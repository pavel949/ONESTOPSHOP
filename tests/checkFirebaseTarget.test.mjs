import test from 'node:test';
import assert from 'node:assert/strict';
import { inspect } from '../scripts/checkFirebaseTarget.mjs';

const base = ['--project','demo-check','--database','named-db','--config','firebase.target.json'];
const token = 'synthetic-private-value';
const db = 'projects/demo-check/databases/named-db';
function fixture() {
  const files = {
    'firebase-applet-config.json': {projectId:'demo-check',firestoreDatabaseId:'named-db',storageBucket:'demo-check.appspot.com'},
    'firebase.target.json': {firestore:[{database:'named-db',rules:'firestore.rules',indexes:'index.json'}],storage:{rules:'storage.rules'}},
    'index.json': {indexes:[{collectionGroup:'orders',fields:[{fieldPath:'state',order:'ASCENDING'},{fieldPath:'at',order:'DESCENDING'}]}]},
    'firestore.rules': 'synthetic firestore rules',
    'storage.rules': 'synthetic storage rules',
  };
  const calls = [];
  const responses = {
    [db]:{name:db,type:'FIRESTORE_NATIVE'},
    [db+'/collectionGroups/-/indexes']:{nextPageToken:'next'},
    [db+'/collectionGroups/-/indexes?pageToken=next']:{indexes:[{name:db+'/collectionGroups/orders/indexes/test',state:'READY',
      fields:[...files['index.json'].indexes[0].fields,{fieldPath:'__name__',order:'DESCENDING'}]}]},
    'projects/demo-check/releases':{releases:['cloud.firestore/named-db','firebase.storage/demo-check.appspot.com'].map((v,i)=>({
      name:'projects/demo-check/releases/'+v,rulesetName:'projects/demo-check/rulesets/r'+i,
    }))},
  };
  for (const [i,path] of ['firestore.rules','storage.rules'].entries()) {
    const name='projects/demo-check/rulesets/r'+i;
    responses[name]={name,source:{files:[{content:files[path]}]}};
  }
  const run = (args=[...base,'--cloud'],env={FIREBASE_AUDIT_ACCESS_TOKEN:token})=>inspect(args,env,async (url, options)=>{
    calls.push([url,options]);
    const body=responses[url.split('/v1/')[1]];
    if(!body) throw Error(token);
    return {status:200,json:async()=>body};
  }, path=>typeof files[path]==='string'?files[path]:JSON.stringify(files[path]));
  return {run,files,calls,responses,index:responses[db+'/collectionGroups/-/indexes?pageToken=next'].indexes[0]};
}

test('requires explicit named target and performs no requests by default',async()=>{
  const {run,calls}=fixture();
  await assert.rejects(run([]));
  await assert.rejects(run(['--project','demo-check','--database','(default)']));
  assert.equal((await run(base)).mode,'local');
  assert.equal((await run(undefined,{})).checks.remote,'BLOCKED');
  assert.equal(calls.length,0);
});
test('target mismatch stops before any API request',async()=>{
  const {run,files,calls}=fixture();
  files['firebase-applet-config.json'].projectId='other-project';
  assert.equal((await run()).checks.project,'FAIL');
  assert.equal(calls.length,0);
});
test('compares both releases and paginated indexes, GET only, no values in logs',async()=>{
  const {run,calls}=fixture();
  const result=await run();
  assert.ok(Object.values(result.checks).every(x=>x==='PASS'));
  assert.equal(calls.length,6);
  for(const [url,opts] of calls){
    assert.match(url,/^https:\/\/(firestore|firebaserules)\.googleapis\.com\/v1\//);
    assert.equal(opts.method,'GET');
    assert.equal(opts.redirect,'error');
  }
  assert.doesNotMatch(JSON.stringify(result),/synthetic|demo-check|named-db/);
});
test('detects differing rule, index field order, building state and wrong database',async()=>{
  const {run,index,files,responses}=fixture();
  index.state='CREATING';
  index.fields.reverse();
  files['storage.rules']='other';
  responses[db].name='wrong';
  const {checks}=await run();
  for(const key of ['readyCompositeIndexes','compositeParity','publishedStorage','remoteDatabase'])assert.equal(checks[key],'FAIL');
});
test('missing manifest and denied API remain blocked with sanitized diagnostics',async()=>{
  const {run,files,responses}=fixture();
  delete files['firebase.target.json'].firestore[0].indexes;
  delete responses['projects/demo-check/releases'];
  const {checks}=await run();
  assert.equal(checks.compositeManifest,'BLOCKED');
  assert.equal(checks.publishedFirestore,'BLOCKED');
  assert.equal(checks.publishedStorage,'BLOCKED');
  assert.ok(!JSON.stringify(checks).includes(token));
});
test('cannot follow a ruleset pointer into another project',async()=>{
  const {run,calls,responses}=fixture();
  responses['projects/demo-check/releases'].releases[0].rulesetName='projects/other/rulesets/r0';
  assert.equal((await run()).checks.publishedFirestore,'FAIL');
  assert.ok(calls.every(([url])=>!url.includes('projects/other')));
});

test('single-field overrides are checked locally and compared without relying on index order',async()=>{
  const {run,files,calls,responses}=fixture();
  const name=db+'/collectionGroups/destinations/fields/following';
  const indexes=[
    {queryScope:'COLLECTION_GROUP',arrayConfig:'CONTAINS'},
    {queryScope:'COLLECTION',order:'DESCENDING'},
  ];
  files['index.json'].fieldOverrides=[{collectionGroup:'destinations',fieldPath:'following',indexes}];
  assert.equal((await run(base)).checks.fieldOverrides,'PASS');
  assert.equal(calls.length,0);
  const config={indexes:indexes.map(({queryScope,...field})=>({
    queryScope,state:'READY',fields:[{fieldPath:'following',...field},
      {fieldPath:'__name__',order:field.order??'ASCENDING'}]
  })).reverse()};
  responses[name]={name,indexConfig:config};
  assert.equal((await run()).checks.declaredFieldParity,'PASS');
  config.usesAncestorConfig=true;
  assert.equal((await run()).checks.declaredFieldParity,'FAIL');
  config.usesAncestorConfig=false;
  config.indexes[0].state='CREATING';
  assert.equal((await run()).checks.declaredFieldParity,'FAIL');
  config.indexes.shift();
  assert.equal((await run()).checks.declaredFieldParity,'FAIL');
  delete responses[name];
  assert.equal((await run()).checks.declaredFieldParity,'BLOCKED');
});
test('duplicate, unsupported or unsafe field declarations fail before any API call',async()=>{
  const {run,files,calls}=fixture();
  const index={queryScope:'COLLECTION',order:'ASCENDING'};
  const row={collectionGroup:'destinations',fieldPath:'following',indexes:[index]};
  for (const bad of [[row,row],[{...row,indexes:[index,index]}],[{...row,ttl:true}],
      [{...row,fieldPath:'../secret'}],[{...row,indexes:[{...index,arrayConfig:'CONTAINS'}]}]]) {
    files['index.json'].fieldOverrides=bad;
    assert.equal((await run()).checks.fieldOverrides,'FAIL');
  }
  assert.equal(calls.length,0);
});
