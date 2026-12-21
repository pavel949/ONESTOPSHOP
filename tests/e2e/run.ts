import { spawn } from 'node:child_process';

/** Starts the Vite dev server, waits for it, runs the browser tests and stops the server it started. */
const PORT = process.env.E2E_PORT || '5199';
// Keep parallel development and generated files from reloading a page mid-journey.
process.env.VITE_CATALOG_PREVIEW = 'true';
const { createServer } = await import('vite');
const server = await createServer({
  server: { host:'localhost', port:Number(PORT), strictPort:true, watch:null, hmr:false },
});

let code = 1;
try {
  await server.listen();
  const focused = process.argv.includes('--market-choices');
  if (focused) code = 0;
  else {
  const test = spawn('npx', ['tsx', '--test', '--test-concurrency=1', 'tests/e2e/smoke.test.ts', 'tests/e2e/lifestyle.browser.test.ts'], {
    stdio: 'inherit',
    env: { ...process.env, E2E_BASE_URL: `http://localhost:${PORT}` },
  });
  code = await new Promise<number>((resolve) => test.on('exit', (c) => resolve(c ?? 1)));
  }
  for(const file of focused ? ['marketChoices'] : ['shopRoutes','marketChoices','housingPanels','shopMatrix','marketBack','resortLookupTimeout']){
    if(code!==0)break
    const acceptance=spawn(process.execPath,['tests/'+file+'.cjs'],{
      stdio:'inherit',env:{...process.env,E2E_BASE_URL:'http://localhost:'+PORT,CHROMIUM_PATH:process.env.E2E_CHROMIUM||process.env.CHROMIUM_PATH}
    })
    code=await new Promise<number>(resolve=>acceptance.on('exit',c=>resolve(c??1)))
  }
} finally {
  await server.close();
}
process.exit(code);
