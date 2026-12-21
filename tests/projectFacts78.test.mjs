import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import { build } from 'esbuild';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

// Render the actual public profile. Block Firebase startup; SSR never runs effects.
const output = await build({
  stdin: {
    contents: `export {default as ProjectProfilePage} from './src/components/ProjectProfilePage';
    export {CurrencyProvider} from './src/currency';`,
    resolveDir: process.cwd(),
  },
  write: false,
  bundle: true,
  platform: 'node',
  format: 'cjs',
  packages: 'external',
  loader: { '.jpg': 'file', '.webp': 'file' },
  outdir: 'out',
  define: { 'import.meta.env': '{}' },
  plugins: [
    {
      name: 'no-network',
      setup(b) {
        b.onLoad({ filter: /\/src\/firebase(Errors)?\.ts$/ }, () => ({
          contents:
            'export const auth=null,db=null,OperationType={}; export function isBootstrappedAdmin(){return false};export function handleFirestoreError(e){throw e}',
        }));
      },
    },
  ],
});
const fixture = { exports: {} };
Function(
  'module',
  'require',
  'exports',
  output.outputFiles.find((f) => f.path.endsWith('.js')).text,
)(fixture, createRequire(import.meta.url), fixture.exports);
const { ProjectProfilePage, CurrencyProvider } = fixture.exports;
const render = (fields = {}) =>
  renderToStaticMarkup(
    React.createElement(
      CurrencyProvider,
      null,
      React.createElement(ProjectProfilePage, {
        project: {
          id: 'test',
          title: 'Example Residence',
          area: 'Bangtao',
          destinationId: 'phuket',
          propertyClass: 'condo',
          ownerId: 'staff',
          dealModes: ['buy_new'],
          unitSummaries: [],
          amenities: [],
          description: 'Example home',
          image: '',
          ...fields,
        },
        destinationName: 'Phuket',
        isAdmin: false,
        isAuthenticated: false,
        isSaved: false,
      }),
    ),
  );
test('empty real project never inherits example construction dates, video, amenities or quotas', () => {
  const html = render();
  assert.match(html, /Example Residence/);
  assert.doesNotMatch(
    html,
    /Характеристики комплекса|2023|Q4 2026|Крытая парковка|Видеообзоры|Фотогалерея|Что рядом|EIA|Walkthrough Preview|График платежей/,
  );
});
test('partial facts and a single supplied photo stay partial', () => {
  const html = render({
    projectSpecs: { buildings: 3 },
    image: '/bang/homes/example.webp',
  });
  assert.match(html, /Корпусов<\/dt><dd[^>]*>3/);
  assert.match(html, /Фотогалерея \(1\)/);
  assert.doesNotMatch(
    html,
    /Этажей<\/dt>|Срок сдачи<\/dt>|Всего квартир<\/dt>/,
  );
});
