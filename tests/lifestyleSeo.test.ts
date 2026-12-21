import assert from 'node:assert/strict';
import {test} from 'node:test';
import {renderLifestyleHtml,lifestyleSeoRoute,lifestyleSitemapEntries} from '../server/lifestyleSeo';
import {lifestylePage,type LifestyleArticle} from '../src/domain/lifestyle';
const article:LifestyleArticle={id:'fixture-guide',destination:'phuket',locale:'ru',slug:'fixture-guide',title:'<unsafe>',summary:'Fixture only',body:'Body\n\nSecond paragraph',topic:'family',audience:['residents'],kind:'guide',area:'',author:'Test editor',checkedAt:'2026-12-15',sources:[{title:'Test source',url:'https://example.org'}],media:[],relatedCategories:[],revision:1,status:'published',updatedAt:1797292800000,publishedAt:1797292800000};
test('public lifestyle routes recognise articles and leave editorial separate',()=>{
 assert.equal(lifestylePage('/lifestyle/phuket/articles/fixture-guide'),'phuket');
 assert.equal(lifestylePage('/lifestyle/bali/archive'),'bali');
 assert.equal(lifestylePage('/lifestyle/editorial'),null);
 assert.equal(lifestyleSeoRoute('/lifestyle/phuket/nope'),null);
});
test('article SSR escapes authored text and emits factual canonical metadata',()=>{
 const result=renderLifestyleHtml('/lifestyle/phuket/articles/fixture-guide',[article],'https://example.com','ru')!;
 assert.equal(result.status,200);assert.equal(result.noindex,false);
 assert.ok(result.body.includes('&lt;unsafe&gt;'));assert.ok(!result.body.includes('<unsafe>'));
 assert.ok(result.head.includes('application/ld+json'));assert.ok(result.head.includes('Article'));
 assert.equal(result.canonical,'https://example.com/lifestyle/phuket/articles/fixture-guide?lang=ru');
});
test('other islands, locales and drafts cannot be returned as article SSR',()=>{
 for(const [path,locale,items] of [
  ['/lifestyle/bali/articles/fixture-guide','ru',[article]],
  ['/lifestyle/phuket/articles/fixture-guide','en',[article]],
  ['/lifestyle/phuket/articles/fixture-guide','ru',[{...article,status:'draft'}]],
 ] as const){const result=renderLifestyleHtml(path,[...items],'https://example.com',locale)!;assert.equal(result.status,404);assert.equal(result.noindex,true);assert.ok(!result.body.includes('Test source'));}
});
test('filtered and empty lists remain noindex and sitemap excludes drafts',()=>{
 assert.equal(renderLifestyleHtml('/lifestyle/phuket',[article],'https://example.com','ru','q=fixture')!.noindex,true);
 assert.equal(renderLifestyleHtml('/lifestyle/bali',[article],'https://example.com','ru')!.noindex,true);
 const entries=lifestyleSitemapEntries([article,{...article,id:'draft',slug:'draft',status:'draft'}],'https://example.com');
 assert.equal(entries.length,1);assert.equal(entries[0].loc,'https://example.com/lifestyle/phuket/articles/fixture-guide?lang=ru');
});

test('API-only startup does not read the optional HTML template; HTML requests load it lazily',async()=>{
 const {registerLifestylePages}=await import('../server/lifestyleSeo');
 let loads=0,handler:any,html='';
 const app={get(_path:unknown,fn:unknown){handler=fn;}};
 registerLifestylePages(app as any,async()=>{loads++;return '<html lang="en"><head><title>Old</title></head><body><div id="root"></div></body></html>';},null,undefined);
 assert.equal(loads,0,'server registration must work before a client build exists');
 const res:any={status(){return this;},set(){return this;},type(){return this;},send(body:string){html=body;return this;}};
 await handler({path:'/lifestyle/phuket',query:{lang:'ru'},get:()=> '127.0.0.1:3000',protocol:'http'},res,()=>{});
 assert.equal(loads,1);assert.match(html,/<html lang="ru">/);assert.match(html,/canonical[^>]+127\.0\.0\.1:3000/);
});

test('only the editorial byline changes in public HTML and Article metadata',()=>{
 for (const [author,expected,type] of [
   ['OneStopShop Editorial','myUNO Editorial','Organization'],
   ['myUNO Editorial','myUNO Editorial','Organization'],
   ['Test editor','Test editor','Person'],
 ]){
   const publication={...article,author};
   const result=renderLifestyleHtml('/lifestyle/phuket/articles/fixture-guide',[publication],'https://example.com','ru')!;
   assert.ok(result.body.includes('<p>'+expected+' · '));
   assert.ok(result.head.includes(JSON.stringify({'@type':type,name:expected})));
   assert.doesNotMatch(result.head+result.body,/OneStopShop/);
   assert.equal(publication.author,author);
 }
});

test('Lifestyle opens the Phuket edition. Its canonical, archive and old guide links remain distinct',()=>{
 const root=renderLifestyleHtml('/lifestyle',[article],'https://example.com/','ru')!;
 assert.equal(root.canonical,'https://example.com/lifestyle/phuket?lang=ru');
 assert.equal(root.noindex,false);
 assert.match(root.body,/\/lifestyle\/phuket\/archive\?lang=ru/);
 assert.match(root.body,/\/phuket\/guides\?lang=ru/);
 assert.doesNotMatch(root.head,/hreflang/);
 assert.equal(lifestyleSeoRoute('/lifestyle/phuket/category/%E0%A4%A'),null);
 assert.equal(lifestyleSeoRoute('/lifestyle/phuket/articles/bad%2Fid'),null);
});

test('alternate language links require an explicit published translation, with original-only fallback',()=>{
 const path='/lifestyle/phuket/articles/'+article.slug;
 const original={...article,storyId:'verified-link'};
 const missing=renderLifestyleHtml(path,[original],'https://example.com','en')!;
 assert.equal(missing.status,404);
 assert.match(missing.body,/href="\/lifestyle\/phuket\/articles\/fixture-guide\?lang=ru" lang="ru"/);
 assert.doesNotMatch(missing.head,/hreflang/);
 const translation={...original,id:'other',locale:'en' as const,slug:'translated'};
 const available=renderLifestyleHtml(path,[original,translation],'https://example.com','ru')!;
 assert.match(available.head,/hreflang="en" href="https:\/\/example.com\/lifestyle\/phuket\/articles\/translated\?lang=en"/);
 assert.match(available.head,/hreflang="ru"/);
 for(const other of [{...translation,status:'draft'},{...translation,slug:original.slug,storyId:'unrelated'}]){
   assert.doesNotMatch(renderLifestyleHtml(path,[original,other],'https://example.com','ru')!.head,/hreflang/);
 }
});

test('visible reporting matches the media, event, byline and source metadata',()=>{
 const report:LifestyleArticle={...article,kind:'event',venue:'Test venue',area:'Bangtao',
  event:{startsAt:'2026-02-12',endsAt:'2026-02-14'},eventPast:true,correction:'Timing corrected',disclosure:'Partner invitation',
  media:[
   {kind:'image',url:'https://example.org/beach.jpg',alt:'View',license:'Granted',credit:'Photo credit'},
   {kind:'video',url:'https://youtu.be/aabbccddee1',alt:'Film',license:'Granted',poster:'https://example.org/poster.jpg',transcript:'On the promenade',durationSeconds:61},
   {kind:'pdf',url:'https://example.org/map.pdf',alt:'Map',license:'Granted'},
  ],sources:[...article.sources,{title:'Unsafe',url:'javascript:alert(1)'}]};
 const page=renderLifestyleHtml('/lifestyle/phuket/articles/'+article.slug,[report],'https://example.com','ru')!;
 assert.match(page.head,/og:image" content="https:\/\/example.org\/beach.jpg/);
 for(const value of ['Test venue','2026-02-12','Photo credit','On the promenade','map.pdf','Test source','Timing corrected','Partner invitation','Мероприятие завершилось'])
  assert.ok(page.body.includes(value),value);
 assert.doesNotMatch(page.head+page.body,/javascript:/);
 const data=JSON.parse(page.head.match(/application\/ld\+json">([\s\S]*?)<\/script>/)![1]);
 assert.equal(data.about['@type'],'Event');
 assert.equal(data.about.location.name,'Test venue');
 assert.equal(data.video[0]['@type'],'VideoObject');
 assert.equal(data.video[0].duration,'PT61S');
 assert.doesNotMatch(renderLifestyleHtml('/lifestyle',[report],'https://example.com','ru')!.body,/articles\/fixture-guide/);
 assert.match(renderLifestyleHtml('/lifestyle/phuket/archive',[report],'https://example.com','ru')!.body,/articles\/fixture-guide/);
});

test('sitemap adds exactly one matching edition alongside its stories and keeps archived guides',async()=>{
 const {buildSitemap}=await import('../server/seo');
 const base='https://example.com';
 const xml=buildSitemap(base,[],undefined,[],lifestyleSitemapEntries([article,{...article,slug:'another'}],base));
 assert.equal(xml.match(/\/lifestyle\/phuket\?lang=ru/g)?.length,1);
 assert.match(xml,/\/phuket\/guides/);
 assert.doesNotMatch(xml,/\/lifestyle\/phuket\?lang=en|\/lifestyle\/bali/);
});

test('direct article requests use the CMS slug lookup without loading an island feed or an unrelated destination',async()=>{
 const {registerLifestylePages}=await import('../server/lifestyleSeo');
 const {id,destination,status,revision,updatedAt,publishedAt,...fields}=article;
 const content={...fields,title:'A walk $& by the sea',storyId:'story-1'};
 const record={destination,status,revision,updatedAt,publishedAt,content};
 const snapshot={id,exists:true,data:()=>record,get:(key:string)=>({
  'content.locale':content.locale,'content.slug':content.slug,destination,
 } as Record<string,unknown>)[key]};
 const calls:string[]=[];
 const db={
  doc(path:string){
   calls.push(path);
   return {get:async()=>({get:()=>path.endsWith('/ru-fixture-guide')?id:undefined})};
  },
  collection(path:string){
   calls.push(path);
   return {
    doc:(key:string)=>({get:async()=>{assert.equal(key,id);return snapshot;}}),
    where:()=>({get:async()=>({docs:[snapshot]})}),
    get:async()=>{throw new Error('Whole collection read');},
   };
  },
 };
 let handler:any;
 const template='<html lang="en"><head><title>Old</title><meta name="twitter:title" content="Old"><link rel="canonical" href="/old"><script type="application/ld+json">{"name":"Old"}</script></head><body><div id="root"></div></body></html>';
 registerLifestylePages({get:(_:unknown,fn:any)=>{handler=fn;}} as any,async()=>template,db as any,'https://example.org');
 async function request(lang:string){
  const result={status:0,html:''};
  const res:any={status(code:number){result.status=code;return this;},set(){return this;},type(){return this;},send(body:string){result.html=body;}};
  await handler({path:'/lifestyle/phuket/articles/fixture-guide',query:{lang},get:()=>'',protocol:'https'},res,(e:Error)=>{throw e;});
  return result;
 }
 const ru=await request('ru');
 assert.equal(ru.status,200);
 assert.equal(ru.html.match(/<h1>/g)?.length,1);
 assert.match(ru.html,/A walk \$&amp; by the sea/);
 assert.doesNotMatch(ru.html,/Old|\/old/);
 const en=await request('en');
 assert.equal(en.status,404);
 assert.match(en.html,/fixture-guide\?lang=ru" lang="ru"/);
 assert.doesNotMatch(en.html,/hreflang|Test source/);
 assert.ok(calls.every(path=>path.startsWith('lifestyleBooks/phuket/')));
});

test('a grouped public section shows its localized name and matching editorial topics',()=>{
 for (const locale of ['en','ru'] as const) {
   const related={...article,locale,title:'Family story'};
   const other={...related,slug:'other',title:'Unrelated',topic:'food'};
   const result=renderLifestyleHtml('/lifestyle/phuket/category/living',[related,other],'https://example.test',locale)!;
   assert.ok(result.title.startsWith(locale==='ru'?'Жизнь на острове':'Living Here'));
   assert.equal(result.noindex,false);
   assert.match(result.body,/Family story/);
   assert.doesNotMatch(result.body,/Unrelated/);
   const exact=renderLifestyleHtml('/lifestyle/phuket/category/family',[related,other],'https://example.test',locale)!;
   assert.match(exact.body,/Family story/);
 }
});
