// Design and voice guard (design-and-voice.md §11 item 4 and §12 item 28).
// Counts forbidden patterns in source. Counts may fall below the baseline but never rise.
import {readdirSync, readFileSync, statSync, writeFileSync} from 'node:fs';
import {join, relative, sep} from 'node:path';

const PALETTE = 'red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|slate|gray|grey|zinc|neutral|stone';
const PALETTE_RE = new RegExp(`\\b(?:bg|text|border|border-[trblxy]|ring|fill|stroke|from|to|via|divide|outline|decoration|accent|caret|placeholder)-(?:${PALETTE})(?:-\\d{2,3})?\\b`, 'g');
const HEX_RE = /#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{8}\b|#[0-9a-fA-F]{3}\b/g;
const CLASS_ATTR_RE = /\bclassName\s*=\s*(?:"([^"]*)"|'([^']*)'|`([^`]*)`)/g;
const T_CALL_RE = /\bt\(\s*'((?:[^'\\\n]|\\.)*)'\s*,\s*'((?:[^'\\\n]|\\.)*)'/g;

export const RULES = {
  'hex-literal': {kind: 'design', why: 'hex colours in components; use @theme tokens'},
  'palette-color': {kind: 'design', why: 'raw Tailwind palette classes; use tokens (bg-brand, text-ink, status tints)'},
  'arbitrary-font': {kind: 'design', why: 'arbitrary font sizes; use the role scale text-xs..text-display'},
  'tiny-font': {kind: 'design', why: 'font size below 12 px'},
  'radius-outside-ui': {kind: 'design', why: 'rounded-md/lg/xl/2xl/3xl outside src/components/ui; use ctl/card/sheet tokens'},
  'outline-none-no-focus': {kind: 'design', why: 'outline-none without focus-visible on the same element'},
  'ru-exclamation': {kind: 'copy', why: 'exclamation marks in Russian guest strings'},
  'empty-translation': {kind: 'copy', why: 't() with an empty RU or EN string'},
};

export const inUiDir = (path) => /[\\/]components[\\/]ui[\\/]/.test(path);

/** Scan one file's text. Returns [{rule, line, file, text, match}] sorted by line. */
export function scanText(text, path = '') {
  const out = [];
  const lines = text.split('\n');
  const hit = (rule, index, match) => {
    const line = text.slice(0, index).split('\n').length;
    out.push({rule, line, file: path, text: lines[line - 1].trim().slice(0, 160), match: String(match).slice(0, 60)});
  };
  const scan = (re, rule, filter = () => true) => {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(text))) if (filter(m)) hit(rule, m.index, m[0]);
  };
  const isSource = /\.(tsx|jsx|ts|mts)$/.test(path);
  if (isSource && !inUiDir(path)) {
    scan(HEX_RE, 'hex-literal');
    scan(PALETTE_RE, 'palette-color');
    scan(/text-\[\d+(?:\.\d+)?px\]/g, 'arbitrary-font');
    scan(/text-\[(?:[0-9]|1[01](?:\.\d+)?)px\]/g, 'tiny-font');
    scan(/\brounded-(?:md|lg|xl|2xl|3xl)\b/g, 'radius-outside-ui');
  }
  if (isSource) {
    CLASS_ATTR_RE.lastIndex = 0;
    let c;
    while ((c = CLASS_ATTR_RE.exec(text))) {
      const value = c[1] ?? c[2] ?? c[3] ?? '';
      if (/\boutline-none\b/.test(value) && !/focus-visible/.test(value)) hit('outline-none-no-focus', c.index, value);
    }
  }
  if (isSource && !/[\\/](tests|server|scripts)[\\/]/.test(path)) {
    T_CALL_RE.lastIndex = 0;
    let m;
    while ((m = T_CALL_RE.exec(text))) {
      const [, ru, en] = m;
      if (!ru.trim() || !en.trim()) hit('empty-translation', m.index, m[0]);
      if (ru.includes('!')) hit('ru-exclamation', m.index, ru);
    }
  }
  return out.sort((a, b) => a.line - b.line);
}

export function walk(root) {
  const files = [];
  const visit = (dir) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) visit(full);
      else if (/\.(tsx|jsx|ts|mts)$/.test(name)) files.push(full);
    }
  };
  visit(root);
  return files.sort();
}

/** Scan a source tree; returns violations with paths relative to base. */
export function scanTree(root, base = root) {
  return walk(root).flatMap(file => scanText(readFileSync(file, 'utf8'), relative(base, file).split(sep).join('/')));
}

export function countByRule(violations) {
  const counts = Object.fromEntries(Object.keys(RULES).map(rule => [rule, 0]));
  for (const v of violations) counts[v.rule] = (counts[v.rule] || 0) + 1;
  return counts;
}

/** Compare counts to a baseline. Missing baseline entries start at 0. */
export function compareBaseline(counts, baseline) {
  const regressions = [];
  const improvements = [];
  for (const [rule, count] of Object.entries(counts)) {
    const allowed = Number.isInteger(baseline[rule]) ? baseline[rule] : 0;
    if (count > allowed) regressions.push({rule, count, allowed, over: count - allowed});
    else if (count < allowed) improvements.push({rule, count, allowed});
  }
  return {regressions, improvements};
}

export function formatReport(violations, limit = 10) {
  const groups = new Map();
  for (const v of violations) {
    if (!groups.has(v.rule)) groups.set(v.rule, []);
    groups.get(v.rule).push(v);
  }
  return [...groups].map(([rule, list]) => {
    const head = `${rule}: ${list.length} (${RULES[rule]?.why ?? ''})`;
    const body = list.slice(0, limit).map(v => `  ${v.file}:${v.line}  ${v.match}`).join('\n');
    return list.length > limit ? `${head}\n${body}\n  … ${list.length - limit} more` : `${head}\n${body}`;
  }).join('\n');
}

export function readBaseline(file) {
  return JSON.parse(readFileSync(file, 'utf8'));
}

export function writeBaseline(file, counts) {
  const merged = {};
  for (const rule of Object.keys(RULES)) if (rule in counts) merged[rule] = counts[rule];
  writeFileSync(file, JSON.stringify(merged, null, 2) + '\n');
}

/**
 * CLI shared by check-design.mjs and check-copy.mjs. kind: 'all' | 'design' | 'copy'.
 * @param {{root?: string, baselineFile: string, kind?: 'all' | 'design' | 'copy', args?: string[]}} opts
 */
export function runCli({root = 'src', baselineFile, kind = 'all', args = process.argv.slice(2)} = {}) {
  const violations = scanTree(root).filter(v => kind === 'all' || RULES[v.rule].kind === kind);
  const counts = countByRule(violations);
  const scoped = Object.fromEntries(Object.entries(counts).filter(([rule]) => kind === 'all' || RULES[rule].kind === kind));
  if (args.includes('--update')) {
    const baseline = kind === 'all' ? {} : readBaseline(baselineFile);
    writeBaseline(baselineFile, {...baseline, ...scoped});
    console.log(`design baseline updated: ${baselineFile}`);
    for (const [rule, n] of Object.entries(scoped)) console.log(`  ${rule}: ${n}`);
    return 0;
  }
  const {regressions, improvements} = compareBaseline(scoped, readBaseline(baselineFile));
  for (const i of improvements) console.log(`improved ${i.rule}: ${i.allowed} → ${i.count} (run --update to lock it in)`);
  if (!regressions.length) {
    console.log(`design check passed (${kind}): ${violations.length} known pattern(s), none above baseline`);
    return 0;
  }
  for (const r of regressions) {
    console.error(`REGRESSION ${r.rule}: ${r.count} > baseline ${r.allowed}`);
    console.error(formatReport(violations.filter(v => v.rule === r.rule)));
  }
  console.error('Use tokens and t() copy from docs/destination-in-a-box/design-and-voice.md (§4, §7, §9).');
  return 1;
}
