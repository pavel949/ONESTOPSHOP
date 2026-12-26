import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import { build } from 'esbuild';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

// Render the actual form and input in Node. Assets are paths only. No SDK or network traffic.
const code = (await build({
  stdin: {contents: `
    export {default as Hero} from './src/components/FirstScreenConcierge';
    export {default as Places} from './src/components/GooglePlacesSearchInput';
    export {CurrencyProvider} from './src/currency';
    export * from './src/domain/heroNavigation';`, resolveDir:process.cwd()},
  platform:'node',format:'cjs',bundle:true,write:false,packages:'external',
  loader:{'.jpg':'file','.webp':'file'},outdir:'out',define:{'import.meta.env':'{}'}
})).outputFiles.find(f=>f.path.endsWith('.js')).text;
const localModule={exports:{}};
Function('module','require','exports',code)(localModule,createRequire(import.meta.url),localModule.exports);
const {Hero,Places,CurrencyProvider,hitCriteria,searchForNewPage,nextDay}=localModule.exports;
const criteria={query:'Test',marketMode:'rent',guests:4,checkInDate:'2032-02-28',checkOutDate:'2032-03-02',timestamp:10,rentalMode:'rent_short'};
const render=(component,props)=>renderToStaticMarkup(React.createElement(CurrencyProvider,null,React.createElement(component,props)));

test('OSS-02 a validation error is associated with the real query field only while invalid',()=>{
  const props={id:'hero-search-query',value:'я',destinationId:'phuket',onChange(){}};
  const invalid=render(Places,{...props,errorId:'hero-query-hint'});
  assert.match(invalid,/<input[^>]*aria-invalid="true"[^>]*aria-describedby="hero-query-hint"/);
  assert.doesNotMatch(render(Places,props),/aria-invalid|aria-describedby/);
});
test('OSS-03 monthly hit in mixed results preserves group size, both dates and original draft',()=>{
  const monthly=hitCriteria(criteria,{group:'rentals',priceUnit:'month'});
  assert.deepEqual(monthly,{...criteria,rentalMode:'rent_long'});
  assert.equal(hitCriteria(criteria,{group:'rentals',priceUnit:'night'}).rentalMode,'rent_short');
  assert.equal(nextDay('2032-02-28'),'2032-02-29');
  assert.equal(nextDay('2032-12-31'),'2033-01-01');
  assert.equal(nextDay(''),'');
});
for(const marketMode of ['all','rent','experiences','services','buy','situations']){
  test('OSS-04 render cloned history draft for '+marketMode,()=>{
    const draft=structuredClone({...criteria,marketMode});
    const html=render(Hero,{initialSearch:draft,destinations:[]});
    assert.match(html,/<input[^>]*id="hero-search-query"[^>]*value="Test"/);
    assert.equal((html.match(/type="date"/g)||[]).length,marketMode==='experiences'?1:['rent','all'].includes(marketMode)?2:0);
    // The home asks for dates and guests only in its stay step; buying, asking
    // and reading never carry a rental party or a date range.
    if(marketMode==='all'){
      assert.match(html,/id="all-results"[^>]*tabindex="-1"/i);
      for(const step of ['buy','ask','read']){
        const other=render(Hero,{initialSearch:{...draft,step},destinations:[]});
        assert.match(other,/<input[^>]*id="hero-search-query"[^>]*value="Test"/);
        assert.doesNotMatch(other,/id="hero-guests"|value="2032-02-28"|value="2032-03-02"/);
      }
    }
    if(['rent','experiences','all'].includes(marketMode)){
      assert.ok(html.includes('value="2032-02-28"'));
      assert.match(html,/<option value="4" selected=""/);
    }
    if(marketMode==='rent'){
      assert.match(html,/<input[^>]*min="2032-02-29"[^>]*value="2032-03-02"/);
    }
  });
}
test('OSS-04 project history retains the submitted rental and unrelated navigation clears it',()=>{
  const list={pageKey:'stays|',search:searchForNewPage(null,'stays|',criteria)};
  const project=structuredClone({pageKey:'stays|abc',search:searchForNewPage(list,'stays|abc')});
  assert.deepEqual(project.search,criteria);
  assert.deepEqual(searchForNewPage(project,'stays|'),criteria);
  assert.equal(searchForNewPage(project,'services|'),undefined);
  assert.equal(searchForNewPage({pageKey:'home|'},'stays|'),undefined);
});
