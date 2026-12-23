import { useLanguage } from '../i18n';
import {EmergencySource,emergencyPhones} from './Safety';
/** The numbers themselves, first on the emergency page: one tap to call, no reading required. */
export function EmergencyCalls() {
  const { t } = useLanguage();
  const labels = {
    ambulance: [t('Скорая помощь', 'Ambulance · injury, crash'), 'รถพยาบาล'],
    police: [t('Полиция', 'Police · danger, crash'), 'ตำรวจ'],
    fire: [t('Пожарные и спасатели', 'Fire & rescue'), 'ดับเพลิง'],
    tourist: [t('Туристическая полиция', 'Tourist police'), 'ตำรวจท่องเที่ยว'],
    border: [t('Иммиграционная полиция', 'Immigration Police'), 'ตำรวจตรวจคนเข้าเมือง'],
  };
  return (
    <div data-sos-calls className="grid grid-cols-2 sm:grid-cols-5 gap-2">
      {emergencyPhones.map(([number, key]) => (
        <a
          key={number}
          href={'tel:' + number}
          className="rounded-ctl bg-danger text-white px-3 py-2 text-xs font-semibold max-sm:first:col-span-2"
        >
          <strong className="block text-2xl tabular-nums">{number}</strong>
          {labels[key][0]}
          <span lang="th" className="block font-normal">{labels[key][1]}</span>
        </a>
      ))}
    </div>
  );
}

/** How to make the call useful, the airport phrase and the source of the numbers. */
export function PhuketHelp() {
  const { t,locale } = useLanguage();
  return (
    <section className="rounded-card border border-danger/30 p-3 space-y-3 bg-white text-ink text-sm">
      <h2 className="font-bold">
        {t(
          'Что сказать по телефону',
          'What to say on the call',
        )}
      </h2>
      <p>
        {t(
          'Назовите район и ближайший ориентир. Расскажите, что произошло и сколько человек пострадало. При ДТП отойдите от проезжей части, если это безопасно. Если не удаётся дозвониться, попросите кого-нибудь рядом вызвать помощь.',
          'Give your location, landmark, incident and number injured. After a crash move clear of traffic if safe. If the call fails, ask local staff to call.',
        )}
      </p>
      <details>
        <summary className="cursor-pointer py-2 font-medium">
          {t('Аэропорт Пхукета · паспортный контроль', 'HKT airport · immigration')}
        </summary>
        <p>
          {t(
            'Попросите переводчика и уточните причину задержки. Можно запросить контакт юриста или консульства. Fast Track не влияет на решение о въезде. Не отправляйте фото паспорта в чат.',
            'Ask for an interpreter and the reason for the delay. Request legal or consular contacts. Fast Track cannot influence admission. Do not send passport photos in chat.',
          )}
        </p>
        <p lang="th" className="py-2">
          ขอล่ามและขอทราบเหตุผลที่ต้องรอได้ไหม
        </p>
      </details>
      <EmergencySource locale={locale}/>
    </section>
  );
}
