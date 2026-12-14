// Explicit opt-in. Runs in the release archive using the operator's Cloud Shell identity.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import assert from 'node:assert/strict';
import { sourceId } from './release.mjs';

const config = JSON.parse(readFileSync('firebase-applet-config.json','utf8'));
assert.equal(config.projectId,'gen-lang-client-0840393886');
assert.equal(config.firestoreDatabaseId,JSON.parse(readFileSync('firebase.target.json')).firestore.database);
const base='projects/'+config.projectId;
const origin=new URL(process.env.CLOUD_URL);
assert.match(origin.origin,/^https:\/\/onestopshop-[a-z0-9-]+\.a\.run\.app$|^https:\/\/onestopshop-393591625742\.asia-southeast1\.run\.app$/);
const token=type=>execFileSync('gcloud',['auth','print-'+type+'-token'],{encoding:'utf8'}).trim();
const build=await fetch(origin.origin+'/api/release',{headers:{'X-Serverless-Authorization':'Bearer '+token('identity')},redirect:'error'});
assert.ok(build.ok && (await build.json()).sourceId===sourceId(),'Cloud Run and the pinned release differ. Stopping.');
const access=token('access');
async function call(path,method='GET',body){
  assert.ok(path.startsWith(base+'/'));
  const auth=path.startsWith(base+'/config');
  const url=(auth?'https://identitytoolkit.googleapis.com/admin/v2/':'https://firebaserules.googleapis.com/v1/')+path;
  const r=await fetch(url,{method,redirect:'error',headers:{Authorization:'Bearer '+access,'Content-Type':'application/json'},body:JSON.stringify(body)});
  if(!r.ok)throw Error(method+' '+path+' HTTP '+r.status+' '+((await r.json().catch(()=>({}))).error?.message||'').slice(0,280));
  return r.json();
}
const backup=homedir()+'/layantara-backup-'+Date.now();
mkdirSync(backup,{mode:0o700});
const save=(name,data)=>writeFileSync(backup+'/'+name,JSON.stringify(data,null,2),{mode:0o600});
console.log('Backup:',backup);
const changes=[];
for(const [suffix,file] of [['cloud.firestore/'+config.firestoreDatabaseId,'firestore.rules'],['firebase.storage/'+config.storageBucket,'storage.rules']]){
  const name=base+'/releases/'+suffix;
  const {rulesetName:previous}=await call(name);
  const {source}=await call(previous);
  save(file+'.json',{name,previous,source});
  const content=readFileSync(file,'utf8');
  if(source.files.length===1 && source.files[0].content===content)continue;
  console.log('Preparing reviewed rules:',file);
  const next=await call(base+'/rulesets','POST',{source:{files:[{name:file,content}]}});
  assert.ok(next.name.startsWith(base+'/rulesets/'));
  changes.push({name,previous,next:next.name});
}
const authPath=base+'/config';
const domains=async()=> (await call(authPath)).authorizedDomains;
const old=await domains();
assert.ok(Array.isArray(old));
save('authorizedDomains.json',old);
const update=(name,rulesetName)=>call(name,'PATCH',{release:{name,rulesetName}});
const applied=[];
try {
  for(const c of changes){
    assert.equal((await call(c.name)).rulesetName,c.previous,'Concurrent rules change');
    applied.push(c);
    await update(c.name,c.next);
    assert.equal((await call(c.name)).rulesetName,c.next);
  }
  if(!old.includes(origin.hostname)){
    assert.deepEqual(await domains(),old,'Concurrent domain change');
    await call(authPath+'?updateMask=authorizedDomains','PATCH',{authorizedDomains:[...old,origin.hostname]});
    assert.ok((await domains()).includes(origin.hostname));
  }
} catch(error){
  for(const c of applied.reverse()){
    try {if((await call(c.name)).rulesetName===c.next)await update(c.name,c.previous)}
    catch {console.error('Check rollback manually:',c.name,c.previous)}
  }
  throw error;
}
console.log('Firebase update complete. Checking published rules and domain.');
