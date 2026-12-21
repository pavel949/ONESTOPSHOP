import {test} from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {readFile} from 'node:fs/promises';

async function harness(){
 const watches:any[]=[],key='__listenRecovery_'+crypto.randomUUID();
 const sdk={onSnapshot:(_q:any,_options:any,next:any,error:any)=>{const watch={next,error,stopped:false};watches.push(watch);return()=>{watch.stopped=true;};}};
 const source=await readFile(new URL('../src/services/realtime.ts',import.meta.url),'utf8');
 const {outputFiles}=await build({stdin:{contents:source+'\nexport {mergedListener,bind};',resolveDir:process.cwd(),loader:'ts'},bundle:true,write:false,platform:'node',format:'esm',plugins:[{name:'isolated-sdk',setup(b){b.onResolve({filter:/^firebase\/firestore$/},()=>({path:'sdk',namespace:'mock'}));b.onResolve({filter:/firebaseLazy$/},()=>({path:'lazy',namespace:'mock'}));b.onLoad({filter:/.*/,namespace:'mock'},({path})=>({contents:path==='sdk'?`const sdk=globalThis[${JSON.stringify(key)}];export const onSnapshot=(...args)=>sdk.onSnapshot(...args);export const collection=()=>{};export const doc=()=>{};export const limit=()=>{};export const orderBy=()=>{};export const query=()=>{};export const updateDoc=()=>{};export const where=()=>{};`:'export const firebase=()=>{throw Error("unused")};export const live=()=>{throw Error("unused")};'}));}}]});
 (globalThis as any)[key]=sdk;
 try{const mod=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].text).toString('base64')+'#'+crypto.randomUUID());mod.bind({fs:sdk});return {listen:mod.mergedListener,watches};}finally{delete (globalThis as any)[key];}
}
const cache={metadata:{fromCache:true,hasPendingWrites:false},docs:[]};
const server=(id:string)=>({metadata:{fromCache:false,hasPendingWrites:false},docs:[{id,data:()=>({title:id})}]});

test('SDK-owned 90-second recovery retains both listeners and emits only exact server rows',async t=>{
 const {listen,watches}=await harness();t.mock.timers.enable({apis:['setTimeout']});
 const rows:any[]=[],sync:boolean[]=[];const stop=listen([{},{}],(v:any)=>rows.push(v),(v:boolean)=>sync.push(v));
 const original=[...watches];original.forEach(w=>w.next(cache));
 setTimeout(()=>original.forEach((w,i)=>{if(!w.stopped)w.next(server('row-'+i));}),90000);
 for(let elapsed=0;elapsed<89000;elapsed+=1000)t.mock.timers.tick(1000);t.mock.timers.tick(999);
 assert.equal(watches.length,2,'cache/SDK backoff must not churn subscriptions');assert.deepEqual(rows,[]);assert.equal(sync.at(-1),false);
 t.mock.timers.tick(1);assert.deepEqual(rows.at(-1),[{title:'row-0',id:'row-0'},{title:'row-1',id:'row-1'}]);assert.equal(sync.at(-1),true);stop();
});
test('terminal transient error retries after four seconds; auth denial never retries',async t=>{
 const {listen,watches}=await harness();t.mock.timers.enable({apis:['setTimeout']});
 const stop=listen([{}],()=>{},()=>{});watches[0].error({code:'unavailable'});
 t.mock.timers.tick(3999);assert.equal(watches.length,1);t.mock.timers.tick(1);assert.equal(watches.length,2);
 watches[1].error({code:'permission-denied'});t.mock.timers.tick(180000);assert.equal(watches.length,2);stop();
 const stopAuth=listen([{}],()=>{},()=>{});watches[2].error({code:'unauthenticated'});t.mock.timers.tick(180000);assert.equal(watches.length,3);stopAuth();
});
test('unsubscribe cancels retries and ignores late server callbacks',async t=>{
 const {listen,watches}=await harness();t.mock.timers.enable({apis:['setTimeout']});const rows:any[]=[];
 const stop=listen([{}],(v:any)=>rows.push(v),()=>{});watches[0].next(cache);stop();watches[0].next(server('late'));t.mock.timers.tick(180000);
 assert.deepEqual(rows,[]);assert.equal(watches.length,1);
});
