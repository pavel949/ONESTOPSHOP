import { isIP } from 'node:net';

// Structural checks only. A signed event from Stripe is required to prove settlement.
export function stripeConfig(env: NodeJS.ProcessEnv = process.env) {
  const {STRIPE_SECRET_KEY:key, STRIPE_WEBHOOK_SECRET:webhook, APP_URL:url} = env;
  if (!key || !webhook || !url || !/^sk_(live|test)_[a-zA-Z0-9]{16,}$/.test(key) ||
      !/^whsec_[a-zA-Z0-9]{16,}$/.test(webhook)) return null;
  if (key.startsWith('sk_live_') && (env.NODE_ENV !== 'production' ||
    env.FIRESTORE_EMULATOR_HOST || env.FIREBASE_AUTH_EMULATOR_HOST || env.ALLOW_SIMULATED_PAYMENTS === 'true')) return null;
  try {
    const {origin,hostname,protocol} = new URL(url);
    if (protocol !== 'https:' || (url !== origin && url !== origin + '/') ||
      !hostname.includes('.') || isIP(hostname) || /[\[\]]|\.(localhost|local|test|invalid|example|internal)$/.test(hostname)) return null;
    return {key, webhook, origin};
  } catch { return null; }
}
