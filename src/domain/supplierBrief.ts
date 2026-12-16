import type {CustomerEnquiry} from '../types'

// Only allow fixed descriptions. Enquiry titles, unit names, booking IDs and
// message text can all include guest information, even for imported enquiries.
export const supplierProducts = {
  stay: ['Проживание','ที่พัก','Accommodation'],
  villa2: ['Вилла с двумя спальнями','วิลล่า 2 ห้องนอน','Two-bedroom villa'],
  villa3: ['Вилла с тремя спальнями','วิลล่า 3 ห้องนอน','Three-bedroom villa'],
  viewing: ['Просмотр недвижимости','นัดชมอสังหาริมทรัพย์','Property viewing'],
  activity: ['Впечатление','กิจกรรม','Activity'],
  table: ['Столик в ресторане','โต๊ะอาหาร','Restaurant table'],
  charter: ['Аренда яхты','เช่าเรือยอชต์','Yacht charter'],
  transfer: ['Трансфер из аэропорта или в аэропорт','บริการรถรับส่งสนามบิน','Airport transfer'],
  car: ['Аренда автомобиля','เช่ารถยนต์','Car rental'],
  scooter: ['Аренда байка','เช่ารถจักรยานยนต์','Motorbike rental'],
  flowers: ['Доставка цветов','จัดส่งดอกไม้','Flower delivery'],
  service: ['Услуга','บริการ','Service'],
} as const
export type Product = keyof typeof supplierProducts
export function initialProduct(r: Pick<CustomerEnquiry,'enquiryType'|'subjectTitle'>): Product{
 switch(r.enquiryType){
  case 'purchase_inquiry':return 'viewing'
  case 'rental_booking':case 'booking_inquiry':return 'stay'
  case 'experience_enquiry':return r.subjectTitle?.startsWith('Table request · ')?'table':'activity'
  default:return 'service'
 }
}
function day(s?:string){
 return typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s?s:''
}
export function supplierBrief(row:Pick<CustomerEnquiry,'checkInDate'|'checkOutDate'|'guests'>,product:Product,lang:'th'|'en'){
 const thai=lang==='th'
 const from=day(row.checkInDate),to=day(row.checkOutDate)
 const dates=from&&to>from?from+' – '+to:from
 const persons=row.guests
 const item=supplierProducts[product][thai?1:2]
 return [
   thai?'สวัสดี รบกวนตรวจสอบว่ามีบริการว่างหรือไม่ ขณะนี้เป็นเพียงการสอบถาม กรุณาอย่าเพิ่งจอง':'Hello, could you please check availability? This is an enquiry only. Please do not book yet.',
   item,
   dates && (thai?'วันที่: ':'Date: ')+dates,
   typeof persons==='number'&&Number.isInteger(persons)&&persons>0&&persons<=999 && (thai?'จำนวนคน: ':'Party size: ')+persons,
   thai?'กรุณาแจ้งราคาสุทธิสำหรับพาร์ทเนอร์เป็นเงินบาท (THB) พร้อมยอดรวมภาษีและค่าธรรมเนียม รายการที่รวมในราคา เงื่อนไขมัดจำและการยกเลิก และวันเวลาที่ราคานี้หมดอายุ':'Please quote your net partner rate in THB, including the total with taxes and fees, inclusions, deposit and cancellation terms, and the quote expiry date and time.',
   thai?'หากไม่ว่าง รบกวนเสนอทางเลือกอื่นพร้อมราคา ขอบคุณมาก':'If unavailable, please suggest an alternative with pricing. Thank you.',
 ].filter(Boolean).join('\n')
}
