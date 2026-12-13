import test from 'node:test';
import assert from 'node:assert/strict';
import {catalogDrafts,catalogCsv} from '../src/domain/catalogIntake';
import {parseDelimited} from '../src/domain/unitImport';
const source='Title: Catamaran\nArea: Chalong\nDescription: Crew, "lunch"\n---\nНазвание: Байк';
test('catalogue excerpts and CSV preserve boundaries',()=>{
 const rows=catalogDrafts(source);
 assert.equal(rows.length,2);
 for(const mode of ['service','experience'] as const){
 const table=parseDelimited(catalogCsv(mode,rows));
 assert.equal(table.length,2);
 assert.equal(table[0].length,mode==='service'?5:9);
 assert.equal(table[0].at(-1),'Crew, "lunch"');
 }
});
test('reject invented text, duplicates, contacts and oversized catalogues',()=>{
 for(const s of ['Title: =formula','Title: phone +66 812345678','Title: a@test.test',Array(14).fill('Title: Test').join('\n---\n'),'Title: '+'x'.repeat(12000)])assert.deepEqual(catalogDrafts(s),[]);
 assert.deepEqual(catalogDrafts(source,[{title:'Luxury'}]),[]);
 assert.deepEqual(catalogDrafts(source,[{title:'Байк',usd:3,approved:true}]),[{title:'Байк'}]);
});
