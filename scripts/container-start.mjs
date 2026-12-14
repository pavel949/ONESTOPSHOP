// Executed during Cloud Build as the same UID and with the same dependencies
// as the final image. No cloud credentials or production traffic required.
import {spawn} from 'node:child_process';
import {setTimeout as pause} from 'node:timers/promises';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const source=readFileSync('dist/index.html','utf8').match(/name="oss-release" content="([a-f0-9]{64})"/)?.[1];
assert.ok(source,'Missing client release');
const port=process.env.PREFLIGHT_PORT||'8080';
const child=spawn(process.execPath,['dist/server.cjs'],{
  stdio:'inherit',env:{PATH:process.env.PATH,NODE_ENV:'production',PORT:port}
});
try{
  const url='http://127.0.0.1:'+port;
  const deadline=Date.now()+45000;
  while(true){
    if(child.exitCode!==null||child.signalCode)throw Error('Server exited before readiness');
    if(Date.now()>deadline)throw Error('Server did not listen on port '+port);
    const res=await fetch(url+'/healthz',{signal:AbortSignal.timeout(2000)}).catch(()=>null);
    if(res?.ok&&(await res.json()).ok)break;
    await pause(300);
  }
  const api=await fetch(url+'/api/release',{signal:AbortSignal.timeout(5000)});
  assert.equal((await api.json()).sourceId,source);
  console.log('Container preflight OK on',port,source);
}finally{
  child.kill('SIGKILL');
}
