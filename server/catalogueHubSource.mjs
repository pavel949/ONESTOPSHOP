// Deployment-only read of the three-tab private projection. No caller-controlled URL or range.
export const queueRanges = Object.freeze(["'Предложения'!A1:X","'Тарифы'!A1:H","'Коммерческие условия'!A1:F"]);
const MAX_BYTES = 4 * 1024 * 1024;
async function boundedJson(response) {
 if(!response.ok || !response.body) throw Error('queue_source_unavailable');
 const reader=response.body.getReader(), decoder=new TextDecoder('utf-8',{fatal:true});
 let bytes=0, text='';
 try {
  for(;;){
   const chunk=await reader.read(); if(chunk.done)break;
   bytes+=chunk.value.byteLength;
   if(bytes>MAX_BYTES){await reader.cancel();throw Error('queue_source_overflow')}
   text+=decoder.decode(chunk.value,{stream:true});
  }
  text+=decoder.decode();
 } finally {reader.releaseLock()}
 try{return JSON.parse(text)}catch{throw Error('queue_source_schema')}
}
function readTables(body,spreadsheetId){
 if(body?.spreadsheetId!==spreadsheetId||!Array.isArray(body.valueRanges)||body.valueRanges.length!==queueRanges.length)throw Error('queue_source_schema');
 return body.valueRanges.map((r,i)=>{
  const expected=queueRanges[i].replaceAll("'",""), actual=typeof r?.range==='string'?r.range.replaceAll("'",""):'';
  if(!actual.startsWith(expected)||!/^\\d*$/.test(actual.slice(expected.length))||r.majorDimension!==undefined&&r.majorDimension!=='ROWS'||!Array.isArray(r.values))throw Error('queue_source_schema');
  return r.values;
 });
}
export async function readStableCatalogueSource({spreadsheetId,accessToken,project,fetchImpl=fetch}){
 if(typeof spreadsheetId!=='string'||!/^[A-Za-z0-9_-]{20,100}$/.test(spreadsheetId)||typeof accessToken!=='string'||!accessToken||accessToken.length>4096||/[\\r\\n]/.test(accessToken)||typeof project!=='function'||typeof fetchImpl!=='function')throw Error('queue_source_configuration');
 const url=new URL('https://sheets.googleapis.com/v4/spreadsheets/'+spreadsheetId+'/values:batchGet');
 url.searchParams.set('valueRenderOption','UNFORMATTED_VALUE');url.searchParams.set('majorDimension','ROWS');
 for(const range of queueRanges)url.searchParams.append('ranges',range);
 const read=async()=>readTables(await boundedJson(await fetchImpl(url.toString(),{headers:{Authorization:'Bearer '+accessToken},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000)})),spreadsheetId);
 const first=await read();
 // Validate and cap rows/columns on both snapshots, before returning anything.
 const projected=project(...first);
 const second=await read();
 project(...second);
 if(JSON.stringify(first)!==JSON.stringify(second))throw Error('queue_source_changed');
 return projected;
}
