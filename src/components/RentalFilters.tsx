import {areaChoices} from '../domain/areaNames';
import React from 'react';
import {Facet} from './Facet';
import {useLanguage} from '../i18n';
export type RentalFiltersValue = {areas:string[]; classes:string[]; bedrooms:number};
export const emptyRental:RentalFiltersValue={areas:[],classes:[],bedrooms:0};
type T=(ru:string,en:string)=>string;
const stayTypes=(t:T,extra:[string,string][]=[]):[string,string][]=>[
  ...extra,['villa',t('Виллы','Villas')],['condo',t('Кондо','Condos')],
  ['serviced_apartment',t('Апартаменты','Apartments')],['hotel',t('Отели','Hotels')],['resort',t('Курорты','Resorts')]
];
/** The districts and stay types a guest has chosen, each removable on its own. Shared by the drawer and the results rail. */
export function rentalActive(value:RentalFiltersValue,change:(v:RentalFiltersValue)=>void,t:T,extra:[string,string][]=[]){
  return [...areaChoices(value.areas).map(([id,label])=>({id,label,key:'areas' as const})),
    ...stayTypes(t,extra).filter(([id])=>value.classes.includes(id)).map(([id,label])=>({id,label,key:'classes' as const}))]
    .map(({id,label,key})=>({key:key+id,label,onRemove:()=>change({...value,[key]:value[key].filter(v=>v!==id)})}));
}
export function RentalFilters({value,change,areas,extra=[]}:{
  value:RentalFiltersValue;change:(v:RentalFiltersValue)=>void;
  areas:string[];extra?:[string,string][];
}){
  const {t}=useLanguage();
  const types=stayTypes(t,extra);
  return <div className="rental-options flex flex-wrap items-start gap-2 text-sm">
    <Facet title={t('Район','District')} items={areaChoices([...value.areas,...areas])}
      values={areaChoices(value.areas).map(([id])=>id)} change={areas=>change({...value,areas})}/>
    <Facet title={t('Тип жилья','Property type')} items={types}
      values={value.classes} change={classes=>change({...value,classes})}/>
    <select className="min-h-11 px-3 rounded-xl text-sm font-semibold border border-line bg-white text-ink"
      aria-label={t('Минимум спален','Minimum bedrooms')} value={value.bedrooms}
      onChange={e=>change({...value,bedrooms:Number(e.target.value)})}>
      {[0,1,2,3,4].map(n=><option key={n} value={n}>{t('Спальни','Bedrooms')}{n?' · '+n+'+':''}</option>)}
    </select>
    {(value.areas.length>0||value.classes.length>0)&&<div className="col-span-full order-last basis-full flex flex-wrap gap-1">
      {rentalActive(value,change,t,extra).map(({key,label,onRemove})=>
        <button type="button" key={key} aria-label={t('Убрать ','Remove ')+label} className="rounded-full min-h-11 bg-teal-50 text-brand px-3 font-medium break-words" onClick={onRemove}>{label} ×</button>)}
    </div>}
    {(value.areas.length>0||value.classes.length>0||value.bedrooms>0)&&
      <button type="button" className="min-h-11 text-brand px-2 underline" onClick={()=>change(emptyRental)}>{t('Сбросить выбор','Clear selection')}</button>}
  </div>
}
