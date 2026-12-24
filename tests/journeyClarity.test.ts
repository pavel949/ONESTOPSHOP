import assert from 'node:assert/strict';
import { it } from 'node:test';
import { readsAs } from '../src/domain/textLanguage';
import { relocationTaskCopy } from '../src/data/relocationTasks';

it('offers a translation only for text in another language', () => {
  assert.equal(readsAs('Уборка виллы Layantara перед заездом', 'ru'), true);
  assert.equal(readsAs('Deep cleaning of the villa', 'ru'), false);
  assert.equal(readsAs('Deep cleaning of the villa', 'en'), true);
  assert.equal(readsAs('Nettoyage complet avant votre arrivée', 'en'), false);
  assert.equal(readsAs('ทำความสะอาดวิลล่า', 'th'), true);
  assert.equal(readsAs('Deep cleaning of the villa', 'fr'), false);
  assert.equal(readsAs('12345', 'en'), false);
});

it('shows the starter steps older accounts hold in the reader’s language', () => {
  const tasks = ['Submit visa application for Phuket', 'Verify lease & TM30 address compliance in Phuket', 'Open local multi-currency bank account', 'Confirm expat health insurance & clinic access'].map((title) => ({ title, details: 'Stored in English' }));
  for (const task of tasks) {
    const copy = relocationTaskCopy(task, (ru) => ru);
    assert.match(copy.title, /[а-я]/i);
    assert.match(copy.details, /[а-я]/i);
  }
  const own = { title: 'Call the school', details: 'Before Friday' };
  assert.deepEqual(relocationTaskCopy(own, (ru) => ru), own);
});
