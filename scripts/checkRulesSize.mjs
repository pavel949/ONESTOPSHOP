// Estimates the compiled size of firestore.rules before it is published.
// Firebase refuses rulesets whose compiled size reaches 256,000 bytes.
// Needs Java and the Firestore emulator jar (run any emulator test once to download it).
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';

const LIMIT = 256000;
const BUDGET = 245000; // fail when less than about 4% is left
const WARN = 230000; // warn when less than about 10% is left
const rulesPath = process.argv[2] || 'firestore.rules';
const jarDir = join(homedir(), '.cache', 'firebase', 'emulators');
const jar = readdirSync(jarDir).filter((f) => /^cloud-firestore-emulator-.*\.jar$/.test(f)).sort().pop();
if (!jar) throw new Error(`No Firestore emulator jar in ${jarDir}. Run "npm run test:rules" once first.`);
const classpath = join(jarDir, jar);
const out = mkdtempSync(join(tmpdir(), 'rules-size-'));
execFileSync('javac', ['-proc:none', '-cp', classpath, '-d', out, 'scripts/rules-size/RulesSize.java'], { stdio: 'inherit' });
const raw = Number(execFileSync('java', ['-cp', `${classpath}:${out}`, 'RulesSize', rulesPath], { encoding: 'utf8' }).trim().split('\n').pop());
const estimate = Math.round(raw * 1.015);
console.log(`${rulesPath}: about ${estimate} compiled bytes (Firebase limit ${LIMIT}, budget ${BUDGET}, ${Math.round((1 - estimate / LIMIT) * 100)}% free)`);
if (estimate >= WARN && estimate < BUDGET) console.warn('Warning: less than 10% left under the Firebase limit.');
if (estimate >= BUDGET) {
  console.error('Over budget: move repeated checks into shared functions before publishing.');
  console.error('Leave the property, unit, booking and enquiry validators inline: each function call adds');
  console.error('to the 1000-expression limit Firebase applies per document, and property creates are close to it.');
  process.exit(1);
}
