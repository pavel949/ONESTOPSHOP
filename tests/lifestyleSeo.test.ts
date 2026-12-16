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
