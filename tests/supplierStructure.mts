// Dedicated fresh demo emulator. All writes are synthetic fixture setup.
import assert from 'node:assert/strict';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { createServer } from 'vite';

assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8484');
const db = getFirestore(initializeApp({projectId:'demo-onestop'}));
const project = db.doc('properties/structureTest');
await project.create({id:project.id,ownerId:'operatorx',approvalStatus:'approved'});
for (const [kind,size] of [['phases',41],['buildings',81],['units',1001]] as const) {
  for (let offset=0; offset<size; offset+=350) {
    const batch=db.batch();
    for(let i=offset;i<Math.min(offset+350,size);i++){
      const id='d'+String(i).padStart(5,'0');
      batch.create(project.collection(kind).doc(id),{id,order:i,propertyId:project.id});
    }
    await batch.commit();
  }
}
// Load only the actual browser service with a local SDK instance. No frontend or remote API.
const server=await createServer({server:{middlewareMode:true,hmr:false,watch:null},
  plugins:[{name:'supplier-demo',enforce:'pre',transform(_,id){
    if(id.endsWith('/src/firebase.ts'))return [
      "import {initializeApp} from 'firebase/app';",
      "import {getFirestore,connectFirestoreEmulator,terminate} from 'firebase/firestore';",
      "export const db=getFirestore(initializeApp({projectId:'demo-onestop',apiKey:'demo',appId:'demo'}));",
      "connectFirestoreEmulator(db,'127.0.0.1',8484); export const closeDb=()=>terminate(db);",
      "export const OperationType={LIST:'list'};export function handleFirestoreError(err){throw err}"
    ].join('\n');
  }}]});
const sdk=await server.ssrLoadModule('/src/firebase.ts');
try {
  assert.equal(sdk.db.app.options.projectId, 'demo-onestop');
  const m=await server.ssrLoadModule('/src/services/propertyStructure.ts');
  const {phases,buildings,units}=await m.fetchPropertyStructure(project.id);
  const result=[phases.length,buildings.length,units.length,new Set(units.map((u:{id:string})=>u.id)).size,units.at(-1).id];
  assert.deepEqual(result,[41,81,1001,1001,'d01000']);
  console.log('structure read', result);
}finally{
  await sdk.closeDb();
  await server.close();
}
