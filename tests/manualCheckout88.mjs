// Isolated checkout rendering. No external navigation or real payment configuration.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { build } from 'esbuild';
const bundle = await build({bundle:true,write:false,format:'esm',define:{'import.meta.env':'{}'},stdin:{resolveDir:process.cwd(),contents:`
    import React from 'react';
    import {createRoot} from 'react-dom/client';
    import {CheckoutSettlementPanel} from './src/components/CheckoutSettlementPanel.tsx';
    import {LanguageProvider} from './src/i18n.tsx';
    import {CurrencyProvider} from './src/currency.tsx';
    const h=React.createElement;
    createRoot(document.querySelector('#app')).render(h(LanguageProvider,null,h(CurrencyProvider,null,h(CheckoutSettlementPanel,{grossAmountUsd:100,paymentMethod:'manager_invoice',onChangePaymentMethod:()=>{},onReadyChange:r=>document.body.dataset.ready=String(r)}))));
    `}});
const browser = await chromium.launch({ executablePath:process.env.CHROMIUM_PATH || '/usr/bin/chromium',args:['--no-sandbox'] });
try {
  const page = await browser.newPage({viewport:{width:360,height:800}});
  const origin = 'http://127.0.0.1:14888';
  page.on('pageerror',e=>console.log(e.message.slice(0,120)));
  await page.route('**/*',route=>{
    const url = new URL(route.request().url());
    if(url.origin!==origin) return route.abort();
    if(url.pathname==='/api/public-config') return route.fulfill({status:503});
    if(url.pathname==='/app.js') return route.fulfill({contentType:'text/javascript',body:bundle.outputFiles[0].text});
    if(url.pathname!=='/') return route.abort();
    return route.fulfill({contentType:'text/html',body:'<meta name="viewport" content="width=device-width"><div id="app"></div><script type="module" src="/app.js"></script>'});
  });
  await page.goto(origin+'/?lang=ru');
  await page.getByText(/Сообщение не подтверждает бронь/).waitFor({timeout:15000});
  assert.equal(await page.locator('body').getAttribute('data-ready'),'false');
  const link = await page.getByRole('link',{name:/WhatsApp/}).getAttribute('href');
  assert.equal(new URL(link).hostname,'wa.me');
  console.log('PASS offline fallback, checkout disabled, WhatsApp destination, 360px');
} finally {await browser.close();}
