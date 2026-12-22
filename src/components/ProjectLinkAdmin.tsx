import type { OwnershipType, DealMode } from '../types';
import { useState } from 'react';
import {
  collection,
  getDocsFromServer,
  query,
  where,
} from 'firebase/firestore';
import { db, auth } from '../firebase';
import { useLanguage } from '../i18n';
import { homes } from '../data/bangGuide';
import {
  fetchProjectLinks,
  linkProject,
  confirmHandover,
  type ProjectLink,
} from '../services/projectLinks';

export function ProjectLinkAdmin() {
  const { t } = useLanguage();
  const [links, setLinks] = useState<Record<string, ProjectLink>>({});
  const [projects, setProjects] = useState<{ id: string; title: string }[]>([]);
  const [guide, setGuide] = useState('');
  const [ownership, setOwnership] = useState<OwnershipType | ''>('');
  const [mode, setMode] = useState<DealMode | ''>('');
  const [choice, setChoice] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [note, setNote] = useState('');
  const [approved, setApproved] = useState(false);
  const current = links[guide];
  const reset = () => {
    setApproved(false);
    setChoice('');
    setOwnership('');
    setMode('');
    setNote('');
  };
  const load = async (action?: 'link' | 'handover') => {
    if (busy) return;
    setBusy(true);
    setError(false);
    try {
      if (action === 'link' && approved) {
        if (
          choice === 'new:register' &&
          ownership &&
          mode &&
          auth.currentUser
        ) {
          await linkProject(db, guide, guide, {
            ownerId: auth.currentUser.uid,
            ownershipType: ownership,
            dealMode: mode,
          });
        } else if (choice !== 'new:register')
          await linkProject(db, guide, choice);
      }
      if (action === 'handover' && approved && auth.currentUser)
        await confirmHandover(db, guide, auth.currentUser.uid, note);
      const [data, rows] = await Promise.all([
        fetchProjectLinks(db),
        getDocsFromServer(
          query(
            collection(db, 'properties'),
            where('approvalStatus', '==', 'approved'),
          ),
        ),
      ]);
      setLinks(data);
      setProjects(
        rows.docs
          .filter((p) => p.get('destinationId') === 'phuket')
          .map((p) => ({ id: p.id, title: p.get('title') })),
      );
      setGuide(guide || homes[0]?.id || '');
      reset();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };
  const control = 'w-full p-2 border rounded-ctl min-h-11';
  return (
    <fieldset
      disabled={busy}
      className="p-4 bg-white border rounded-card space-y-3 mb-4"
    >
      <legend>{t('Справочник комплексов и реестр квартир', 'Unit registry links')}</legend>
      <p className="text-sm">
        {t(
          'Сначала перенесите справочник в Firestore. Затем выберите для каждого комплекса опубликованный проект. Изменить привязку в этом разделе нельзя.',
          'Import the directory first. Choose a published project for each residence. Links are permanent.',
        )}
      </p>
      <button
        type="button"
        className="underline min-h-11"
        onClick={() => void load()}
      >
        {t('Загрузить список проектов', 'Load links')}
      </button>
      {error && (
        <p role="alert">
          {t(
            'Не удалось обновить список. Проверьте, что справочник загружен и у вас есть права администратора. Затем загрузите список ещё раз.',
            'Check the import, permissions and current link. Reload links.',
          )}
        </p>
      )}
      {guide && (
        <>
          <select
            className={control}
            aria-label={t('Комплекс', 'Residence')}
            value={guide}
            onChange={(e) => {
              setGuide(e.target.value);
              reset();
            }}
          >
            {homes.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          {current ? (
            <>
              <p>
                {projects.find((p) => p.id === current.propertyId)?.title} ·{' '}
                {current.propertyId}
              </p>
              {current.completed ? (
                <p>{t('Сдача подтверждена', 'Handover confirmed')}</p>
              ) : (
                <label>
                  {t(
                    'Номер и дата акта сдачи. Эти сведения видны только администраторам.',
                    'Handover evidence (private record, document number and date)',
                  )}
                  <input
                    className={control}
                    value={note}
                    maxLength={300}
                    onChange={(e) => {
                      setNote(e.target.value);
                      setApproved(false);
                    }}
                  />
                </label>
              )}
            </>
          ) : (
            <select
              className={control}
              value={choice}
              aria-label={t('Проект', 'Project')}
              onChange={(e) => {
                setChoice(e.target.value);
                setApproved(false);
              }}
            >
              <option value="">
                {t('Выберите проект в базе', 'Select project in database')}
              </option>
              {!projects.some(
                (p) =>
                  p.id === guide ||
                  p.title?.trim().toLowerCase() ===
                    homes.find((h) => h.id === guide)?.name.toLowerCase(),
              ) && (
                <option value="new:register">
                  {t(
                    'Создать реестр по данным справочника',
                    'Create empty registry from directory',
                  )}
                </option>
              )}
              {projects
                .filter(
                  (p) =>
                    !Object.keys(links).some(
                      (id) => links[id].propertyId === p.id,
                    ),
                )
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title} · {p.id}
                  </option>
                ))}
            </select>
          )}
          {!current && choice === 'new:register' && (
            <>
              <p>
                {t(
                  'Комплекс появится в каталоге без квартир и цен. Корпуса добавятся, если известны их названия. Выберите только подтверждённые условия.',
                  'Publish the residence and buildings without units or prices. Only select verified terms.',
                )}
              </p>
              <select
                className={control}
                aria-label={t('Форма владения', 'Ownership')}
                value={ownership}
                onChange={(e) => {
                  setOwnership(e.target.value as OwnershipType);
                  setApproved(false);
                }}
              >
                <option value="">{t('Форма владения', 'Ownership')}</option>
                <option value="freehold">Freehold</option>
                <option value="leasehold">Leasehold</option>
                <option value="mixed_quota">Freehold / Leasehold</option>
                <option value="hotel_managed">
                  {t('Под управлением отеля', 'Hotel managed')}
                </option>
              </select>
              <select
                className={control}
                aria-label={t('Тип сделки', 'Market')}
                value={mode}
                onChange={(e) => {
                  setMode(e.target.value as DealMode);
                  setApproved(false);
                }}
              >
                <option value="">{t('Тип сделки', 'Market')}</option>
                <option value="buy_new">
                  {t('Продажа от застройщика', 'New sales')}
                </option>
                <option value="buy_resale">{t('Перепродажа', 'Resale')}</option>
                <option value="rent_long">
                  {t('Долгосрочная аренда', 'Long stays')}
                </option>
              </select>
            </>
          )}
          {!current?.completed && (
            <>
              <label className="block">
                <input
                  type="checkbox"
                  checked={approved}
                  onChange={(e) => setApproved(e.target.checked)}
                />{' '}
                {current
                  ? t(
                      'Я проверил документы о сдаче всех корпусов',
                      'All buildings have documented handover',
                    )
                  : t(
                      'Я сверил название, застройщика и адрес',
                      'Name, developer and address verified',
                    )}
              </label>
              <button
                type="button"
                className="bg-brand text-white min-h-11 p-2 rounded-ctl disabled:opacity-50"
                disabled={
                  !approved ||
                  (choice === 'new:register' && (!ownership || !mode)) ||
                  (current ? note.trim().length < 5 : !choice)
                }
                onClick={() => void load(current ? 'handover' : 'link')}
              >
                {current
                  ? t('Подтвердить сдачу', 'Confirm handover')
                  : choice === 'new:register'
                    ? t(
                        'Создать и опубликовать комплекс',
                        'Create and publish residence',
                      )
                    : t('Привязать', 'Link project')}
              </button>
            </>
          )}
        </>
      )}
    </fieldset>
  );
}
