import {initLedger,ledgerDb} from '../server/ledger';
import {pullCalendar,validateFeed,type Feed} from '../server/channelCalendar';

async function run(){
  const rows:Feed[]=JSON.parse(process.env.OTA_CALENDARS_JSON||'[]');
  if(!Array.isArray(rows)||!rows.length||rows.length>100||!initLedger())throw Error();
  rows.forEach(validateFeed);
  const keys=rows.map(f=>JSON.stringify([f.property,f.unit,f.channel]));
  if(new Set(keys).size!==rows.length)throw Error();
  for(const [i,row] of rows.entries()){
    try{console.log('Feed',i,await pullCalendar(ledgerDb()!,row,process.argv.includes('--apply')))}
    catch{console.error('Feed requires review',i);process.exitCode=1}
  }
}
run().catch(()=>{console.error('Check calendar configuration and ledger access');process.exitCode=1});
