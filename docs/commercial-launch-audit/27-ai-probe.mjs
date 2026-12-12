// Offline baseline probe. Run from the repository root. No account, model or payment calls.
import {execFileSync,spawn} from 'node:child_process';
import {mkdirSync,mkdtempSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
const revision='9ef569f609ca1405359fbb7893a9028eb42d6e9c';
const cwd=mkdtempSync(join(tmpdir(),'oss-ai-audit-'));
const archive=execFileSync('git',['archive',revision,'server.ts','server','src','firebase-applet-config.json'],{maxBuffer:64*1024*1024});
execFileSync('tar',['-x','-C',cwd],{input:archive});
mkdirSync(join(cwd,'dist'));
execFileSync('node_modules/.bin/esbuild',[join(cwd,'server.ts'),'--bundle','--platform=node','--format=cjs','--packages=external','--outfile='+join(cwd,'dist/server.cjs')]);
const child=spawn(process.execPath,['dist/server.cjs'],{cwd,stdio:['ignore','pipe','inherit'],env:{NODE_PATH:resolve('node_modules'),NODE_ENV:'production',PORT:'41679'}});
try{
 await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error('local startup timeout')),15000);
   child.stdout.on('data',d=>{if(String(d).includes('Server is running')){clearTimeout(timer);resolve()}});
   child.once('exit',()=>{clearTimeout(timer);reject(Error('local server exited'))});
 });
 const run=async(route,params)=>{
   const r=await fetch('http://127.0.0.1:41679/api/'+route,{method:params?'POST':'GET',headers:{'Content-Type':'application/json'},body:params?JSON.stringify(params):undefined});
   return [r.status,await r.json()];
 };
 const [configStatus,config]=await run('public-config');
 const [chatStatus,chat]=await run('gemini/chat',{message:'Как оформить визу?',visaType:'nomad',lang:'ru',destinationName:'Bali'});
 const [badStatus]=await run('gemini/investment',{});
 const [status,report]=await run('gemini/investment',{propertyTitle:'Synthetic',purchasePrice:100000,maintenanceCost:0,occupancyProjection:0,adrProjection:100,lang:'ru'});
 const [outOfRangeStatus]=await run('gemini/investment',{propertyTitle:'Synthetic',purchasePrice:100000,occupancyProjection:110});
 console.log(JSON.stringify({revision,liveAI:false,configStatus,railsFieldPresent:!!config.paymentRails,chatStatus,chatHasRussian:/[а-яё]/i.test(chat.text),mentionsThailandForBali:/Thailand/.test(chat.text),missingFieldsStatus:badStatus,zeroInputsStatus:status,zeroOccupancyDisplayedAs80:report.text?.includes('80%'),zeroMaintenanceDisplayedAs3500:report.text?.includes('3,500'),outOfRangeStatus},null,2));
}finally{child.kill('SIGTERM')}
