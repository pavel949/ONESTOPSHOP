import { privateCatalogText } from './catalogValidation';

// Only reviewed public text may leave the platform for AI extraction.
export function publicRentalText(source:unknown):source is string {
  return typeof source==='string' && !!source.trim() && source.length<=4000 && !privateCatalogText(source);
}

export function rentalDraft(source:string,value:unknown,max=4000){
  if(!value||typeof value!=='object'||source.length>max)return null;
  const draft:Partial<Record<'title'|'area'|'description',string>>={};
  for(const key of ['title','area','description'] as const){
    const v=(value as Record<string,unknown>)[key];
    if(v==null||v==='')continue;
    if(typeof v!=='string'||!v.trim()||v.length>{title:160,area:80,description:2000}[key]||!source.includes(v)||privateCatalogText(v))return null;
    draft[key]=v.trim();
  }
  return Object.keys(draft).length?draft:null;
}
export function localRentalDraft(source:string){
  return rentalDraft(source,{
    title:source.match(/^(?:Название|Title):[ \t]*(.+)$/im)?.[1],
    area:source.match(/^(?:Район|Area):[ \t]*(.+)$/im)?.[1],
    description:source.match(/^(?:Описание|Description):[ \t]*(.+)$/im)?.[1]
  });
}
