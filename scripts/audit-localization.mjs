import { readFileSync } from 'node:fs';
const locales = ['de', 'fr', 'th', 'zh'];
const catalogs = Object.fromEntries(locales.map(locale => [locale, JSON.parse(readFileSync(new URL('../src/locales/' + locale + '.json', import.meta.url), 'utf8'))]));
const union = [...new Set(locales.flatMap(locale => Object.keys(catalogs[locale])))].sort();
const report = locales.map(locale => {
  const catalog = catalogs[locale];
  const missing = union.filter(key => !Object.hasOwn(catalog, key));
  const empty = Object.keys(catalog).filter(key => typeof catalog[key] !== 'string' || !catalog[key].trim());
  const unchanged = Object.keys(catalog).filter(key => catalog[key] === key);
  return { locale, entries: Object.keys(catalog).length, missing, empty, unchanged };
});
const missingCount = report.reduce((sum, row) => sum + row.missing.length, 0);
console.log(JSON.stringify({ union: union.length, missingCount, report }, null, 2));
// Union coverage is a diagnostic, not proof of active source coverage.
// Identical strings may be legitimate names, symbols or technical tokens.
if (report.some(row => row.empty.length)) process.exitCode = 1;
if (process.argv.includes('--strict') && missingCount) process.exitCode = 1;
