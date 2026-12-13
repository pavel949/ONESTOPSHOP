import test from 'node:test';
import assert from 'node:assert/strict';
import {buildFleetListing, fleetKey, newFleetDraft, parseFleetDraft} from '../src/domain/fleetDraft';

const sample = {...newFleetDraft(), title:' Fleet 1 ', area:'Phuket', description:'Pickup included', specs:'2025',
  capacity:'5', pricePerDay:'35', pricePerWeek:'210', image:'https://example.org/fleet.png'};
test('Fleet draft scope and recovery exclude forged ownership and moderation fields', () => {
  assert.equal(new Set([fleetKey('a','b'),fleetKey('b','a'),fleetKey('a','b','1'),fleetKey('a','c')]).size,4);
  assert.deepEqual(parseFleetDraft(JSON.stringify({...sample, ownerId:'other', approvalStatus:'approved'})),sample);
  for(const raw of [null, '{', '{}', JSON.stringify({...sample,category:'bike'}), JSON.stringify({...sample,capacity:1})])
    assert.equal(parseFleetDraft(raw),null);
});
test('Cars and yachts preserve photo, prices, capacity and destination', () => {
  for(const category of ['car','yacht'] as const)
    assert.deepEqual(buildFleetListing({...sample,category},'phuket'),{...sample, category, title:'Fleet 1',capacity:5,pricePerDay:35,pricePerWeek:210,destinationId:'phuket'});
});
test('Invalid fleet submissions stop before persistence', () => {
  for(const change of [{area:' '},{title:'x'},{pricePerDay:'0'},{pricePerWeek:'1.1'},{capacity:'201'},{pricePerDay:'250001'},{image:'http://example.org'},{image:'https://user@example.org'}])
    assert.equal(buildFleetListing({...sample,...change},'phuket'),null);
  assert.equal(buildFleetListing(sample,''),null);
});
