/** Editorial binary quarantine. No public delivery or production enablement exists. */
import express, {type Express, type Request} from 'express';
import {randomUUID,createHash} from 'node:crypto';
import {mkdtemp,mkdir,writeFile,readFile,unlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {FieldValue,type Firestore,type Transaction} from 'firebase-admin/firestore';
import {ledgerDb,requireUser} from './ledger';
import {lifestyleRole} from './lifestyleCms';

export const lifestyleMediaLimits={fileBytes:5*1024*1024,destinationBytes:100*1024*1024,destinationFiles:100};
const idPattern=/^[a-f0-9-]{36}$/;
const destinations=new Set(['phuket','bali']);
const types={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','application/pdf':'pdf'} as const;
type Mime=keyof typeof types;
type Actor={uid:string;email?:string};
const fail=(status:number,message:string):never=>{throw Object.assign(new Error(message),{status});};
const plain=(v:unknown,max:number):v is string=>typeof v==='string'&&v.trim().length>0&&v.length<=max&&!/[<>\u0000-\u001f]/.test(v);
export function mediaEmulatorEnabled(env:NodeJS.ProcessEnv=process.env){
 return env.LIFESTYLE_MEDIA_MODE==='emulator'&&/^127\.0\.0\.1:\d{2,5}$/.test(env.FIRESTORE_EMULATOR_HOST||'')&&/^demo-[a-z0-9-]+$/.test(env.LEDGER_PROJECT_ID||'');
}
function requireEmulator(db?:Firestore){if(!mediaEmulatorEnabled()||(db&&(db as unknown as {projectId?:string}).projectId!==process.env.LEDGER_PROJECT_ID))fail(503,'Editorial media is emulator-only; production delivery and publication are closed');}
/** Signatures are format checks, never a malware-scan claim. */
export function matchingLifestyleMediaBytes(bytes:Buffer,mime:string){
 if(bytes.length<12||bytes.length>lifestyleMediaLimits.fileBytes)return false;
 if(mime==='image/jpeg')return bytes[0]===255&&bytes[1]===216&&bytes[2]===255&&bytes.at(-2)===255&&bytes.at(-1)===217;
 if(mime==='image/png')return bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))&&bytes.subarray(-12).equals(Buffer.from([0,0,0,0,73,69,78,68,174,66,96,130]));
 if(mime==='image/webp')return bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP'&&bytes.readUInt32LE(4)+8===bytes.length;
 if(mime==='application/pdf'){
  const text=bytes.toString('latin1');
  return /^%PDF-(?:1\.[0-7]|2\.0)[\r\n]/.test(text)&&/%%EOF\s*$/.test(text)&&!/\/(?:JavaScript|JS|Launch|EmbeddedFile|OpenAction|AA)\b/i.test(text);
 }
 return false;
}
export function parseLifestyleMediaUpload(input:any){
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!['filename','contentType','base64','alt','license','rightsConfirmed'].includes(k)))fail(400,'Invalid media metadata');
 if(input.rightsConfirmed!==true||!plain(input.alt,500)||!plain(input.license,1000))fail(400,'Confirm upload rights, alt text and license');
 if(!plain(input.filename,160)||/[\\/]/.test(input.filename))fail(400,'Invalid filename');
 if(!Object.hasOwn(types,input.contentType))fail(415,'Only JPEG, PNG, WebP and PDF uploads are supported; video upload is forbidden');
 const mime=input.contentType as Mime;
 if(!input.filename.toLowerCase().endsWith('.'+types[mime])&&!(mime==='image/jpeg'&&input.filename.toLowerCase().endsWith('.jpeg')))fail(415,'Filename and MIME do not match');
 if(typeof input.base64!=='string'||input.base64.length>Math.ceil(lifestyleMediaLimits.fileBytes/3)*4||input.base64.length%4!==0||!/^[A-Za-z0-9+/]*={0,2}$/.test(input.base64))fail(413,'Invalid or oversized file');
 const bytes=Buffer.from(input.base64,'base64');
 if(bytes.length>lifestyleMediaLimits.fileBytes)fail(413,'File exceeds the 5 MB limit');
 if(bytes.toString('base64')!==input.base64||!matchingLifestyleMediaBytes(bytes,mime))fail(415,'File bytes do not match the declared media format');
 return {bytes,contentType:mime,filename:input.filename,alt:input.alt,license:input.license};
}
let privateRoot:Promise<string>|undefined;
function mediaRoot(){return privateRoot??=mkdtemp(path.join(tmpdir(),'oss-editorial-quarantine-'));}
async function filePath(destination:string,id:string){
 if(!destinations.has(destination)||!idPattern.test(id))fail(400,'Invalid media path');
 const dir=path.join(await mediaRoot(),destination);await mkdir(dir,{recursive:true,mode:0o700});return path.join(dir,id+'.bin');
}
function mediaCollection(destination:string){return 'lifestyleBooks/'+destination+'/media';}
const millis=(v:any)=>typeof v?.toMillis==='function'?v.toMillis():null;
export function editorialMediaAsset(id:string,data:any){
 return {id,destination:data.destination,filename:data.filename,contentType:data.contentType,bytes:data.bytes,alt:data.alt,license:data.license,
  status:data.status,scanStatus:'unscanned',productionEligible:false,rightsApproved:data.rightsApproved===true,
  uploadedBy:data.uploadedBy,approvedBy:data.approvedBy||null,createdAt:millis(data.createdAt),
  downloadUrl:'/api/editorial/lifestyle/'+data.destination+'/media/'+id+'/download'};
}
export function validLifestyleAssetReference(media:any,destination:string){
 return destinations.has(destination)&&typeof media?.assetId==='string'&&idPattern.test(media.assetId)&&media.url==='/api/editorial/lifestyle/'+destination+'/media/'+media.assetId+'/download';
}
/** Draft/review references are bound to existing same-island private assets. Call before transaction writes. */
export async function assertLifestyleAssetReferences(db:Firestore,destination:string,media:any[],tx?:Transaction){
 for(const m of media){
  const privateUrl=typeof m?.url==='string'&&/\/api\/(?:editorial\/)?lifestyle\/[^/]+\/media\//.test(m.url);
  if(!m?.assetId&&!privateUrl)continue;
  requireEmulator(db);
  if(!validLifestyleAssetReference(m,destination))fail(400,'Invalid private media reference');
  const ref=db.collection(mediaCollection(destination)).doc(m.assetId),doc=tx?await tx.get(ref):await ref.get(),asset=doc.data();
  if(!asset||asset.destination!==destination||!['quarantine','staged'].includes(asset.status))fail(409,'Private media is unavailable for this island');
  if(asset.alt!==m.alt||asset.license!==m.license||m.kind!==(asset.contentType==='application/pdf'?'pdf':'image'))fail(409,'Media kind, alt text and license must match the uploaded asset');
 }
}
/** Call from the CMS before publication. No unscanned quarantine assets may become public. */
export async function assertLifestyleMediaForPublication(_db:Firestore,_destination:string,media:any[],_tx?:Transaction){
 if(media.some(m=>m?.assetId||typeof m?.url==='string'&&/\/api\/(?:editorial\/)?lifestyle\/[^/]+\/media\//.test(m.url)))fail(409,'Uploaded editorial media is unscanned and cannot be published; use an independently approved external asset or remove it');
}
export async function uploadLifestyleMedia(db:Firestore,actor:Actor,destination:string,input:unknown){
 requireEmulator(db);if(!destinations.has(destination))fail(404,'Destination not found');
 const upload=parseLifestyleMediaUpload(input),id=randomUUID(),file=await filePath(destination,id);
 // Exclusive private files are outside dist/public and have no tokenized download URL.
 await writeFile(file,upload.bytes,{flag:'wx',mode:0o600});
 const ref=db.collection(mediaCollection(destination)).doc(id),usage=db.doc('lifestyleBooks/'+destination+'/mediaLimits/usage');
 try{await db.runTransaction(async tx=>{
  if(!await lifestyleRole(db,actor,destination,tx))fail(403,'Editorial access required');
  const quota=await tx.get(usage),count=Number(quota.get('count')||0),bytes=Number(quota.get('bytes')||0);
  if(count>=lifestyleMediaLimits.destinationFiles||bytes+upload.bytes.length>lifestyleMediaLimits.destinationBytes)fail(413,'Editorial quarantine storage quota reached');
  tx.create(ref,{destination,filename:upload.filename,contentType:upload.contentType,bytes:upload.bytes.length,sha256:createHash('sha256').update(upload.bytes).digest('hex'),alt:upload.alt,license:upload.license,status:'quarantine',scanStatus:'unscanned',productionEligible:false,rightsConfirmed:true,rightsApproved:false,uploadedBy:actor.uid,createdAt:FieldValue.serverTimestamp()});
  tx.set(usage,{count:count+1,bytes:bytes+upload.bytes.length});
 });}catch(e){await unlink(file).catch(()=>{});throw e;}
 return editorialMediaAsset(id,(await ref.get()).data());
}
export async function approveLifestyleMedia(db:Firestore,actor:Actor,destination:string,id:string,input:any){
 requireEmulator(db);if(!destinations.has(destination)||!idPattern.test(id))fail(400,'Invalid media path');
 if(!input||input.rightsConfirmed!==true||Object.keys(input).some(k=>k!=='rightsConfirmed'))fail(400,'Publisher must explicitly confirm media rights');
 const ref=db.collection(mediaCollection(destination)).doc(id);
 await db.runTransaction(async tx=>{
  const role=await lifestyleRole(db,actor,destination,tx);if(!role||role==='author')fail(403,'Publisher required');
  const doc=await tx.get(ref),data=doc.data();if(!data||data.destination!==destination)fail(404,'Media not found');
  if(role!=='admin'&&data.uploadedBy===actor.uid)fail(403,'A different publisher must approve media rights');
  if(data.status!=='quarantine')fail(409,'Media rights already reviewed');
  tx.update(ref,{status:'staged',rightsApproved:true,approvedBy:actor.uid,approvedAt:FieldValue.serverTimestamp()});
  tx.create(ref.collection('events').doc('rights-approved'),{actor:actor.uid,at:FieldValue.serverTimestamp(),action:'staged-rights-approved',scanStatus:'unscanned'});
 });return editorialMediaAsset(id,(await ref.get()).data());
}
export async function readLifestyleMedia(db:Firestore,actor:Actor,destination:string,id:string){
 requireEmulator(db);if(!destinations.has(destination)||!idPattern.test(id))fail(400,'Invalid media path');
 if(!await lifestyleRole(db,actor,destination))fail(403,'Editorial access required');
 const doc=await db.collection(mediaCollection(destination)).doc(id).get(),data=doc.data();
 if(!data||data.destination!==destination)fail(404,'Media not found');
 let bytes:Buffer;try{bytes=await readFile(await filePath(destination,id));}catch{fail(410,'Emulator quarantine file is unavailable after process restart; upload again');}
 if(bytes!.length!==data.bytes||createHash('sha256').update(bytes!).digest('hex')!==data.sha256)fail(409,'Quarantine integrity check failed');
 return {bytes:bytes!,asset:editorialMediaAsset(id,data)};
}
export function registerLifestyleMedia(app:Express){
 const base='/api/editorial/lifestyle/:destination/media';
 const handle=(fn:(req:Request,db:Firestore,actor:Actor,res:express.Response)=>Promise<void>)=>async(req:Request,res:express.Response)=>{
  res.set('Cache-Control','no-store').set('X-Content-Type-Options','nosniff');
  try{requireEmulator();if(!destinations.has(String(req.params.destination)))return void res.sendStatus(404);
   const db=ledgerDb();if(!db)return void res.sendStatus(503);const actor=await requireUser(req);if(!actor)return void res.sendStatus(401);
   if(!await lifestyleRole(db,actor,String(req.params.destination)))return void res.sendStatus(403);
   await fn(req,db,actor,res);
  }catch(e:any){res.status(e.status||500).json({error:e.status?e.message:'Editorial media operation failed'});}
 };
 // Authorize before buffering a large JSON body. Mutations recheck roles transactionally.
 let activeUploadRequests=0;
 const authorizeUpload:express.RequestHandler=async(req,res,next)=>{
  try{requireEmulator();const db=ledgerDb();if(!db)return void res.sendStatus(503);
   const actor=await requireUser(req);if(!actor)return void res.sendStatus(401);
   if(!await lifestyleRole(db,actor,String(req.params.destination)))return void res.sendStatus(403);
   if(activeUploadRequests>=4)return void res.status(429).json({error:'Editorial uploads are busy; retry shortly'});
   activeUploadRequests++;let released=false;const release=()=>{if(!released){released=true;activeUploadRequests--;}};res.once('finish',release);res.once('close',release);next();
  }catch(e:any){res.status(e.status||500).json({error:e.status?e.message:'Editorial media authorization failed'});}
 };
 // Register before the application-wide 512 KB JSON parser. Never mount under a public path.
 app.post(base,authorizeUpload,express.json({limit:'9mb'}),handle(async(req,db,actor,res)=>{res.status(201).json({asset:await uploadLifestyleMedia(db,actor,String(req.params.destination),req.body)});}));
 app.get(base,handle(async(req,db,_actor,res)=>{const docs=await db.collection(mediaCollection(String(req.params.destination))).limit(lifestyleMediaLimits.destinationFiles).get();res.json({assets:docs.docs.map(d=>editorialMediaAsset(d.id,d.data()))});}));
 app.post(base+'/:id/approve',express.json({limit:'4kb'}),handle(async(req,db,actor,res)=>{res.json({asset:await approveLifestyleMedia(db,actor,String(req.params.destination),String(req.params.id),req.body)});}));
 app.get(base+'/:id/download',handle(async(req,db,actor,res)=>{
  const {bytes,asset}=await readLifestyleMedia(db,actor,String(req.params.destination),String(req.params.id));
  res.set('Content-Security-Policy',"sandbox; default-src 'none'").set('Cross-Origin-Resource-Policy','same-origin').set('Content-Disposition','attachment; filename="editorial-'+asset.id+'.'+types[asset.contentType as Mime]+'"').type(asset.contentType).send(bytes);
 }));
}
