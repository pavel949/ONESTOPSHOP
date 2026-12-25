import {test} from 'node:test'
import assert from 'node:assert/strict'
import {areaLabel,decodeDistricts,isWholeIsland,nearName,partnerDistricts,rentalDistricts} from '../src/domain/areaNames'
test('shared rental districts preserve names, normalize aliases and reject malformed entries',()=>{
 assert.deepEqual(decodeDistricts(JSON.stringify(['Bang Tao','Bangtao','Kamala','Rawai',false,''])),['Bang Tao','Kamala','Rawai'])
 assert.deepEqual(decodeDistricts('{'),[])
 assert.deepEqual(decodeDistricts('null'),[])
 assert.deepEqual(rentalDistricts('bali',['Ubud']),['Ubud'])
 assert(rentalDistricts('phuket',[]).includes('Kamala'))
})
test('suggest one typo without matching unrelated words',()=>{
 for(const x of ['kamla','kamaala','kamlaa','kamalae','kamalaа','kamala'.replace('m','n')])assert(nearName(x,'kamala'))
 for(const x of ['ka','kamala','rawai','kamxxa'])assert(!nearName(x,'kamala'))
})
test('a partner can name the whole island or any district guests search by, in Russian',()=>{
 const list=partnerDistricts('phuket',['Bangtao','Cherngtalay','Rawai','Kata'])
 assert(isWholeIsland(areaLabel(list[0],(_,en)=>en)))
 for(const id of ['Patong','Kamala','Chalong'])assert(list.includes(id),id)
 assert.equal(new Set(list).size,list.length)
 for(const id of list)assert.match(areaLabel(id,ru=>ru),/^[А-Яа-я -]+$/,id)
 assert.deepEqual(partnerDistricts('bali',['Ubud']),['Ubud'])
})
