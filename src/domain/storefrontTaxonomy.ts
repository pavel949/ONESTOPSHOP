import {branch, primaryServices, services, tourRoots, formats, inVertical, tourSplit, carPath, yachtPath, type Branch} from './marketTree';
import {subcategoryRu,renamed} from './catalogTaxonomy';
import type {CatalogVertical} from '../types';
export const propertyMenus={
  stays:[branch('all','Все','All'),branch('rent_short','Посуточно','Nightly'),branch('rent_long','Помесячно','Monthly'),branch('buy','Купить','Buy')],
  investments:[branch('all','Все объекты','All properties'),branch('new_builds','Новостройки','Off-plan projects'),branch('resale','Вторичное жильё','Secondary market'),branch('directory','Все комплексы','All projects'),branch('developers','Застройщики','Developers')]
};
export type Scope='services'|'experiences'|keyof typeof propertyMenus;

export type Caption={ru:string;en:string;rank:number;art?:string};
export type Store=Record<string,Caption>;

export const key=(scope:Scope,level:number,id:string)=>JSON.stringify([scope,level,id]);
export function buildStorefrontLabels(artwork: readonly string[], verticals:CatalogVertical[]):Store {
  const defaults:Store={};
  const add=(scope:Scope,level:number,n:Branch,rank:number)=>{
    defaults[key(scope,level,n.id)]??={ru:n.ru,en:n.en,rank,art:level===0&&artwork.includes(n.id)?n.id:''};
  };
  primaryServices.forEach((n,i)=>add('services',0,n,10+i*5));
  services.forEach(({path})=>path.slice(1).forEach((n,i)=>add('services',i+1,n,50)));
  tourRoots.forEach((n,i)=>add('experiences',0,n,10+i*5));
  formats.forEach(n=>add('experiences',2,n,50));
  add('experiences',1,branch('Private Yachts','Частные яхты','Private Yachts'),50);
  for(const scope of ['stays','investments'] as const)propertyMenus[scope].forEach((n,i)=>add(scope,0,n,10+i*5));
  verticals.forEach(v=>{
    const scope=v.group==='services'||v.group==='mobility'?'services':'experiences';
    const id=v.group==='services'?'catalog:'+v.id:v.id;
    add(scope,0,branch(id,v.titleRu||v.title,v.title),50);
    if(scope==='experiences')v.subcategories.forEach(s=>add(scope,1,branch(s,subcategoryRu[s]||s,s),50));
  });
  return defaults;
}
// Read-only editorial inventory of existing routing aliases; routing/settlement continue
// using validated application IDs until a separately reviewed migration.
export const editorialHierarchy={primaryServices,services,tourRoots,formats,serviceAliases:inVertical,tourAliases:tourSplit,subcategoryAliases:renamed,subcategoryRu,carPath,yachtPath,propertyMenus};
