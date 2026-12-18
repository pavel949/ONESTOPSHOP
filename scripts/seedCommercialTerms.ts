// Import operator commercial terms (Layantara markup/rate windows, Phuket transfer tariffs) into
// commercialTerms/{layantara|transfers_phuket}. Code keeps validation and the formula; this script only moves data.
//
//   npx tsx scripts/seedCommercialTerms.ts --file terms.json            # plan: validate and summarise, nothing is written
//   npx tsx scripts/seedCommercialTerms.ts --file terms.json --apply    # write, needs SEED_TERMS_APPLY=yes
//
// Safeguards: refuses non-existent or unparsable files, any value that fails the same strict readers the server and the
// admin use, a demo/emulator project, a missing SEED_TERMS_APPLY=yes, and existing valid terms unless --replace is given.
// The plan prints no prices: only markup, counts and dates. Use the admin editors when possible; this is for Cloud Shell.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { FieldValue } from 'firebase-admin/firestore';
import { LAYANTARA_TERMS_ID, readLayantaraTerms, type LayantaraTerms } from '../src/domain/layantaraTerms';
import { TRANSFER_TERMS_ID, readTransferTerms, type TransferTerms } from '../src/domain/transferTerms';
import { initLedger, ledgerDb } from '../server/ledger';

export type TermsBundle = { layantara?: unknown; transfers?: unknown };
export type Plan = { layantara?: LayantaraTerms; transfers?: TransferTerms };

export class TermsError extends Error {}

/** Validates the file content with the production readers. Throws TermsError on any doubt. */
export function validateTermsBundle(value: unknown): Plan {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new TermsError('File must be a JSON object');
  const keys = Object.keys(value).filter((k) => !k.startsWith('_')).sort().join(); // "_help" and other notes are ignored
  if (keys !== 'layantara,transfers' && keys !== 'layantara' && keys !== 'transfers')
    throw new TermsError('File may contain only "layantara" and/or "transfers"');
  const v = value as TermsBundle;
  const plan: Plan = {};
  try {
    if (v.layantara !== undefined) plan.layantara = readLayantaraTerms(v.layantara);
    if (v.transfers !== undefined) plan.transfers = readTransferTerms(v.transfers);
  } catch (error) {
    throw new TermsError((error as Error).message);
  }
  return plan;
}

/** Price-free summary for the plan output. */
export function describePlan(plan: Plan) {
  return {
    layantara: plan.layantara && {
      supplier: plan.layantara.supplier, verifiedAt: plan.layantara.verifiedAt, markupPercent: plan.layantara.markupPercent,
      rateWindows: plan.layantara.ratePeriods ? plan.layantara.ratePeriods.length : 'built-in verified schedule',
    },
    transfers: plan.transfers && {
      supplier: plan.transfers.supplier, verifiedAt: plan.transfers.verifiedAt, markupPercent: plan.transfers.markupPercent,
      zones: plan.transfers.zones.length, datedTariffs: plan.transfers.tariffs.length,
    },
  };
}

export function applyGuard(env: Record<string, string | undefined>, replace: boolean) {
  if (env.SEED_TERMS_APPLY !== 'yes') throw new TermsError('Refusing to write: set SEED_TERMS_APPLY=yes after reviewing the plan');
  const project = env.LEDGER_PROJECT_ID || '';
  if (!project) throw new TermsError('Refusing to write: set LEDGER_PROJECT_ID to the production project id');
  if (/^demo-|emulator/i.test(project) || env.FIRESTORE_EMULATOR_HOST) throw new TermsError('Refusing to write to a demo or emulator project');
  return { project, replace };
}

async function main() {
  const args = process.argv.slice(2);
  const file = args.indexOf('--file') >= 0 ? args[args.indexOf('--file') + 1] : undefined;
  const apply = args.includes('--apply');
  const replace = args.includes('--replace');
  if (!file) throw new TermsError('Usage: --file terms.json [--apply [--replace]]');
  let json: unknown;
  try { json = JSON.parse(readFileSync(file, 'utf8')); } catch { throw new TermsError('Cannot read or parse ' + file); }
  const plan = validateTermsBundle(json);
  if (!apply) { console.log(JSON.stringify({ plan: describePlan(plan), written: false }, null, 2)); return; }
  applyGuard(process.env, replace);
  if (!initLedger() || !ledgerDb()) throw new TermsError('No database access (set GOOGLE_APPLICATION_CREDENTIALS in Cloud Shell)');
  const db = ledgerDb()!;
  for (const [id, terms] of [[LAYANTARA_TERMS_ID, plan.layantara], [TRANSFER_TERMS_ID, plan.transfers]] as const) {
    if (!terms) continue;
    const ref = db.collection('commercialTerms').doc(id);
    const snap = await ref.get();
    const exists = snap.exists && (() => { try { id === LAYANTARA_TERMS_ID ? readLayantaraTerms(snap.get('terms')) : readTransferTerms(snap.get('terms')); return true; } catch { return false; } })();
    if (exists && !replace) { console.log(`${id}: valid terms already exist, skipped (use --replace)`); continue; }
    await ref.set({ terms, updatedAt: FieldValue.serverTimestamp() });
    console.log(`${id}: saved`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => { console.error(error instanceof TermsError ? error.message : 'Import failed'); process.exitCode = 1; });
}
