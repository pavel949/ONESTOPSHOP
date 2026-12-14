import { ChevronRight } from 'lucide-react';
import { useLanguage } from '../i18n';
import type { LifeSituationCategoryId } from '../types';

const situations = [
  ['arrival_everyday','Приезжаю на остров','Arriving on the island'],
  ['relocation_pmzh','Планирую переезд','Planning a move'],
  ['events_celebrations','Организую праздник','Planning a celebration'],
  ['emergency_24_7','Нужна срочная помощь','Urgent assistance'],
] as const;
const districts = [
  ['bang','Банг-Тао / Лаян','Bang Tao / Layan'],
  ['kamala','Камала','Kamala'],
  ['surin','Сурин','Surin'],
  ['nai','Най-Янг','Nai Yang'],
] as const;

type Props = {
  openSituation: (id:LifeSituationCategoryId)=>void;
  openGuide: (id:string)=>void;
};

export default function DestinationDiscovery({openSituation,openGuide}:Props){
  const {t}=useLanguage();
  const heading='text-xl sm:text-2xl font-bold tracking-tight mb-4';
  return <div className="space-y-6 md:space-y-8">
    <section>
      <h2 className={heading}>{t('Чем можем помочь?', 'How can we help?')}</h2>
      <div className="grid sm:grid-cols-2 gap-3">
        {situations.map(([key,ru,en])=><button type="button" key={key} onClick={()=>openSituation(key)}
          className="flex items-center justify-between text-left p-4 border border-[#E2E8E5] rounded-xl font-semibold hover:bg-[#EAF5F2]">
          {t(ru,en)}<ChevronRight size={18} color="#075E59" aria-hidden="true"/>
        </button>)}
      </div>
    </section>
    <section>
      <h2 className={heading}>{t('Гиды по районам Пхукета','Phuket area guides · RU')}</h2>
      <div className="flex gap-2 flex-wrap">
        {districts.map(([key,ru,en])=><button type="button" key={key} onClick={()=>openGuide(key)}
          className="px-4 min-h-11 rounded-full bg-[#EAF5F2] text-[#075E59] font-semibold hover:underline">
          {t(ru,en)}
        </button>)}
      </div>
    </section>
  </div>
}
