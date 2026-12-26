import { sensitiveArticle } from '../domain/editionActions';
import { sections, sectionFor, editionLink, eventCategories as eventCategoryTags } from '../domain/edition';
import { useState, type ReactNode } from 'react';
import { EditorialMediaPreview } from './LifestyleMediaDesk';
import {
  formats,
  instant,
  localDateTime,
  validLink,
  type Asset,
  type Story,
  type Writer,
} from '../domain/editorialWorkflow';
import { limits, structureHints, toneHints } from '../domain/writingHints';
import { Counter, Hints } from './WritingHints';
import {
  eventCategories,
  eventCategoryLabels,
  lifestyleArticleUrl,
  type EventCategory,
} from '../domain/lifestyle';

export const deskButton =
  'inline-flex justify-center items-center gap-2 min-h-11 px-3 py-2 text-sm font-semibold rounded-ctl border border-line text-brand bg-white hover:bg-mist disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-brand';
export const primaryButton =
  'inline-flex justify-center items-center gap-2 min-h-11 px-4 py-2 text-sm font-semibold rounded-card text-white bg-brand hover:bg-brand-hover disabled:opacity-50 focus-visible:outline-offset-2 focus-visible:outline-2 focus-visible:outline-brand';
export const deskField =
  'block w-full min-w-0 min-h-11 rounded-ctl px-3 py-2 border border-line text-ink bg-white font-normal text-base focus-visible:outline-2 focus-visible:outline-brand mt-1';
const panel = 'rounded-card border border-line bg-white space-y-4 p-4 sm:p-5 min-w-0';
const catalogues = {
  stays: ['Жильё', 'Stays'],
  services: ['Услуги на месте', 'Local services'],
  yachts: ['Яхты', 'Yachts'],
  property: ['Купить недвижимость', 'Buy property'],
  experiences: ['Досуг и экскурсии', 'Tours and activities'],
  restaurants: ['Рестораны', 'Restaurants'],
  tours: ['Экскурсии', 'Tours'],
  transfers: ['Трансферы', 'Transfers'],
  flowers: ['Цветы', 'Flowers'],
  events: ['Афиша', 'Events'],
  cars: ['Авто', 'Cars'],
  managed: ['Управляющим компаниям', 'Management companies'],
  owners: ['Разместить жильё', 'List a home'],
  sales: ['Предложить объект на продажу', 'List a property for sale'],
};
const flags = {
  free: ['Бесплатно', 'Free'],
  indoor: ['В помещении', 'Indoors'],
  family: ['С детьми', 'Family-friendly'],
  accessible: ['Безбарьерный доступ', 'Accessible'],
  reservation: ['По предварительной записи', 'By reservation'],
  safety: ['Безопасность', 'Safety'],
  health: ['Здоровье', 'Health'],
  legal: ['Право', 'Legal'],
  visa: ['Визы', 'Visas'],
};
const readers = {
  visitor: ['Гости', 'Visitors'],
  resident: ['Жители', 'Residents'],
  family: ['Семьи', 'Families'],
  owner: ['Собственники', 'Owners'],
};
const two = 'grid gap-3 sm:grid-cols-2';
function Field({
  name,
  value,
  set,
  type = 'text',
  rows,
  max,
  placeholder,
  list,
  readOnly,
}: {
  key?: string;
  name: string;
  value?: string;
  set: (s: string) => void;
  type?: string;
  rows?: number;
  max?: number;
  placeholder?: string;
  list?: string;
  readOnly?: boolean;
}) {
  const props = {
    value: value || '',
    maxLength: max,
    readOnly,
    className: deskField,
    placeholder,
    'aria-label': name,
  };
  return (
    <label className="block min-w-0 font-semibold text-sm">
      {name}
      {rows ? (
        <textarea {...props} rows={rows} onChange={(e) => set(e.target.value)} />
      ) : (
        <input {...props} list={list} type={type} onChange={(e) => set(e.target.value)} />
      )}
    </label>
  );
}
function Group({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} tabIndex={-1} className={panel + ' scroll-mt-36'}>
      <h3 className="text-lg font-bold">{title}</h3>
      {children}
    </section>
  );
}
function Multi({
  title,
  choices,
  values,
  set,
  t,
  cap,
}: {
  title: string;
  choices: Record<string, string[]>;
  values: string[];
  set: (s: string[]) => void;
  t: Writer;
  cap?: number;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="font-semibold text-sm mb-2">{title}</legend>
      <div className="flex flex-wrap gap-2">
        {Array.from(new Set([...Object.keys(choices), ...values])).map((key) => (
          <label
            key={key}
            className="inline-flex cursor-pointer items-center gap-2 text-sm rounded-ctl min-h-11 px-3 border border-line has-checked:bg-mist"
          >
            <input
              type="checkbox"
              className="size-4 accent-brand"
              checked={values.includes(key)}
              disabled={cap !== undefined && values.length >= cap && !values.includes(key)}
              onChange={(e) => set(e.target.checked ? [...values, key] : values.filter((v) => v !== key))}
            />
            {choices[key] ? t(choices[key][0], choices[key][1]) : key}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
function EventFields({
  article: s,
  patch,
  t,
}: {
  article: Story;
  patch: (p: Partial<Story>) => void;
  t: Writer;
}) {
  const event = s.event || { startsAt: '', endsAt: '' };
  const [timed, setTimed] = useState(event.startsAt.includes('T') || event.endsAt.includes('T'));
  const asDay = (value: string) =>
    value.includes('T') ? localDateTime(s.destination, value).slice(0, 10) : value;
  return (
    <>
      <label className="inline-flex items-center gap-2 min-h-11 text-sm">
        <input
          type="checkbox"
          checked={timed}
          onChange={(e) => {
            const enabled = e.target.checked;
            setTimed(enabled);
            const convert = (value: string) => (enabled ? '' : asDay(value));
            patch({ event: { ...event, startsAt: convert(event.startsAt), endsAt: convert(event.endsAt) } });
          }}
        />
        {t('Указать точное время по месту события', 'Use exact local times')}
      </label>
      <div className={two}>
        {(['startsAt', 'endsAt'] as const).map((key) => (
          <Field
            key={key}
            name={key === 'startsAt' ? t('Начало', 'Start') : t('Окончание', 'End')}
            type={timed ? 'datetime-local' : 'date'}
            value={timed ? localDateTime(s.destination, event[key]) : event[key]}
            set={(v) => patch({ event: { ...event, [key]: timed ? instant(s.destination, v) : v } })}
          />
        ))}
        <Field
          name={t('Организатор', 'Organizer')}
          max={160}
          value={s.organizer}
          set={(organizer) => patch({ organizer: organizer || undefined })}
        />
        <label className="block min-w-0 font-semibold text-sm">
          {t('Категория события', 'Event category')}
          <select
            className={deskField}
            value={s.eventCategory || ''}
            onChange={(e) => patch({ eventCategory: (e.target.value || undefined) as EventCategory | undefined })}
          >
            <option value="">{t('Не указана', 'Not specified')}</option>
            {eventCategories.map((cat) => (
              <option key={cat} value={cat}>
                {t(eventCategoryLabels[cat][0], eventCategoryLabels[cat][1])}
              </option>
            ))}
          </select>
        </label>
        <Field
          name={t('Возрастные ограничения', 'Age restriction')}
          max={80}
          placeholder={t('например, 0+, 6+, 18+', 'e.g. 0+, 6+, 18+')}
          value={s.ageRange}
          set={(ageRange) => patch({ ageRange: ageRange || undefined })}
        />
        <label className="block min-w-0 font-semibold text-sm">
          {t('Статус события', 'Event status')}
          <select
            className={deskField}
            value={s.eventStatus || 'scheduled'}
            onChange={(e) =>
              patch({
                eventStatus: e.target.value as 'scheduled' | 'postponed' | 'cancelled',
              })
            }
          >
            <option value="scheduled">{t('Запланировано', 'Scheduled')}</option>
            <option value="postponed">{t('Перенесено', 'Postponed')}</option>
            <option value="cancelled">{t('Отменено', 'Cancelled')}</option>
          </select>
        </label>
      </div>
      <div className="flex flex-wrap gap-3">
        <label className="inline-flex cursor-pointer items-center gap-2 text-sm rounded-ctl min-h-11 px-3 border border-line has-checked:bg-mist">
          <input
            type="checkbox"
            className="size-4 accent-brand"
            checked={Boolean(s.isFree)}
            onChange={(e) => patch({ isFree: e.target.checked })}
          />
          {t('Бесплатное мероприятие', 'Free event')}
        </label>
        <label className="inline-flex cursor-pointer items-center gap-2 text-sm rounded-ctl min-h-11 px-3 border border-line has-checked:bg-mist">
          <input
            type="checkbox"
            className="size-4 accent-brand"
            checked={Boolean(s.registrationRequired)}
            onChange={(e) => patch({ registrationRequired: e.target.checked })}
          />
          {t('Нужна предварительная регистрация', 'Registration required')}
        </label>
      </div>
      <div className={two}>
        <Field
          name={t('Широта (lat, опционально)', 'Latitude (optional)')}
          type="number"
          value={s.coordinates ? String(s.coordinates.lat) : ''}
          set={(v) => {
            const num = Number(v);
            if (!v.trim()) {
              patch({ coordinates: undefined });
              return;
            }
            if (Number.isFinite(num)) {
              patch({ coordinates: { lat: num, lng: s.coordinates?.lng ?? 0 } });
            }
          }}
        />
        <Field
          name={t('Долгота (lng, опционально)', 'Longitude (optional)')}
          type="number"
          value={s.coordinates ? String(s.coordinates.lng) : ''}
          set={(v) => {
            const num = Number(v);
            if (!v.trim()) {
              patch({ coordinates: undefined });
              return;
            }
            if (Number.isFinite(num)) {
              patch({ coordinates: { lat: s.coordinates?.lat ?? 0, lng: num } });
            }
          }}
        />
        <Field
          name={t('ID бронируемого предложения (только при наличии)', 'Bookable offering ID (only if bookable)')}
          max={128}
          value={s.bookableOfferingId}
          set={(bookableOfferingId) => patch({ bookableOfferingId: bookableOfferingId || undefined })}
        />
      </div>
    </>
  );
}
function MediaFields({ media: m, set, t }: { media: Asset; set: (next: Partial<Asset>) => void; t: Writer }) {
  return (
    <>
      {m.assetId ? (
        <p className="text-sm text-ochre">
          {t(
            'Файл в карантине. Права и описание зафиксированы при загрузке. До проверки выпуск с этим файлом заблокирован.',
            'Quarantined file. Rights and description were set at upload. Publication with this file is blocked until scanning.',
          )}
        </p>
      ) : (
        <div className={two}>
          <label className="text-sm font-semibold">
            {t('Тип', 'Type')}
            <select
              className={deskField}
              value={m.kind}
              onChange={(e) => set({ kind: e.target.value as Asset['kind'] })}
            >
              <option value="image">{t('Фото', 'Image')}</option>
              <option value="pdf">PDF</option>
              <option value="video">YouTube</option>
            </select>
          </label>
          <Field name={t('Ссылка HTTPS', 'HTTPS URL')} type="url" value={m.url} set={(url) => set({ url })} />
        </div>
      )}
      <Field
        name={t('Описание / alt', 'Alt text')}
        max={500}
        value={m.alt}
        readOnly={!!m.assetId}
        set={(alt) => set({ alt })}
      />
      <Field
        name={t('Лицензия и автор', 'Rights and creator')}
        max={1000}
        value={m.license}
        readOnly={!!m.assetId}
        set={(license) => set({ license })}
      />
      {!m.assetId && (
        <>
          <Field
            name={t('Подпись', 'Caption')}
            max={1000}
            value={m.caption}
            set={(caption) => set({ caption })}
          />
          <div className={two}>
            <Field
              name={t('Автор в публикации', 'Public credit')}
              max={300}
              value={m.credit}
              set={(credit) => set({ credit })}
            />
            <Field
              name={t('Дата съёмки', 'Capture date')}
              type="date"
              value={m.capturedAt}
              set={(capturedAt) => set({ capturedAt })}
            />
          </div>
          {m.kind === 'video' && (
            <>
              <Field
                name={t('Текстовая версия видео', 'Video transcript')}
                value={m.transcript}
                rows={4}
                max={30000}
                set={(transcript) => set({ transcript })}
              />
              <div className={two}>
                <Field
                  name={t('Обложка HTTPS', 'HTTPS poster')}
                  type="url"
                  value={m.poster}
                  set={(poster) => set({ poster })}
                />
                <Field
                  name={t('Длительность в секундах', 'Duration in seconds')}
                  type="number"
                  value={m.durationSeconds?.toString()}
                  set={(v) => set({ durationSeconds: v ? Number(v) : undefined })}
                />
              </div>
            </>
          )}
        </>
      )}
    </>
  );
}
const prompts: Record<string, [string, string]> = {
  guide: [
    'Что сделать сначала? Какие документы или расходы стоит предусмотреть?',
    'Where should readers start? What should they bring or budget?',
  ],
  news: [
    'Что меняется, с какой даты, для кого и что делать?',
    'What changes, when, who is affected and what should they do?',
  ],
  event: [
    'Что будет, как попасть и где уточнить изменения?',
    'What happens, how to attend and where to check for changes?',
  ],
  review: [
    'Что проверили лично? Какова полная стоимость, кому подойдёт?',
    'What did you see first hand? Include full cost and who it suits.',
  ],
  shortlist: [
    'Объясните критерии отбора. Для каждого варианта дайте причину и ограничение.',
    'Explain selection criteria, then give one benefit and limitation per option.',
  ],
  itinerary: [
    'Укажите точки по порядку, время в пути и запасной план.',
    'List stops in order, travel times and a backup plan.',
  ],
  interview: [
    'Представьте собеседника. Отделяйте прямую речь от пояснений.',
    'Introduce the guest and distinguish quotes from commentary.',
  ],
  video: [
    'Кратко изложите выводы. Добавьте видео и расшифровку в раздел медиа.',
    'Summarise the takeaways. Add the video and transcript under Media.',
  ],
  feature: [
    'Начните со сцены на месте. Объясните, что она меняет для читателя.',
    'Start with a scene on location. Explain why it matters to the reader.',
  ],
};
type EditorProps = { article: Story; patch: (p: Partial<Story>) => void; t: Writer; library: () => void };
export function StoryEditor({ article: s, patch, t, library }: EditorProps) {
  const visibleSection = sections[sectionFor(s.topic, s.kind)];
  const choices = s.kind==='event'?{...flags,...eventCategoryTags}:flags;
  const tags = (s.tags || []).filter((key) => Object.hasOwn(choices, key));
  const extra = (s.tags || []).filter((key) => !Object.hasOwn(choices, key));
  const source = (index: number, part: Partial<Story['sources'][number]>) =>
    patch({ sources: s.sources.map((v, i) => (index === i ? { ...v, ...part } : v)) });
  return (
    <div className="space-y-4">
      <Group id="desk-copy" title={t('Замысел и текст', 'Story and copy')}>
        <div className={two}>
          <label className="font-semibold text-sm">
            {t('Формат', 'Format')}
            <select
              className={deskField}
              value={s.kind}
              onChange={(e) => {
                const kind = e.target.value as Story['kind'];
                patch({
                  kind,
                  event: kind === 'event' ? { startsAt: '', endsAt: '' } : undefined,
                  visitEvidence: kind === 'review' ? s.visitEvidence : undefined,
                });
              }}
            >
              {Object.entries(formats).map(([k, name]) => (
                <option key={k} value={k}>
                  {t(name[0], name[1])}
                </option>
              ))}
            </select>
          </label>
          <label className="font-semibold text-sm">
            {t('Язык', 'Language')}
            <select
              className={deskField}
              disabled={!!s.publishedAt}
              value={s.locale}
              onChange={(e) => patch({ locale: e.target.value as Story['locale'] })}
            >
              <option value="ru">Русский</option>
              <option value="en">English</option>
            </select>
          </label>
          <Field
            name={t('Рубрика', 'Topic')}
            value={s.topic}
            list="desk-topics"
            max={120}
            set={(topic) => patch({ topic })}
          />
          <datalist id="desk-topics">
            {Object.entries(sections).map(([key, pair]) => (
              <option key={key} value={key} label={t(pair[0], pair[1])} />
            ))}
            {['weekend', 'places', 'family', 'civic', 'news', 'owners'].map((v) => (
              <option key={v} value={v} />
            ))}
          </datalist>
          <Field name={t('Район', 'Area')} value={s.area} max={120} set={(area) => patch({ area })} />
        </div>
        <p className="text-sm text-muted">
          {t('В журнале', 'Edition section')} · {t(visibleSection[0], visibleSection[1])}
        </p>
        <Field
          name={t('Вопрос читателя · для редакции', 'Reader question · internal')}
          value={s.question}
          max={500}
          set={(question) => patch({ question })}
        />
        <Field
          name={t('Заголовок', 'Headline')}
          value={s.title}
          max={160}
          set={(title) => patch({ title })}
        />
        <Counter text={s.title} limit={limits.storyTitle} t={t} />
        <Field
          name={t('Адрес статьи', 'Article slug')}
          readOnly={!!s.publishedAt}
          placeholder="phuket-weekend"
          max={128}
          value={s.slug}
          set={(slug) => patch({ slug })}
        />
        <Field
          name={t('Краткое описание', 'Summary')}
          rows={3}
          max={500}
          value={s.summary}
          set={(summary) => patch({ summary })}
        />
        <Counter text={s.summary} limit={limits.storySummary} t={t} />
        <p className="text-sm text-muted">{t(...prompts[s.kind])}</p>
        <Field
          name={t('Текст', 'Body')}
          rows={12}
          max={50000}
          value={s.body}
          set={(body) => patch({ body })}
        />
        <Hints t={t} tips={[...toneHints([s.title, s.summary, s.body].join('\n'), t), ...structureHints(s.body, t)]} />
        {s.kind === 'event' && <EventFields article={s} patch={patch} t={t} />}
        <div className={two}>
          <Field name={t('Место', 'Venue')} max={250} value={s.venue} set={(venue) => patch({ venue })} />
          <Field
            name={t('Ссылка на карту', 'Map URL')}
            value={s.mapUrl}
            type="url"
            set={(mapUrl) => patch({ mapUrl })}
          />
          <Field
            name={t('Расходы на месте', 'Costs on site')}
            max={250}
            value={s.cost}
            set={(cost) => patch({ cost })}
          />
          <Field
            name={t('Другие метки через запятую', 'Other tags, comma-separated')}
            value={extra.join(',')}
            set={(v) => patch({ tags: [...tags, ...(v ? v.split(',') : [])] })}
          />
        </div>
        <Multi
          title={t('Метки для поиска и проверки фактов', 'Search and verification tags')}
          choices={choices}
          values={tags}
          set={(next) => patch({ tags: [...next, ...extra] })}
          t={t}
          cap={Math.max(0, 12 - extra.length)}
        />
        <p className="text-sm text-muted">
          {t(
            'Отмечайте только подтверждённые условия. Для безбарьерного доступа опишите маршрут и ограничения в тексте.',
            'Select verified details only. Describe the accessible route and any limitations in the story.',
          )}
        </p>
        <Multi
          title={t('Аудитория', 'Audience')}
          choices={readers}
          values={s.audience}
          set={(audience) => patch({ audience })}
          t={t}
        />
      </Group>
      <Group id="desk-facts" title={t('Проверка фактов', 'Fact checking')}>
        <div className={two}>
          <Field name={t('Автор', 'Author')} value={s.author} max={160} set={(author) => patch({ author })} />
          <Field
            name={t('Дата проверки', 'Verification date')}
            type="date"
            value={s.checkedAt}
            set={(checkedAt) => patch({ checkedAt })}
          />
          <Field
            name={t('Кто проверил · для редакции', 'Verified by · internal')}
            value={s.checkedBy}
            max={160}
            set={(checkedBy) => patch({ checkedBy })}
          />
          <Field
            name={t('Ответственный · для редакции', 'Assigned editor · internal')}
            value={s.owner}
            max={160}
            set={(owner) => patch({ owner })}
          />
        </div>
        {s.kind === 'review' && (
          <Field
            name={t('Документированный визит', 'Visit evidence')}
            rows={3}
            value={s.visitEvidence}
            max={3000}
            set={(visitEvidence) => patch({ visitEvidence })}
          />
        )}
        <p className="text-sm text-muted">
          {t(
            'Источники видны читателям. Подтверждение визита остаётся в редакции.',
            'Sources are visible to readers. Visit evidence stays in the newsroom.',
          )}
        </p>
        {s.sources.map((row, i) => (
          <fieldset key={i} className="rounded-card p-3 space-y-3 border border-line min-w-0">
            <legend className="text-sm font-semibold">
              {t('Источник', 'Source')} {i + 1}
            </legend>
            <Field
              name={t('Название источника', 'Source title')}
              max={200}
              value={row.title}
              set={(title) => source(i, { title })}
            />
            <Field
              name={t('Ссылка на источник', 'Source URL')}
              type="url"
              value={row.url}
              set={(url) => source(i, { url })}
            />
            <button
              className={deskButton}
              onClick={() => patch({ sources: s.sources.filter((_, index) => index !== i) })}
            >
              {t('Убрать источник', 'Remove source')}
            </button>
          </fieldset>
        ))}
        <button
          className={deskButton}
          disabled={s.sources.length >= 20}
          onClick={() => patch({ sources: [...s.sources, { title: '', url: '' }] })}
        >
          + {t('Добавить источник', 'Add source')}
        </button>
      </Group>
      <Group id="desk-assets" title={t('Галерея, PDF и видео', 'Gallery, PDF and video')}>
        <p className="text-sm text-muted">
          {t(
            'Для публикации используйте разрешённые материалы по HTTPS. Первое фото станет обложкой.',
            'Use rights-cleared HTTPS media. The first image is the cover.',
          )}
        </p>
        {s.media.map((m, i) => (
          <fieldset key={i} className="rounded-card p-3 space-y-3 border border-line min-w-0">
            <legend className="text-sm font-semibold">
              {t('Медиа', 'Media')} {i + 1}
            </legend>
            <MediaFields
              t={t}
              media={m}
              set={(fields) => patch({ media: s.media.map((v, j) => (j === i ? { ...v, ...fields } : v)) })}
            />
            <div className="flex gap-2 flex-wrap">
              {i > 0 && (
                <button
                  className={deskButton}
                  onClick={() => patch({ media: [m, ...s.media.filter((_, j) => i !== j)] })}
                >
                  {t('В начало', 'Move to front')}
                </button>
              )}
              <button
                className={deskButton}
                onClick={() => patch({ media: s.media.filter((_, j) => j !== i) })}
              >
                {t('Удалить медиа', 'Remove media')}
              </button>
            </div>
          </fieldset>
        ))}
        <div className="flex flex-wrap gap-2">
          <button
            className={deskButton}
            disabled={s.media.length >= 30}
            onClick={() => patch({ media: [...s.media, { kind: 'image', url: '', alt: '', license: '' }] })}
          >
            {t('Добавить медиа', 'Add media')}
          </button>
          <button className={deskButton} disabled={s.media.length >= 30} onClick={library}>
            {t('Выбрать из медиатеки', 'Choose from library')}
          </button>
        </div>
      </Group>
      <Group id="desk-publish" title={t('Публикация и обновления', 'Publication and updates')}>
        <Field
          name={t('Отношения с партнёром · видно читателям', 'Commercial relationship · public')}
          max={1000}
          value={s.disclosure}
          rows={2}
          set={(disclosure) => patch({ disclosure })}
        />
        <Field
          name={t('Что исправили · видно читателям', 'Correction note · public')}
          max={3000}
          value={s.correction}
          rows={2}
          set={(correction) => patch({ correction })}
        />
        <Field
          name={t('Дата следующей проверки', 'Next review date')}
          type="date"
          value={s.nextReviewAt}
          set={(nextReviewAt) => patch({ nextReviewAt })}
        />
        <p className="text-sm text-muted">
          {t(
            'Для тем «безопасность», «здоровье», «право» и «визы» укажите дату проверки и сверяйте рекомендации с профильным специалистом. С этой даты рекомендации будут скрыты до обновления.',
            'For safety, health, legal and visa topics, set a review date and verify the guidance with a specialist. Recommendations are hidden from that date until refreshed.',
          )}
        </p>
        <p className="text-sm text-muted">
          {t(
            'Местное время. Оставьте дату выхода пустой, чтобы публиковать после одобрения.',
            'Local time. Leave publication blank to release upon approval.',
          )}
        </p>
        <div className={two}>
          {(['publishAt', 'expiresAt'] as const).map((key) => (
            <Field
              key={key}
              name={
                key === 'publishAt'
                  ? t('Запланировать выход', 'Publish at')
                  : t('Снять с публикации', 'Expire at')
              }
              value={localDateTime(s.destination, s[key])}
              type="datetime-local"
              set={(v) => patch({ [key]: instant(s.destination, v) })}
            />
          ))}
        </div>
        {sensitiveArticle({ ...s, updatedAt: null }) ? (
          <p className="text-sm text-muted">
            {t('Для этой темы коммерческие ссылки скрыты.', 'Commercial links are hidden for this topic.')}
          </p>
        ) : (
          <Multi
            t={t}
            title={t('Полезные разделы после статьи · до двух', 'Relevant links after the story · up to two')}
            choices={catalogues}
            values={s.relatedCategories}
            set={(relatedCategories) => patch({ relatedCategories })}
            cap={2}
          />
        )}
      </Group>
    </div>
  );
}

export function StoryPreview({ article: s, t }: { article: Story; t: Writer }) {
  return (
    <article aria-label={t('Предпросмотр материала', 'Story preview')} className="space-y-5">
      <section className={panel}>
        <h3 className="text-sm text-muted">
          {t('Как может выглядеть в поиске и при отправке', 'Search and sharing preview')}
        </h3>
        <p className="text-xs text-muted">{lifestyleArticleUrl(s)}</p>
        <p lang={s.locale} className="font-semibold text-brand">
          {s.title} · myUNO
        </p>
        <p lang={s.locale} className="text-sm">
          {s.summary}
        </p>
      </section>
      <section className={panel + ' max-w-[390px] mx-auto'} lang={s.locale}>
        <p className="text-xs text-muted">
          {s.area} · {s.author} · {s.checkedAt}
        </p>
        <h2 className="text-2xl font-bold">{s.title}</h2>
        <p className="font-medium">{s.summary}</p>
        {s.disclosure && <p className="text-sm rounded-card bg-mist p-3">{s.disclosure}</p>}
        {s.media.map((m, i) => (
          <figure key={i}>
            {m.kind === 'image' &&
              (m.assetId ? (
                <EditorialMediaPreview assetId={m.assetId} destination={s.destination} alt={m.alt} />
              ) : (
                validLink(m.url) && (
                  <img
                    className="w-full object-cover rounded-card"
                    referrerPolicy="no-referrer"
                    alt={m.alt}
                    src={m.url}
                  />
                )
              ))}
            {m.kind !== 'image' && (
              <p>
                {m.kind === 'video' ? 'YouTube' : 'PDF'} · {m.alt}
              </p>
            )}
            <figcaption className="text-sm text-muted">
              {[m.caption, m.credit].filter(Boolean).join(' · ')}
            </figcaption>
            {m.transcript && (
              <details>
                <summary className="py-3">{t('Расшифровка', 'Transcript')}</summary>
                {m.transcript}
              </details>
            )}
          </figure>
        ))}
        {s.event && (
          <p>
            {[s.event.startsAt, s.event.endsAt]
              .map((v) => (v.includes('T') ? localDateTime(s.destination, v).replace('T', ' ') : v))
              .join(' — ')}
          </p>
        )}
        {s.venue && <p>{s.venue}</p>}
        {s.cost && <p>{s.cost}</p>}
        {validLink(s.mapUrl) && (
          <a className="block py-3 text-brand underline" href={s.mapUrl} target="_blank" rel="noreferrer">
            {t('Карта', 'Map')}
          </a>
        )}
        <p className="whitespace-pre-wrap">{s.body}</p>
        {s.correction && (
          <p className="bg-mist p-3 text-sm">
            {t('Исправление', 'Correction')} · {s.correction}
          </p>
        )}
        {s.sources.map(
          (x, i) =>
            validLink(x.url) && (
              <a
                className="block text-brand underline py-3 text-sm"
                key={i}
                href={x.url}
                target="_blank"
                rel="noreferrer"
              >
                {x.title}
              </a>
            ),
        )}
        <div className="text-sm">
          {!sensitiveArticle({ ...s, updatedAt: null }) &&
            s.relatedCategories.slice(0, 2).map((key) => {
              const link = editionLink(key, s.destination, s.locale, s.area);
              return link && <p key={key}>{link.label}</p>;
            })}
        </div>
      </section>
    </article>
  );
}
