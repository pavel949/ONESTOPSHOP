import { spawn } from 'node:child_process';

/** Starts the Vite dev server, waits for it, runs the browser tests and stops the server it started. */
const PORT = process.env.E2E_PORT || '5199';
const server = spawn('npx', ['vite', '--port', PORT, '--strictPort'], { stdio: 'ignore', detached: false, env: { ...process.env, VITE_CATALOG_PREVIEW: 'true' } });

async function waitUp(): Promise<void> {
  for (let i = 0; i < 60; i += 1) {
    try {
      const res = await fetch(`http://localhost:${PORT}/`);
      if (res.ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error('dev server did not start');
}

let code = 1;
try {
  await waitUp();
  const test = spawn('npx', ['tsx', '--test', '--test-concurrency=1', 'tests/e2e/smoke.test.ts', 'tests/e2e/lifestyle.browser.test.ts'], {
    stdio: 'inherit',
    env: { ...process.env, E2E_BASE_URL: `http://localhost:${PORT}` },
  });
  code = await new Promise<number>((resolve) => test.on('exit', (c) => resolve(c ?? 1)));
  for(const file of ['shopRoutes','marketChoices','housingPanels','shopMatrix','resortLookupTimeout']){
    if(code!==0)break
    const acceptance=spawn(process.execPath,['tests/'+file+'.cjs'],{
      stdio:'inherit',env:{...process.env,E2E_BASE_URL:'http://localhost:'+PORT,CHROMIUM_PATH:process.env.E2E_CHROMIUM||process.env.CHROMIUM_PATH}
    })
    code=await new Promise<number>(resolve=>acceptance.on('exit',c=>resolve(c??1)))
  }
} finally {
  server.kill('SIGTERM');
}
process.exit(code);
