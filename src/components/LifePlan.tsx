import { useState, type FormEvent, type MouseEvent } from 'react';
import type { RelocationTask, VisaType } from '../types';
import { relocationTaskCopy } from '../data/relocationTasks';
import { lifeHref } from '../domain/lifeRoute';
import { planSituation } from '../domain/situations';
import { useLanguage } from '../i18n';
import { useSituations } from '../services/situationsLive';
import { askConfirm } from './ConfirmDialog';
import { LifeAdvisor } from './LifeAdvisor';

/** «Мой план»: one checklist for the whole stay, grouped by the situations its steps came from. */
export default function LifePlan({ tasks, destinationId, destinationName, isAuthenticated, name, visaType, onChangeVisaType, onRequireAuth, onToggleTask, onAddTask, onRemoveTasks, onOpen }: {
  tasks: RelocationTask[];
  destinationId: string;
  destinationName: string;
  isAuthenticated: boolean;
  name: string;
  visaType: VisaType;
  onChangeVisaType: (type: VisaType) => void;
  onRequireAuth: () => void;
  onToggleTask: (task: RelocationTask) => Promise<void>;
  onAddTask: (input: { destinationId: string; title: string; category: RelocationTask['category']; dueDate: string; details: string }) => Promise<void>;
  onRemoveTasks: (ids: string[]) => Promise<void>;
  onOpen: (id?: string) => void;
}) {
  const { t, locale } = useLanguage();
  const { rows } = useSituations();
  const [busy, lock] = useState('');
  const [failed, fail] = useState(false);
  const [title, write] = useState('');
  const own = isAuthenticated ? tasks : [];
  const done = own.filter((x) => x.status === 'completed').length;
  const ids = [...new Set(own.map(planSituation))].sort((a, b) => Number(!a) - Number(!b));
  const run = async (key: string, work: () => Promise<void>) => {
    if (!isAuthenticated) return onRequireAuth();
    lock(key);
    fail(false);
    try {
      await work();
    } catch {
      fail(true);
    } finally {
      lock('');
    }
  };
  const open = (id?: string) => (e: MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    e.preventDefault();
    onOpen(id);
  };
  const add = (e: FormEvent) => {
    e.preventDefault();
    if (title.trim())
      void run('add', async () => {
        await onAddTask({ destinationId, title: title.trim(), category: 'arrival', dueDate: '', details: '' });
        write('');
      });
  };
  return (
    <section className="space-y-6 text-ink" aria-label={t('Мой план', 'My plan')}>
      <header className="space-y-2">
        <a href={lifeHref(destinationId, locale)} onClick={open()} className="inline-flex min-h-11 items-center text-sm font-semibold text-ocean hover:underline">← {t('Все ситуации', 'All situations')}</a>
        <h1 className="text-page text-ink">{t('Мой план', 'My plan')}</h1>
        <p className="text-muted">{t('Шаги, которые Вы добавили из ситуаций.', 'The steps you added from situations.')}
          {own.length > 0 && <span className="tabular-nums"> {t('Готово', 'Done')}: {done} / {own.length}</span>}</p>
      </header>
      {failed && <p role="alert" className="text-danger">{t('Не удалось сохранить. Попробуйте ещё раз.', 'Could not save. Try again.')}</p>}
      {!isAuthenticated && (
        <div className="space-y-3 rounded-card border border-line bg-white p-5">
          <p>{t('Войдите, и план сохранится на всех Ваших устройствах.', 'Sign in to keep your plan on all your devices.')}</p>
          <button type="button" className="min-h-11 rounded-ctl bg-brand px-4 font-semibold text-white" onClick={onRequireAuth}>{t('Войти', 'Sign in')}</button>
        </div>
      )}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {ids.map((id) => {
          const situation = rows.find((r) => r.id === id && !r.hidden);
          const list = own.filter((x) => planSituation(x) === id);
          return (
            <section key={id ?? 'own'} className="min-w-0 rounded-card border border-line bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-x-4">
                <h2 className="text-subhead">
                  {situation
                    ? <a href={lifeHref(destinationId, locale, situation.id)} onClick={open(situation.id)} className="inline-flex min-h-11 items-center text-ocean hover:underline">{t(situation.ru, situation.en)} →</a>
                    : t('Общие шаги', 'General steps')}
                </h2>
                {id && <button type="button" disabled={!!busy} className="min-h-11 text-sm text-muted underline" onClick={async () => {
                  if (await askConfirm(t('Убрать эти шаги из плана?', 'Remove these steps from your plan?'))) void run('remove', () => onRemoveTasks(list.map((x) => x.id)));
                }}>{t('Убрать', 'Remove')}</button>}
              </div>
              <ul className="divide-y divide-line">
                {list.map((task) => {
                  const copy = relocationTaskCopy(task, t);
                  const ready = task.status === 'completed';
                  return (
                    <li key={task.id}>
                      <label className="flex min-h-12 cursor-pointer items-start gap-3 py-3">
                        <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-ocean" checked={ready} disabled={busy === task.id} onChange={() => void run(task.id, () => onToggleTask(task))} />
                        <span className={ready ? 'text-muted line-through' : ''}>{copy.title}{copy.details && <span className="block text-sm text-muted">{copy.details}</span>}</span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
      <div className="flex flex-wrap items-end gap-4">
        {isAuthenticated && (
          <form onSubmit={add} className="flex w-full max-w-xl items-end gap-2">
            <label className="min-w-0 grow text-sm font-semibold">{t('Свой шаг', 'Your own step')}
              <input required maxLength={200} value={title} onChange={(e) => write(e.target.value)} placeholder={t('Например, открыть счёт в банке', 'For example, open a bank account')} className="mt-1 block min-h-11 w-full rounded-ctl border border-line bg-white px-3 text-base font-normal" />
            </label>
            <button type="submit" disabled={busy === 'add'} className="min-h-11 rounded-ctl border border-brand bg-white px-4 font-semibold text-brand">{t('Добавить', 'Add')}</button>
          </form>
        )}
        <a href={lifeHref(destinationId, locale)} onClick={open()} className="inline-flex min-h-11 items-center font-semibold text-ocean hover:underline">{t('Добавить шаги из другой ситуации', 'Add steps from another situation')}</a>
      </div>
      <LifeAdvisor {...{ destinationId, destinationName, name, visaType, onChangeVisaType }} />
    </section>
  );
}
