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
const candidate=process.env.MARKET_CANDIDATE||origin.origin;
if(candidate!==origin.origin)assert.match(candidate,new RegExp('^https://mp-[a-f0-9]{12}---'+origin.hostname.replaceAll('.', '[.]')+'$'));
const build=await fetch(candidate+'/api/release',{headers:{'X-Serverless-Authorization':'Bearer '+token('identity')},redirect:'error'});
assert.ok(build.ok && (await build.json()).sourceId===sourceId(),'Cloud Run and the pinned release differ. Stopping.');
const access=token('access');
async function call(path,method='GET',body,optional=false){
  assert.ok(path.startsWith(base+'/'));
  const auth=path.startsWith(base+'/config');
  const url=(path===base+'/defaultBucket'?'https://firebasestorage.googleapis.com/v1alpha/':auth?'https://identitytoolkit.googleapis.com/admin/v2/':'https://firebaserules.googleapis.com/v1/')+path;
  const r=await fetch(url,{method,redirect:'error',headers:{...(auth?{'X-Goog-User-Project':config.projectId}:{}),Authorization:'Bearer '+access,'Content-Type':'application/json'},body:JSON.stringify(body)});
  if(optional && r.status===404)return null;
  if(!r.ok)throw Error(method+' '+path+' HTTP '+r.status+' '+((await r.json().catch(()=>({}))).error?.message||'').slice(0,280));
  return r.json();
}
const backup=homedir()+'/layantara-backup-'+Date.now();
mkdirSync(backup,{mode:0o700});
const save=(name,data)=>writeFileSync(backup+'/'+name,JSON.stringify(data,null,2),{mode:0o600});
console.log('Backup:',backup);
const bucketPath=base+'/defaultBucket';
assert.equal(config.storageBucket,config.projectId+'.firebasestorage.app');
let bucket=await call(bucketPath,'GET',undefined,true);
if(!bucket){
  if(process.env.STORAGE_LOCATION!=='asia-southeast1')throw Error('Firebase Storage missing. Use --create-storage=asia-southeast1 --finish --public or https://console.firebase.google.com/project/'+config.projectId+'/storage');
  console.log('Creating or linking Firebase default bucket in asia-southeast1');
  bucket=await call(bucketPath,'POST',{location:'ASIA-SOUTHEAST1',storageClass:'STANDARD'});
}
assert.equal(bucket.bucket?.name?.split('/').pop(),config.storageBucket,'Unexpected Firebase default bucket. Stopping.');
console.log('Verified Firebase Storage:',config.storageBucket);
const storageRelease=base+'/releases/firebase.storage/'+config.storageBucket;
const current=async name=>{
  const release=await call(name,'GET',undefined,name===storageRelease);
  if(release===null)return null;
  assert.ok(release.rulesetName?.startsWith(base+'/rulesets/'));
  return release.rulesetName;
};
const changes=[];
for(const [suffix,file] of [['cloud.firestore/'+config.firestoreDatabaseId,'firestore.rules'],['firebase.storage/'+config.storageBucket,'storage.rules']]){
  const name=base+'/releases/'+suffix;
  const previous=await current(name);
  const source=previous?(await call(previous)).source:{files:[]};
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
    assert.equal(await current(c.name),c.previous,'Concurrent rules change');
    applied.push(c);
    if(c.previous===null){
      assert.equal(c.name,storageRelease);
      await call(base+'/releases','POST',{name:c.name,rulesetName:c.next});
    }else await update(c.name,c.next);
    assert.equal((await call(c.name)).rulesetName,c.next);
  }
  if(!old.includes(origin.hostname)){
    assert.deepEqual(await domains(),old,'Concurrent domain change');
    await call(authPath+'?updateMask=authorizedDomains','PATCH',{authorizedDomains:[...old,origin.hostname]});
    assert.ok((await domains()).includes(origin.hostname));
  }
  if(process.env.MARKET_CANDIDATE){
    for(const [suffix,file] of [['cloud.firestore/'+config.firestoreDatabaseId,'firestore.rules'],['firebase.storage/'+config.storageBucket,'storage.rules']]){
      const active=await current(base+'/releases/'+suffix);
      const files=(await call(active)).source.files;
      assert.ok(files.length===1&&files[0].content===readFileSync(file,'utf8'),'Active rule mismatch: '+file);
    }
    assert.ok((await domains()).includes(origin.hostname));
    execFileSync('bash',['scripts/market-cutover.sh'],{stdio:'inherit'});
  }
} catch(error){
  for(const c of applied.reverse()){
    // Never delete the first protective Storage release on a later failure.
    if(c.previous===null)continue;
    try {if((await call(c.name)).rulesetName===c.next)await update(c.name,c.previous)}
    catch {console.error('Check rollback manually:',c.name,c.previous)}
  }
  throw error;
}
console.log('Firebase update complete. Checking published rules and domain.');
