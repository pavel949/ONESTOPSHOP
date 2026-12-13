import {useLanguage} from '../i18n';
import type {PropertyUnit,ProjectBuilding} from '../types';

type Props={
  units:PropertyUnit[];
  buildings:ProjectBuilding[];
  selected?:string;
  choose:(id:string)=>void;
};

// Only live unit records have individual availability. Never expand a typology into invented flats.
export function UnitBoard({units,buildings,selected,choose}:Props){
  const {t}=useLanguage();
  if(!units.length)return null;
  const names=new Map(buildings.map(b=>[b.id,b.name]));
  const groups=new Map<string,PropertyUnit[]>();
  for(const unit of units){
    const name=names.get(unit.buildingId||'') || unit.building || t('Квартиры','Units');
    const floor=unit.floor==null?'':t(' · этаж ',' · floor ')+unit.floor;
    const key=name+floor;
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key)!.push(unit);
  }
  return <section aria-label={t('Наличие по этажам','Floor availability')}
    className="bg-[#F7F8F6] p-3 sm:p-4 rounded-2xl space-y-3 max-h-[420px] overflow-auto">
    <h3 className="font-semibold">{t('Наличие по этажам','Floor availability')}</h3>
    {[...groups].sort(([a],[b])=>a.localeCompare(b,'ru',{numeric:true})).map(([label,rows])=>
      <div key={label} className="space-y-2">
        <h4 className="text-sm text-[#596966] font-semibold">{label}</h4>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(132px,100%),1fr))] gap-2">
          {rows.map(u=>{
            const available=u.availabilityStatus==='available' && u.availableCount>0;
            const status=available?t('Свободно','Available'):u.availabilityStatus==='sold'?t('Продано','Sold'):
              u.availabilityStatus==='reserved'?t('Забронировано','Reserved'):t('Уточняется','Check availability');
            return <button type="button" key={u.id} disabled={!available} aria-pressed={u.id===selected}
              onClick={()=>choose(u.id)}
              className="min-h-14 text-left rounded-xl p-2 border border-[#8ab9b3] bg-white text-[#075E59] aria-pressed:bg-[#075E59] aria-pressed:text-white disabled:text-stone-600 disabled:border-stone-200 disabled:bg-stone-100">
              <strong className="block text-sm break-words">{u.unitCode||u.name}</strong>
              <span className="text-xs">{status}{u.areaSqm>0?' · '+u.areaSqm+t(' м²',' m²'):''}</span>
            </button>
          })}
        </div>
      </div>)}
  </section>
}
