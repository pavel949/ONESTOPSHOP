import { useLanguage } from '../i18n';
import {TeamContact} from './TeamContact';
import {EmergencySource,emergencyPhones} from './Safety';
/** `team={false}` when the page already shows the team contact block next to it. */
export function PhuketHelp({ team = true }: { team?: boolean } = {}) {
  const { t,locale } = useLanguage();
  const labels = {
    ambulance: [t('Скорая помощь', 'Ambulance · injury, crash'), 'รถพยาบาล'],
    police: [t('Полиция', 'Police · danger, crash'), 'ตำรวจ'],
    fire: [t('Пожарные и спасатели', 'Fire & rescue'), 'ดับเพลิง'],
    tourist: [t('Туристическая полиция', 'Tourist police'), 'ตำรวจท่องเที่ยว'],
    border: [t('Иммиграционная полиция', 'Immigration Police'), 'ตำรวจตรวจคนเข้าเมือง'],
  };
  const contacts=emergencyPhones.map(([number,key])=>[number,...labels[key]]);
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
      <p>
        {t(
          'Поможем с переводом и подскажем, куда обратиться. Время ответа зависит от ситуации.',
          'We help with translation and tell you where to go. Reply time varies.',
        )}
      </p>
      <EmergencySource locale={locale}/>
      {team && <TeamContact locale={locale}/>}
    </section>
  );
}
