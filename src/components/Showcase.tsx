import {areaChoices, areaLabel, inDistricts} from '../domain/areaNames'
import { marketLabel } from '../domain/marketCopy';
import { useEffect, useState } from 'react';
import { doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { useLanguage } from '../i18n';
import { useCurrency } from '../currency';
import { groups, samples, type Group, type Offer } from '../data/showcase';
import { photoCodes } from '../data/photos';

const ref = () => doc(db, 'platformRegistries', 'demoShowcase');
const numeric = ['price', 'deposit', 'size'];
const fields = ['ru', 'en', 'details', 'english', 'area', ...numeric] as const;
function useOffers() {
  const [items, set] = useState(samples);
  const [error, fail] = useState(false);
  useEffect(
    () =>
      onSnapshot(
        ref(),
        (snap) => {
          const data = snap.data()?.payload?.offers;
          set(
            samples.map((base) => {
              const edit = data?.[base.photo];
              if (
                !edit ||
                !photoCodes.includes(edit.photo) ||
                !fields.every((k) =>
                  numeric.includes(k)
                    ? Number.isSafeInteger(edit[k]) &&
                      edit[k] >= (k === 'price' ? 1 : 0)
                    : typeof edit[k] === 'string' && edit[k].trim(),
                )
              )
                return base;
              return { ...edit, group: base.group } as Offer;
            }),
          );
        },
        () => fail(true),
      ),
    [],
  );
  return { items, error };
}
export function ShowcaseEditor() {
  const { t } = useLanguage();
  const { items, error } = useOffers();
  const [index, select] = useState(0);
  const item = items[index];
  const [message, status] = useState('');
  const names = [
    t('Название RU', 'Title RU'),
    t('Название EN', 'Title EN'),
    t('Условия RU', 'Terms RU'),
    t('Условия EN', 'Terms EN'),
    t('Район', 'Area'),
    'THB',
    t('Залог THB', 'Deposit THB'),
    t('Места / см³ / часы доставки', 'Seats / cc / delivery hours'),
  ];
  return (
    <details className="rounded-card border p-4 text-sm">
      <summary>{t('Демокаталог', 'Demo catalog')}</summary>
      <select
        className="w-full p-3"
        value={index}
        onChange={(e) => {
          select(+e.target.value);
          status('');
        }}
      >
        {samples.map((s, i) => (
          <option key={s.photo} value={i}>
            {t(s.ru, s.en)}
          </option>
        ))}
      </select>
      <form
        className="grid gap-3 sm:grid-cols-2"
        key={index + JSON.stringify(item)}
        onSubmit={async (e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          const edit = Object.fromEntries(
            fields.map((k) => [
              k,
              numeric.includes(k)
                ? Number(data.get('demo-' + k))
                : String(data.get('demo-' + k)).trim(),
            ]),
          );
          if (Object.values(edit).includes(''))
            return status(t('Заполните поля', 'Fill all fields'));
          try {
            await setDoc(
              ref(),
              {
                id: 'demoShowcase',
                registryType: 'taxonomies',
                updatedAt: serverTimestamp(),
                payload: {
                  offers: {
                    [samples[index].photo]: {
                      ...edit,
                      photo: data.get('photo'),
                      hidden: data.has('hidden'),
                    },
                  },
                },
              },
              { merge: true },
            );
            status(t('Сохранено', 'Saved'));
          } catch {
            status(t('Ошибка сохранения', 'Save failed'));
          }
        }}
      >
        {fields.map((k, i) => (
          <label key={k}>
            {names[i]}
            <input
              className="block border p-2 w-full"
              name={'demo-' + k}
              required
              maxLength={180}
              type={numeric.includes(k) ? 'number' : 'text'}
              min={
                k === 'price' || (k === 'size' && item.group !== 'home') ? 1 : 0
              }
              max={1000000}
              defaultValue={item[k]}
            />
          </label>
        ))}
        <label>
          {t('Фото', 'Photo')}{' '}
          <select
            name="photo"
            defaultValue={item.photo}
            onChange={(e) => {
              const img = e.currentTarget.parentElement?.querySelector('img');
              if (img) img.src = '/demo/' + e.target.value + '.webp';
            }}
          >
            {photoCodes.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <img alt="" className="w-24" src={'/demo/' + item.photo + '.webp'} />
        </label>
        <label>
          <input name="hidden" type="checkbox" defaultChecked={item.hidden} />{' '}
          {t('Скрыть', 'Hide')}
        </label>
        <button
          disabled={error}
          className="bg-brand text-white rounded-ctl p-3"
        >
          {t('Сохранить пример', 'Save example')}
        </button>
        <output>{error ? t('Ошибка чтения', 'Read failed') : message}</output>
      </form>
    </details>
  );
}
export function DemoMarket({ sea }: { sea: boolean }) {
  const { t } = useLanguage();
  const { items, error } = useOffers();
  const { currency, ratesPerUsd, formatPrice } = useCurrency();
  const money = (n: number) =>
    n.toLocaleString('en-US') +
    ' ฿' +
    (ratesPerUsd.THB > 0 && currency !== 'THB'
      ? ' ≈ ' + formatPrice(n / ratesPerUsd.THB)
      : '');
  const tabs: Group[] = sea
    ? ['sea_programs', 'restaurants', 'islands', 'food_culture']
    : ['cars', 'bikes', 'flowers', 'home'];
  const [group, set] = useState(tabs[0]);
  const [query, search] = useState('');
  const [sort, order] = useState('');
  const [size, filter] = useState('');
  const [area, place] = useState('');
  const [days, count] = useState('1');
  const reset = () => {
    search('');
    order('');
    filter('');
    place('');
    count('1');
  };
  const rental = group === 'cars' || group === 'bikes';
  const flower = group === 'flowers';
  const unit =
    group === 'bikes'
      ? t('см³', 'cc')
      : flower
        ? t('ч', 'h')
        : t('мест', 'seats');
  const rows = items.filter((r) => r.group === group && !r.hidden);
  const visible = rows
    .filter(
      (r) =>
        (!area || inDistricts(r.area, [area])) &&
        (!size || (flower ? r.size <= +size : r.size >= +size)) &&
        query
          .toLowerCase()
          .trim()
          .split(/\s+/)
          .every((q) =>
            [r.ru, r.en, r.details, r.english, r.area, r.size]
              .join(' ')
              .toLowerCase()
              .includes(q),
          ),
    )
    .sort((a, b) => +sort * (a.price - b.price));
  return (
    <section className="mx-auto max-w-5xl py-4 text-ink">
      <p className="text-xs font-semibold text-brand">
        PHUKET · {t('Демо · заказы отключены', 'Demo · orders disabled')}
      </p>
      <h1 className="text-2xl font-bold my-2">
        {sea ? marketLabel(t,'experiences') : marketLabel(t,'services')}
      </h1>
      {error && (
        <p>{t('Показаны исходные примеры', 'Showing default samples')}</p>
      )}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-2">
        {tabs.map((g) => (
          <button
            key={g}
            aria-pressed={group === g}
            className={
              'text-xs font-semibold rounded-ctl py-3 ' +
              (group === g ? 'bg-brand text-white' : 'bg-wash')
            }
            onClick={() => {
              set(g);
              reset();
            }}
          >
            {t(groups[g][0], groups[g][1])}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2 text-sm [&>*]:p-2 [&>*]:min-h-11 [&>*]:rounded-ctl [&>*]:border [&>*]:border-line [&>*]:bg-white">
        <input
          type="search"
          className="w-full"
          placeholder={t(
            'Поиск по названию, району и условиям',
            'Search names, locations and terms',
          )}
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <select
          aria-label={t('Район', 'Area')}
          value={area}
          onChange={(e) => place(e.target.value)}
        >
          <option value="">{t('Район', 'Area')}</option>
          {areaChoices(rows.map((r) => r.area), t).map(([a, name]) => (
            <option key={a} value={a}>{name}</option>
          ))}
        </select>
        {group !== 'home' && (
          <select
            aria-label={unit}
            value={size}
            onChange={(e) => filter(e.target.value)}
          >
            <option value="">
              {flower
                ? t('Доставка', 'Delivery')
                : group === 'bikes'
                  ? t('Мотор', 'Engine')
                  : t('Места', 'Seats')}
            </option>
            {[...new Set<number>(rows.map((r) => r.size))]
              .sort((a, b) => a - b)
              .map((n) => (
                <option key={n} value={n}>
                  {flower ? '≤' : '≥'} {n} {unit}
                </option>
              ))}
          </select>
        )}
        <select
          aria-label={t('Цена', 'Price')}
          value={sort}
          onChange={(e) => order(e.target.value)}
        >
          <option value="">{t('Цена', 'Price')}</option>
          <option value="1">↑</option>
          <option value="-1">↓</option>
        </select>
        {rental && (
          <label>
            {t('Суток', 'Days')}{' '}
            <input
              type="number"
              className="w-14"
              min="1"
              max="90"
              value={days}
              onChange={(e) => count(e.target.value)}
            />
          </label>
        )}
        {(size || query || area || sort || days !== '1') && (
          <button className="text-brand" onClick={reset}>
            {t('Сбросить', 'Reset')}
          </button>
        )}
      </div>
      {!visible.length && (
        <p className="py-6">
          {t('Нет совпадений. Сбросьте фильтры.', 'No matches. Reset filters.')}
        </p>
      )}
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 mt-5">
        {visible.map((r) => (
          <article
            key={samples[items.indexOf(r)].photo}
            className="rounded-sheet border border-line bg-white overflow-hidden shadow-sm"
          >
            <img
              className="w-full aspect-[16/10] object-cover"
              src={'/demo/' + r.photo + '.webp'}
              alt=""
            />
            <div className="p-4 space-y-2 text-sm">
              <p className="text-brand">
                {areaLabel(r.area, t)} {r.size > 0 && !flower && ' · ' + r.size + ' ' + unit}
              </p>
              <h2 className="font-bold text-xl">{t(r.ru, r.en)}</h2>
              <p>{t(r.details, r.english)}</p>
              <p>
                <strong className="text-lg">{money(r.price)}</strong> /{' '}
                {t(groups[group][2], groups[group][3])}
              </p>
              {rental && (
                <p>
                  {Number.isInteger(+days) && +days >= 1 && +days <= 90
                    ? t('Аренда', 'Rental') +
                      ' ' +
                      money(r.price * Number(days))
                    : t('Введите 1–90 суток', 'Enter 1–90 days')}
                </p>
              )}
              {r.deposit > 0 && (
                <p>
                  {t('Залог отдельно', 'Separate deposit')} · {money(r.deposit)}
                </p>
              )}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
