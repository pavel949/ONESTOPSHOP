import {areaChoices} from '../domain/areaNames';
import React from 'react';
import {Facet} from './Facet';
import {useLanguage} from '../i18n';
export type RentalFiltersValue = {areas:string[]; classes:string[]; bedrooms:number};
export const emptyRental:RentalFiltersValue={areas:[],classes:[],bedrooms:0};
export function RentalFilters({value,change,areas,extra=[],children}:{
  value:RentalFiltersValue;change:(v:RentalFiltersValue)=>void;
  areas:string[];extra?:[string,string][];
  /** More filters in the same row. The page then shows the chosen chips itself on wide screens. */
  children?:React.ReactNode;
}){
  const {t}=useLanguage();
  const baseTypes:[string,string][]=[
    ['villa',t('Виллы','Villas')],['condo',t('Кондо','Condos')],
    ['serviced_apartment',t('Апартаменты','Apartments')],['hotel',t('Отели','Hotels')],['resort',t('Курорты','Resorts')]
  ];
  const types:[string,string][]=Array.from(new Map([...extra,...baseTypes]).entries());
  return <div className="rental-options flex flex-wrap items-start gap-2 text-sm">
    <Facet title={t('Район','District')} items={areaChoices([...value.areas,...areas],t)}
      values={areaChoices(value.areas).map(([id])=>id)} change={areas=>change({...value,areas})}/>
    <Facet title={t('Тип жилья','Property type')} items={types}
      values={value.classes} change={classes=>change({...value,classes})}/>
    <select className="min-h-11 px-3.5 rounded-ctl text-base font-medium border border-line bg-white text-ink"
      aria-label={t('Минимум спален','Minimum bedrooms')} value={value.bedrooms}
      onChange={e=>change({...value,bedrooms:Number(e.target.value)})}>
      {[0,1,2,3,4].map(n=><option key={n} value={n}>{t('Спальни','Bedrooms')}{n?' · '+n+'+':''}</option>)}
    </select>
    {children}
    {(value.areas.length>0||value.classes.length>0)&&<div className={'col-span-full order-last basis-full flex flex-wrap gap-1 '+(children?'sm:hidden':'')}>
      {[...areaChoices(value.areas,t).map(([id,label])=>({id,label,key:'areas' as const})),
        ...types.filter(([id])=>value.classes.includes(id)).map(([id,label])=>({id,label,key:'classes' as const}))].map(({id,label,key})=>
        <button type="button" key={key+id} aria-label={t('Убрать ','Remove ')+label} className="rounded-full min-h-11 bg-brand-50 text-brand px-3 font-medium break-words cursor-pointer hover:bg-brand-50/80 transition-colors" onClick={()=>change({...value,[key]:value[key].filter(v=>v!==id)})}>{label} ×</button>)}
    </div>}
    {(value.areas.length>0||value.classes.length>0||value.bedrooms>0)&&
      <button type="button" className="min-h-11 text-brand px-2 underline cursor-pointer" onClick={()=>change(emptyRental)}>{t('Сбросить выбор','Clear selection')}</button>}
  </div>
}
