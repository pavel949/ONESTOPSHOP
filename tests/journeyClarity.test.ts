import assert from 'node:assert/strict';
import { it } from 'node:test';
import { readsAs } from '../src/domain/textLanguage';
import { buildDefaultRelocationTasks, relocationTaskCopy } from '../src/data/relocationTasks';

it('offers a translation only for text in another language', () => {
  assert.equal(readsAs('Уборка виллы Layantara перед заездом', 'ru'), true);
  assert.equal(readsAs('Deep cleaning of the villa', 'ru'), false);
  assert.equal(readsAs('Deep cleaning of the villa', 'en'), true);
  assert.equal(readsAs('Nettoyage complet avant votre arrivée', 'en'), false);
  assert.equal(readsAs('ทำความสะอาดวิลล่า', 'th'), true);
  assert.equal(readsAs('Deep cleaning of the villa', 'fr'), false);
  assert.equal(readsAs('12345', 'en'), false);
});

it('starts a relocation plan with nothing marked as done, in the reader’s language', () => {
  const tasks = buildDefaultRelocationTasks('phuket', 'Phuket');
  assert.ok(tasks.every((task) => task.status === 'pending'));
  for (const task of tasks) {
    const copy = relocationTaskCopy(task, (ru) => ru);
    assert.match(copy.title, /[а-я]/i);
    assert.match(copy.details, /[а-я]/i);
  }
  const own = { title: 'Call the school', details: 'Before Friday' };
  assert.deepEqual(relocationTaskCopy(own, (ru) => ru), own);
});
