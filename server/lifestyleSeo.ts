import {publicOrigin} from './seo';
import {editorialByline,publicByline,type LifestyleArticle} from '../src/domain/lifestyle';
const esc=(v:unknown)=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const json=(v:unknown)=>JSON.stringify(v).replace(/</g,'\\u003c');
export function lifestyleSeoRoute(path:string){const m=path.replace(/\/$/,'').match(/^\/lifestyle\/(phuket|bali)(?:\/(articles|category)\/([^/]+)|\/(archive))?$/);return m?{destination:m[1] as 'phuket'|'bali',kind:m[2]||m[4]||'destination',slug:m[3]?decodeURIComponent(m[3]):''}:null;}
/** Call only with the published projection from lifestyleBooks/{destination}/published. */
export function renderLifestyleHtml(path:string,articles:LifestyleArticle[],origin:string,locale:'ru'|'en',query='') {
 const route=lifestyleSeoRoute(path);if(!route)return null;
 const list=articles.filter(a=>a.status==='published'&&a.destination===route.destination&&a.locale===locale);
 const article=route.kind==='articles'?list.find(a=>a.slug===route.slug):null;
 const selected=route.kind==='category'?list.filter(a=>a.topic===route.slug):list;
 const missing=route.kind==='articles'&&!article;
 const title=article?.title||(missing?(locale==='ru'?'Материал не найден':'Story not found'):(route.destination==='phuket'?'Phuket Lifestyle':'Bali Lifestyle'));
 const description=article?.summary||(locale==='ru'?'Практические материалы редакции о жизни на острове.':'Editorial guides to everyday island life.');
 const canonical=origin.replace(/\/$/,'')+path+'?lang='+locale;
 const noindex=missing||!selected.length||!!query;
 const byline=article ? publicByline(article.author) : '';
 const schema=article?{'@context':'https://schema.org','@type':article.kind==='news'?'NewsArticle':'Article',headline:article.title,description:article.summary,author:{'@type':byline===editorialByline?'Organization':'Person',name:byline},...(article.publishedAt?{datePublished:new Date(article.publishedAt).toISOString()}:{}),...(article.updatedAt?{dateModified:new Date(article.updatedAt).toISOString()}:{}),inLanguage:locale,mainEntityOfPage:canonical,citation:article.sources.map(s=>s.url)}:null;
 const body=article?`<article><h1>${esc(title)}</h1><p>${esc(description)}</p><p>${esc(byline)} · ${esc(article.checkedAt)}</p>${article.body.split(/\n\s*\n/).map(p=>`<p>${esc(p).replace(/\n/g,'<br>')}</p>`).join('')}<h2>${locale==='ru'?'Источники':'Sources'}</h2><ul>${article.sources.map(s=>`<li><a href="${esc(s.url)}" rel="noopener noreferrer">${esc(s.title)}</a></li>`).join('')}</ul></article>`:`<h1>${esc(title)}</h1>${missing?'<p>404</p>':selected.map(a=>`<article><h2><a href="/lifestyle/${route.destination}/articles/${esc(a.slug)}?lang=${locale}">${esc(a.title)}</a></h2><p>${esc(a.summary)}</p></article>`).join('')}`;
 return {status:missing?404:200,title,description,canonical,noindex,head:`<title>${esc(title)}</title><meta name="description" content="${esc(description)}"><link rel="canonical" href="${esc(canonical)}"><meta name="robots" content="${noindex?'noindex,follow':'index,follow'}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${esc(canonical)}">${schema?`<script type="application/ld+json">${json(schema)}</script>`:''}`,body:`<main class="launch-home"><nav><a href="/lifestyle?lang=${locale}">Lifestyle</a> · <a href="/lifestyle/${route.destination}?lang=${locale}">${route.destination}</a></nav>${body}</main>`};
}
export function lifestyleSitemapEntries(articles:LifestyleArticle[],origin:string){return articles.filter(a=>a.status==='published').map(a=>({loc:origin.replace(/\/$/,'')+'/lifestyle/'+a.destination+'/articles/'+a.slug+'?lang='+a.locale,lastmod:a.checkedAt}));}

export async function listPublishedLifestyle(db:import('firebase-admin/firestore').Firestore|null):Promise<LifestyleArticle[]> {
 if(!db)return [];
 const {publicLifestyleArticle}=await import('./lifestyleCms');
 const groups=await Promise.all((['phuket','bali'] as const).map(async destination=>{const snap=await db.collection('lifestyleBooks/'+destination+'/published').get();return snap.docs.map(d=>publicLifestyleArticle(d.id,d.data())).filter(Boolean) as LifestyleArticle[]}));
 return groups.flat();
}
export function registerLifestylePages(app:import('express').Express,template:()=>Promise<string>,db:import('firebase-admin/firestore').Firestore|null,appUrl:string|undefined) {
 app.get(/^\/lifestyle\/(phuket|bali)(?:\/.*)?\/?$/,async(req,res,next)=>{
  if(req.path==='/lifestyle/editorial')return next();
  try {
   const all=await listPublishedLifestyle(db),locale=req.query.lang==='en'?'en':'ru';
   const route=lifestyleSeoRoute(req.path);
   if(!route){res.status(404).set('X-Robots-Tag','noindex').type('html').send('<!doctype html><html><title>404</title><h1>Страница не найдена / Page not found</h1><a href="/lifestyle">Lifestyle</a></html>');return;}
   const origin=publicOrigin(appUrl,req.get('host'),req.protocol);
   const result=renderLifestyleHtml(req.path,all,origin,locale,Object.keys(req.query).some(k=>k!=='lang')?'filtered':'');
   if(!result)return next();
   let html=(await template()).replace(/<title>[\s\S]*?<\/title>/i,'').replace(/<meta\s+(?:name="(?:description|robots)"|property="og:[^"]+")[^>]*>/gi,'').replace(/<link\s+rel="canonical"[^>]*>/gi,'');
   html=html.replace(/<html[^>]*>/i,'<html lang="'+locale+'">');
   html=html.replace('</head>',result.head+'</head>').replace('<div id="root"></div>',()=>'<div id="root">'+result.body+'</div>');
   res.status(result.status).set('Cache-Control','no-store').set('X-Robots-Tag',result.noindex?'noindex,follow':'index,follow').type('html').send(html);
  }catch{res.status(503).set('X-Robots-Tag','noindex').set('Cache-Control','no-store').type('html').send('<!doctype html><html><title>Lifestyle</title><h1>Lifestyle</h1><p>Журнал временно недоступен / Magazine temporarily unavailable</p></html>');}
 });
}
