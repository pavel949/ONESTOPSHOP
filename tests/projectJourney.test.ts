import {test} from 'node:test'
import assert from 'node:assert/strict'
import {buyerBrief} from '../src/domain/buyerBrief'
import {marketParams,marketPageKey,marketPath} from '../src/domain/marketHubs'

test('sales and rental views of one project are distinct history entries',()=>{
  const buy=marketParams('/','?tab=investments&project=sudara&inv=new_builds&dest=phuket')
  const rent=marketParams('/','?tab=stays&project=sudara&dest=phuket')
  const list=marketParams('/phuket/real-estate/new-developments','')
  assert.notEqual(marketPageKey(buy),marketPageKey(list))
  assert.notEqual(marketPageKey(buy),marketPageKey(rent))
  assert.equal(marketParams(marketPath(buy),'?'+buy).get('project'),'sudara')
})
test('buyer brief requires scoped permission, area and optional positive THB budget',()=>{
  assert.deepEqual(buyerBrief('personal',' Kamala ','','on'),{purpose:'personal',area:'Kamala',contactAllowed:true})
  assert.equal(buyerBrief('quick_sale','Rawai','7500000','on')?.maxThb,7500000)
  assert.equal(buyerBrief('off_market','Rawai','',''),undefined)
  assert.equal(buyerBrief('off_market','  ','500','on'),undefined)
  assert.equal(buyerBrief('other','Rawai','500','on'),undefined)
  for(const amount of ['0','10e3','-4','200.30','9999999999999'])assert.equal(buyerBrief('personal','Rawai',amount,'on'),undefined)
})
