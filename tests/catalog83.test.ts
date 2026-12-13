import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { catalogSheet, catalogFileLimit } from '../src/domain/catalogFile';
import { catalogHandoff } from '../src/domain/catalogIntake';
import { extractCatalogPdf } from '../server/catalogPdf';

const encoded = (s: string) => new TextEncoder().encode(s).buffer;
const fixture = (name: string) =>
  readFileSync(new URL('./fixtures83/' + name, import.meta.url));
test('Excel drops pricing and preserves Russian fields in listing previews', async () => {
  const bytes = Uint8Array.from(fixture('boats.xlsx'));
  const text = await catalogSheet(bytes.buffer, false);
  assert.doesNotMatch(text, /100|200/);
  assert.deepEqual(catalogHandoff(text, undefined, false), [
    { title: 'Катамаран', area: 'Чалонг', description: 'Прогулка с капитаном' },
    { title: 'Яхта', area: 'Раваи', description: 'Рыбалка' },
  ]);
});
test('CSV and TSV preserve titles, flatten multiline descriptions and exclude contacts outside mapped columns', async () => {
  for (const delimiter of [',', '\t', ';']) {
    const text = await catalogSheet(
      encoded(
        ['Title', 'Details', 'Contact'].join(delimiter) +
          '\n' +
          ['Yacht', '"One\ntwo"', 'private@example.test'].join(delimiter),
      ),
      true,
    );
    assert.equal(text, 'Title: Yacht\nDescription: One two');
  }
});
test('Reject oversized input, duplicate names, malformed headers, unsafe fields and batches above 12', async () => {
  await assert.rejects(
    catalogSheet(new ArrayBuffer(catalogFileLimit + 1), false),
  );
  for (const s of [
    'Title,Name\nBoat,Ship',
    'District\nKata',
    'Title\n=Boat',
    'Title\nShip\nSHIP',
    'Title\nprivate@example.test',
    'Title\n' + Array.from({ length: 13 }, (_, i) => 'Yacht ' + i).join('\n'),
  ])
    await assert.rejects(catalogSheet(encoded(s), false));
});
test('Reject invalid PDF signatures and oversized files', async () => {
  await assert.rejects(extractCatalogPdf(Buffer.from('invalid')));
  await assert.rejects(
    extractCatalogPdf(
      Buffer.concat([Buffer.from('%PDF-'), Buffer.alloc(catalogFileLimit)]),
    ),
  );
});
test(
  'PDF text to draft with local Poppler',
  {
    skip: !existsSync('/usr/bin/pdftotext') || !existsSync('/usr/bin/prlimit'),
  },
  async () => {
    const source = await extractCatalogPdf(fixture('boats.pdf'));
    assert.deepEqual(catalogHandoff(source, undefined, false), [
      { title: 'Catamaran', area: 'Chalong' },
    ]);
  },
);
