import { it, after, before } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { generateKeyPairSync, randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../scripts/check-settlement.mjs',import.meta.url));
const bank = {bankName:'Test Bank',swiftCode:'TESTDEMO',accountName:'Synthetic account',accountNumber:'ONLY-TEST-123'};
const settings = {
 NODE_ENV:'production', PAYMENT_SIGNING_SECRET:randomUUID(), LEDGER_PROJECT_ID:'demo-onestop',
 FIREBASE_SERVICE_ACCOUNT_JSON:JSON.stringify({type:'service_account',project_id:'demo-onestop',client_email:'service@example.test',
 private_key:generateKeyPairSync('rsa',{modulusLength:2048}).privateKey.export({format:'pem',type:'pkcs8'})}),
 BANK_WIRE_BANK_NAME:bank.bankName,BANK_WIRE_SWIFT:bank.swiftCode,BANK_WIRE_ACCOUNT_NAME:bank.accountName,BANK_WIRE_ACCOUNT_NUMBER:bank.accountNumber
};
let origin;
const server=createServer((req,res)=>{
 res.setHeader('Content-Type','application/json');
 res.end(JSON.stringify(req.url==='/readyz'?{ok:true}:{paymentRails:{demo:false,directSupplier:true,bankWire:bank}}));
});
before(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 origin='http://127.0.0.1:'+server.address().port;
});
after(()=>server.close());
async function probe(overrides={},args=[]){
 const result=await promisify(execFile)(process.execPath,[script,...args],{env:{...settings,...overrides},cwd:tmpdir()}).catch(e=>e);
 const output=result.stdout+result.stderr;
 for(const marker of [settings.PAYMENT_SIGNING_SECRET,bank.accountNumber,bank.accountName,'BEGIN PRIVATE KEY','service@example.test']){
   assert.ok(!output.includes(marker),'sensitive output');
 }
 return result.code??0;
}
it('accepts matching local settings without Stripe',async()=>{
 assert.equal(await probe({},['--url',origin]),0);
});
it('rejects missing configuration, emulator flags, invalid terms and mismatched bank data',async()=>{
 for(const fields of [{PAYMENT_SIGNING_SECRET:''},{FIREBASE_SERVICE_ACCOUNT_JSON:'{}'},{BANK_WIRE_SWIFT:'bad'},{FIRESTORE_EMULATOR_HOST:'localhost:8080'},{DIRECT_COMMISSION_DAYS:'0'},{DIRECT_COMMISSION_DAYS:'366'},{ALLOW_SIMULATED_PAYMENTS:'true'}]){
  assert.equal(await probe(fields),1);
 }
 assert.equal(await probe({BANK_WIRE_ACCOUNT_NUMBER:'OTHER-123'},['--url',origin]),1);
});
it('manager invoice mode rejects partial bank and still validates credentials',async()=>{
 const off={BANK_WIRE_BANK_NAME:'',BANK_WIRE_SWIFT:'',BANK_WIRE_ACCOUNT_NAME:'',BANK_WIRE_ACCOUNT_NUMBER:''};
 assert.equal(await probe(off,['--without-bank']),0);
 assert.equal(await probe({...off,BANK_WIRE_SWIFT:'partial'},['--without-bank']),1);
 assert.equal(await probe({...off,FIREBASE_SERVICE_ACCOUNT_JSON:'{}'},['--without-bank']),1);
});
