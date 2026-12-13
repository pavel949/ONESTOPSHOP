import { useLanguage } from '../i18n';
import {
  ADMIN_WHATSAPP_NUMBER,
  buildAdminWhatsAppUrl,
} from '../utils/contactRouting';

// https://www.phuketcity.go.th/new/tel_emergency
// https://www.touristpolice.go.th/en/main
export function PhuketHelp() {
  const { t } = useLanguage();
  const contacts = [
    [
      '1669',
      t('Скорая · травма, ДТП', 'Ambulance · injury, crash'),
      'รถพยาบาล',
    ],
    ['191', t('Полиция · опасность, ДТП', 'Police · danger, crash'), 'ตำรวจ'],
    ['199', t('Пожар и спасение', 'Fire & rescue'), 'ดับเพลิง'],
    ['1155', t('Туристическая полиция', 'Tourist police'), 'ตำรวจท่องเที่ยว'],
  ];
  return (
    <section className="rounded-2xl border border-red-200 p-3 space-y-3 bg-white text-slate-900 text-sm">
      <h2 className="font-bold">
        {t(
          'Пхукет · экстренные службы Таиланда',
          'Phuket · Thai emergency services',
        )}
      </h2>
      <p>
        {t(
          'При угрозе жизни звоните сразу. Не ждите ответа в чате.',
          'In danger, call now. Do not wait for a chat reply.',
        )}
      </p>
      <div className="grid grid-cols-2 gap-2">
        {contacts.map(([number, label, thai]) => (
          <a
            key={number}
            href={'tel:' + number}
            className="rounded-xl bg-red-800 text-white p-2 text-xs font-semibold"
          >
            <strong className="block text-2xl">{number}</strong>
            {label}
            <span lang="th" className="block">
              {thai}
            </span>
          </a>
        ))}
      </div>
      <p>
        {t(
          'Назовите район, ориентир, что произошло и сколько пострадавших. При ДТП сначала уйдите от движения, если это безопасно. Если звонок не проходит, попросите местного сотрудника позвонить.',
          'Give your location, landmark, incident and number injured. After a crash move clear of traffic if safe. If the call fails, ask local staff to call.',
        )}
      </p>
      <details>
        <summary className="cursor-pointer py-2 font-medium">
          {t('Аэропорт HKT · паспортный контроль', 'HKT airport · immigration')}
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
      <p>
        {t(
          'Команда платформы · перевод и координация. Время ответа не гарантировано.',
          'Platform team · language and coordination support. Response time is not guaranteed.',
        )}
      </p>
      <div className="flex flex-wrap gap-2">
        <a
          className="bg-teal-900 text-white rounded-xl p-3"
          href={'tel:+' + ADMIN_WHATSAPP_NUMBER}
        >
          {t('Позвонить команде', 'Call team')}
        </a>
        <a
          className="border rounded-xl p-3"
          href={buildAdminWhatsAppUrl(
            t('Нужна помощь на Пхукете', 'I need help in Phuket'),
          )}
          target="_blank"
          rel="noopener noreferrer"
        >
          WhatsApp
        </a>
      </div>
    </section>
  );
}
