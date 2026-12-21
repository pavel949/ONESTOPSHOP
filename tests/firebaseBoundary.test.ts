// The first paint must not wait for the Firebase SDK. Walk the static import graph from
// src/main.tsx (dynamic import() is a boundary) and fail if it reaches the SDK or src/firebase.ts.
// Firebase is reached through src/firebaseLazy.ts instead.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import ts from 'typescript';

const root = path.resolve('src');
const allowed = new Set(['@firebase/util']); // Sha1 for unit keys; ~7 KB, no SDK runtime

function resolve(from: string, spec: string): string | undefined {
  const base = path.resolve(path.dirname(from), spec);
  for (const candidate of [base, base + '.ts', base + '.tsx', path.join(base, 'index.ts'), path.join(base, 'index.tsx')])
    if (existsSync(candidate) && /\.(tsx?)$/.test(candidate)) return candidate;
  return undefined;
}

function staticImports(file: string): string[] {
  const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
  const specs: string[] = [];
  for (const node of source.statements) {
    if (ts.isImportDeclaration(node)) {
      const clause = node.importClause;
      const typeOnly = clause?.isTypeOnly ||
        (clause && !clause.name && clause.namedBindings && ts.isNamedImports(clause.namedBindings) &&
          clause.namedBindings.elements.length > 0 && clause.namedBindings.elements.every(e => e.isTypeOnly));
      if (!typeOnly) specs.push((node.moduleSpecifier as ts.StringLiteral).text);
    } else if (ts.isExportDeclaration(node) && node.moduleSpecifier && !node.isTypeOnly) {
      specs.push((node.moduleSpecifier as ts.StringLiteral).text);
    }
  }
  return specs;
}

test('first-paint import graph does not reach the Firebase SDK', () => {
  const entry = path.join(root, 'main.tsx');
  const parent = new Map<string, string>();
  const seen = new Set<string>([entry]);
  const queue = [entry];
  const violations: string[] = [];
  const chain = (file: string) => {
    const out = [file];
    while (parent.has(out[0])) out.unshift(parent.get(out[0])!);
    return out.map(f => path.relative(process.cwd(), f)).join(' -> ');
  };
  while (queue.length) {
    const file = queue.shift()!;
    for (const spec of staticImports(file)) {
      if (spec.startsWith('.')) {
        const target = resolve(file, spec);
        if (!target) continue; // css, json, assets
        if (target === path.join(root, 'firebase.ts')) violations.push(chain(file) + ' -> src/firebase.ts');
        if (!seen.has(target)) { seen.add(target); parent.set(target, file); queue.push(target); }
      } else {
        const pkg = spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0];
        if ((pkg === 'firebase' || pkg.startsWith('@firebase/')) && !allowed.has(pkg)) violations.push(chain(file) + ' -> ' + spec);
      }
    }
  }
  assert.ok(seen.size > 100, 'graph walk found the application');
  assert.deepEqual(violations, []);
});
