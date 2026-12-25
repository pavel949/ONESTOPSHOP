import type {CustomerEnquiry} from '../types'
// New guest property conversations belong to myUNO. Supplier attribution
// belongs on the property and agreement, independently of inbox recipients.
export const propertyConversation = (kind?: string) =>
  ['property_question','booking_inquiry','rental_booking','purchase_inquiry'].includes(kind || '')
export const enquiryTarget = (kind?: string, supplier?: string) =>
  propertyConversation(kind) ? undefined : supplier
type Translate=(ru:string,en:string)=>string
type Row=Pick<CustomerEnquiry,'subjectTitle'|'message'|'status'|'id'> & Partial<Pick<CustomerEnquiry,'propertyId'|'enquiryType'|'request'>>
// Only the server-issued 40-hex IDs have a quote. The manual availability
// fallback uses a full SHA-256 ID and follows the ordinary enquiry workflow.
export const resortThread=(r:Pick<Row,'id'|'propertyId'|'enquiryType'>)=>
  r.propertyId==='layantara-villa-resort' && r.enquiryType==='booking_inquiry' && /^enq_[a-f0-9]{40}$/.test(r.id)
export const isTableThread=(r:Row)=>r.subjectTitle.startsWith('Table request · ')&&r.message.startsWith('Table request · ')
export const protectedThread=(r:Row)=>!!r.request||(r.status!=='closed'&&resortThread(r))||(r.status==='scheduled'&&(isTableThread(r)||r.id.startsWith('slot_')))
export const manualConversation=(r:Row)=>!r.request&&!resortThread(r)&&!r.id.startsWith('slot_')&&!isTableThread(r)
export function guestSubject(value:string,t:Translate){
 return value.replace(/^Table request · /,t('Запрос столика','Table request')+' · ')
   .replace(/^Ticket request · /,t('Запрос билетов','Ticket request')+' · ')
   .replace(/^Departure request · /,t('Запрос на выезд','Departure request')+' · ')
   .replace(/^Experience Question: /,t('Вопрос о впечатлении','Experience question')+' · ')
}
export function threadState(row:Row,t:Translate){
 const r=row.request
 if(r)return r.state==='confirmed'?t('Подтверждено','Confirmed'):r.state==='declined'?t('Мест нет','Fully booked'):r.state==='cancelled'?t('Отменено','Cancelled')
   :r.state==='accepted'?t('Осталась предоплата','The prepayment is left'):r.state==='offered'?t('Есть ответ','There is an answer'):t('Запрос отправлен','Request sent')
 if(row.status==='closed')return t('Обращение закрыто','Enquiry closed')
 if(row.status==='scheduled')return isTableThread(row)?t('Столик подтверждён','Table confirmed'):t('Дата согласована','Date agreed')
 return row.status==='replied'?t('Получен ответ','Reply received'):t('Запрос отправлен','Request sent')
}
// Format generated protocol lines only. Keep original guest text and persisted values intact.
export function guestTableText(row:Row,value:string,t:Translate){
 if(!isTableThread(row))return value
 const [slot,seat]=row.message.split('\n')
 const parsed=/^Table request · (\d{4}-\d\d-\d\d \d\d:\d\d \([^)]+\)) · (\d+) guests$/.exec(slot)
 if(!parsed)return value
 const display=t('Запрос столика','Table request')+' · '+parsed[1]+' · '+t('Гостей','Guests')+': '+parsed[2]
 if(value===row.message){
   const labels=new Map([['inside',t('В помещении','Indoors')],['outside',t('На открытом воздухе','Outdoors')],['accessible',t('Без ступеней','Step-free access')]])
   const option=seat?.startsWith('Seating preference: ')?labels.get(seat.slice(20)):undefined
   const tail=value.slice(slot.length)
   return display+(option?'\n'+t('Пожелание','Preference')+': '+option+tail.slice(1+seat.length):tail)
 }
 for(const [ru,en] of [['Столик подтверждён','Table confirmed'],['Бронь столика отменена','Table cancelled'],['Ресторан не смог подтвердить столик','Table unavailable']]){
   if([ru,en].some(prefix=>value===prefix+' · '+slot))return t(ru,en)+' · '+display
 }
 return value
}
