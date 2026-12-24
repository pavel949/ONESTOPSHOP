import { test } from 'node:test';
import assert from 'node:assert/strict';
import { collectTexts } from '../scripts/siteTexts';
import { textSection, textSections } from '../src/domain/textSections';

const { files, rows } = collectTexts('src');
const find = (ru: string) => rows.find((r) => r[0] === ru);

test('the console catalogue holds the texts of the site, each with a place', () => {
  assert.ok(rows.length > 5000, String(rows.length));
  const row = find('Жизнь на острове');
  assert.equal(row?.[1], 'Island life');
  assert.ok(row![2].every((i) => files[i]));
  assert.ok(files.every((f) => textSections.includes(textSection(f))));
  assert.equal(textSection('components/IslandLife.tsx'), 'Жизнь на острове и SOS');
  assert.equal(textSection('components/SituationEditor.tsx'), 'Админка и CRM');
  assert.equal(textSection('components/LifestyleReader.tsx'), 'Журнал');
});
test('texts with their own editor are not listed twice', () => {
  assert.ok(!files.some((f) => /guideDefaults|domain\/situations|^locales\//.test(f)));
});
