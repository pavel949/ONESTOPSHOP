import { useEffect, useRef, useState } from 'react';

/**
 * One in-app replacement for window.confirm. `askConfirm` resolves true/false, so callers write
 * `if (!(await askConfirm(text))) return;`. Falls back to the native dialog if the host is not mounted
 * (tests, server rendering).
 */
type Pending = { message: string; resolve: (ok: boolean) => void };
let push: ((p: Pending) => void) | null = null;

export function askConfirm(message: string): Promise<boolean> {
  if (!push) return Promise.resolve(typeof window !== 'undefined' ? window.confirm(message) : false);
  return new Promise<boolean>((resolve) => push!({ message, resolve }));
}

export default function ConfirmHost() {
  const [queue, setQueue] = useState<Pending[]>([]);
  const okRef = useRef<HTMLButtonElement>(null);
  const current = queue[0];

  useEffect(() => {
    push = (p) => setQueue((q) => [...q, p]);
    return () => { push = null; };
  }, []);

  const answer = (ok: boolean) => {
    current?.resolve(ok);
    setQueue((q) => q.slice(1));
  };

  useEffect(() => {
    if (!current) return;
    okRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); answer(false); } };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  });

  if (!current) return null;
  const ru = typeof document !== 'undefined' && document.documentElement.lang !== 'en';
  return (
    <div className="fixed inset-0 z-[400] flex items-end sm:items-center justify-center bg-ink/50 p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) answer(false); }}>
      <div role="alertdialog" aria-modal="true" aria-describedby="confirm-dialog-text" className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl">
        <p id="confirm-dialog-text" className="text-base text-ink whitespace-pre-line">{current.message}</p>
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" onClick={() => answer(false)} className="min-h-11 rounded-xl border border-line px-4 font-semibold text-ink">{ru ? 'Отмена' : 'Cancel'}</button>
          <button type="button" ref={okRef} onClick={() => answer(true)} className="min-h-11 rounded-xl bg-brand px-4 font-semibold text-white">{ru ? 'Подтвердить' : 'Confirm'}</button>
        </div>
      </div>
    </div>
  );
}
