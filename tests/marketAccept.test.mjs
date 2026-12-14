import {test} from 'node:test'
import assert from 'node:assert/strict'
import {checkMarket} from '../scripts/market-accept.mjs'
function fixture(path,override){
 return async(url,opts)=>{
   assert.equal(opts.redirect,'error')
   assert.equal(opts.headers['X-Serverless-Authorization'],'Bearer test')
   if(path===url.pathname)return override
   switch(url.pathname){
     case '/api/admin/readiness':return new Response('',{status:401})
     case '/healthz/':return Response.json({ok:true})
     case '/readyz':return Response.json({ok:false},{status:503})
     case '/api/release':return Response.json({sourceId:'expected'})
     case '/api/public-config':return Response.json({paymentRails:{demo:false}})
     case '/assets/site.js':return new Response('1',{headers:{'content-type':'application/javascript'}})
     default:return new Response('<meta name="oss-release" content="expected"><script src="/assets/site.js"></script>')
   }
 }
}
test('guest release probe refuses stale clients, public admin endpoints, simulators and 403',async()=>{
 const probe=(path,res)=>checkMarket('https://example.invalid','expected','test',fixture(path,res))
 await probe()
 for(const [path,response] of [
   ['/assets/site.js',new Response('<html/>',{headers:{'content-type':'application/javascript'}})],
   ['/phuket/services/flowers',new Response('<meta name="oss-release" content="expected"><script src="/assets/old.js"></script>')],
   ['/api/admin/readiness',new Response('private')],
   ['/phuket/services/car-rental',new Response('stale')],
   ['/api/public-config',Response.json({paymentRails:{demo:true}})],
   ['/healthz/',new Response('',{status:404})],
   ['/healthz/',Response.json({ok:false})],
   ['/api/release',new Response('',{status:403})]
 ])await assert.rejects(probe(path,response))
})
test('storefront acceptance distinguishes payment readiness and validates deep links',async()=>{
 const run=(path,res)=>checkMarket('https://example.invalid','expected','test',fixture(path,res))
 assert.deepEqual(await run(),{storefront:true,htmlRoutes:14,settlement:false,cardConfigured:false})
 await assert.rejects(run('/readyz',Response.json({ok:false})))
 await assert.rejects(run('/phuket/real-estate/projects',new Response('stale')))
})

test('candidate identity is pinned before and after the route sweep even for same-source revisions', async()=>{
 for(const drift of [false,true]){
  let reads=0
  const check=checkMarket('https://example.invalid','expected','test',async(url,opts)=>{
   if(url.pathname==='/api/release'){
    reads++
    return Response.json({sourceId:'expected',revision:drift&&reads===2?'old':'candidate'})
   }
   return fixture('',null)(url,opts)
  },'candidate')
  if(drift)await assert.rejects(check,/Wrong Cloud Run revision/)
  else await check
  assert.equal(reads,2)
 }
})
