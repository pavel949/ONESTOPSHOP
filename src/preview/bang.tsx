// Standalone review. No Firebase SDK, production API or external images.
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { LanguageProvider, useLanguage } from '../i18n';
import { BangGuide, AddressPresets } from '../components/BangGuide';
import { bangGuide, type Section } from '../data/bangGuide';
import '../index.css';
const inline = JSON.parse('__PREVIEW_DATA__') as Record<string, string>;
for (const item of Object.values(bangGuide).flat())
  item.images = item.images.map((path) => inline[path]);
function Preview() {
  const { t, lang, setLang } = useLanguage();
  const [section, setSection] = useState<Section>('homes');
  const [query, search] = useState('');
  const [address, update] = useState('');
  const labels = {
    homes: t('Жильё', 'Homes'),
    dining: t('Рестораны', 'Dining'),
    flowers: t('Цветы', 'Flowers'),
  };
  return (
    <main className="mx-auto max-w-6xl px-4 sm:px-8 py-6 text-stone-900">
      <header className="flex items-center justify-between text-teal-950">
        <strong className="text-lg tracking-tight">One-Stop Abroad</strong>
        <button type="button"
          className="border rounded-full px-4 min-h-11"
          onClick={() => setLang(lang === 'ru' ? 'en' : 'ru')}
        >
          {lang === 'ru' ? 'EN' : 'RU'}
        </button>
      </header>
      <nav className="flex my-5 gap-1 rounded-2xl p-1 bg-stone-200/70 sm:max-w-lg">
        {(Object.keys(labels) as Section[]).map((key) => (
          <button
            key={key}
            type="button"
            aria-pressed={key === section}
            className={
              'min-h-11 rounded-xl text-sm font-semibold flex-1 ' +
              (section === key ? 'bg-teal-900 text-white' : 'text-stone-700')
            }
            onClick={() => {
              setSection(key);
              search('');
            }}
          >
            {labels[key]}
          </button>
        ))}
      </nav>
      <input
        type="search"
        aria-label={t('Поиск', 'Search')}
        className="rounded-2xl px-4 bg-white border border-stone-200 w-full min-h-12"
        value={query}
        onChange={(e) => search(e.target.value)}
        placeholder={t(
          'Название, адрес или особенность…',
          'Name, address or feature…',
        )}
      />
      <BangGuide
        standalone
        section={section}
        destinationId="phuket"
        query={query}
      />
      <section className="mt-8 p-5 rounded-2xl bg-teal-50 space-y-3">
        <h2 className="font-semibold">
          {t('Проверить адрес доставки', 'Try a delivery address')}
        </h2>
        <AddressPresets destinationId="phuket" onChoose={update} />
        <textarea
          className="w-full p-3 rounded-xl border bg-white text-sm"
          aria-label={t('Адрес', 'Address')}
          placeholder={t('Введите адрес', 'Enter address')}
          value={address}
          onChange={(e) => update(e.target.value)}
        />
      </section>
    </main>
  );
}
createRoot(document.getElementById('root')!).render(
  <LanguageProvider>
    <Preview />
  </LanguageProvider>,
);
