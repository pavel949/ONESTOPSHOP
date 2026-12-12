// Input is an authorized, period-filtered JSON array of analyticsEvents.
// Only aggregate numbers leave this process. No Firebase credentials required.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function summarizeVitals(rows) {
  if (!Array.isArray(rows)) throw new Error('Expected an array of events');
  const limits = {LCP:2500, INP:200, CLS:0.1};
  return ['narrow','wide'].flatMap(viewport=>Object.entries(limits).map(([kind,target])=>{
    const values = rows.filter(row=>row?.name==='web_vital' && row.props?.viewport===viewport &&
      row.props.kind===kind && Number.isFinite(row.props.value) && row.props.value>=0)
      .map(row=>row.props.value).sort((a,b)=>a-b);
    const count = values.length;
    const p75 = count ? values[Math.ceil(0.75*count)-1] : null;
    return {viewport,kind,count,p75,target,withinTarget:count ? p75<=target : null};
  }));
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    console.log(JSON.stringify(summarizeVitals(JSON.parse(readFileSync(0,'utf8'))),null,2));
  } catch {
    console.error('Supply an array of field measurements on stdin');
    process.exitCode=1;
  }
}
