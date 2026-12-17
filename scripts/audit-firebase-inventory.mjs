// Read-only, explicit named production database or explicitly configured emulator.
// Uses Application Default Credentials. Never prints records or credentials.
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve,relative} from 'node:path';
import {initializeApp,applicationDefault,deleteApp} from 'firebase-admin/app';
import {getFirestore} from 'firebase-admin/firestore';
import {auditSnapshot} from './audit-inventory.mjs';

const config=JSON.parse(readFileSync(new URL('../firebase-applet-config.json',import.meta.url)));
const target=JSON.parse(readFileSync(new URL('../firebase.target.json',import.meta.url)));
const args=process.argv.slice(2);
const value=flag=>args[args.indexOf(flag)+1];
if(!args.includes('--read-only')||!args.includes('--output')||!args.includes('--project')||!args.includes('--database'))throw Error('Require --read-only --project PROJECT --database DATABASE --output /outside/repo/report.json');
const project=value('--project'), database=value('--database'), output=resolve(value('--output'));
const emulator=!!process.env.FIRESTORE_EMULATOR_HOST;
if(emulator?(!project.startsWith('demo-')||database!=='(default)'):project!==config.projectId||database!==target.firestore.database||database!==config.firestoreDatabaseId)throw Error('Incorrect target; refusing to query');
if(!relative(resolve(new URL('..',import.meta.url).pathname),output).startsWith('..'))throw Error('Private audit report must be outside repository');
const app=initializeApp({projectId:project,...(emulator?{}:{credential:applicationDefault()})});
const db=getFirestore(app,database);
const completeCollections=[],documents={},counts={};
const root=['destinations','properties','stays','investmentProperties','developers','catalogVerticals','catalogOfferings','serviceProviders','charters','partnerAccounts','platformRegistries'];
const children=['unitTypes','units','listings','phases','buildings','unitKeys','importSources','importJournal'];
async function scan(path){
  let last,count=0;
  for(;;){
    let q=db.collection(path).orderBy('__name__').limit(200);
    if(last)q=q.startAfter(last);
    const page=await q.get();
    for(const row of page.docs){documents[row.ref.path]=row.data();count++;}
    if(page.size<200)break;
    last=page.docs.at(-1);
  }
  completeCollections.push(path);counts[path]=count;
}
try {
  for(const path of root)await scan(path);
  const parents=Object.keys(documents).filter(p=>/^properties\/[^/]+$/.test(p));
  for(const parent of parents)for(const child of children)await scan(parent+'/'+child);
  const result=auditSnapshot({documents,completeCollections});
  // The report contains document paths (private); no record payloads are exported.
  writeFileSync(output,JSON.stringify({project,database,emulator,observedAt:new Date().toISOString(),counts,result},null,2),{flag:'wx',mode:0o600});
  console.log(JSON.stringify({project,database,emulator,collections:completeCollections.length,documents:Object.keys(documents).length,reportWritten:true}));
} finally {await deleteApp(app);}
