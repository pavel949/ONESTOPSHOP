import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {homes} from '../src/data/bangHomes';
import {phuketHomes} from '../src/data/phuketHomes';
import {facts} from '../src/data/bangFacts';

for(const name of ['THE BASE Cherngtalay','The Title Heritage Bang-Tao','The Title Legendary Bang-Tao','Layantara Villa Resort','Capri Residence Bang Tao','Oceanstone Phuket']){
  test('Editorial data and media for '+name,()=>{
    const rows=[...homes,...phuketHomes].filter(h=>h.name===name);
    assert.equal(rows.length,1);
    const h=rows[0], p=h.project??facts[h.id];
    assert.ok(h.address && h.description && h.en && h.lat && h.lng && h.lat>7 && h.lat<9 && h.lng>98 && h.lng<99);
    assert.ok(p.specifications.totalUnits && p.sources.length && p.nearby.length && p.nearbyEn.length && p.amenities.length);
    assert.ok(h.images.length>=5);
    for(const url of h.images)assert.equal(readFileSync('public'+url).toString('ascii',8,12),'WEBP',url);
  });
}
