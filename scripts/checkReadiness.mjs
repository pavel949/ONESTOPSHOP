// Read-only external monitor. No .env, credentials, redirects or response bodies in logs.
import { get as httpGet } from 'node:http';
import { get as httpsGet } from 'node:https';

function options(args) {
  const flags = new Map();
  for (let i = 0; i < args.length; i += 2) {
    const name = args[i];
    if (!['--url', '--timeout-ms', '--require'].includes(name) || flags.has(name) || !args[i + 1]) return;
    flags.set(name, args[i + 1]);
  }
  const raw = flags.get('--url');
  const url = new URL(raw);
  if (![url.origin, url.origin + '/'].includes(raw)) return;
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (!(url.protocol === 'https:' || (local && url.protocol === 'http:'))) return;
  const timeout = flags.get('--timeout-ms') ?? '5000';
  if (!/^\d{3,5}$/.test(timeout) || +timeout < 100 || +timeout > 30000) return;
  const required = flags.get('--require')?.split(',') ?? [];
  if (!required.every((r) => ['direct', 'bank', 'card', 'maps'].includes(r))) return;
  return { url, timeout: +timeout, required };
}

function exact(value, names) {
  return (
    value &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    names.length === Object.keys(value).length &&
    names.every((k) => Object.hasOwn(value, k))
  );
}
function config(data, required) {
  const rails = data?.paymentRails;
  if (
    !exact(data, ['mapsApiKey', 'paymentRails']) ||
    !exact(rails, [
      'demo',
      'bankWire',
      'thbPerUsd',
      'promptPay',
      'managerInvoice',
      'directSupplier',
      'card',
    ]) ||
    (rails.bankWire !== null &&
      !exact(rails.bankWire, ['bankName', 'accountName', 'accountNumber', 'swiftCode']))
  ) {
    return 'unexpected_fields';
  }
  // Browser-restricted Maps keys and beneficiary details are public by contract.
  if (
    /(?:sk|rk)_(?:live|test)_|whsec_|BEGIN (?:RSA )?PRIVATE KEY|private_key|client_secret/i.test(
      JSON.stringify(data),
    )
  ) {
    return 'possible_secret';
  }
  if (typeof data.mapsApiKey !== 'string' || (data.mapsApiKey && !/^AIza[\w-]{35}$/.test(data.mapsApiKey)))
    return 'invalid_maps_key';
  if (rails.demo !== false || rails.promptPay !== false) return 'demo_rail';
  if (
    !Number.isFinite(rails.thbPerUsd) ||
    rails.thbPerUsd < 10 ||
    rails.thbPerUsd > 100 ||
    ['card', 'directSupplier', 'managerInvoice'].some((key) => typeof rails[key] !== 'boolean')
  )
    return 'invalid_rails';
  const bank = rails.bankWire;
  if (
    bank !== null &&
    (!Object.values(bank).every((v) => typeof v === 'string' && v.trim() && !/^demo/i.test(v.trim())) ||
      !/^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(bank.swiftCode) ||
      !/[1-9a-z]/i.test(bank.accountNumber))
  )
    return 'invalid_bank';
  if (!rails.managerInvoice) return 'manager_unavailable';
  const features = { direct: rails.directSupplier, bank, card: rails.card, maps: data.mapsApiKey };
  return required.some((key) => !features[key]) ? 'required_feature_unavailable' : 'ok';
}

function probe({ url, timeout, required }, path) {
  const get = url.protocol === 'https:' ? httpsGet : httpGet;
  const start = performance.now();
  return new Promise((resolve) => {
    let finished = false;
    let request;
    function finish(result, status = null) {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      request?.destroy();
      resolve({ path, status, result, ms: Math.round(performance.now() - start) });
    }
    // One wall clock limit covers connection, TLS, first byte and slow streaming bodies.
    const timer = setTimeout(() => finish('timeout'), timeout);
    try {
      request = get(
        new URL(path, url),
        {
          agent: false,
          rejectUnauthorized: true,
          headers: {
            Accept: 'application/json',
            'Cache-Control': 'no-cache',
            'Accept-Encoding': 'identity',
          },
        },
        (res) => {
          const status = res.statusCode;
          res.on('error', () => finish('transport', status));
          if (status !== 200) return finish('http', status);
          if (!/^application\/json(?:\s*;|$)/i.test(res.headers['content-type'] || ''))
            return finish('content_type', status);
          if (!res.headers['cache-control']?.split(',').some((s) => s.trim().toLowerCase() === 'no-store'))
            return finish('cache_policy', status);
          let bytes = 0;
          const chunks = [];
          res.on('data', (chunk) => {
            bytes += chunk.length;
            if (bytes > 16384) return finish('too_large', status);
            chunks.push(chunk);
          });
          res.on('end', () => {
            if (finished) return;
            try {
              const data = JSON.parse(Buffer.concat(chunks).toString('utf8'));
              if (path === '/api/public-config') return finish(config(data, required), status);
              finish(exact(data, ['ok']) && data.ok === true ? 'ok' : 'invalid_health', status);
            } catch {
              finish('invalid_json', status);
            }
          });
        },
      );
      request.on('error', () => finish('transport'));
    } catch {
      finish('transport');
    }
  });
}

let settings;
try {
  settings = options(process.argv.slice(2));
} catch {
  /* Never print malformed URLs. */
}
if (!settings) {
  console.error(
    'Usage: node scripts/checkReadiness.mjs --url https://host [--require direct,bank,card,maps] [--timeout-ms 5000]',
  );
  process.exitCode = 2;
} else {
  const checks = await Promise.all(
    [settings.url.hostname.endsWith('.run.app') ? '/healthz/' : '/healthz', '/readyz', '/api/public-config'].map((path) => probe(settings, path)),
  );
  const ok = checks.every((check) => check.result === 'ok');
  console.log(JSON.stringify({ ok, checks }));
  process.exitCode = ok ? 0 : 1;
}
