/** Private Cloud Run Job entry point. No HTTP endpoint, no automatic publication. */
import {readFileSync} from 'node:fs';
import firebaseConfig from '../firebase-applet-config.json';
import {initLedger,ledgerDb} from './ledger';
import {idPattern} from './lifestyleContent';
import {parseRegistry,registerEventSources,parseEventSnapshot,observeEventSnapshot,syncDailyEventSources} from './lifestyleEventWatch';
async function main(){
  const [mode,project,database,file]=process.argv.slice(2);
  const configProject=process.env.LEDGER_PROJECT_ID||firebaseConfig.projectId;
  const configDatabase=process.env.FIRESTORE_EMULATOR_HOST?'(default)':firebaseConfig.firestoreDatabaseId||'(default)';
  if(!['--daily','--seed-sources','--seed-events','--check-sources','--check-events'].includes(mode))throw Error('Specify job mode');
  if(mode==='--check-sources'){
    const values=parseRegistry(JSON.parse(readFileSync(project,'utf8')));
    console.log(JSON.stringify({sources:values.length}));return;
  }
  if(mode==='--check-events'){
    const sources=parseRegistry(JSON.parse(readFileSync(project,'utf8')));
    const inputs=JSON.parse(readFileSync(database,'utf8'));
    const now=file?Date.parse(file):Date.now();
    if(!Number.isFinite(now)||!Array.isArray(inputs))throw Error('Invalid date or batches');
    let events=0,expired=0;
    for(const b of inputs){const source=sources.find(s=>s.id===b.sourceId);if(!source)throw Error('Unknown source');const {id,...data}=source;const result=parseEventSnapshot('phuket',{id,data},b.events,now);events+=result.items.length;expired+=result.expired}
    console.log(JSON.stringify({events,expired}));return;
  }
  // Require both IDs, the CMS gate and a separate job gate. For the initial
  // import an explicit seed mode is necessary; daily never auto-seeds.
  if(project!==configProject||database!==configDatabase||!project||!database||
    process.env.LIFESTYLE_CMS_ENABLED!=='true'||process.env.EVENT_DAILY_ENABLED!=='true')throw Error('Explicit matching project/database and both event gates required');
  if(process.env.FIRESTORE_EMULATOR_HOST&&(!/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST)||!project.startsWith('demo-')))throw Error('Only loopback demo emulator allowed');
  const uid=process.env.EVENT_EDITOR_UID;
  if(!uid||!initLedger())throw Error('Existing editorial admin UID and Admin SDK required');
  const db=ledgerDb()!,actor={uid};
  try{
    if(mode==='--seed-sources'){
      console.log(JSON.stringify(await registerEventSources(db,actor,'phuket',JSON.parse(readFileSync(file,'utf8')))));
    }else if(mode==='--seed-events'){
      const batches=JSON.parse(readFileSync(file,'utf8'));
      if(!Array.isArray(batches)||batches.length>20)throw Error('Invalid batches');
      for(const b of batches){if(typeof b?.sourceId!=='string'||!idPattern.test(b.sourceId))throw Error('Invalid source ID');const data=(await db.doc('lifestyleBooks/phuket/eventSources/'+b.sourceId).get()).data();if(!data)throw Error('Source not registered');console.log(JSON.stringify({sourceId:b.sourceId,...await observeEventSnapshot(db,actor,'phuket',{id:b.sourceId,data:data as any},b.events)}))}
    }else{
      const report=await syncDailyEventSources(db,actor,'phuket');console.log(JSON.stringify(report));
      if(report.results.some(r=>r.status==='failed'))process.exitCode=1;
    }
  }finally{await db.terminate()}
}
main().catch(e=>{console.error('Event job failed:',e instanceof Error?e.message:'Unknown error');process.exitCode=1});
