import {test} from 'node:test'
import assert from 'node:assert/strict'
import {decodeDistricts,nearName,rentalDistricts} from '../src/domain/areaNames'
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
