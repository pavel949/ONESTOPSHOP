import {strict as assert} from 'node:assert';
import {build} from 'esbuild';
import {chromium} from 'playwright';

// Mount the production component with deliberately delayed identity and account data.
// Every request is intercepted, there are no external accounts, APIs or ports.
const bundle = await build({
  bundle: true, write: false, platform: 'browser', format:'iife',
  define: {'import.meta': '{}', 'process.env.NODE_ENV': '"production"'},
  stdin: {
    loader:'tsx', resolveDir:process.cwd(), contents: `
      import React from 'react';
      import {createRoot} from 'react-dom/client';
      import Portal from './src/components/BecomePartnerPortal';
      const root = createRoot(document.getElementById('root'));
      const profile = {userId:'first', name:'Test Name', email:'first@example.test', phone:'+12025550123'};
      window.submits=[];
      const props = {
        destinations:[{id:'phuket', name:'Phuket', country:'TH', neighborhoods:[{name:'Kata'}]}],
        activeDestinationId:'phuket',
        registries:{commissions:{verticalDefaults:{}},taxonomies:{protectionHighlights:[]}},
        myPartnerAccounts:[], isAuthenticated:false, profile, accountsReady:false,
        onRequireAuth:()=>window.render({currentUid:'first',isAuthenticated:true}),
        onSubmitApplication:async body=>window.submits.push(body),
        onOpenPartnerConsole:account=>{window.opened=account.id},
      };
      window.render = updates => root.render(<Portal {...Object.assign(props, updates)} />);
      window.render({});
    `,
  },
});
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH || '/usr/bin/chromium'});
try {
  const page = await browser.newPage({viewport:{width:390,height:844}});
  page.setDefaultTimeout(4500);
  const events = [];
  await page.route('**/*', route => {
    const req = route.request();
    if (req.url().endsWith('/api/events')) events.push(req.postDataJSON());
    return req.isNavigationRequest()
      ? route.fulfill({contentType:'text/html', body:'<div id="root"></div>'})
      : route.fulfill({status:204});
  });
  const load = async () => {
    await page.goto('http://onboarding.test/?tab=become-partner&track=service_provider&supply=developer');
    await page.addScriptTag({content: bundle.outputFiles[0].text});
  };
  const render = fields => page.evaluate(data => window.render(data), fields);
  const btn = name => page.getByRole('button', {name,exact:true});
  const form = page.locator('#partner-form');
  const company = form.locator('[autocomplete=organization]');
  const contact = form.locator('[autocomplete=name]');
  const submit = form.locator('button[type=submit]');
  const lane = form.getByLabel('Специализация');
  await load();
  assert.equal(await form.getByLabel('Направление партнёрства').inputValue(), 'property_owner');
  assert.equal(await lane.inputValue(), 'developer');
  assert.equal(await contact.inputValue(), '');
  assert.equal(await form.getByText('Календарь платформы', {exact:true}).count(), 0);
  await company.fill('Demo Corp');
  assert.equal(await page.evaluate(() => JSON.stringify(sessionStorage).includes('Demo Corp')), false);
  await btn('Войти через Google').click();
  await btn('Сохранить черновик').waitFor();
  assert.equal(await contact.inputValue(), 'Test Name');
  assert.equal(await company.inputValue(), 'Demo Corp');
  assert.equal(await submit.isDisabled(), true);
  await contact.fill('My Name');
  await form.locator('textarea').fill('Project');
  await btn('Сохранить черновик').click();
  await btn('Продолжить').waitFor();
  await render({currentUid:'second',accountsReady:true});
  await btn('Продолжить').waitFor({state:'detached'});
  assert.equal(await company.inputValue(), '');
  assert.equal(await contact.inputValue(), '');
  await load();
  await render({currentUid:'first', isAuthenticated:true, accountsReady:true});
  await btn('Продолжить').click();
  assert.equal(await contact.inputValue(), 'My Name');
  assert.equal(await company.inputValue(), 'Demo Corp');
  await submit.click();
  await form.getByText(/Заявка отправлена/).waitFor();
  const submissions = await page.evaluate(()=>window.submits);
  assert.equal(submissions.length, 1);
  assert.equal(submissions[0].track, 'property_owner');
  assert.equal(submissions[0].portfolioSummary, '[Developer] Project');
  assert.equal(submissions[0].calendarPreference, 'partner_external');
  assert.equal(await btn('Продолжить').count(), 0);
  const approved = {...submissions[0], id:'ours', userId:'first', status:'approved', verificationTier:'verified'};
  await render({myPartnerAccounts:[approved, {...approved, id:'theirs', userId:'second',companyName:'Other Private'}]});
  await btn('Открыть кабинет партнёра').waitFor();
  assert.equal(await page.getByText('Other Private').count(), 0);
  await company.fill(' DEMO  CORP ');
  assert.equal(await submit.isDisabled(), true);
  await btn('Открыть кабинет партнёра').click();
  assert.equal(await page.evaluate(()=>window.opened), 'ours');
  await render({myPartnerAccounts:[{...approved, status:'rejected', adminNotes:'private note'}]});
  await btn('Исправить заявку').waitFor();
  page.once('dialog', dialog => dialog.accept());
  await btn('Исправить заявку').click();
  await page.waitForFunction(() => document.querySelector('#partner-description')?.value==='Project');
  assert.equal(await lane.inputValue(), 'developer');
  assert.equal(await submit.isDisabled(), false);
  await form.locator('textarea').fill('');
  await form.getByLabel('Направление партнёрства').selectOption('experience_operator');
  await lane.selectOption('restaurants');
  assert.equal(new URL(page.url()).searchParams.get('supply'), 'restaurants');
  await btn('Вставить шаблон описания').click();
  assert.match(await form.locator('textarea').inputValue(), /кухня/);
  await submit.click();
  await form.getByRole('alert').filter({hasText:/шаблон/}).waitFor();
  assert.equal(await page.evaluate(()=>window.submits.length), 1);
  assert.ok(!/Demo Corp|My Name|first@example|1202555/.test(JSON.stringify(events)));
  for(const step of ['auth_gate','resume','blocked']) {
    assert.ok(events.some(e=>e.name==='onboarding' && e.props.value===step),step);
  }
  assert.ok(events.some(e=>e.props.channel==='restaurants' && e.props.kind==='experience_operator'));
  console.log('PASS partner form revision, identity handoff, reload, private draft, manual review, duplicate block, console, lane intent and safe metrics');
} finally { await browser.close(); }
