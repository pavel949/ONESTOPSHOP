import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { requestSession, syncRequestSession } from '../domain/requestSignIn';
import { useLanguage } from '../i18n';
import { aboutHref } from '../domain/about';
import { GuestRequests } from './GuestRequest';
import { track } from '../utils/analytics';

// Firebase's verified UID changes before the asynchronous profile read finishes.
export const RequestMember = createContext<string | null>(null);

type Lane = 'stays' | 'experiences' | 'services' | 'investments' | 'situations' | 'concierge';

export function useRequestSignIn(
  open: boolean, authenticated: boolean, login: () => void, kind: Lane, destination: string,
) {
  const uid = useContext(RequestMember);
  const member = authenticated ? uid || 'authenticated' : null;
  const [session, setSession] = useState(() => requestSession(member));
  const current = syncRequestSession(session, member, open);
  // Reset the keyed form before another account can see any of its fields.
  if (session !== current) setSession(current);
  const emitted = useRef('');
  const review = current.phase === 'review';
  useEffect(() => {
    const value = open ? review ? 'resume' : 'intent' : '';
    // Resetting an open form at an account boundary is not a new click.
    if (value && (!emitted.current || (review && emitted.current !== 'resume'))) {
      track('onboarding', { kind, destination, value });
    }
    emitted.current = value;
  }, [open, review, kind, destination]);

  const [finished, setFinished] = useState<typeof session>();
  // Check after the auth listener and the popup promise have both had a
  // chance to render. React may batch their updates into a single render.
  useEffect(() => {
    if (finished && finished === current) setSession({ ...current, phase: 'draft' });
  }, [finished, current]);

  const busy = current.phase === 'signing-in';
  const signIn = async () => {
    if (authenticated || busy || !open) return;
    const attempt = { ...current, phase: 'signing-in' } as const;
    setSession(attempt);
    track('onboarding', { kind, destination, value: 'auth_gate' });
    try {
      // App's popup promise resolves after its Firebase auth listener. The
      // listener alone decides whether we can review. Never submit on login.
      await login();
    } finally {
      // A dismissed popup leaves the draft editable and allows a retry.
      setFinished(attempt);
    }
  };
  const live = useRef(current.generation);
  React.useLayoutEffect(() => {
    live.current = current.generation;
    return () => { live.current = -1; };
  }, [current.generation]);
  return { generation: current.generation, busy, review, signIn,
    isCurrent: () => live.current === current.generation,
    acceptsProfile: (id?: string) => authenticated && (!uid || uid === id),
  };
}

export function RequestSignInNote({ authenticated, review }: { authenticated: boolean; review: boolean }) {
  const { t, locale } = useLanguage();
  const member = useContext(RequestMember);
  const guests = useContext(GuestRequests);
  if (guests && !member && !review) return <p className="text-xs text-muted">
    {t('Контакт нужен, чтобы ответить на эту заявку.', 'We use your contact to answer this request.')}{' '}
    <a className="text-brand underline" href={aboutHref('privacy', locale)} target="_blank" rel="noopener noreferrer">{t('Конфиденциальность', 'Privacy')}</a>
  </p>;
  if (authenticated && !review) return null;
  return <p role="status" className="rounded-card bg-mist p-3 text-sm text-ink">
    {review
      ? t('Вы вошли. Проверьте данные перед отправкой. Заявка пока в черновике.', 'Signed in. Check the details below before sending. Your request is still a draft.')
      : t('Войдите, чтобы проверить заявку. Отправим её только после вашего подтверждения.', 'Sign in to review your request. Nothing is sent until you confirm.')}
  </p>;
}
