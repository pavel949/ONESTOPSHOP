import React, { useEffect, useId, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  CheckCircle,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { firebase, firebaseIfLoaded } from '../firebaseLazy';
import { useLanguage } from '../i18n';
import {
  describeAuthError,
  extractAuthErrorCode,
  MIN_PASSWORD_LENGTH,
  validatePasswordStrength,
} from '../domain/authMessages';
import {
  inspectUserProviders,
  linkEmailPasswordProvider,
  linkGoogleProvider,
  reauthenticateWithGoogle,
  requestPasswordReset,
} from '../services/authClient';

export interface AccountSecurityCardProps {
  /** Current Firebase Auth user, if supplied by parent. Falls back to lazy SDK currentUser. */
  authUser?: User | null;
  /** Profile email fallback when mounted before SDK resolves. */
  fallbackEmail: string;
  /** Counter bumped when user providers or verification state mutate in place. */
  authRevision?: number;
  /** Notifies parent when provider linking mutates the active user in place. */
  onAuthUserUpdated?: () => void;
}

export function AccountSecurityCard({
  authUser,
  fallbackEmail,
  authRevision = 0,
  onAuthUserUpdated,
}: AccountSecurityCardProps) {
  const { lang, t } = useLanguage();
  const ru = lang === 'ru';
  const fieldId = useId();

  const [resolvedUser, setResolvedUser] = useState<User | null>(
    () => authUser ?? firebaseIfLoaded()?.auth.currentUser ?? null
  );
  const [localTick, setLocalTick] = useState(0);

  const [addingPassword, setAddingPassword] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [needsReauth, setNeedsReauth] = useState(false);

  const [busyAction, setBusyAction] = useState<
    null | 'link-google' | 'link-password' | 'reauth-google' | 'reset-password'
  >(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [resetCooldown, setResetCooldown] = useState(0);

  useEffect(() => {
    if (authUser !== undefined) {
      setResolvedUser(authUser);
      return;
    }
    let active = true;
    void firebase().then(
      (sdk) => {
        if (active) setResolvedUser(sdk.auth.currentUser);
      },
      () => undefined
    );
    return () => {
      active = false;
    };
  }, [authUser, authRevision, localTick]);

  useEffect(() => {
    if (resetCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResetCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resetCooldown]);

  const summary = inspectUserProviders(resolvedUser);
  const accountEmail = summary.email || fallbackEmail;
  const isEmailVerified = resolvedUser ? summary.emailVerified : Boolean(accountEmail);

  const bumpUserSnapshot = (nextUser?: User | null) => {
    if (nextUser) setResolvedUser(nextUser);
    setLocalTick((prev) => prev + 1);
    onAuthUserUpdated?.();
  };

  const handleConnectGoogle = async () => {
    if (busyAction) return;
    setFeedback(null);
    setBusyAction('link-google');
    try {
      const linked = await linkGoogleProvider(ru ? 'ru' : 'en');
      if (!linked) return;
      bumpUserSnapshot(linked);
      setFeedback({
        type: 'ok',
        text: t(
          'Аккаунт Google подключён. Теперь вы можете входить любым из двух способов.',
          'Google sign-in is now connected. You can sign in with either Google or your password.'
        ),
      });
    } catch (err: unknown) {
      const code = extractAuthErrorCode(err);
      setFeedback({
        type: 'err',
        text: describeAuthError(code, ru, 'link-google').message,
      });
    } finally {
      setBusyAction(null);
    }
  };

  const submitLinkPassword = async () => {
    const strengthErr = validatePasswordStrength(newPassword, ru);
    if (strengthErr) {
      setFeedback({ type: 'err', text: strengthErr });
      return;
    }
    if (newPassword !== confirmPassword) {
      setFeedback({
        type: 'err',
        text: t(
          'Пароли не совпадают. Проверьте оба поля и попробуйте снова.',
          'Passwords do not match. Check both fields and try again.'
        ),
      });
      return;
    }

    setBusyAction('link-password');
    setFeedback(null);
    try {
      const updated = await linkEmailPasswordProvider(newPassword);
      setNewPassword('');
      setConfirmPassword('');
      setAddingPassword(false);
      setNeedsReauth(false);
      bumpUserSnapshot(updated);
      setFeedback({
        type: 'ok',
        text: t(
          'Пароль сохранён. Теперь вход доступен как через Google, так и по почте и паролю.',
          'Password saved. You can now sign in with either Google or your email and password.'
        ),
      });
    } catch (err: unknown) {
      const code = extractAuthErrorCode(err);
      if (code === 'auth/requires-recent-login' && summary.hasGoogle) {
        setNeedsReauth(true);
      }
      setFeedback({
        type: 'err',
        text: describeAuthError(code, ru, 'link-password').message,
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleLinkPasswordForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (busyAction) return;
    void submitLinkPassword();
  };

  const handleReauthAndSavePassword = async () => {
    if (busyAction) return;
    setFeedback(null);
    setBusyAction('reauth-google');
    try {
      const refreshed = await reauthenticateWithGoogle(ru ? 'ru' : 'en');
      if (!refreshed) {
        setBusyAction(null);
        return;
      }
      setNeedsReauth(false);
      await submitLinkPassword();
    } catch (err: unknown) {
      const code = extractAuthErrorCode(err);
      setFeedback({
        type: 'err',
        text: describeAuthError(code, ru, 'google').message,
      });
      setBusyAction(null);
    }
  };

  const handleSendPasswordReset = async () => {
    if (busyAction || resetCooldown > 0 || !accountEmail) return;
    setFeedback(null);
    setBusyAction('reset-password');
    try {
      await requestPasswordReset(accountEmail, ru ? 'ru' : 'en');
      setResetCooldown(60);
      setFeedback({
        type: 'ok',
        text: t(
          `Ссылка для смены пароля отправлена на ${accountEmail}.`,
          `A password change link has been sent to ${accountEmail}.`
        ),
      });
    } catch (err: unknown) {
      const code = extractAuthErrorCode(err);
      setFeedback({
        type: 'err',
        text: describeAuthError(code, ru, 'reset').message,
      });
    } finally {
      setBusyAction(null);
    }
  };

  const connectedCount = Number(summary.hasGoogle) + Number(summary.hasPassword);

  return (
    <div className="bg-white border border-line p-6 rounded-card space-y-4 shadow-card">
      <div className="pb-3 border-b border-line-soft space-y-1">
        <h3 className="text-subhead text-ink flex items-center gap-2">
          <Lock className="w-4 h-4 text-brand shrink-0" aria-hidden="true" />
          <span>{t('Вход и безопасность', 'Sign-In & Security')}</span>
        </h3>
        <p className="text-xs text-muted flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
          <span>
            {isEmailVerified
              ? t('Почта подтверждена', 'Email verified')
              : t('Ожидает подтверждения почты', 'Email verification pending')}
          </span>
          {connectedCount > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {connectedCount === 2
                  ? t('Подключены оба способа входа', '2 sign-in methods connected')
                  : t('1 способ входа подключён', '1 sign-in method connected')}
              </span>
            </>
          )}
        </p>
      </div>

      {feedback && (
        <div
          role={feedback.type === 'err' ? 'alert' : 'status'}
          className={`p-3 rounded-ctl border text-xs flex items-start gap-2 leading-relaxed ${
            feedback.type === 'ok'
              ? 'bg-confirmed-50 border-confirmed/25 text-confirmed'
              : 'bg-danger-50 border-danger/25 text-danger'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="divide-y divide-line-soft text-xs">
        {/* Row 1: Verified Email Status */}
        <div className="py-3 first:pt-0 flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-0.5">
            <div className="font-semibold text-ink flex items-center gap-1.5">
              <Mail className="w-3.5 h-3.5 text-muted shrink-0" aria-hidden="true" />
              <span>{t('Адрес электронной почты', 'Account email')}</span>
            </div>
            <div className="text-muted break-all">{accountEmail}</div>
          </div>
          <span
            className={`inline-flex items-center gap-1 font-semibold whitespace-nowrap shrink-0 ${
              isEmailVerified ? 'text-confirmed' : 'text-ochre'
            }`}
          >
            {isEmailVerified && <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
            <span>
              {isEmailVerified
                ? t('Подтверждён', 'Verified')
                : t('Не подтверждён', 'Unverified')}
            </span>
          </span>
        </div>

        {/* Row 2: Google Provider */}
        <div className="py-3 flex items-center justify-between gap-3">
          <div className="min-w-0 space-y-0.5">
            <div className="font-semibold text-ink">Google</div>
            <div className="text-muted">
              {summary.hasGoogle
                ? t('Быстрый вход в один клик активен', 'One-click Google sign-in active')
                : t('Подключите для быстрого входа без пароля', 'Connect for one-click sign-in')}
            </div>
          </div>
          {summary.hasGoogle ? (
            <span className="font-semibold text-confirmed whitespace-nowrap shrink-0">
              {t('Подключён', 'Connected')}
            </span>
          ) : (
            <button
              type="button"
              disabled={busyAction !== null || !resolvedUser}
              onClick={() => void handleConnectGoogle()}
              className="min-h-10 px-3.5 py-1.5 rounded-ctl border border-line bg-mist hover:bg-wash text-ink font-semibold transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0 outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              {busyAction === 'link-google'
                ? t('Подключаем…', 'Connecting…')
                : t('Подключить Google', 'Connect Google')}
            </button>
          )}
        </div>

        {/* Row 3: Email & Password Provider */}
        <div className="pt-3 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 space-y-0.5">
              <div className="font-semibold text-ink flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-muted shrink-0" aria-hidden="true" />
                <span>{t('Почта и пароль', 'Email & password')}</span>
              </div>
              <div className="text-muted">
                {summary.hasPassword
                  ? t('Резервный вход по паролю настроен', 'Password sign-in is active')
                  : t('Добавьте пароль как резервный способ входа', 'Add a password as a backup sign-in method')}
              </div>
            </div>

            {summary.hasPassword ? (
              <span className="font-semibold text-confirmed whitespace-nowrap shrink-0">
                {t('Подключён', 'Connected')}
              </span>
            ) : (
              !addingPassword && (
                <button
                  type="button"
                  disabled={busyAction !== null || !resolvedUser}
                  onClick={() => {
                    setFeedback(null);
                    setNeedsReauth(false);
                    setAddingPassword(true);
                  }}
                  className="min-h-10 px-3.5 py-1.5 rounded-ctl border border-line bg-mist hover:bg-wash text-ink font-semibold transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0 outline-none focus-visible:ring-2 focus-visible:ring-brand"
                >
                  {t('Добавить пароль', 'Add password')}
                </button>
              )
            )}
          </div>

          {summary.hasPassword && (
            <div>
              <button
                type="button"
                disabled={busyAction !== null || resetCooldown > 0 || !accountEmail}
                onClick={() => void handleSendPasswordReset()}
                className="w-full min-h-10 px-3.5 py-2 rounded-ctl border border-line bg-mist hover:bg-wash text-ink font-semibold transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-brand"
              >
                {busyAction === 'reset-password'
                  ? t('Отправляем ссылку…', 'Sending reset link…')
                  : resetCooldown > 0
                    ? t(`Отправить ссылку повторно через ${resetCooldown} с`, `Resend reset link in ${resetCooldown}s`)
                    : t('Сбросить или сменить пароль по почте', 'Send password change link')}
              </button>
            </div>
          )}

          {!summary.hasPassword && addingPassword && (
            <form onSubmit={handleLinkPasswordForm} noValidate className="pt-2 space-y-3">
              <div>
                <label htmlFor={`${fieldId}-new-pwd`} className="block text-muted mb-1">
                  {t('Новый пароль (не менее 8 символов)', 'New password (at least 8 characters)')}
                </label>
                <div className="relative flex items-center">
                  <input
                    id={`${fieldId}-new-pwd`}
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    minLength={MIN_PASSWORD_LENGTH}
                    maxLength={128}
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full min-h-11 pl-3 pr-11 py-2 bg-field text-ink text-base border border-line focus:border-brand rounded-ctl outline-none focus-visible:ring-2 focus-visible:ring-brand"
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
              </div>

              <div>
                <label htmlFor={`${fieldId}-confirm-pwd`} className="block text-muted mb-1">
                  {t('Повторите новый пароль', 'Confirm new password')}
                </label>
                <input
                  id={`${fieldId}-confirm-pwd`}
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  minLength={MIN_PASSWORD_LENGTH}
                  maxLength={128}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full min-h-11 px-3 py-2 bg-field text-ink text-base border border-line focus:border-brand rounded-ctl outline-none focus-visible:ring-2 focus-visible:ring-brand"
                />
              </div>

              {needsReauth && summary.hasGoogle && (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handleReauthAndSavePassword()}
                  className="w-full min-h-11 px-3.5 py-2 rounded-ctl bg-brand hover:bg-brand-hover text-white font-semibold transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-brand"
                >
                  {busyAction === 'reauth-google'
                    ? t('Подтверждаем вход…', 'Confirming sign-in…')
                    : t('Подтвердить через Google и сохранить', 'Confirm with Google & save')}
                </button>
              )}

              <div className="flex items-center gap-2">
                {!needsReauth && (
                  <button
                    type="submit"
                    disabled={busyAction !== null}
                    className="flex-1 min-h-10 px-3.5 py-2 rounded-ctl bg-brand hover:bg-brand-hover text-white font-semibold transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-brand"
                  >
                    {busyAction === 'link-password'
                      ? t('Сохраняем…', 'Saving…')
                      : t('Сохранить пароль', 'Save password')}
                  </button>
                )}
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => {
                    setAddingPassword(false);
                    setNeedsReauth(false);
                    setNewPassword('');
                    setConfirmPassword('');
                    setFeedback(null);
                  }}
                  className="flex-1 min-h-10 px-3.5 py-2 rounded-ctl border border-line hover:bg-mist text-ink font-medium transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-brand"
                >
                  {t('Отмена', 'Cancel')}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
