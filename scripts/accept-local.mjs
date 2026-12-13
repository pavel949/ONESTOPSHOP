// Synthetic loopback check of a built distribution. No external clients or payments.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
import {verify} from './release.mjs';
const port='38919', origin='http://127.0.0.1:'+port;
const child=spawn(process.execPath,['dist/server.cjs'],{
  env:{PATH:process.env.PATH,PORT:port,NODE_ENV:'production',DOTENV_CONFIG_PATH:'/dev/null'},
  stdio:'ignore'
});
try{
  for(let i=0;i<120;i++){
    assert.equal(child.exitCode,null);
    if(await fetch(origin+'/healthz').then(r=>r.ok,()=>false))break;
    await delay(250);
  }
  await verify(origin);
  const times=[];
  await Promise.all(Array.from({length:8},async()=>{
    for(let i=0;i<20;i++){
      const start=performance.now();
      const res=await fetch(origin+(i%2?'/api/release':'/?tab=stays&lang=ru'),{signal:AbortSignal.timeout(15000),redirect:'error'});
      assert.equal(res.status,200);
      assert.ok((await res.text()).length>0);
      times.push(performance.now()-start);
    }
  }));
  times.sort((a,b)=>a-b);
  console.log(JSON.stringify({requests:times.length,concurrency:8,p95ms:Math.ceil(times[Math.ceil(times.length*.95)-1])}));
}finally{child.kill()}
