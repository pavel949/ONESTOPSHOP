// Run with node tests/deliveryPicker74.mjs. Never connects to Firebase or external maps.
import { createServer } from 'vite';
import tailwind from '@tailwindcss/vite';
import { chromium } from 'playwright';
import assert from 'node:assert/strict';

const vite = await createServer({
  configFile: false,
  envFile: false,
  define: { 'import.meta.env.VITE_GOOGLE_MAPS_API_KEY': '""' },
  cacheDir: '/tmp/oss-picker74',
  server: {
    host: '127.0.0.1',
    port: 5387,
    strictPort: true,
    hmr: false,
    watch: null,
  },
  plugins: [
    tailwind(),
    {
      name: 'local-picker',
      resolveId(id) {
        if (id === '/picker74.tsx') return id;
      },
      load(id) {
        if (id === '/picker74.tsx')
          return `
      import React from 'react';
      import {createRoot} from 'react-dom/client';
      import '/src/index.css';
      import {LanguageProvider} from '/src/i18n.tsx';
      import Picker from '/src/components/DeliveryPointPicker.tsx';
      function Demo(){
        const [point,setPoint]=React.useState();
        return <LanguageProvider><Picker value={point} onChange={setPoint}/><output>{JSON.stringify(point)}</output></LanguageProvider>;
      }
      createRoot(document.getElementById('root')).render(<Demo/>);
    `;
      },
    },
  ],
});
await vite.listen();
let browser;
try {
  const base = 'http://127.0.0.1:5387';
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
    args: [
      '--disable-background-networking',
      '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
    ],
  });
  const ctx = await browser.newContext({
    isMobile: true,
    hasTouch: true,
    viewport: { width: 360, height: 740 },
    serviceWorkers: 'block',
    geolocation: { latitude: 7.9876543, longitude: 98.3456789, accuracy: 12 },
  });
  await ctx.route('**/*', (r) => {
    const url = new URL(r.request().url());
    if (url.origin !== base) return r.abort();
    if (url.pathname === '/')
      return r.fulfill({
        contentType: 'text/html',
        body: '<meta name="viewport" content="width=device-width, initial-scale=1"><div id="root"></div><script type="module" src="/picker74.tsx"></script>',
      });
    if (url.pathname === '/api/public-config') return r.fulfill({ json: {} });
    return r.continue();
  });
  const p = await ctx.newPage();
  p.setDefaultTimeout(15000);
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await ctx.grantPermissions([], { origin: base });
  await p.goto(base + '/?lang=ru');
  const input = p.getByLabel('Координаты или ссылка Google Maps');
  const output = p.locator('output');
  const btn = (name) => p.getByRole('button', { name, exact: true });
  await input.waitFor();
  assert.equal(await output.innerText(), '');
  await btn('Моё местоположение').tap();
  await p.getByRole('alert').waitFor();
  assert.equal(await output.innerText(), '');
  console.log('PASS GPS denied, no point submitted');
  await input.fill(
    'https://www.google.com/maps/search/?api=1&query=7.8%2C98.3',
  );
  assert.equal(await output.innerText(), '{"lat":7.8,"lng":98.3}');
  assert.equal(
    await p.getByRole('link').getAttribute('href'),
    'https://www.google.com/maps/search/?api=1&query=7.8%2C98.3',
  );
  await input.fill('https://example.test/maps?q=1,2');
  assert.equal(await output.innerText(), '');
  assert.equal(await p.getByRole('link').count(), 0);
  await input.fill('-8.5,115.23');
  assert.equal(await output.innerText(), '{"lat":-8.5,"lng":115.23}');
  await btn('Очистить').tap();
  assert.equal(await output.innerText(), '');
  console.log('PASS paste, reject unknown host, manual fallback, clear');
  await ctx.grantPermissions(['geolocation'], { origin: base });
  await p.goto(base + '/?lang=en');
  await btn('Use my location').tap();
  await p.getByRole('link').waitFor();
  assert.equal(await output.innerText(), '{"lat":7.987654,"lng":98.345679}');
  assert.equal(
    await p.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    0,
  );
  assert.deepEqual(errors, []);
  console.log('PASS GPS granted, rounded coordinates, EN mobile width');
} finally {
  await browser?.close();
  await vite.close();
}
