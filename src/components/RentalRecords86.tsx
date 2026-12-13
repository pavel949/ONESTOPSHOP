import React, { useState } from 'react';
import type {
  DirectOrder,
  DirectRole,
  DirectCommand,
  InspectionStage,
} from '../domain/direct';
import { authHeaders } from '../services/ledgerClient';
import { useLanguage } from '../i18n';

async function photograph(file: File) {
  if (
    !file ||
    file.size > 10000000 ||
    !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)
  )
    throw Error();
  const image = await createImageBitmap(file);
  try {
    const el = document.createElement('canvas');
    el.width = 320;
    el.height = 240;
    const ctx = el.getContext('2d')!;
    const s = Math.min(320 / image.width, 240 / image.height);
    ctx.drawImage(
      image,
      (320 - s * image.width) / 2,
      (240 - s * image.height) / 2,
      s * image.width,
      s * image.height,
    );
    const rgba = ctx.getImageData(0, 0, 320, 240).data;
    const parts = [];
    for (let n = 0; n < rgba.length; n += 4)
      parts.push(String.fromCharCode(rgba[n], rgba[n + 1], rgba[n + 2]));
    return btoa(parts.join(''));
  } finally {
    image.close();
  }
}
async function photoUrl(id: string, stage: InspectionStage) {
  const response = await fetch('/api/ledger/direct/photo', {
    method: 'POST',
    headers: { ...(await authHeaders()), 'Content-Type': 'application/json' },
    body: JSON.stringify({ id, stage }),
  });
  if (!response.ok) throw Error();
  const pixels = atob((await response.json()).pixels);
  if (pixels.length !== 230400) throw Error();
  const el = document.createElement('canvas');
  el.width = 320;
  el.height = 240;
  const ctx = el.getContext('2d')!;
  const image = ctx.createImageData(320, 240);
  for (let i = 0, j = 0; i < image.data.length; i += 4) {
    for (let n = 0; n < 3; n++) image.data[i + n] = pixels.charCodeAt(j++);
    image.data[i + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
  return el.toDataURL();
}
const control =
  'border rounded-lg min-h-11 w-full px-2 bg-white text-slate-900';
export function RentalRecords({
  row,
  role,
  run,
}: {
  row: DirectOrder;
  role: DirectRole;
  run: (cmd: DirectCommand) => Promise<void>;
}) {
  const { t } = useLanguage();
  const [busy, wait] = useState(false),
    [failed, fail] = useState(false);
  const [photos, setPhotos] = useState<Record<string, string>>({});
  async function task(work: () => Promise<void>) {
    if (busy) return;
    wait(true);
    fail(false);
    try {
      await work();
    } catch {
      fail(true);
    } finally {
      wait(false);
    }
  }
  const id = row.id;
  const vehicle = row.rentalKind === 'vehicle';
  const edit = role === 'supplier' && !row.dispute;
  const active =
    row.status === 'received' && !row.depositReturnedAt && !row.dispute;
  const crewEdit = edit && ['accepted', 'received'].includes(row.status);
  if (
    vehicle
      ? !active && !row.pickup
      : row.rentalKind !== 'yacht' || (!crewEdit && !row.crew)
  )
    return null;
  const stages: InspectionStage[] = ['pickup', 'dropoff'];
  return (
    <section className="bg-slate-50 p-3 rounded-lg space-y-2">
      <h4 className="font-semibold">
        {vehicle
          ? t('Осмотр транспорта', 'Vehicle inspection')
          : t('Экипаж', 'Crew')}
      </h4>
      {vehicle ? (
        stages.map((stage) => {
          const entry = row[stage];
          const title =
            stage === 'pickup' ? t('Выдача', 'Pickup') : t('Возврат', 'Return');
          if (entry)
            return (
              <div key={stage} className="space-y-1 border-b py-2">
                <p>
                  {title} · {entry.km} {t('км', 'km')} ·{' '}
                  {t('Топливо или заряд', 'Fuel or charge')} {entry.fuel}%
                </p>
                <p className="break-words">{entry.condition}</p>
                <p>{new Date(entry.at).toLocaleString()}</p>
                {photos[stage] ? (
                  <img alt={title} src={photos[stage]} />
                ) : (
                  <button
                    type="button"
                    className={control}
                    disabled={busy}
                    onClick={() =>
                      task(async () => {
                        const url = await photoUrl(id, stage);
                        setPhotos((p) => ({ ...p, [stage]: url }));
                      })
                    }
                  >
                    {t('Открыть фото', 'View photo')}
                  </button>
                )}
                {entry.signedAt ? (
                  <p>
                    {t('Клиент подтвердил осмотр', 'Customer acknowledged')} ·{' '}
                    {new Date(entry.signedAt).toLocaleString()}
                  </p>
                ) : active && role === 'buyer' && photos[stage] ? (
                  <button
                    type="button"
                    className={control}
                    disabled={busy}
                    onClick={() =>
                      task(() =>
                        run({
                          id,
                          action: 'signInspection',
                          stage,
                          photoHash: entry.photoHash,
                        }),
                      )
                    }
                  >
                    {t('Подтверждаю данные осмотра', 'Confirm inspection')}
                  </button>
                ) : (
                  active && (
                    <p>
                      {t(
                        'Для подтверждения клиенту нужно открыть фото. Если данные неверны, сообщите о проблеме с арендой.',
                        'Open the photo to acknowledge. Report a rental issue if details are wrong.',
                      )}
                    </p>
                  )
                )}
              </div>
            );
          if (
            !active ||
            !edit ||
            (stage === 'dropoff' && !row.pickup?.signedAt)
          )
            return null;
          return (
            <details key={stage}>
              <summary className="py-3 cursor-pointer">
                {title} · {t('Составить акт', 'Create report')}
              </summary>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const data = new FormData(e.currentTarget);
                  void task(async () =>
                    run({
                      id,
                      action: 'inspect',
                      stage,
                      inspection: {
                        km: Number(data.get('km')),
                        fuel: Number(data.get('fuel')),
                        condition: String(data.get('condition')),
                        pixels: await photograph(data.get('photo') as File),
                      },
                    }),
                  );
                }}
              >
                <fieldset disabled={busy} className="grid gap-3 min-w-0">
                  <p>
                    {t(
                      'После сохранения изменить акт нельзя. Оба осмотра должен подтвердить клиент до возврата залога и завершения заказа.',
                      'Reports cannot be edited. Customer confirmation of both inspections is required before deposit release and completion.',
                    )}
                  </p>
                  <label>
                    {t('Пробег, км', 'Odometer, km')}
                    <input
                      className={control}
                      name="km"
                      type="number"
                      min={row.pickup?.km ?? 0}
                      max={9999999}
                      required
                    />
                  </label>
                  <label>
                    {t('Топливо или заряд, %', 'Fuel or charge, %')}
                    <input
                      className={control}
                      name="fuel"
                      type="number"
                      min="0"
                      max="100"
                      required
                    />
                  </label>
                  <label>
                    {t(
                      'Состояние транспорта и повреждения',
                      'Condition and damage',
                    )}
                    <textarea
                      name="condition"
                      className={control}
                      minLength={3}
                      maxLength={400}
                      required
                    />
                  </label>
                  <label>
                    {t(
                      'Фото без лиц и документов. До 10 МБ. Сохраним копию 320 × 240.',
                      'No faces or documents. Up to 10 MB. Saved as 320 × 240.',
                    )}
                    <input
                      name="photo"
                      className="block max-w-full"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      required
                    />
                  </label>
                  <button className={control}>
                    {t('Передать на подтверждение', 'Submit report')}
                  </button>
                </fieldset>
              </form>
            </details>
          );
        })
      ) : (
        <>
          <p className="break-words">
            {row.crew?.codes.join(', ') ||
              t('Экипаж не назначен', 'No crew assigned')}
          </p>
          {crewEdit && (
            <form
              key={row.crew?.version ?? 0}
              onSubmit={(e) => {
                e.preventDefault();
                const codes = String(new FormData(e.currentTarget).get('codes'))
                  .trim()
                  .toUpperCase()
                  .split(/[ ,]+/)
                  .filter(Boolean);
                void task(() =>
                  run({
                    id,
                    action: 'crew',
                    crew: {
                      codes,
                      date: row.date,
                      version: row.crew?.version ?? 0,
                    },
                  }),
                );
              }}
            >
              <label>
                {t(
                  'Коды сотрудников через запятую, первым укажите капитана. Клиент видит коды. Не указывайте имена. Чтобы снять назначение, очистите поле.',
                  'Staff codes separated by commas, skipper first. Guests see these codes. No names. Clear to unassign.',
                )}
                <input
                  name="codes"
                  className={control}
                  defaultValue={row.crew?.codes.join(', ')}
                  placeholder="CAP1, DECK2"
                />
              </label>
              <button disabled={busy} className={control}>
                {t('Сохранить экипаж', 'Save crew')}
              </button>
            </form>
          )}
        </>
      )}
      {busy && <p role="status">{t('Подождите…', 'Please wait…')}</p>}
      {failed && (
        <p role="alert">
          {t(
            'Не удалось выполнить действие. Проверьте данные, доступность и обновите заказ.',
            'Action failed. Check data, availability and refresh the order.',
          )}
        </p>
      )}
    </section>
  );
}
