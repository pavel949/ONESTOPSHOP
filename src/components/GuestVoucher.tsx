import {useLanguage} from '../i18n'
import type {BookingRecord,Invoice,ServiceTicket} from '../types'
import {guestVoucher} from '../domain/guestVoucher'

export function GuestVoucher({order,invoice,user}:{order:BookingRecord|ServiceTicket;invoice?:Invoice;user:string}){
 const {t}=useLanguage()
 const v=guestVoucher(order,invoice,user)
 if(!v)return null
 const note=t('Проверьте время и место встречи с исполнителем. Для входа может потребоваться билет поставщика.','Confirm the time and meeting point with the provider. A separate admission ticket may be required.')
 const text=['One Stop Shop',t('Ваучер заказа','Order voucher')+' · '+v.id,v.title,v.date,
   v.days&&t('Дней','Days')+' · '+v.days,
   v.guests&&t('Гостей','Guests')+' · '+v.guests,
   'USD '+v.amount.toFixed(2),v.escrow?t('Средства на эскроу','Funds in escrow'):t('Оплачено','Paid'),
   '',note,t('Перед поездкой сверьте статус в личном кабинете.','Check the current status in your account before travel.')].filter(x=>typeof x==='string').join('\n')
 return <div className="rounded-xl bg-white p-3 text-sm">
   <a className="inline-flex min-h-11 items-center font-semibold text-brand underline" download={'voucher-'+v.id+'.txt'} href={'data:text/plain;charset=utf-8,'+encodeURIComponent(text)}>{t('Скачать ваучер заказа','Download order voucher')}</a>
   <p className="text-muted text-xs">{note}</p>
 </div>
}
