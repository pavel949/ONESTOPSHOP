// Explicit opt-in. No dotenv, SDK, customer records, checkout, payment or refund requests.
import { pathToFileURL } from 'node:url';

export const events = [
  'checkout.session.completed', 'checkout.session.async_payment_succeeded',
  'checkout.session.async_payment_failed', 'checkout.session.expired',
  'charge.dispute.created', 'charge.dispute.updated', 'charge.dispute.closed',
  'charge.dispute.funds_withdrawn', 'charge.dispute.funds_reinstated',
  'charge.refunded', 'refund.created', 'refund.updated', 'refund.failed', 'charge.refund.updated',
];

export async function probe(args, env, transport) {
  if (args.length !== 1 || args[0] !== '--read-test-webhook') return 'BLOCKED explicit opt-in required';
  const { STRIPE_SANDBOX_READ_KEY: key, STRIPE_SANDBOX_WEBHOOK_ID: id, APP_URL: url } = env;
  if (!/^rk_test_[A-Za-z0-9]{16,}$/.test(key ?? '')) return 'BLOCKED restricted test key required';
  if (!/^we_[A-Za-z0-9]{1,128}$/.test(id ?? '')) return 'BLOCKED webhook ID required';
  if (env.NODE_TLS_REJECT_UNAUTHORIZED === '0' || env.NODE_DEBUG || env.NODE_DEBUG_NATIVE ||
      env.NODE_USE_ENV_PROXY === '1') return 'BLOCKED unsafe runtime configuration';
  let origin;
  try {
    const parsed = new URL(url);
    origin = parsed.origin;
    if (parsed.protocol !== 'https:' || ![origin, origin + '/'].includes(url) ||
        !parsed.hostname.includes('.') || /^\d+(\.\d+){3}$/.test(parsed.hostname)) throw new Error();
  } catch {
    return 'BLOCKED HTTPS staging origin required';
  }
  try {
    const response = await transport('https://api.stripe.com/v1/webhook_endpoints/' + id, {
      method: 'GET', headers: { Authorization: 'Bearer ' + key, Accept: 'application/json' },
      redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(10000),
    });
    if (response.status !== 200) {
      await response.body?.cancel();
      return 'FAIL Stripe request rejected';
    }
    const endpoint = await response.json();
    if (endpoint?.object !== 'webhook_endpoint' || endpoint.id !== id || endpoint.livemode !== false)
      return 'FAIL unexpected endpoint or mode';
    if (endpoint.status !== 'enabled' || endpoint.url !== origin + '/api/stripe/webhook')
      return 'FAIL webhook disabled or destination mismatch';
    const enabled = endpoint.enabled_events;
    if (!Array.isArray(enabled)) return 'FAIL invalid subscription list';
    if (!enabled.includes('*')) {
      const missing = events.filter(name => !enabled.includes(name));
      if (missing.length) return 'FAIL missing subscriptions: ' + missing.join(', ');
    }
    return 'PASS Stripe test webhook configuration only';
  } catch {
    // Transport errors and Stripe responses may contain sensitive data.
    return 'FAIL Stripe request or response unavailable';
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = await probe(process.argv.slice(2), process.env, globalThis.fetch);
  console.log(result);
  process.exitCode = result.startsWith('PASS') ? 0 : result.startsWith('BLOCKED') ? 2 : 1;
}
