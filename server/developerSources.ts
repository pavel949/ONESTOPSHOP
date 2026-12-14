import {lookup} from 'node:dns/promises'
import {get} from 'node:https'
import {createHash} from 'node:crypto'
import ipaddr from 'ipaddr.js'
import {completePreview,type SourceReport,classify,fields,publicLink,safeMaterials,type DeveloperPreview,type DeveloperSources,type Material} from '../src/domain/developerSources'

export function publicAddress(ip:string){
 const address=ipaddr.parse(ip)
 return address.kind()==='ipv4'&&address.range()==='unicast'&&!ip.startsWith('192.0.0.')&&!ip.startsWith('192.88.99.')
}

// Resolve once, connect to the validated address and preserve TLS hostname verification.
export function approvedRedirect(raw:string,location:string){
 const target=publicLink(new URL(location,raw).href)
 const host=(u:string)=>new URL(u).hostname.replace(/^www[.]/,'')
 if(!target||host(raw)!==host(target))throw Error('redirect host')
 return target
}
async function readPublic(raw:string,depth=0):Promise<string>{
 const url=new URL(publicLink(raw))
 if(depth>3)throw Error('redirect')
 const {address}=await lookup(url.hostname,{family:4})
 if(!publicAddress(address))throw Error('address')
 return new Promise((resolve,reject)=>{
  const request=get(url,{agent:false,lookup:(_host,_options,done)=>done(null,address,4),family:4,
   signal:AbortSignal.timeout(16000),headers:{'Accept-Language':'en','Accept':'text/html','User-Agent':'OneStopShop/1.0 (project catalog)'}},res=>{
    res.on('error',reject)
    if(res.statusCode&&res.statusCode>=300&&res.statusCode<400&&res.headers.location){
      const target=res.headers.location
      res.destroy()
      try{resolve(readPublic(approvedRedirect(raw,target),depth+1))}catch(err){reject(err)}
      return
    }
    if(res.statusCode!==200||!res.headers['content-type']?.startsWith('text/html')){reject(Error('html'));res.destroy();return}
    const chunks:Buffer[]=[]
    let bytes=0
    res.on('data',(chunk:Buffer)=>{
      bytes+=chunk.length
      if(bytes>8*1024*1024){reject(Error('size'));res.destroy();return}
      chunks.push(chunk)
    })
    res.on('end',()=>resolve(Buffer.concat(chunks).toString('utf8')))
  })
  request.on('error',reject)
 })
}
const clean=(s:string)=>s.replace(/<[^>]*>/g,' ').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/\s+/g,' ').trim()
export function extractPage(url:string,html:string){
 const materials:Material[]=[]
 html=html.replace(/<!--[\s\S]*?-->/g,'').replace(/<(script|style|template|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi,'')
 const drive=new URL(url).hostname==='drive.google.com'
 if(drive){
  for(const row of html.split('<tr ').slice(1,151)){
   const id=row.match(/data-id="([\w-]{10,120})"/)?.[1]
   const label=row.match(/aria-label="([^"]+)"/)?.[1]||''
   if(!id||!label||/spa.{0,10}s remaining|contracts?|passport|personal|договор|owners? list/i.test(label))continue
   const folder=/folder$/i.test(label)
   const title=clean(label.replace(/ (Shared )?(folder|PDF|video|image|Google Docs|Google Sheets)$/i,'')).slice(0,180)
   materials.push({title,kind:classify(title),url:'https://drive.google.com/'+(folder?'drive/folders/'+id:'file/d/'+id+'/view'),version:row.match(/aria-label="Modified ([^"]+)"/)?.[1]?.slice(0,60)||''})
  }
  return {materials,description:''}
 }
 const page=html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,'')
 const description=clean(page.match(/<meta[^>]*name=["']description["'][^>]*content="([^"]+)"/i)?.[1]||page.match(/<p\b[^>]*>([^<]{60,1500})<\/p>/i)?.[1]||'').slice(0,1200)
 for(const m of page.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]{0,1600}?)<\/a>/gi)){
  let href=''
  try{href=publicLink(new URL(m[1],url).href)}catch{continue}
  const title=clean(m[2]).slice(0,180)
  if(!href||!title)continue
  const kind=classify(title+' '+new URL(href).pathname)
  if(kind==='overview'&&!/FAQ|sales.?kit|brochure|project|overview|брошюр|проект/i.test(title))continue
  materials.push({title,kind,url:href})
  if(materials.length>=80)break
 }
 return {materials,description}
}

export async function previewSources(config:DeveloperSources,read=readPublic):Promise<DeveloperPreview>{
 const urls=[...new Set(fields.map(k=>config[k]?.trim()).filter(Boolean))]
 if(!urls.length||urls.some(u=>!publicLink(u)))throw Error('invalid')
 const incomplete:string[]=[]
 const reports:SourceReport[]=[]
 const checksum=(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex')
 let truncated=false
 let description=''
 const rows:Material[]=[]
 async function collect(url:string){
  try{
   const html=await read(url)
   const page=extractPage(url,html)
   if(page.materials.length>=80||new URL(url).hostname==='drive.google.com'&&html.split('<tr ').length>151)truncated=true
   reports.push({url,items:page.materials.length,digest:checksum([page.description,page.materials.map(m=>JSON.stringify(m)).sort()])})
   if(!page.materials.length&&!page.description)throw Error('empty')
   return page
  }catch{incomplete.push(url);return null}
 }
 const pages=await Promise.all(urls.map(collect))
 for(const page of pages)if(page){description ||= page.description;rows.push(...page.materials)}
 const direct=pages.flatMap((page,i)=>new URL(urls[i]).hostname==='drive.google.com'?page?.materials||[]:[])
 const folderCandidates=safeMaterials(direct).filter(m=>!urls.includes(m.url)&&m.url.startsWith('https://drive.google.com/drive/folders/')&&/construction|floor plans|price list|payment|brochure|FAQ/i.test(m.title))
 if(folderCandidates.length>6)truncated=true
 const folders=folderCandidates.slice(0,6)
 const nested=await Promise.all(folders.map(f=>collect(f.url)))
 nested.forEach((page,i)=>page?.materials.forEach(m=>rows.push({...m,kind:m.kind==='overview'?folders[i].kind:m.kind})))
 const unique=new Map<string,Material>()
 const conflict=new Set<string>()
 for(const m of rows){
   const canonical=new URL(m.url)
   canonical.hash=''
   const key=canonical.href
   const existing=unique.get(key)
   if(!existing)unique.set(key,m)
   else if(existing.kind!==m.kind||existing.version&&m.version&&existing.version!==m.version)conflict.add(key)
   else if(!existing.version&&m.version)unique.set(key,m)
 }
 const conflicts=[...conflict].sort()
 const ordered=[...unique.entries()].filter(([key])=>!conflict.has(key)).sort(([a],[b])=>a.localeCompare(b)).map(([,row])=>row)
 const materials=safeMaterials(ordered)
 if(ordered.length>materials.length)truncated=true
 if(!materials.length&&!description&&!conflicts.length)throw Error('no data')
 reports.sort((a,b)=>a.url.localeCompare(b.url))
 incomplete.sort()
 const digest=checksum([description,materials,reports,conflicts,truncated,incomplete])
 return {description,materials,incomplete,digest,reports,conflicts,truncated,checkedAt:new Date().toISOString()}
}

import type {Firestore} from 'firebase-admin/firestore'
export function sourceKey(data:DeveloperSources){
 return createHash('sha256').update(JSON.stringify(fields.map(field=>data[field]||''))).digest('hex')
}

// Private admin-only staging. Reading or refreshing sources never updates a published project.
export async function refreshDevelopments(db:Firestore){
 const projects=await db.collection('properties').where('newDevelopmentSpecs.sources.watch','==',true).get()
 let checked=0,failed=0
 for(const doc of projects.docs){
  const config=doc.get('newDevelopmentSpecs.sources') as DeveloperSources
  const key=sourceKey(config)
  const ref=db.collection('developmentPreviews').doc(doc.id)
  const now=Date.now()
  const acquired=await db.runTransaction(async tx=>{
   const old=await tx.get(ref)
   if(old.get('key')===key&&old.get('next')>now)return false
   tx.set(ref,{key,next:now+300000},{merge:old.get('key')===key})
   return true
  })
  if(!acquired)continue
  const draft=await previewSources(config).catch(()=>null)
  const saved=await db.runTransaction(async tx=>{
   const [project,lease]=await tx.getAll(doc.ref,ref)
   const current=project.get('newDevelopmentSpecs.sources') as DeveloperSources|undefined
   if(!current?.watch||sourceKey(current)!==key||lease.get('key')!==key||lease.get('next')!==now+300000)return false
   if(draft){
     if(completePreview(draft)){
       // Immutable, server-only revisions. Identical source content is stored once.
       const version=ref.collection('revisions').doc(draft.digest)
       if(!(await tx.get(version)).exists)tx.create(version,{key,draft})
     }
     tx.set(ref,{key,draft,next:now+(completePreview(draft)?86400000:3600000)})
   }
   else tx.set(ref,{key,error:true,next:now+3600000})
   return true
  })
  if(saved){if(draft)checked++;else failed++}
 }
 return {checked,failed}
}

export function startDevelopmentWatch(db:Firestore|null){
 if(!db||process.env.DEVELOPMENT_WATCH_ENABLED!=='true')return
 let running=false
 async function tick(){
  if(running)return
  running=true
  try{console.log('[development sources]',await refreshDevelopments(db!))}
  catch{console.warn('[development sources] refresh unavailable')}
  finally{running=false}
 }
 void tick()
 setInterval(tick,3600000).unref()
}
