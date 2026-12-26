import React, { useEffect, useId, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle,
  Eye,
  EyeOff,
  Mail,
  RefreshCw,
  X,
} from 'lucide-react';
import { useLanguage } from '../i18n';
import {
  describeAuthError,
  extractAuthErrorCode,
  MIN_PASSWORD_LENGTH,
  validateAuthEmail,
  validatePasswordStrength,
} from '../domain/authMessages';
import {
  refreshEmailVerification,
  registerWithEmail,
  requestPasswordReset,
  resendEmailVerification,
  signInWithEmail,
  signInWithGoogle,
} from '../services/authClient';
import { buildAdminWhatsAppUrl } from '../utils/contactRouting';

export type AuthViewMode = 'signin' | 'signup' | 'forgot' | 'verify';

export interface AuthExperienceProps {
  key?: React.Key;
  /** Initial screen when mounted without an unverified session. */
  initialMode?: AuthViewMode;
  /** Layout density: 'modal' inside AuthModal, 'inline' inside the My Account split card. */
  variant?: 'modal' | 'inline';
  /** Active Firebase user whose email is not yet verified, if any. */
  unverifiedUser?: User | null;
  /** Optional contextual subtitle above the form. */
  contextHint?: string;
  /** Invoked once a user has signed in with a verified email (Google or verified Email/Password). */
  onAuthenticated?: (user: User) => void;
  /** Invoked when an unverified user finishes verifying their email and refreshes their ID token. */
  onVerified?: (user: User) => void;
  /** Invoked when the user chooses to sign out from the unverified holding screen. */
  onSignOut?: () => Promise<void> | void;
}

function GoogleMark() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      aria-hidden="true"
      className="shrink-0 text-ink"
      fill="none"
    >
      <path
        d="M21.6 12.23c0-.78-.07-1.53-.2-2.25H12v4.26h5.38a4.6 4.6 0 0 1-2 3.02v2.5h3.24c1.89-1.74 2.98-4.3 2.98-7.53Z"
        fill="currentColor"
        fillOpacity="0.88"
      />
      <path
        d="M12 22c2.7 0 4.96-.9 6.62-2.43l-3.24-2.5c-.9.6-2.04.96-3.38.96-2.6 0-4.8-1.76-5.59-4.12H3.07v2.58A9.99 9.99 0 0 0 12 22Z"
        fill="currentColor"
        fillOpacity="0.72"
      />
      <path
        d="M6.41 13.91A6.02 6.02 0 0 1 6.1 12c0-.66.11-1.31.31-1.91V7.51H3.07A9.99 9.99 0 0 0 2 12c0 1.61.39 3.14 1.07 4.49l3.34-2.58Z"
        fill="currentColor"
        fillOpacity="0.56"
      />
      <path
        d="M12 5.98c1.47 0 2.79.5 3.83 1.5l2.87-2.87C16.95 2.99 14.7 2 12 2A9.99 9.99 0 0 0 3.07 7.51l3.34 2.58C7.2 7.74 9.4 5.98 12 5.98Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function AuthExperience({
  initialMode = 'signin',
  variant = 'modal',
  unverifiedUser = null,
  contextHint,
  onAuthenticated,
  onVerified,
  onSignOut,
}: AuthExperienceProps) {
  const { lang, t } = useLanguage();
  const ru = lang === 'ru';
  const formId = useId();

  const [mode, setMode] = useState<AuthViewMode>(() =>
    unverifiedUser && !unverifiedUser.emailVerified ? 'verify' : initialMode
  );
  const [pendingVerifyUser, setPendingVerifyUser] = useState<User | null>(
    unverifiedUser && !unverifiedUser.emailVerified ? unverifiedUser : null
  );

  const [name, setName] = useState('');
  const [email, setEmail] = useState(() => unverifiedUser?.email || '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [busyAction, setBusyAction] = useState<
    null | 'google' | 'submit' | 'verify-check' | 'verify-resend' | 'signout'
  >(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string>('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [resetSentTo, setResetSentTo] = useState<string | null>(null);
  const [cooldownSec, setCooldownSec] = useState(0);

  // Sync automatically if parent reports an active unverified session.
  useEffect(() => {
    if (unverifiedUser && !unverifiedUser.emailVerified) {
      setPendingVerifyUser(unverifiedUser);
      if (unverifiedUser.email) setEmail(unverifiedUser.email);
      setMode('verify');
    } else if (!unverifiedUser && pendingVerifyUser) {
      setPendingVerifyUser(null);
      if (mode === 'verify') setMode('signin');
    }
  }, [unverifiedUser, pendingVerifyUser, mode]);

  // Tick down 60s resend cooldowns cleanly.
  useEffect(() => {
    if (cooldownSec <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSec]);

  const clearFeedback = () => {
    setErrorMessage(null);
    setErrorCode('');
    setStatusMessage(null);
  };

  const switchMode = (next: AuthViewMode) => {
    clearFeedback();
    setResetSentTo(null);
    setMode(next);
  };

  const handleGoogleClick = async () => {
    if (busyAction) return;
    clearFeedback();
    setBusyAction('google');
    try {
      const user = await signInWithGoogle(ru ? 'ru' : 'en');
      if (!user) return; // User closed popup
      if (user.emailVerified) {
        onAuthenticated?.(user);
      } else {
        setPendingVerifyUser(user);
        if (user.email) setEmail(user.email);
        setMode('verify');
      }
    } catch (err: unknown) {
      const code = extractAuthErrorCode(err);
      setErrorCode(code);
      setErrorMessage(describeAuthError(code, ru, 'google').message);
    } finally {
      setBusyAction(null);
    }
  };

  const handleEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busyAction) return;
    clearFeedback();

    const emailErr = validateAuthEmail(email, ru);
    if (emailErr) {
      setErrorMessage(emailErr);
      return;
    }
    if (!password) {
      setErrorMessage(
        t(
          'Введите пароль или нажмите «Забыли пароль?», чтобы восстановить доступ.',
          'Enter your password, or select Forgot password? to reset it.'
        )
      );
      return;
    }

    setBusyAction('submit');
    try {
      const user = await signInWithEmail(email, password, ru ? 'ru' : 'en');
      setPassword('');
      if (user.emailVerified) {
        onAuthenticated?.(user);
      } else {
        setPendingVerifyUser(user);
        setStatusMessage(
          t(
            'Подтвердите адрес электронной почты, чтобы открыть доступ к бронированиям и документам.',
            'Verify your email address to unlock bookings, messages, and documents.'
          )
        );
        setMode('verify');
      }
    } catch (err: unknown) {
      const code = extractAuthErrorCode(err);
      setErrorCode(code);
      setErrorMessage(describeAuthError(code, ru, 'email-signin').message);
    } finally {
      setBusyAction(null);
    }
  };

  const handleEmailSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busyAction) return;
    clearFeedback();

    const trimmedName = name.trim();
    if (trimmedName.length < 2) {
      setErrorMessage(
        t(
          'Укажите ваше имя, чтобы команда знала, как к вам обращаться.',
          'Enter your name so our concierge team knows how to address you.'
        )
      );
      return;
    }
    const emailErr = validateAuthEmail(email, ru);
    if (emailErr) {
      setErrorMessage(emailErr);
      return;
    }
    const pwdErr = validatePasswordStrength(password, ru);
    if (pwdErr) {
      setErrorMessage(pwdErr);
      return;
    }

    setBusyAction('submit');
    try {
      const { user, verificationSent } = await registerWithEmail({
        name: trimmedName,
        email,
        password,
        lang: ru ? 'ru' : 'en',
      });
      setPassword('');
      if (user.emailVerified) {
        onAuthenticated?.(user);
      } else {
        setPendingVerifyUser(user);
        if (verificationSent) {
          setCooldownSec(60);
          setStatusMessage(
            t(
              'Мы отправили письмо со ссылкой подтверждения. Откройте её и нажмите кнопку продолжения.',
              'We sent a confirmation link to your inbox. Open the link, then press continue below.'
            )
          );
        } else {
          setErrorMessage(
            t(
              'Аккаунт создан, но письмо не удалось отправить автоматически. Нажмите «Отправить письмо ещё раз».',
              'Account created, though the confirmation email did not send automatically. Select Resend verification email below.'
            )
          );
        }
        setMode('verify');
      }
    } catch (err: unknown) {
      const code = extractAuthErrorCode(err);
      setErrorCode(code);
      setErrorMessage(describeAuthError(code, ru, 'email-signup').message);
    } finally {
      setBusyAction(null);
    }
  };

  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busyAction || cooldownSec > 0) return;
    clearFeedback();

    const emailErr = validateAuthEmail(email, ru);
    if (emailErr) {
      setErrorMessage(emailErr);
      return;
    }

    setBusyAction('submit');
    try {
      const target = email.trim();
      await requestPasswordReset(target, ru ? 'ru' : 'en');
      setResetSentTo(target);
      setCooldownSec(60);
      setStatusMessage(
        t(
          'Если этот адрес зарегистрирован, мы отправили ссылку для создания нового пароля. Проверьте также папку «Спам».',
          'If an account exists for this address, a password reset link is on its way. Check your spam folder if it does not arrive within two minutes.'
        )
      );
    } catch (err: unknown) {
      const code = extractAuthErrorCode(err);
      setErrorCode(code);
      setErrorMessage(describeAuthError(code, ru, 'reset').message);
    } finally {
      setBusyAction(null);
    }
  };

  const handleCheckVerification = async () => {
    if (busyAction) return;
    clearFeedback();
    setBusyAction('verify-check');
    try {
      const { verified, user } = await refreshEmailVerification();
      if (verified && user) {
        setPendingVerifyUser(null);
        onVerified?.(user);
        onAuthenticated?.(user);
        return;
      }
      setErrorMessage(
        t(
          'Почта пока не подтверждена. Перейдите по ссылке из письма, затем нажмите кнопку ещё раз.',
          'Your email is not verified yet. Open the confirmation link in your email, then press continue again.'
        )
      );
    } catch (err: unknown) {
      const code = extractAuthErrorCode(err);
      setErrorCode(code);
      setErrorMessage(describeAuthError(code, ru, 'verify').message);
    } finally {
      setBusyAction(null);
    }
  };

  const handleResendVerification = async () => {
    if (busyAction || cooldownSec > 0) return;
    clearFeedback();
    setBusyAction('verify-resend');
    try {
      await resendEmailVerification(ru ? 'ru' : 'en');
      setCooldownSec(60);
      setStatusMessage(
        t(
          'Новое письмо со ссылкой подтверждения отправлено на вашу почту.',
          'A fresh verification link has been sent to your email address.'
        )
      );
    } catch (err: unknown) {
      const code = extractAuthErrorCode(err);
      setErrorCode(code);
      setErrorMessage(describeAuthError(code, ru, 'verify').message);
    } finally {
      setBusyAction(null);
    }
  };

  const handleSwitchAccountFromVerify = async () => {
    if (busyAction) return;
    clearFeedback();
    setBusyAction('signout');
    try {
      await onSignOut?.();
      setPendingVerifyUser(null);
      setMode('signin');
    } finally {
      setBusyAction(null);
    }
  };

  const verifyEmailTarget = pendingVerifyUser?.email || unverifiedUser?.email || email.trim();

  const headingTitle =
    mode === 'verify'
      ? t('Подтвердите электронную почту', 'Verify your email address')
      : mode === 'forgot'
        ? t('Восстановление пароля', 'Reset your password')
        : mode === 'signup'
          ? t('Создайте личный кабинет', 'Create your account')
          : t('Войдите в личный кабинет', 'Sign in to your account');

  const headingSub =
    contextHint ||
    (mode === 'verify'
      ? t(
          'Подтверждённая почта защищает ваши бронирования, документы и переписку с командой.',
          'A verified email keeps your bookings, documents, and concierge threads protected.'
        )
      : mode === 'forgot'
        ? t(
            'Укажите почту вашего аккаунта — мы отправим ссылку для установки нового пароля.',
            'Enter the email linked to your account and we will send a secure link to set a new password.'
          )
        : t(
            'Бронирования, ответы команды, документы и избранные предложения в одном месте.',
            'Access your bookings, team replies, travel documents, and saved offers in one place.'
          ));

  return (
    <div className="space-y-5 text-ink">
      <div className="space-y-1.5">
        {mode === 'forgot' && (
          <button
            type="button"
            onClick={() => switchMode('signin')}
            className="inline-flex min-h-10 items-center gap-1.5 text-xs font-semibold text-brand hover:underline cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-brand rounded-ctl px-1 -ml-1"
          >
            <ArrowLeft className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{t('Вернуться ко входу', 'Back to sign in')}</span>
          </button>
        )}
        <h2
          id={`${formId}-heading`}
          className={variant === 'inline' ? 'text-section text-ink text-balance' : 'text-panel text-ink text-balance'}
        >
          {headingTitle}
        </h2>
        <p className="text-sm leading-relaxed text-muted">{headingSub}</p>
      </div>

      {/* Mode Switcher for Sign In vs Create Account */}
      {(mode === 'signin' || mode === 'signup') && (
        <div
          role="tablist"
          aria-label={t('Способ доступа', 'Account access mode')}
          className="grid grid-cols-2 gap-1 p-1 bg-mist border border-line-soft rounded-ctl"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'signin'}
            onClick={() => switchMode('signin')}
            className={`min-h-10 px-3 text-xs font-semibold rounded-ctl transition-colors whitespace-nowrap shrink-0 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-brand ${
              mode === 'signin' ? 'bg-field text-ink shadow-card' : 'text-muted hover:text-ink'
            }`}
          >
            {t('Войти', 'Sign in')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'signup'}
            onClick={() => switchMode('signup')}
            className={`min-h-10 px-3 text-xs font-semibold rounded-ctl transition-colors whitespace-nowrap shrink-0 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-brand ${
              mode === 'signup' ? 'bg-field text-ink shadow-card' : 'text-muted hover:text-ink'
            }`}
          >
            {t('Создать аккаунт', 'Create account')}
          </button>
        </div>
      )}

      {/* Status & Error Notices */}
      {statusMessage && (
        <div
          role="status"
          className="p-3.5 rounded-ctl bg-confirmed-50 border border-confirmed/25 text-xs text-confirmed flex items-start gap-2.5 leading-relaxed"
        >
          <CheckCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{statusMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="p-3.5 rounded-ctl bg-danger-50 border border-danger/25 text-xs text-danger space-y-2 leading-relaxed"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
          {errorCode === 'auth/email-already-in-use' && mode === 'signup' && (
            <div className="flex flex-wrap items-center gap-3 pl-6 pt-0.5">
              <button
                type="button"
                onClick={() => switchMode('signin')}
                className="font-semibold underline cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-brand rounded-ctl"
              >
                {t('Перейти ко входу', 'Switch to sign in')}
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => switchMode('forgot')}
                className="font-semibold underline cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-brand rounded-ctl"
              >
                {t('Сбросить пароль', 'Reset password')}
              </button>
            </div>
          )}
        </div>
      )}

      {/* VIEW 1 & 2: SIGN IN / CREATE ACCOUNT */}
      {(mode === 'signin' || mode === 'signup') && (
        <div className="space-y-4">
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => void handleGoogleClick()}
            className="w-full min-h-12 px-4 rounded-ctl border border-line bg-field hover:bg-mist text-ink text-sm font-semibold inline-flex items-center justify-center gap-3 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <GoogleMark />
            <span>
              {busyAction === 'google'
                ? t('Открываем окно Google…', 'Opening Google…')
                : t('Войти через Google', 'Sign in with Google')}
            </span>
          </button>

          <div className="flex items-center gap-3 text-xs text-muted select-none">
            <div className="h-px flex-1 bg-line-soft" />
            <span>{t('или по электронной почте', 'or with email')}</span>
            <div className="h-px flex-1 bg-line-soft" />
          </div>

          <form
            onSubmit={mode === 'signup' ? handleEmailSignUp : handleEmailSignIn}
            noValidate
            className="space-y-3.5"
          >
            {mode === 'signup' && (
              <div>
                <label htmlFor={`${formId}-name`} className="block text-xs font-medium text-muted mb-1">
                  {t('Имя и фамилия', 'Full name')}
                </label>
                <input
                  id={`${formId}-name`}
                  name="name"
                  type="text"
                  autoComplete="name"
                  maxLength={120}
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t('Алексей Смирнов', 'Alex Morgan')}
                  className="w-full min-h-11 px-3.5 py-2.5 bg-field text-ink text-base border border-line focus:border-brand rounded-ctl outline-none focus-visible:ring-2 focus-visible:ring-brand"
                />
              </div>
            )}

            <div>
              <label htmlFor={`${formId}-email`} className="block text-xs font-medium text-muted mb-1">
                {t('Электронная почта', 'Email address')}
              </label>
              <input
                id={`${formId}-email`}
                name="email"
                type="email"
                inputMode="email"
                autoComplete="email"
                maxLength={160}
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@domain.com"
                className="w-full min-h-11 px-3.5 py-2.5 bg-field text-ink text-base border border-line focus:border-brand rounded-ctl outline-none focus-visible:ring-2 focus-visible:ring-brand"
              />
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label htmlFor={`${formId}-password`} className="text-xs font-medium text-muted">
                  {t('Пароль', 'Password')}
                </label>
                {mode === 'signin' && (
                  <button
                    type="button"
                    onClick={() => switchMode('forgot')}
                    className="text-xs font-semibold text-brand hover:underline cursor-pointer whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-brand rounded-ctl px-1"
                  >
                    {t('Забыли пароль?', 'Forgot password?')}
                  </button>
                )}
              </div>
              <div className="relative flex items-center">
                <input
                  id={`${formId}-password`}
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  minLength={mode === 'signup' ? MIN_PASSWORD_LENGTH : undefined}
                  maxLength={128}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={
                    mode === 'signup'
                      ? t('Минимум 8 символов', 'At least 8 characters')
                      : t('Введите пароль', 'Enter your password')
                  }
                  className="w-full min-h-11 pl-3.5 pr-12 py-2.5 bg-field text-ink text-base border border-line focus:border-brand rounded-ctl outline-none focus-visible:ring-2 focus-visible:ring-brand"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={
                    showPassword
                      ? t('Скрыть пароль', 'Hide password')
                      : t('Показать пароль', 'Show password')
                  }
                  className="absolute right-0.5 inline-flex items-center justify-center min-h-11 min-w-11 text-muted hover:text-ink rounded-ctl cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-brand"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>
              {mode === 'signup' && (
                <p className="mt-1.5 text-xs text-muted leading-relaxed">
                  {t(
                    'После создания аккаунта мы отправим письмо для подтверждения адреса почты.',
                    'After creating your account, we will send an email link to verify your address.'
                  )}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={busyAction !== null}
              className="w-full min-h-12 px-4 rounded-ctl bg-brand hover:bg-brand-hover text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              {busyAction === 'submit'
                ? mode === 'signup'
                  ? t('Создаём аккаунт…', 'Creating account…')
                  : t('Выполняем вход…', 'Signing in…')
                : mode === 'signup'
                  ? t('Создать аккаунт', 'Create account')
                  : t('Войти с паролем', 'Sign in with email')}
            </button>
          </form>
        </div>
      )}

      {/* VIEW 3: FORGOT PASSWORD */}
      {mode === 'forgot' && (
        <form onSubmit={handlePasswordReset} noValidate className="space-y-4">
          <div>
            <label htmlFor={`${formId}-reset-email`} className="block text-xs font-medium text-muted mb-1">
              {t('Электронная почта аккаунта', 'Account email address')}
            </label>
            <input
              id={`${formId}-reset-email`}
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              maxLength={160}
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@domain.com"
              className="w-full min-h-11 px-3.5 py-2.5 bg-field text-ink text-base border border-line focus:border-brand rounded-ctl outline-none focus-visible:ring-2 focus-visible:ring-brand"
            />
          </div>

          {resetSentTo && (
            <p className="text-xs text-muted leading-relaxed">
              {t('Адрес получателя:', 'Target address:')}{' '}
              <strong className="text-ink font-semibold break-all">{resetSentTo}</strong>
            </p>
          )}

          <button
            type="submit"
            disabled={busyAction !== null || cooldownSec > 0}
            className="w-full min-h-12 px-4 rounded-ctl bg-brand hover:bg-brand-hover text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            {busyAction === 'submit'
              ? t('Отправляем ссылку…', 'Sending reset link…')
              : cooldownSec > 0
                ? t(`Отправить повторно через ${cooldownSec} с`, `Resend link in ${cooldownSec}s`)
                : resetSentTo
                  ? t('Отправить ссылку ещё раз', 'Send reset link again')
                  : t('Отправить ссылку для сброса', 'Send password reset link')}
          </button>

          <button
            type="button"
            onClick={() => switchMode('signin')}
            className="w-full min-h-11 px-4 rounded-ctl border border-line bg-field hover:bg-mist text-ink text-xs font-semibold inline-flex items-center justify-center transition-colors cursor-pointer whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            {t('Вернуться ко входу с паролем', 'Return to sign in')}
          </button>
        </form>
      )}

      {/* VIEW 4: EMAIL VERIFICATION HOLDING SCREEN */}
      {mode === 'verify' && (
        <div className="space-y-4">
          <div className="py-3 border-y border-line-soft flex items-start gap-3">
            <Mail className="w-4 h-4 text-brand shrink-0 mt-0.5" aria-hidden="true" />
            <div className="min-w-0 text-xs space-y-1">
              <div className="text-muted">
                {t('Письмо отправлено на адрес', 'Verification link sent to')}
              </div>
              <div className="font-semibold text-sm text-ink break-all">
                {verifyEmailTarget || t('ваш адрес электронной почты', 'your email address')}
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => void handleCheckVerification()}
            className="w-full min-h-12 px-4 rounded-ctl bg-brand hover:bg-brand-hover text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <RefreshCw
              className={`w-4 h-4 shrink-0 ${busyAction === 'verify-check' ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>
              {busyAction === 'verify-check'
                ? t('Проверяем статус…', 'Checking status…')
                : t('Я подтвердил почту — продолжить', 'I verified my email — Continue')}
            </span>
          </button>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={busyAction !== null || cooldownSec > 0}
              onClick={() => void handleResendVerification()}
              className="min-h-11 px-3.5 rounded-ctl border border-line bg-field hover:bg-mist text-ink text-xs font-semibold inline-flex items-center justify-center transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              {busyAction === 'verify-resend'
                ? t('Отправляем…', 'Sending…')
                : cooldownSec > 0
                  ? t(`Повторить через ${cooldownSec} с`, `Resend in ${cooldownSec}s`)
                  : t('Отправить письмо ещё раз', 'Resend verification email')}
            </button>

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleSwitchAccountFromVerify()}
              className="min-h-11 px-3.5 rounded-ctl border border-line bg-field hover:bg-mist text-muted hover:text-ink text-xs font-semibold inline-flex items-center justify-center transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              {t('Выйти или сменить почту', 'Sign out or change email')}
            </button>
          </div>
        </div>
      )}

      {/* Quiet Concierge Support Line */}
      <div className="pt-3 border-t border-line-soft flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <span>{t('Нужна помощь со входом?', 'Need help signing in?')}</span>
        <a
          href={buildAdminWhatsAppUrl(
            t('Здравствуйте. Нужна помощь со входом в личный кабинет myUNO.', 'Hello, I need help signing in to my myUNO account.')
          )}
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold text-brand hover:underline whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-brand rounded-ctl px-1"
        >
          {t('Написать в WhatsApp', 'Message on WhatsApp')}
        </a>
      </div>
    </div>
  );
}

export interface AuthModalProps {
  open: boolean;
  initialMode?: AuthViewMode;
  unverifiedUser?: User | null;
  contextHint?: string;
  onClose: () => void;
  onAuthenticated?: (user: User) => void;
  onVerified?: (user: User) => void;
  onSignOut?: () => Promise<void> | void;
}

export function AuthModal({
  open,
  initialMode = 'signin',
  unverifiedUser = null,
  contextHint,
  onClose,
  onAuthenticated,
  onVerified,
  onSignOut,
}: AuthModalProps) {
  const { t } = useLanguage();
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
      }
    };
    document.addEventListener('keydown', onKeyDown);

    // Focus the modal container on open without scrolling underlying page state.
    requestAnimationFrame(() => {
      dialogRef.current?.focus({ preventScroll: true });
    });

    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center p-4 sm:p-6 bg-ink/55 backdrop-blur-[2px] overflow-y-auto"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={t('Вход в личный кабинет', 'Sign in to your account')}
        tabIndex={-1}
        className="relative w-full max-w-md rounded-sheet border border-line bg-field p-6 sm:p-7 shadow-raised outline-none focus-visible:outline-none my-auto"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label={t('Закрыть', 'Close')}
          className="absolute top-3.5 right-3.5 inline-flex items-center justify-center min-h-11 min-w-11 rounded-full text-muted hover:text-ink hover:bg-mist transition-colors cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-brand"
        >
          <X className="w-4 h-4" strokeWidth={1.9} aria-hidden="true" />
        </button>

        <div className="pr-8 sm:pr-6">
          <span className="text-xs font-semibold text-brand tracking-tight">myUNO</span>
        </div>

        <div className="mt-2">
          <AuthExperience
            key={`${initialMode}-${unverifiedUser?.uid || 'guest'}`}
            initialMode={initialMode}
            variant="modal"
            unverifiedUser={unverifiedUser}
            contextHint={contextHint}
            onAuthenticated={(user) => {
              onAuthenticated?.(user);
              onClose();
            }}
            onVerified={(user) => {
              onVerified?.(user);
              onClose();
            }}
            onSignOut={onSignOut}
          />
        </div>
      </div>
    </div>
  );
}
