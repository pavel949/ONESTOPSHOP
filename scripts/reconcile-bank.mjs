// Read-only. No network, credentials or money movement. See --help for the input contract.
import { closeSync, constants, fstatSync, openSync, readSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const help = `node scripts/reconcile-bank.mjs offline.csv statement.csv
Use the platform's full offlineCsv export and an independently prepared bank CSV
covering the same payments. Both must be UTF-8 comma-separated with one record per line.
Statement header: reference,amount,currency
Supply posted transactions only. Use USD, positive credits and negative debits,
a decimal point and at most two decimals. Omit private account and customer fields.
Reconciles incoming wires only. Excludes cash and outgoing debits. A refunded sale
still counts as a historical credit. One transfer may pay several invoices in one session.
Only line numbers and aggregate amounts in cents are printed. No files are modified.
Exit 0: all credits matched. 1: discrepancies or no evidence. 2: invalid input.
Matching does not verify the authenticity or completeness of either file.`;

const maxBytes = 32 * 1024 * 1024;
function readLocal(path) {
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || !stat.size || stat.size > maxBytes) throw new Error();
    const bytes = Buffer.alloc(stat.size);
    let offset = 0;
    while (offset < bytes.length) {
      const count = readSync(fd, bytes, offset, bytes.length - offset, offset);
      if (!count) throw new Error();
      offset += count;
    }
    const end = fstatSync(fd);
    if (stat.size !== end.size || stat.mtimeMs !== end.mtimeMs) throw new Error();
    return new TextDecoder('utf8', { fatal: true }).decode(bytes);
  } finally {
    closeSync(fd);
  }
}

class BadInput extends Error {}
const reject = (source, line) => { throw new BadInput(source + ' line ' + line); };

function* records(text, source, header) {
  const lines = text.replace(/^\uFEFF/, '').replace(/\r?\n$/, '').split(/\r?\n/);
  if (lines.length > 100001) reject(source, 1);
  const keys = header.split(',');
  // Reject multiline fields and malformed quoting instead of shifting financial columns.
  for (let index = 0; index < lines.length; index++) {
    const line = index + 1;
    const input = lines[index] + ',';
    if (input.length > 8192 || /[\x00-\x1f]/.test(input)) reject(source, line);
    const field = /(?:"((?:[^"]|"")*)"|([^",]*)),/y;
    const row = {};
    for (const key of keys) {
      const match = field.exec(input);
      if (!match) reject(source, line);
      row[key] = (match[1] ?? match[2]).replaceAll('""', '"');
      if (!index && row[key] !== key) reject(source, line);
    }
    if (field.lastIndex !== input.length) reject(source, line);
    if (index) yield { row, line };
  }
}

function cents(raw, source, line) {
  if (!/^(?:0|[1-9]\d{0,12})(?:\.\d{1,2})?$/.test(raw)) reject(source, line);
  const [whole, decimal = ''] = raw.split('.');
  return Number(whole) * 100 + Number(decimal.padEnd(2, '0'));
}

function add(a, b) {
  if (!Number.isSafeInteger(a + b)) throw new BadInput('total outside safe range');
  return a + b;
}

function reference(raw, source, line) {
  const value = raw.trim().replace(/ +/g, ' ');
  if (!/^[a-zA-Z0-9][a-zA-Z0-9 ._:/-]{3,127}$/.test(value)) reject(source, line);
  return value.toUpperCase().replaceAll(' ', '');
}

const ledgerHeader = 'id,order,session,payee,rail,state,amount_usd,fee_usd,net_usd,received,released,returned,sent,receiptRef,refundRef,disbursementId';
export function reconcileBank(ledger, statement) {
  const wires = new Map(), credits = new Map(), sessions = new Map(), invoices = new Set();
  const result = {
    scope: 'incoming_bank_wire_USD', matched: 0, ledgerCents: 0, bankCents: 0,
    excluded: { cashRows: 0, uncollectedRows: 0, debits: 0 }, issues: [],
  };
  const issue = (reason, ledgerLines = [], bankLines = []) => result.issues.push({ reason, ledgerLines, bankLines });
  const adjustedHeader = ledgerHeader.replace('amount_usd,', 'amount_usd,refundAmount_usd,payoutBlocked,');
  const recoveryHeader = adjustedHeader.replace('disbursementId', 'recoveryRef,recoveryAmount_usd,disbursementId');
  const schema = ledger.replace(/^\uFEFF/, '').split(/\r?\n/, 1)[0];
  if (![ledgerHeader, adjustedHeader, recoveryHeader].includes(schema)) reject('ledger', 1);
  // This CLI reconciles gross incoming credits only. Refund debits remain separate.
  for (const { row, line } of records(ledger, 'ledger', schema)) {
    if (schema === recoveryHeader) {
      const recovered = cents(row.recoveryAmount_usd || '0', 'ledger', line);
      if (!!recovered !== !!row.recoveryRef || recovered > cents(row.refundAmount_usd || '0', 'ledger', line))
        reject('ledger', line);
    }
    if (schema !== ledgerHeader) {
      if (!['', 'true', 'false'].includes(row.payoutBlocked)) reject('ledger', line);
      if (row.refundAmount_usd) {
        const refunded = cents(row.refundAmount_usd, 'ledger', line);
        if (!refunded || refunded > cents(row.amount_usd, 'ledger', line) || !row.returned || !row.refundRef)
          reject('ledger', line);
      }
    }
    if (!row.id || invoices.has(row.id)) reject('ledger', line);
    invoices.add(row.id);
    if (row.rail === 'manager_invoice') { result.excluded.cashRows++; continue; }
    if (row.rail !== 'bank_wire') reject('ledger', line);
    if (row.state === 'review') { issue('ledger_review', [line]); continue; }
    if (['waiting', 'cancelled'].includes(row.state)) {
      if (row.received || row.receiptRef) issue('unexpected_receipt', [line]);
      result.excluded.uncollectedRows++;
      continue;
    }
    if (!['held','disputed','refunded','queued','sent','closed'].includes(row.state) ||
        !row.session || !row.received || !Number.isFinite(Date.parse(row.received))) reject('ledger', line);
    const ref = reference(row.receiptRef, 'ledger', line);
    const gross = cents(row.amount_usd, 'ledger', line);
    if (!gross || gross !== cents(row.fee_usd, 'ledger', line) + cents(row.net_usd, 'ledger', line)) reject('ledger', line);
    const group = wires.get(ref) ?? { amount: 0, lines: [], session: row.session, at: row.received };
    if (group.session !== row.session || group.at !== row.received ||
        (sessions.has(row.session) && sessions.get(row.session) !== ref)) reject('ledger', line);
    sessions.set(row.session, ref);
    group.lines.push(line);
    group.amount = add(group.amount, gross);
    wires.set(ref, group);
    result.ledgerCents = add(result.ledgerCents, gross);
  }
  for (const { row, line } of records(statement, 'bank', 'reference,amount,currency')) {
    if (row.currency !== 'USD') reject('bank', line);
    const debit = row.amount.startsWith('-');
    const amount = cents(debit ? row.amount.slice(1) : row.amount, 'bank', line);
    if (!amount) reject('bank', line);
    if (debit) { result.excluded.debits++; continue; }
    const ref = reference(row.reference, 'bank', line);
    const credit = credits.get(ref) ?? { amount, lines: [] };
    credit.lines.push(line);
    credits.set(ref, credit);
    result.bankCents = add(result.bankCents, amount);
  }
  for (const [ref, bank] of credits) {
    const wire = wires.get(ref);
    if (bank.lines.length > 1) issue('duplicate_bank_reference', wire?.lines, bank.lines);
    else if (!wire) issue('missing_in_ledger', [], bank.lines);
    else if (wire.amount !== bank.amount) issue('amount_mismatch', wire.lines, bank.lines);
    else result.matched++;
  }
  for (const [ref, wire] of wires) if (!credits.has(ref)) issue('missing_in_bank', wire.lines);
  if (!wires.size && !credits.size) issue('no_credits');
  return { ...result, differenceCents: result.bankCents - result.ledgerCents, ok: !result.issues.length };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  if (args.length === 1 && args[0] === '--help') console.log(help);
  else {
    try {
      if (args.length !== 2) throw new BadInput('expected two local files; see --help');
      const result = reconcileBank(readLocal(args[0]), readLocal(args[1]));
      console.log(JSON.stringify(result));
      process.exitCode = result.ok ? 0 : 1;
    } catch (error) {
      console.error(JSON.stringify({ ok: false, invalid: error instanceof BadInput ? error.message : 'unreadable local input' }));
      process.exitCode = 2;
    }
  }
}
