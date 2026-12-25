import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import type { Plugin } from 'vite';
import { staticCopy } from './localizeJsx';

// The console edits any interface text. This lists every Russian/English pair in the code at build
// time, so a new string is editable the day it ships and no copy of the list can go stale.
export type SiteTexts = { files: string[]; rows: [ru: string, en: string, files: number[]][] };
// Guides, offers and catalogues have their own editors.
const skipped = /^(locales\/|data\/(phuket(Areas|Playbooks|Outings|Services|Trips)|islandGuides|topics|areaRoutes|areas|bang|guideDefaults)|domain\/(situations|lifestyleGuides)|types)/;
const cyrillic = /[а-яё]/i;

export function collectTexts(root: string): SiteTexts {
  const files: string[] = [];
  const found = new Map<string, [string, string, number[]]>();
  const names = readdirSync(root, { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f) && !/\.d\.ts$/.test(f) && !skipped.test(f)).sort();
  for (const name of names) {
    const code = readFileSync(join(root, name), 'utf8');
    const source = ts.createSourceFile(name, code, ts.ScriptTarget.Latest, true, name.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const add = (ru: string, en: string) => {
      ru = ru.trim();
      en = en.trim();
      if (!ru || !en || ru === en && !cyrillic.test(ru) && !/[a-z]{3}/i.test(ru) || cyrillic.test(en) || ru.length > 700 || en.length > 1400) return;
      let at = files.indexOf(name);
      if (at < 0) at = files.push(name) - 1;
      const key = ru + '\u0000' + en;
      const row = found.get(key) ?? [ru, en, []];
      if (!row[2].includes(at)) row[2].push(at);
      found.set(key, row);
    };
    const literal = (n: ts.Node | undefined) => (n && ts.isStringLiteralLike(n) ? n.text : undefined);
    const walk = (n: ts.Node): void => {
      if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === 't') {
        const [ru, en] = [literal(n.arguments[0]), literal(n.arguments[1])];
        if (ru !== undefined && en !== undefined) add(ru, en);
      } else if (ts.isObjectLiteralExpression(n)) {
        const values = new Map<string, string>();
        for (const p of n.properties)
          if (ts.isPropertyAssignment(p) && literal(p.initializer) !== undefined) values.set(p.name.getText(source).replace(/['"]/g, ''), literal(p.initializer)!);
        for (const [key, ru] of values) {
          const twin = key === 'ru' ? 'en' : key.endsWith('Ru') ? key.slice(0, -2) + 'En' : '';
          if (twin && cyrillic.test(ru) && values.has(twin)) add(ru, values.get(twin)!);
        }
      } else if (ts.isArrayLiteralExpression(n)) {
        const parts = n.elements.map(literal);
        for (let i = 0; i + 1 < parts.length; i++) {
          const [ru, en] = [parts[i], parts[i + 1]];
          if (ru && en && cyrillic.test(ru) && !cyrillic.test(en) && /[a-z]{2}/i.test(en)) add(ru, en);
        }
      }
      ts.forEachChild(n, walk);
    };
    walk(source);
    if (name.endsWith('.tsx')) for (const copy of staticCopy(source)) add(copy.ru, copy.en);
  }
  return { files, rows: [...found.values()] };
}

const id = 'virtual:site-texts';
export function siteTexts(): Plugin {
  let root = '';
  return {
    name: 'site-texts',
    configResolved(config) {
      root = join(config.root, 'src');
    },
    resolveId: (source) => (source === id ? '\0' + id : undefined),
    load(module) {
      if (module !== '\0' + id) return;
      // JSON.parse of a string loads several times faster than the same object literal.
      return 'export default JSON.parse(' + JSON.stringify(JSON.stringify(collectTexts(root))) + ')';
    },
  };
}
