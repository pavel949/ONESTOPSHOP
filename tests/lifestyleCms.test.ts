import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validLifestyleContent, publicLifestyleArticle, lifestyleRole } from '../server/lifestyleCms';

const content = {
  locale:'ru',slug:'old-town-walk',title:'Старый город',summary:'Как подготовить прогулку',body:'Проверьте маршрут и погоду перед выходом.',
  topic:'places',audience:['visitor'],kind:'guide',area:'Phuket Town',author:'Редакция',checkedAt:'2026-12-15',
  sources:[{title:'Туристическое управление',url:'https://www.tourismthailand.org/'}],media:[],relatedCategories:[],
};
test('editorial content accepts factual text and rejects unsafe or incomplete media',()=>{
  assert.equal(validLifestyleContent(content),true);
  for (const value of [null,[],{...content,slug:undefined},{...content,checkedAt:'2026-99-99'},
    {...content,body:'<script>alert(1)</script>'},{...content,sources:[{title:'x',url:'javascript:alert(1)'}]},
    {...content,media:[{kind:'image',url:'https://example.com/a.jpg',alt:'',license:'unknown'}]},
    {...content,media:[{kind:'video',url:'https://youtube.com/watch?v=a',alt:'Video',license:'Embed'}]},
    {...content,kind:'review'},{...content,kind:'event'}, {...content,privateNotes:'must not leak'}]) {
    assert.equal(validLifestyleContent(value),false);
  }
});
test('public projection cannot leak private history and rejects drafts',()=>{
  assert.equal(publicLifestyleArticle('a',{status:'draft',content}),null);
  const result=publicLifestyleArticle('a',{destination:'phuket',status:'published',content,revision:3,lastEditor:'private-uid',privateNotes:'secret',updatedAt:1,publishedAt:1});
  assert.ok(result);
  assert.equal('lastEditor' in result,false);
  assert.equal('privateNotes' in result,false);
  const review=publicLifestyleArticle('r',{status:'published',content:{...content,kind:'review',visitEvidence:'Internal visit log'}});
  assert.ok(review);
  assert.equal('visitEvidence' in review,false);
});
test('existing grants stay verified-email matched, expiring and Phuket-only; inactive admins cannot use email fallback',async()=>{
  const docs:Record<string,any>={'editorGrants/a':{email:'a@example.test',role:'author',expiresAt:{toMillis:()=>Date.now()+60000}}};
  const db={doc:(path:string)=>({get:async()=>({exists:!!docs[path],data:()=>docs[path],get:(key:string)=>docs[path]?.[key]})})} as any;
  assert.equal(await lifestyleRole(db,{uid:'a',email:'a@example.test'},'phuket'),'author');
  assert.equal(await lifestyleRole(db,{uid:'a',email:'a@example.test'},'bali'),null);
  assert.equal(await lifestyleRole(db,{uid:'a',email:'wrong@example.test'},'phuket'),null);
  docs['editorGrants/a'].expiresAt={toMillis:()=>0};
  assert.equal(await lifestyleRole(db,{uid:'a',email:'a@example.test'},'phuket'),null);
  docs['admins/a']={active:false};
  assert.equal(await lifestyleRole(db,{uid:'a',email:'pavel@ignatevestate.com'},'bali'),null);
});

test('uploaded media stays private and videos accept only YouTube URLs with a transcript',()=>{
 const video={kind:'video',url:'https://www.youtube.com/watch?v=dQw4w9WgXcQ',alt:'Video',license:'Embedding permission reviewed',transcript:'Text version'};
 assert.equal(validLifestyleContent({...content,media:[video]}),true);
 for(const url of ['https://example.test/video.mp4','https://vimeo.com/123','https://youtube.com/not-watch?v=dQw4w9WgXcQ'])assert.equal(validLifestyleContent({...content,media:[{...video,url}]}),false);
 const assetId='12345678-1234-1234-1234-123456789012';
 const media={kind:'image',assetId,url:'/api/editorial/lifestyle/phuket/media/'+assetId+'/download',alt:'Synthetic photo',license:'Synthetic fixture rights'};
 assert.equal(validLifestyleContent({...content,media:[media]}),true);
 assert.equal(validLifestyleContent({...content,media:[{...media,url:'https://example.test/photo.png'}]}),false);
 assert.equal(publicLifestyleArticle('private',{destination:'phuket',status:'published',content:{...content,media:[media]}}),null,'forged published documents must not expose quarantine metadata');
});
