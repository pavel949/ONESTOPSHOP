import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mediaEmulatorEnabled,parseLifestyleMediaUpload,matchingLifestyleMediaBytes,assertLifestyleMediaForPublication,validLifestyleAssetReference,assertLifestyleAssetReferences,lifestyleMediaLimits} from '../server/lifestyleMedia';
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aP1cAAAAASUVORK5CYII=','base64');
const upload={filename:'фото.png',contentType:'image/png',base64:png.toString('base64'),alt:'Редакционная фотография',license:'Автор предоставил права',rightsConfirmed:true};
const status=(n:number)=>(e:any)=>e.status===n;
test('media gates require explicit demo emulator; flags cannot enable production project',()=>{
 assert.equal(mediaEmulatorEnabled({}),false);
 assert.equal(mediaEmulatorEnabled({LIFESTYLE_MEDIA_MODE:'emulator',FIRESTORE_EMULATOR_HOST:'127.0.0.1:8080',LEDGER_PROJECT_ID:'demo-lifestyle'}),true);
 for(const change of [{LEDGER_PROJECT_ID:'gen-lang-client-0840393886'},{FIRESTORE_EMULATOR_HOST:'remote.example:8080'},{LIFESTYLE_MEDIA_MODE:'production'}])assert.equal(mediaEmulatorEnabled({LIFESTYLE_MEDIA_MODE:'emulator',FIRESTORE_EMULATOR_HOST:'127.0.0.1:8080',LEDGER_PROJECT_ID:'demo-lifestyle',...change}),false);
});
test('upload requires explicit rights, real permitted signatures, exact MIME and bounded file',()=>{
 assert.ok(parseLifestyleMediaUpload(upload).bytes.equals(png));
 assert.throws(()=>parseLifestyleMediaUpload({...upload,rightsConfirmed:false}),status(400));
 assert.throws(()=>parseLifestyleMediaUpload({...upload,filename:'../photo.png'}),status(400));
 assert.throws(()=>parseLifestyleMediaUpload({...upload,filename:'photo.jpg',contentType:'image/jpeg'}),status(415));
 assert.throws(()=>parseLifestyleMediaUpload({...upload,filename:'movie.mp4',contentType:'video/mp4'}),status(415));
 assert.throws(()=>parseLifestyleMediaUpload({...upload,base64:Buffer.alloc(lifestyleMediaLimits.fileBytes+1).toString('base64')}),status(413));
 assert.equal(matchingLifestyleMediaBytes(Buffer.from('%PDF-1.7\n/JavaScript (bad)\n%%EOF'),'application/pdf'),false);
 assert.equal(matchingLifestyleMediaBytes(Buffer.from('%PDF-1.7\n1 0 obj\n<<>>\nendobj\n%%EOF'),'application/pdf'),true);
 assert.equal(matchingLifestyleMediaBytes(Buffer.concat([png,Buffer.from('<script>')]),'image/png'),false);
});
test('unscanned uploaded media can never be published, including absolute private URLs',async()=>{
 await assertLifestyleMediaForPublication({} as any,'phuket',[{url:'https://trusted.example/cover.jpg'}]);
 for(const m of [{assetId:'a',url:'https://x.test/a'},{url:'/api/editorial/lifestyle/phuket/media/a/download'},{url:'https://site.test/api/editorial/lifestyle/phuket/media/a/download'}])await assert.rejects(assertLifestyleMediaForPublication({} as any,'phuket',[m]),status(409));
});
test('private media syntax binds island and rejects forged path, even before reading storage',()=>{
 const id='12345678-1234-1234-1234-123456789abc';
 const m={assetId:id,url:'/api/editorial/lifestyle/phuket/media/'+id+'/download'};
 assert.equal(validLifestyleAssetReference(m,'phuket'),true);
 assert.equal(validLifestyleAssetReference(m,'bali'),false);
 assert.equal(validLifestyleAssetReference({...m,url:'https://evil.test/'+m.url},'phuket'),false);
});
test('even valid draft media references fail closed without emulator gate',async()=>{
 const old=process.env.LIFESTYLE_MEDIA_MODE;delete process.env.LIFESTYLE_MEDIA_MODE;
 try{await assert.rejects(assertLifestyleAssetReferences({} as any,'phuket',[{assetId:'12345678-1234-1234-1234-123456789abc',url:'/api/editorial/lifestyle/phuket/media/12345678-1234-1234-1234-123456789abc/download'}]),status(503));}
 finally{if(old===undefined)delete process.env.LIFESTYLE_MEDIA_MODE;else process.env.LIFESTYLE_MEDIA_MODE=old;}
});
