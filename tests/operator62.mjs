import assert from 'node:assert/strict';

export async function operatorChecks({p,db,btn,partner,login,email,consoleTab,open}) {
  p.setDefaultTimeout(45000);
  const dialog=p.getByRole('dialog');
  const submit=dialog.locator('button[type=submit]');
  const name='Kayak QA operator';
  await btn('Добавить впечатление / тур').tap();
  await p.locator('#quick-title').fill(name);
  await dialog.getByLabel('Закрыть форму').tap();
  await open('consoles&role=provider');
  await btn('Добавить впечатление / тур').tap();
  assert.equal(await p.locator('#quick-title').inputValue(),name);
  const selects=dialog.locator('select');
  await selects.nth(0).selectOption('tours58');
  await dialog.getByLabel('Район / марина').fill('Kata');
  await selects.nth(1).selectOption('Kayak');
  await selects.nth(2).selectOption('per_person');
  for(const [key,v] of Object.entries({priceAmount:'65',capacity:'6',durationLabel:'3h',description:'Kayak rental and guide'}))
    await p.locator('#quick-'+key).fill(v);
  const image='https://example.test/kayak.jpg';
  await dialog.locator('input[type=url]').fill(image);
  await submit.tap();
  await dialog.getByText(/USD 65/).waitFor();
  await submit.tap();
  const article=p.locator('article').filter({hasText:name});
  await article.first().waitFor({timeout:35000}).catch(async err=>{console.log("operator diagnostics",await dialog.locator("[role=alert]").allTextContents(),(await db.collection("catalogOfferings").get()).size,await p.locator("article").count());throw err});
  const rows=await db.collection('catalogOfferings').where('title','==',name).get();
  assert.equal(rows.size,1);
  const row=rows.docs[0];
  assert.deepEqual(['ownerId','approvalStatus','area','priceAmount','capacity','image'].map(k=>row.get(k)),[partner.uid,'pending','Kata',65,6,image]);
  console.log('PASS operator draft, preview, pending, photo URL');
  await dialog.waitFor({state:'hidden'});
  for(const type of ['car','yacht']){
    await btn('Добавить авто или яхту / продолжить черновик').tap();
    await p.getByRole('combobox',{name:/Тип транспорта/}).selectOption(type);
    await p.getByLabel('Название и модель').fill('QA '+type);
    await p.getByLabel(type==='car'?'Район выдачи':'Марина',{exact:true}).fill('Kata');
    await p.getByLabel(type==='car'?'Коробка передач, топливо':'Длина, каюты').fill('QA equipment');
    await p.getByLabel('Описание, условия и включённые услуги').fill('QA details');
    await btn('К тарифам').tap();
    await p.getByLabel(/Вместимость \(1/).fill('5');
    await p.getByLabel('Цена за день, USD').fill('50');
    await p.getByLabel('Цена за неделю, USD').fill('300');
    await btn('Предпросмотр').tap();
    await btn('Отправить на проверку').tap();
    const entry=p.locator('article').filter({hasText:'QA '+type});
    await entry.getByRole('button',{name:'Снять объявление'}).waitFor();
    const listing=await db.collection('charters').where('title','==','QA '+type).get();
    assert.equal(listing.size,1);
    assert.equal(listing.docs[0].get('approvalStatus'),'pending');
    p.once('dialog',d=>d.accept());
    await entry.locator('button').filter({hasText:'Снять объявление'}).tap();
    await btn('Повторно на проверку').tap();
    await btn('Повторно на проверку').waitFor({state:'hidden'});
    assert.equal((await listing.docs[0].ref.get()).get('approvalStatus'),'pending');
    console.log('PASS submit, withdraw, resubmit',type);
  }
  await login(email);
  await consoleTab('admin');
  await article.getByRole('button',{name:'Одобрить и опубликовать'}).tap();
  await p.getByText('Изменение сохранено.',{exact:true}).first().waitFor();
  assert.equal((await row.ref.get()).get('approvalStatus'),'approved');
  await p.evaluate(async()=>{const sdk=await import('/src/firebase.ts');await sdk.auth.signOut()});
  await open('experiences');
  await p.getByText(name,{exact:true}).first().waitFor();
  console.log('PASS operator moderation and visibility');
}
