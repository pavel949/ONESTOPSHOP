import type {PropertyRateCard} from '../types';

export function resolveCalendarUnits(card:PropertyRateCard, units:{unitId:string}[]):PropertyRateCard {
  if(card.bookingWindows?.length){
    const {bookingWindows,...rest}=card;
    const resolved=resolveCalendarUnits({dateOverrides:bookingWindows},units);
    return {...resolveCalendarUnits(rest,units),bookingWindows:resolved.dateOverrides};
  }
  if (!card.dateOverrides?.length) return card;
  const ids = new Set(units.map(u=>u.unitId));
  return {...card,dateOverrides:card.dateOverrides.map(entry=>{
    if (!entry.unitId || ids.has(entry.unitId)) return entry;
    const index = /^unit_(\d+)$/.exec(entry.unitId);
    const unit = index && units[Number(index[1])];
    if (!unit) throw Error('Unknown calendar unit');
    return {...entry,unitId:unit.unitId};
  })};
}
