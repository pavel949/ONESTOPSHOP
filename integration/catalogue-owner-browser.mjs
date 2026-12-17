// Synthetic test harness, bound to loopback. Not an application route.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {Readable} from 'node:stream';
import {build} from 'esbuild';

export async function exerciseOwnerBrowser({http,channel,ref,withdraw}){
 if(!['oss','myuno'].includes(channel)||ref?.supplierId!=='TEST'||ref?.offerId!=='S02'||ref?.version!==2)throw Error('synthetic fixture only');
 if(typeof http!=='function'||typeof withdraw!=='function'||process.env.CATALOGUE_HUB_BROWSER!=='1')throw Error('browser test not enabled');
 const {chromium}=await import('playwright').catch(()=>import('@playwright/test'));
 const source=`import React from 'react';import {createRoot} from 'react-dom/client';import CatalogueOwnerReview from './src/components/CatalogueOwnerReview.tsx';
 const actor=new URLSearchParams(location.search).get('actor')==='owner'?'owner':'guest';
 const request=async body=>{const r=await fetch('/review',{method:'POST',headers:{Authorization:actor,'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store'});if(!r.ok)throw Error('review_unavailable');return r.json()};
 createRoot(document.getElementById('root')).render(<CatalogueOwnerReview channel={${JSON.stringify(channel)}} reference={${JSON.stringify(ref)}} request={request} isRu={false}/>);`;
 const bundle=await build({stdin:{contents:source,resolveDir:process.cwd(),sourcefile:'catalogue-owner-browser.tsx',loader:'tsx'},bundle:true,write:false,platform:'browser',format:'iife',jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'},logLevel:'silent'});
 assert.equal(bundle.outputFiles.length,1);
 const requests=[];
 const server=createServer(async(req,res)=>{
  try{
   const path=new URL(req.url??'/', 'http://127.0.0.1').pathname;
   res.setHeader('Cache-Control','private, no-store');res.setHeader('X-Content-Type-Options','nosniff');
   if(req.method==='GET'&&path==='/'){res.setHeader('Content-Type','text/html; charset=utf-8');res.end('<!doctype html><html><head><meta charset="utf-8"></head><body><div id="root"></div><script src="/app.js"></script></body></html>');return}
   if(req.method==='GET'&&path==='/app.js'){res.setHeader('Content-Type','application/javascript');res.end(bundle.outputFiles[0].text);return}
   if(req.method==='POST'&&path==='/review'){
    const response=await http(new Request('http://127.0.0.1/review',{method:'POST',headers:{Authorization:req.headers.authorization??'','Content-Type':req.headers['content-type']??''},body:Readable.toWeb(req),duplex:'half'}));
    requests.push({actor:req.headers.authorization,status:response.status});res.statusCode=response.status;for(const [k,v] of response.headers)res.setHeader(k,v);res.end(await response.text());return
   }
   res.statusCode=404;res.end();
  }catch{res.statusCode=503;res.end('unavailable')}
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)});
 let browser;
 try{
  const origin='http://127.0.0.1:'+server.address().port;
  browser=await chromium.launch({headless:true});
  const page=await browser.newPage({viewport:{width:390,height:844}});
  const pageErrors=[];page.on('pageerror',e=>pageErrors.push(String(e)));
  await page.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
  const inspect=()=>page.getByRole('button',{name:'Inspect native revision',exact:true}).click();
  const approve=()=>page.getByRole('button',{name:'Approve this revision',exact:true});
  await page.goto(origin+'/?actor=guest');await inspect();await page.getByRole('alert').waitFor();
  assert.equal(await approve().count(),0);assert.ok(requests.some(r=>r.actor==='guest'&&r.status===401));
  await page.goto(origin+'/?actor=owner');await inspect();
  await page.getByText('Ready for review · '+channel+' · v2',{exact:true}).waitFor();
  await page.getByText('1100.5',{exact:true}).waitFor();
  assert.doesNotMatch(await page.locator('body').innerText(),/supplier@example.invalid/);
  await approve().click();
  await page.getByText('Approved · not published · '+channel+' · v2',{exact:true}).waitFor();
  assert.equal(await approve().count(),0);
  await page.reload();await inspect();
  await page.getByText('Approved · not published · '+channel+' · v2',{exact:true}).waitFor();
  await withdraw();await inspect();
  await page.getByText('Approval invalidated · '+channel+' · v2',{exact:true}).waitFor();
  assert.equal(await approve().count(),0);assert.deepEqual(pageErrors,[]);
  console.log('CATALOGUE_BROWSER_E2E_PASS '+channel+' native review, reload, denied guest, withdrawn rights');
 }finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve))}
}
