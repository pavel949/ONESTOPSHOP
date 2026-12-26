import { test } from 'node:test';
import assert from 'node:assert/strict';
import { describeBrief, handoffMessage, localBrief, normalizeBrief, rankStays } from '../src/domain/stayMatch';
import { stayCandidates } from '../src/domain/stayCandidates';
import { readStayBrief, validStayRequest } from '../server/stayBrief';

const all = stayCandidates();
const ids = new Set(all.map((c) => c.id));

test('local reading understands common Russian and English requests', () => {
  assert.deepEqual(localBrief('Нас двое, хотим у пляжа в Банг Тао, нужно рабочее место'), {
    guests: 2, area: 'Bangtao', needs: ['workspace', 'nearBeach'],
  });
  const family = localBrief('Семья, 2 взрослых и 2 ребёнка, вилла с бассейном');
  assert.equal(family.guests, 4);
  assert.equal(family.kind, 'villa');
  assert.ok(family.needs.includes('privatePool'));
  const month = localBrief('Apartment for a month, up to 2,500 baht a night');
  assert.equal(month.kind, 'apartment');
  assert.equal(month.maxNightlyThb, 2500);
  assert.equal(month.nights, 30);
  assert.equal(localBrief('бюджет 90000 бат в месяц').maxNightlyThb, 3000);
});

test('brief keeps only known fields and sane values', () => {
  assert.deepEqual(normalizeBrief({ guests: 99, bedrooms: 2, area: 'Patong', kind: 'castle', needs: ['spa', 'parking', 'parking'], extra: 1 }), {
    bedrooms: 2, needs: ['parking'],
  });
  assert.deepEqual(normalizeBrief('nonsense'), { needs: [] });
});

test('shortlist only ever contains catalogue homes and respects hard limits', () => {
  const villas = rankStays({ guests: 6, kind: 'villa', needs: ['privatePool'] }, all);
  assert.ok(villas.length > 0);
  for (const p of villas) {
    assert.ok(ids.has(p.candidate.id));
    assert.equal(p.candidate.kind, 'villa');
    assert.ok((p.candidate.bedrooms ?? 0) >= 3, 'six guests need three bedrooms');
  }
  const beach = rankStays({ guests: 2, area: 'Bangtao', needs: ['nearBeach'] }, all);
  assert.equal(beach[0].candidate.area, 'Bangtao');
  assert.ok(beach.length <= 3);
  const perProject = new Map<string, number>();
  for (const p of beach) perProject.set(p.candidate.project, (perProject.get(p.candidate.project) ?? 0) + 1);
  assert.ok([...perProject.values()].every((n) => n <= 2));
  assert.deepEqual(rankStays({ guests: 2, maxNightlyThb: 1000, kind: 'villa', needs: [] }, all), []);
  assert.deepEqual(rankStays({ needs: ['privatePool'], kind: 'apartment' }, all), []);
});

test('handoff message carries the request, the reading and the homes shown', () => {
  const brief = { guests: 2, area: 'Bangtao' as const, needs: [] };
  const picks = rankStays(brief, all);
  const msg = handoffMessage('Нас двое в Банг Тао', brief, picks, 'ru', '2027-02-01 – 2027-03-01');
  assert.match(msg, /Запрос: Нас двое в Банг Тао/);
  assert.match(msg, /Даты в фильтре сайта: 2027-02-01/);
  assert.match(msg, /Гостей: 2/);
  assert.ok(msg.includes(picks[0].candidate.name));
  assert.deepEqual(describeBrief({ needs: [] }, 'en'), []);
});

test('server reads with the model, falls back locally and rejects bad input', async () => {
  assert.equal(validStayRequest('ok'), false);
  assert.equal(validStayRequest('x'.repeat(801)), false);
  assert.equal(validStayRequest('2 guests'), true);
  const offline = await readStayBrief('Нас двое, Най Янг');
  assert.equal(offline.source, 'local');
  assert.equal(offline.brief.area, 'Nai Yang');
  const ai = await readStayBrief('something', async () => ({ text: '{"guests":3,"area":"Layan","needs":["kitchen"],"ignore":"me"}' }));
  assert.deepEqual(ai, { source: 'ai', brief: { guests: 3, area: 'Layan', needs: ['kitchen'] } });
  const broken = await readStayBrief('Нас двое', async () => ({ text: 'not json' }));
  assert.equal(broken.source, 'local');
  assert.equal(broken.brief.guests, 2);
  const failing = await readStayBrief('Нас двое', async () => { throw new Error('quota'); });
  assert.equal(failing.source, 'local');
});

test('a district without our homes is named, never silently replaced', () => {
  for (const [text, id] of [['Вилла в Патонге на двоих', 'Patong'], ['квартира в Камале', 'Kamala'], ['у моря в Кате', 'Kata'], ['жильё в Раваи', 'Rawai'],
    ['в Старом городе', 'Phuket Town'], ['apartment in Kathu', 'Kathu'], ['Nai Harn, two people', 'Nai Harn']]) {
    assert.equal(localBrief(text).otherArea, id, text);
    assert.equal(localBrief(text).area, undefined, text);
  }
  assert.equal(localBrief('Раваи или Бангтао').otherArea, undefined, 'a district with our homes wins');
  assert.equal(localBrief('удобная квартира на месяц').otherArea, undefined);
  assert.deepEqual(normalizeBrief({ otherArea: 'Moon' }), { needs: [] });
  assert.deepEqual(normalizeBrief({ otherArea: 'Laguna' }), { needs: [] });
  const brief = localBrief('Вилла в Патонге на двоих');
  assert.ok(describeBrief(brief, 'ru').includes('Район: Патонг'));
  assert.match(handoffMessage('x', brief, rankStays(brief, all), 'en'), /Area: Patong/);
});

test('the model\'s district replaces the local reading instead of joining it', async () => {
  const { brief } = await readStayBrief('жильё у Бангтао, но лучше Патонг', async () => ({ text: '{"otherArea":"Patong"}' }));
  assert.equal(brief.area, undefined);
  assert.equal(brief.otherArea, 'Patong');
});
