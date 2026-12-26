import { useContext, useMemo, useState } from 'react';
import { MessageCircle, Send, Sparkles } from 'lucide-react';
import { useLanguage } from '../i18n';
import { track } from '../utils/analytics';
import { buildAdminTelegramUrl, buildAdminWhatsAppUrl } from '../utils/contactRouting';
import { describeBrief, handoffMessage, localBrief, normalizeBrief, rankStays, type StayBrief, type StayPick } from '../domain/stayMatch';
import { stayCandidates } from '../domain/stayCandidates';
import { StayDates } from './ResortListing';
import { focusVilla } from '../domain/villaFocus';
import { areaLabel } from '../domain/areaNames';
import { apartmentUrl } from './ManagedHomes';
import { useStock } from './StockStore';
import { configuredHomes } from '../domain/configuredHomes';
import { destinationDay } from '../domain/destinationClock';

const examples = [
  ['Нас двое, хотим у пляжа в Бангтао, нужно рабочее место', 'Two of us, near the beach in Bang Tao, need a workspace'],
  ['Семья, 2 взрослых и 2 ребёнка, вилла с бассейном', 'Family of 2 adults and 2 kids, villa with a pool'],
  ['Квартира на месяц до 2500 бат за ночь', 'Apartment for a month, up to 2,500 baht a night'],
] as const;

/**
 * "Describe your trip" box on the stays list. The guest writes in their own words; the
 * server reads that into a brief and the shortlist is built only from homes we manage.
 * Every result ends in a handoff to a manager on WhatsApp or Telegram.
 */
export function StayMatcher({ openResort }: { openResort: () => void }) {
  const { lang, t } = useLanguage();
  const dates = useContext(StayDates);
  const stock = useStock();
  const candidates = useMemo(() => stayCandidates(configuredHomes(stock), stock, destinationDay('phuket')), [stock]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ brief: StayBrief; picks: StayPick[]; asked: string } | null>(null);

  // No <form>: the stays page already wraps its filters in one, and nested forms do not submit.
  async function match() {
    const asked = text.trim();
    if (asked.length < 3 || busy) return;
    setBusy(true);
    let brief = localBrief(asked);
    let source = 'local';
    try {
      const response = await fetch('/api/stay-brief', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: asked }),
      });
      if (response.ok) {
        const data = await response.json();
        brief = normalizeBrief(data.brief);
        source = data.source === 'ai' ? 'ai' : 'local';
      }
    } catch {
      /* local reading already in place */
    }
    // Dates and party chosen in the page filters fill what the guest did not write.
    if (!brief.guests && dates?.guests && dates.guests > 1) brief.guests = dates.guests;
    const picks = rankStays(brief, candidates);
    setResult({ brief, picks, asked });
    setBusy(false);
    track('search_submit', { kind: 'stay_match', results: picks.length, value: source });
  }

  const stay = dates?.from && dates?.until ? `${dates.from} – ${dates.until}` : undefined;
  const message = result ? handoffMessage(result.asked, result.brief, result.picks, lang, stay) : '';
  const contact = (channel: string) => () => track('contact_click', { channel, kind: 'stay_match', results: result?.picks.length ?? 0 });

  return (
    <section data-stay-matcher aria-labelledby="stay-matcher-title" className="rounded-card border border-brand/25 bg-white p-4 sm:p-5 space-y-3">
      <div className="space-y-1">
        <h2 id="stay-matcher-title" className="text-subhead text-ink inline-flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-brand shrink-0" />
          {t('Подберём жильё под вашу поездку', 'Let us find the right place for your trip')}
        </h2>
        <p className="text-sm text-muted">
          {t(
            'Опишите своими словами: сколько вас, район, бюджет, что важно. Покажем подходящие варианты из нашего каталога, а специалист проверит наличие на ваши даты.',
            'Describe it in your own words: who is coming, area, budget, what matters. We show matching homes from our catalogue and a manager checks your dates.',
          )}
        </p>
      </div>
      <div className="space-y-2">
        <label htmlFor="stay-matcher-text" className="sr-only">
          {t('Что вы ищете', 'What you are looking for')}
        </label>
        <textarea
          id="stay-matcher-text"
          rows={2}
          maxLength={800}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void match();
            }
          }}
          placeholder={t(examples[0][0], examples[0][1])}
          className="w-full min-h-11 text-base px-3.5 py-2.5 bg-mist border border-line rounded-ctl text-ink"
        />
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-stay-match
            onClick={() => void match()}
            disabled={busy || text.trim().length < 3}
            className="min-h-11 px-4 py-2 rounded-ctl bg-brand text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
          >
            {busy ? t('Подбираем…', 'Matching…') : t('Подобрать', 'Find matches')}
          </button>
          {!result &&
            examples.slice(1).map(([ru, en]) => (
              <button
                key={en}
                type="button"
                onClick={() => setText(t(ru, en))}
                className="min-h-11 px-3 rounded-ctl border border-line text-xs text-muted hover:text-ink hover:border-brand cursor-pointer"
              >
                {t(ru, en)}
              </button>
            ))}
        </div>
      </div>

      {result && (
        <div aria-live="polite" className="space-y-3">
          {describeBrief(result.brief, lang).length > 0 && (
            <p className="text-xs text-muted">
              {t('Мы поняли так: ', 'What we understood: ')}
              {describeBrief(result.brief, lang).join(' · ')}
            </p>
          )}
          {result.brief.otherArea && result.picks.length > 0 && (
            <p data-stay-other-area className="text-sm text-ink">
              {t(
                `${areaLabel(result.brief.otherArea, t)}: своего жилья здесь у нас пока нет. Специалист подберёт варианты в этом районе, а ниже — наши объекты в других районах.`,
                `${areaLabel(result.brief.otherArea, t)}: we do not manage homes there yet. A manager can look for options in that area; below are our own homes in other areas.`,
              )}
            </p>
          )}
          {result.picks.length > 0 ? (
            <ol data-stay-picks className="space-y-2">
              {result.picks.map(({ candidate: c, reasons }) => {
                const body = (
                  <>
                    <span className="block font-semibold text-ink">
                      {c.name}
                      {c.label ? ` · ${c.label}` : ''}
                    </span>
                    <span className="block text-xs text-muted">
                      {[
                        ...reasons.map((r) => t(r.ru, r.en)),
                        c.fromThb
                          ? t(`от ${c.fromThb.toLocaleString('ru-RU')} ฿ за ночь`, `from ${c.fromThb.toLocaleString('en-US')} ฿ a night`)
                          : t('цена на ваши даты — у специалиста', 'price for your dates from a manager'),
                      ]
                        .filter((v, i, a) => a.indexOf(v) === i)
                        .join(' · ')}
                    </span>
                  </>
                );
                const cls = 'block w-full text-left rounded-ctl bg-mist px-3.5 py-2.5 hover:ring-1 hover:ring-brand/40 text-sm';
                return (
                  <li key={c.id}>
                    {c.kind === 'villa' ? (
                      <button type="button" className={cls + ' cursor-pointer'} onClick={() => { focusVilla(c.id); openResort(); }}>
                        {body}
                      </button>
                    ) : (
                      <a className={cls} href={apartmentUrl(c.id)}>
                        {body}
                      </a>
                    )}
                  </li>
                );
              })}
            </ol>
          ) : (
            <p className="text-sm text-ink">
              {t(
                'В нашем каталоге сейчас нет жилья под эти условия. Менеджер подберёт варианты у проверенных партнёров.',
                'Nothing in our catalogue fits this right now. A manager can find options from trusted partners.',
              )}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-sm font-semibold text-ink mr-1">{t('Передать специалисту:', 'Send to a manager:')}</span>
            <a
              data-stay-handoff
              href={buildAdminWhatsAppUrl(message)}
              onClick={contact('whatsapp')}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-11 px-4 py-2 rounded-ctl bg-confirmed text-white text-sm font-semibold inline-flex items-center gap-2"
            >
              <MessageCircle className="w-4 h-4 shrink-0" />
              WhatsApp
            </a>
            <a
              href={buildAdminTelegramUrl(message)}
              onClick={contact('telegram')}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-11 px-4 py-2 rounded-ctl border border-line bg-white text-brand text-sm font-semibold inline-flex items-center gap-2"
            >
              <Send className="w-4 h-4 shrink-0" />
              Telegram
            </a>
          </div>
        </div>
      )}
    </section>
  );
}
