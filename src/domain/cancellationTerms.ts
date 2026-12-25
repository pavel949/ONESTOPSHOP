import {addDaysToIso} from '../utils/pricingCalendar';

/** Days before arrival until which each policy is free to cancel. The studio names the same numbers. */
export const FREE_CANCEL_DAYS:Record<string,number>={flexible:1,moderate:5,strict:14};

/** What the policy means for one arrival date, in words a guest can act on. */
export function cancellationText(
  policy:string,arrival:string,today:string,
  t:(ru:string,en:string)=>string,day:(iso:string)=>string,
):string{
  if(policy==='non_refundable')return t('Оплата не возвращается при отмене','No refund if you cancel');
  if(!Object.hasOwn(FREE_CANCEL_DAYS,policy))return t('Уточните до оплаты','Confirm before paying');
  const until=/^\d{4}-\d{2}-\d{2}$/.test(arrival)?addDaysToIso(arrival,-FREE_CANCEL_DAYS[policy]):'';
  if(!until||until<today)return t('Срок бесплатной отмены для этих дат уже прошёл','The free cancellation period for these dates has passed');
  return t('Бесплатно до','Free until')+' '+day(until);
}
