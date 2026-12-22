import { askConfirm } from './ConfirmDialog';
import { DriveFilePickerModal } from './GoogleDriveWorkspace';
import { catalogSheet, catalogFileLimit } from '../domain/catalogFile';
import { useState } from 'react';
import { useLanguage } from '../i18n';
import { authHeaders } from '../services/ledgerClient';
import {
  catalogHandoff,
  maxCatalog,
  publicCatalog,
  type Excerpt,
} from '../domain/catalogIntake';

export function CatalogIntake({
  admin,
  apply,
  batch,
  service = false,
}: {
  key?: string;
  admin: boolean;
  apply?: (d: Excerpt) => void;
  batch?: (rows: Excerpt[]) => void;
  service?: boolean;
}) {
  const { t } = useLanguage();
  const [source, change] = useState('');
  const [rows, show] = useState<Excerpt[]>([]);
  const [busy, wait] = useState(false);
  const [error, report] = useState('');
  const [driveOpen, setDriveOpen] = useState(false);
  function update(text: string) {
    change(text);
    show([]);
    report('');
  }
  async function readFile(file: File) {
    if (busy) return;
    if (
      source &&
      !(await askConfirm(
        t(
          'Заменить введённый текст данными из файла?',
          'Replace current text with file contents?',
        ),
      ))
    )
      return;
    wait(true);
    report('');
    show([]);
    try {
      if (!file.size || file.size > catalogFileLimit) throw Error();
      let text: string;
      if (/\.pdf$/i.test(file.name)) {
        if (!admin) throw Error();
        const response = await fetch('/api/import/catalog-pdf', {
          method: 'POST',
          headers: {
            ...(await authHeaders()),
            'Content-Type': 'application/pdf',
          },
          body: file,
          signal: AbortSignal.timeout(18000),
        });
        if (response.status === 503)
          return report(
            t(
              'На сервере недоступен разбор PDF. Скопируйте текст вручную.',
              'PDF extraction unavailable. Paste the text manually.',
            ),
          );
        if (!response.ok) throw Error();
        text = (await response.json()).text;
      } else if (/\.(xlsx|csv|tsv)$/i.test(file.name)) {
        text = await catalogSheet(await file.arrayBuffer(), service);
      } else if (/\.txt$/i.test(file.name)) text = await file.text();
      else throw Error();
      if (!text?.trim() || text.length > maxCatalog) throw Error();
      update(text);
      report(
        publicCatalog(text)
          ? t(
              'Проверьте текст и выберите способ разбора ниже.',
              'Review the text and choose how to extract offers below.',
            )
          : t(
              'Удалите контакты, ссылки и номера документов перед разбором.',
              'Remove contacts, links and document numbers before parsing.',
            ),
      );
    } catch {
      report(
        t(
          'Не удалось прочитать файл. Проверьте размер, заголовки, повторы и количество строк. Для сканов вставьте распознанный текст.',
          'Check file size, headers, duplicates and row count. For scans, paste OCR text.',
        ),
      );
    } finally {
      wait(false);
    }
  }
  async function parse(ai: boolean) {
    wait(true);
    report('');
    show([]);
    try {
      if (!publicCatalog(source))
        return report(
          t(
            'Удалите контакты, ссылки и номера документов.',
            'Remove contacts, URLs and document numbers.',
          ),
        );
      let entries;
      if (ai) {
        const res = await fetch('/api/gemini/catalog-intake', {
          method: 'POST',
          headers: {
            ...(await authHeaders()),
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ source }),
          signal: AbortSignal.timeout(40000),
        });
        if (!res.ok) throw Error();
        entries = await res.json();
      }
      const result = catalogHandoff(source, entries, service);
      if (!result.length)
        return report(
          t(
            'Проверьте заголовки, длину, разделители и повторы.',
            'Check titles, length, separators and duplicates.',
          ),
        );
      show(result);
    } catch {
      report(
        t(
          'AI недоступен или ответ не прошёл проверку. Используйте шаблон.',
          'AI unavailable or invalid response. Use the template.',
        ),
      );
    } finally {
      wait(false);
    }
  }
  return (
    <details className="border p-3 rounded-card text-sm space-y-3">
      <summary className="font-bold cursor-pointer">
        {t('Разобрать каталог', 'Import catalogue')} {admin && '· AI Intake'}
      </summary>
      <p>
        {t(
          'Вставьте описания из открытого каталога, до 12 предложений за раз. Удалите контакты и данные документов. Если используете шаблон, между записями поставьте три дефиса (---) на отдельной строке.',
          'Paste up to 12 public offers without contacts or documents. Separate template entries with a line containing --- .',
        )}
      </p>
      {admin && (
        <p>
          {t(
            'Если выберете Gemini, текст будет передан в Google.',
            'Gemini sends this text to Google.',
          )}
        </p>
      )}
      <label className="block">
        {t('Загрузить каталог до 2 МБ', 'Load catalogue up to 2 MB')}
        <input
          className="block max-w-full my-2"
          type="file"
          disabled={busy}
          accept={admin ? '.pdf,.xlsx,.csv,.tsv,.txt' : '.xlsx,.csv,.tsv,.txt'}
          onChange={(e) => {
            const file = e.currentTarget.files?.[0];
            e.currentTarget.value = '';
            if (file) void readFile(file);
          }}
        />
      </label>
      <button
        type="button"
        disabled={busy}
        onClick={() => setDriveOpen(true)}
        className="border px-3.5 py-2 rounded-ctl font-semibold hover:bg-mist cursor-pointer disabled:opacity-50"
      >
        {t('Выбрать из Google Диска', 'Pick from Google Drive')}
      </button>
      <DriveFilePickerModal
        open={driveOpen}
        onClose={() => setDriveOpen(false)}
        filter="catalog"
        exportMode="catalog-text"
        onPickFile={(file) => readFile(file)}
      />
      <p>
        {t(
          'Excel, CSV, TSV или TXT. Из таблицы берём только первый лист и столбцы «Название», «Район», «Описание». Название обязательно. До 12 строк без заголовка. Цены не импортируются.',
          'Excel, CSV, TSV or TXT. First sheet only. Up to 12 data rows. Columns: Title (required), Area, Description. Prices are excluded.',
        )}
      </p>
      {admin && (
        <p>
          {t(
            'Текстовый PDF передаётся на сервер платформы для извлечения текста. Загружайте только открытые каталоги без персональных данных.',
            'Text PDF files are sent to the platform server for extraction. Only upload public catalogues without personal information.',
          )}
        </p>
      )}
      <textarea
        aria-label={t('Текст каталога', 'Catalogue text')}
        className="border w-full p-2"
        rows={6}
        disabled={busy}
        value={source}
        maxLength={maxCatalog}
        onChange={(e) => update(e.target.value)}
        placeholder={t(
          'Название: Катамаран\nРайон: Чалонг\nОписание: Прогулка с капитаном\n---\nНазвание: Яхта',
          'Title: Catamaran\nArea: Chalong\nDescription: Sailing with crew\n---\nTitle: Yacht',
        )}
      />
      <div className="flex gap-2">
        {(admin ? [false, true] : [false]).map((ai) => (
          <button
            key={String(ai)}
            className="border p-3 rounded-ctl"
            type="button"
            disabled={busy || !source.trim()}
            onClick={() => parse(ai)}
          >
            {ai ? 'Gemini AI' : t('По шаблону', 'Use template')}
          </button>
        ))}
      </div>
      <p role="status">{busy ? '…' : error}</p>
      {!!rows.length && (
        <p>
          {t(
            'Сверьте данные с оригиналом. Укажите цену, категорию и наличие вручную.',
            'Verify against the source. Enter pricing, category and availability manually.',
          )}
        </p>
      )}
      {rows.map((d) => (
        <div key={d.title} className="border-t py-2 break-words">
          <strong>{d.title}</strong>
          <p>{d.area}</p>
          <p>{d.description}</p>
          {apply && (
            <button
              type="button"
              className="underline py-3"
              onClick={() => {
                apply(d);
                report(
                  t(
                    'Поля перенесены. Проверьте и сохраните предложение.',
                    'Fields transferred. Review and save the listing.',
                  ),
                );
                show([]);
              }}
            >
              {t('Подставить данные в форму', 'Replace previewed fields')}
            </button>
          )}
        </div>
      ))}
      {batch && !!rows.length && (
        <button
          type="button"
          className="p-3 bg-brand text-white rounded-ctl"
          onClick={() => {
            batch(rows);
            report(
              t(
                'Черновики перенесены. Заполните пустые столбцы и проверьте таблицу.',
                'Drafts transferred. Complete empty columns and preview the table.',
              ),
            );
            show([]);
          }}
        >
          {t('Заменить CSV черновиками', 'Replace CSV with drafts')}
        </button>
      )}
    </details>
  );
}
