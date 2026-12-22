import {GuestRequests, guestCancelled} from './GuestRequest';
import {RequestReceipt} from './RequestFields'
import {useContext,useRef,useState} from 'react'
import {GuideContact} from './GuideContact'
import {useLanguage} from '../i18n'
import {buildAdminWhatsAppUrl} from '../utils/contactRouting'

export function BrokerRequest({title,propertyId,selection,unitName,assignment}:{title:string;propertyId:string;selection:string;unitName?:string;assignment?:boolean}){
  const {t}=useLanguage()
  const contact=useContext(GuideContact)
  const ready=useContext(GuestRequests)||!!contact?.authenticated
  const [state,set]=useState<'ready'|'busy'|'sent'|'error'>('ready')
  const lock=useRef(false)
  const [threadId,thread]=useState('')
  const [goal,choose]=useState('')
  const subjectTitle=title+' · '+selection
  const message=t('Прошу проверить цену, наличие и условия сделки.','Please check the price, availability and transaction terms.')+' '+subjectTitle+' '+goal
  async function request(){
    if(!contact||lock.current)return
    lock.current=true
    set('busy')
    try{
      if(!ready){await contact.signIn();set('ready');return}
      await contact.send({onCreated:thread,subjectTitle,propertyId,message,...(unitName?{unitName}:{}),enquiryType:assignment===undefined?'property_question':'purchase_inquiry'})
      set('sent')
    }catch(error){set(guestCancelled(error)?'ready':'error')}finally{lock.current=false}
  }
  return <div className="flex flex-wrap gap-2 items-center text-sm">
    <label className="w-full">{t('Что вас интересует?','How can we help?')}
     <select className="w-full min-h-11 p-2 rounded-ctl border text-base" disabled={state==='busy'||state==='sent'} value={goal} onChange={e=>choose(e.target.value)}>
      <option value="">{t('Цена и наличие','Price and availability')}</option>
      {[t('Бесплатная консультация','Free consultation'),t('Запись на просмотр','Schedule a viewing'),assignment?t('Проверить остаток платежей и сборы','Check outstanding payments and fees'):t('Сравнить с ресейлом','Compare resale options')].map(v=><option key={v}>{v}</option>)}
     </select>
    </label>
    <RequestReceipt id={threadId}/>
    <a href={buildAdminWhatsAppUrl(message)} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center rounded-card bg-brand px-4 font-semibold text-white">WhatsApp</a>
    {contact&&<button type="button" className="min-h-11 text-brand px-3 font-semibold" disabled={state==='busy'||state==='sent'} onClick={request}>
      {state==='sent'?t('Заявка отправлена','Request sent'):state==='busy'?'…':ready?t('Отправить заявку','Send request'):t('Войти и оставить заявку','Sign in to enquire')}
    </button>}
    {state==='error'&&<p role="alert">{t('Не удалось отправить заявку. Попробуйте ещё раз.','Could not send your request. Please try again.')}</p>}
  </div>
}

export function BuyerService({title,propertyId,selection,website,salesKit}:{title:string;propertyId:string;selection?:string;website?:string;salesKit?:string}){
  const {t}=useLanguage()
  const comparison=t('Сравнить с предложениями собственников','Compare with owner offers')
  return <section className="rounded-card border border-line p-4 md:p-6 space-y-3 text-sm leading-relaxed">
    <h3 className="font-semibold text-lg">{t('Как мы помогаем покупателю','How we help buyers')}</h3>
    <p>{t('Сравним прайс застройщика с перепродажами и переуступками. Проверим, что входит в цену, сколько осталось заплатить и кто оплачивает переуступку. Запросим специальные условия и проверим эксклюзивные варианты.','We compare developer prices with resales and assignments, check inclusions, outstanding payments and assignment fees, and ask about special terms and exclusive listings.')}</p>
    <p>{t('До подписания обсудим риски и предложим уточнения к договору. После сделки отслеживаем ход строительства до передачи ключей.','Before signing, we discuss risks and suggest contract changes. After purchase, we track construction through handover.')}</p>
    <p>{t('У застройщика комиссия брокера обычно уже включена в цену. До резерва письменно уточним комиссию и все дополнительные расходы по выбранной квартире.','The developer usually includes brokerage in the price. Before reservation, we confirm the commission and extra costs for your unit in writing.')}</p>
    <div key={propertyId+selection}><BrokerRequest title={title} propertyId={propertyId} selection={[comparison,selection].filter(Boolean).join(' · ')}/></div>
    <div className="flex flex-wrap gap-4 text-brand underline">
      {website&&<a href={website} target="_blank" rel="noreferrer">{t('Сайт застройщика','Developer website')} ↗</a>}
      {salesKit&&<a href={salesKit} target="_blank" rel="noreferrer">Sales Kit ↗</a>}
    </div>
  </section>
}
