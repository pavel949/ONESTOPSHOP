import React, { useEffect, useState } from 'react';
import {
  collection,
  doc,
  onSnapshot,
  query,
  where,
  setDoc,
  serverTimestamp,
  type Timestamp,
} from 'firebase/firestore';
import { db } from '../firebase';
import { useLanguage } from '../i18n';
export function GuestOffers({ uid }: { uid: string; key?: string }) {
  return <GuestSubscription key={uid} uid={uid}/>;
}
function GuestSubscription({uid}:{uid:string;key?:string}){
  const { t } = useLanguage();
  const [sub, set] = useState<Timestamp | null | undefined>(),
    [offers, show] = useState<any[]>([]),
    [error, fail] = useState(false),
    [pending, wait] = useState<boolean | null>(null);
  const ref = doc(db, 'crmSubscriptions', uid);
  useEffect(
    () =>
      onSnapshot(
        ref,
        { includeMetadataChanges: true },
        (s) => {
          if (s.metadata.fromCache || s.metadata.hasPendingWrites) {
            show([]);
            set(undefined);
          } else {
            show([]);
            set(s.data()?.enabled ? s.data()?.updated : null);
          }
        },
        () => { show([]); set(null); fail(true); },
      ),
    [uid],
  );
  useEffect(() => {
    if (sub)
      return onSnapshot(
        query(collection(ref, 'offers'), where('consent', '==', sub)),
        { includeMetadataChanges:true },
        (s) => show(s.metadata.fromCache ? [] : s.docs.map((d) => ({ ...d.data(), code: d.id }))),
        () => show([]),
      );
  }, [sub, uid]);
  if (sub === undefined) return null;
  return (
    <li className="p-4 text-sm space-y-2">
      <label className="flex gap-2 items-center">
        <input
          type="checkbox"
          checked={pending ?? !!sub}
          disabled={pending !== null}
          onChange={(e) => {
            wait(e.target.checked);
            fail(false);
            setDoc(ref, {
              enabled: e.target.checked,
              updated: serverTimestamp(),
            })
              .catch(() => fail(true))
              .finally(() => wait(null));
          }}
        />
        {t(
          'Получать рекламные предложения здесь',
          'Receive marketing offers here',
        )}
      </label>
      {error &&
        t('Не удалось изменить подписку', 'Could not change subscription')}
      {sub && pending===null && !error &&
        offers.map((o) => (
          <a
            key={o.code}
            className="block rounded-xl bg-mist p-3 break-words"
            href={o.path + '?utm_source=inbox&utm_campaign=' + o.code}
          >
            <strong>{o.title}</strong>
            <p>{o.body}</p>
            <span className="text-brand">{t('Посмотреть', 'View offer')}</span>
          </a>
        ))}
    </li>
  );
}
