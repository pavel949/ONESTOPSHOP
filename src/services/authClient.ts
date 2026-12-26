import type { User } from 'firebase/auth';
import { firebase, firebaseIfLoaded } from '../firebaseLazy';
import { extractAuthErrorCode, isPopupDismissed } from '../domain/authMessages';

export type AuthLocale = 'ru' | 'en';

export interface ProviderSummary {
  email: string;
  emailVerified: boolean;
  hasGoogle: boolean;
  hasPassword: boolean;
  providers: string[];
}

/** Summarizes connected authentication methods on the active Firebase user. */
export function inspectUserProviders(user: User | null): ProviderSummary {
  if (!user) {
    return {
      email: '',
      emailVerified: false,
      hasGoogle: false,
      hasPassword: false,
      providers: [],
    };
  }
  const providers = Array.from(
    new Set((user.providerData || []).map((entry) => entry?.providerId).filter((id): id is string => Boolean(id)))
  );
  return {
    email: user.email || (user.providerData || []).find((p) => p?.email)?.email || '',
    emailVerified: Boolean(user.emailVerified),
    hasGoogle: providers.includes('google.com'),
    hasPassword: providers.includes('password'),
    providers,
  };
}

/** Opens Google OAuth popup synchronously when SDK is warm so browser click gestures are preserved. */
export async function signInWithGoogle(lang: AuthLocale): Promise<User | null> {
  const sdk = firebaseIfLoaded() ?? (await firebase());
  sdk.auth.languageCode = lang;
  try {
    const result = await sdk.au.signInWithPopup(sdk.auth, sdk.googleProvider);
    return result.user;
  } catch (err: unknown) {
    const code = extractAuthErrorCode(err);
    if (isPopupDismissed(code)) return null;
    throw err;
  }
}

/** Signs in an existing user with email and password. */
export async function signInWithEmail(email: string, password: string, lang: AuthLocale): Promise<User> {
  const sdk = await firebase();
  sdk.auth.languageCode = lang;
  const result = await sdk.au.signInWithEmailAndPassword(sdk.auth, email.trim(), password);
  return result.user;
}

/** Registers an email/password account, stores display name, and dispatches a verification email. */
export async function registerWithEmail(params: {
  name: string;
  email: string;
  password: string;
  lang: AuthLocale;
}): Promise<{ user: User; verificationSent: boolean }> {
  const sdk = await firebase();
  sdk.auth.languageCode = params.lang;
  const result = await sdk.au.createUserWithEmailAndPassword(sdk.auth, params.email.trim(), params.password);
  const trimmedName = params.name.trim();
  if (trimmedName) {
    try {
      await sdk.au.updateProfile(result.user, { displayName: trimmedName });
    } catch {
      // Display name can still be edited later inside My Hub; do not block verification email.
    }
  }
  let verificationSent = false;
  try {
    await sdk.au.sendEmailVerification(result.user);
    verificationSent = true;
  } catch {
    verificationSent = false;
  }
  return { user: result.user, verificationSent };
}

/**
 * Sends a password reset link. Treats user-not-found silently as success so the form
 * never leaks whether an email address is registered.
 */
export async function requestPasswordReset(email: string, lang: AuthLocale): Promise<void> {
  const sdk = await firebase();
  sdk.auth.languageCode = lang;
  try {
    await sdk.au.sendPasswordResetEmail(sdk.auth, email.trim());
  } catch (err: unknown) {
    if (extractAuthErrorCode(err) === 'auth/user-not-found') {
      return;
    }
    throw err;
  }
}

/** Re-sends the verification email to the signed-in unverified user. */
export async function resendEmailVerification(lang: AuthLocale): Promise<void> {
  const sdk = await firebase();
  sdk.auth.languageCode = lang;
  const current = sdk.auth.currentUser;
  if (!current) {
    const missing = new Error('No active session');
    (missing as Error & { code?: string }).code = 'auth/requires-recent-login';
    throw missing;
  }
  await sdk.au.sendEmailVerification(current);
}

/**
 * Reloads the active user record from Auth and forces a fresh ID token once verified
 * so Firestore, Storage, and server API checks immediately see email_verified == true.
 */
export async function refreshEmailVerification(): Promise<{ verified: boolean; user: User | null }> {
  const sdk = await firebase();
  const current = sdk.auth.currentUser;
  if (!current) return { verified: false, user: null };
  await current.reload();
  const refreshed = sdk.auth.currentUser;
  if (refreshed?.emailVerified) {
    await refreshed.getIdToken(true);
    return { verified: true, user: refreshed };
  }
  return { verified: false, user: refreshed };
}

/** Links Google OAuth to an existing signed-in email/password account. */
export async function linkGoogleProvider(lang: AuthLocale): Promise<User | null> {
  const sdk = firebaseIfLoaded() ?? (await firebase());
  sdk.auth.languageCode = lang;
  const current = sdk.auth.currentUser;
  if (!current) return null;
  try {
    const result = await sdk.au.linkWithPopup(current, sdk.googleProvider);
    await result.user.getIdToken(true);
    return result.user;
  } catch (err: unknown) {
    if (isPopupDismissed(extractAuthErrorCode(err))) return null;
    throw err;
  }
}

/** Links an email + password credential to an existing signed-in Google account. */
export async function linkEmailPasswordProvider(password: string): Promise<User> {
  const sdk = await firebase();
  const current = sdk.auth.currentUser;
  const email = current?.email || (current?.providerData || []).find((p) => p?.email)?.email || '';
  if (!current || !email) {
    const missing = new Error('Missing account email');
    (missing as Error & { code?: string }).code = 'auth/missing-email';
    throw missing;
  }
  const credential = sdk.au.EmailAuthProvider.credential(email, password);
  const result = await sdk.au.linkWithCredential(current, credential);
  await result.user.getIdToken(true);
  return result.user;
}

/** Re-authenticates a Google-connected user in 1 click when sensitive linking requires a fresh login. */
export async function reauthenticateWithGoogle(lang: AuthLocale): Promise<User | null> {
  const sdk = firebaseIfLoaded() ?? (await firebase());
  sdk.auth.languageCode = lang;
  const current = sdk.auth.currentUser;
  if (!current) return null;
  try {
    const result = await sdk.au.reauthenticateWithPopup(current, sdk.googleProvider);
    return result.user;
  } catch (err: unknown) {
    if (isPopupDismissed(extractAuthErrorCode(err))) return null;
    throw err;
  }
}
