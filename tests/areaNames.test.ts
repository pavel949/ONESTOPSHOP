import test from 'node:test'
import assert from 'node:assert/strict'
import {areaChoices,canonicalArea,areaKey} from '../src/domain/areaNames'
import {matchesBilingualQuery} from '../src/i18n'

test('district chips preserve original IDs and deduplicate aliases',()=>{
 assert.deepEqual(areaChoices(['Bang Tao','bang-tao','Бангтао','Kamala','КАМАЛА','Равай','Rawai','Laguna']),[
   ['Bang Tao','Bangtao'],['Kamala','Kamala'],['Равай','Rawai'],['Laguna','Laguna']
 ])
 assert.equal(areaKey('ราไวย์'),areaKey('Rawai'))
 assert.equal(canonicalArea('Bang Tao Beach'),'Bangtao Beach')
 assert.equal(canonicalArea('Rawaiya'),'Rawaiya')
})
test('mixed language and hyphenated district searches work in both directions',()=>{
 assert.ok(matchesBilingualQuery('Villa · Банг-Тао','Bangtao villa'))
 assert.ok(matchesBilingualQuery('Villa · Bang Tao','Бангтао вилла'))
 assert.ok(matchesBilingualQuery('Hotel Kamala','Камала'))
 assert.ok(matchesBilingualQuery('Rawai','Раваи'))
 assert.ok(matchesBilingualQuery('Банг Тао','Банг'))
 assert.ok(!matchesBilingualQuery('Kamala','Rawai'))
})
