import {BedDouble,CalendarDays,ChevronRight,PlaneLanding} from 'lucide-react';
import type {BookingRecord, CustomerEnquiry, ServiceTicket} from '../types';
import {customerStays} from '../domain/customerStay';
import {guestSubject,threadState} from '../domain/guestThread';
import {forPhuketTrip,layantaraArrival,LAYANTARA_STAY_ID,tripDateLabel} from '../domain/tripContinuity';
import {useLanguage} from '../i18n';

type Props = {
  uid: string; destinationId: string; bookings: BookingRecord[];
  enquiries: CustomerEnquiry[]; tickets: ServiceTicket[];
  bookingStatus: (status: string) => string;
  openBooking: (id: string) => void; openTicket: (id: string) => void;
  openThread: (id: string) => void; addTransfer: (id?: string) => void;
};

export function MyPhuketTrip({
  uid, destinationId, bookings, enquiries, tickets, bookingStatus,
  openBooking, openTicket, openThread, addTransfer,
}: Props) {
  const {t,locale} = useLanguage();
  const date = (day?: string) => tripDateLabel(day,locale);
  if (destinationId !== 'phuket') return null;
  const trip = forPhuketTrip(enquiries, tickets, uid, destinationId);
  const stays = customerStays(bookings, uid, destinationId).filter(row=>row.stayId===LAYANTARA_STAY_ID);
  const stayIds = new Set(stays.map(row=>row.id));
  const stayRequests = trip.stays.filter(row=>!stays.some(b=>b.id===row.relatedBookingId || b.id==='stay_'+row.id));
  const separateTransfers = trip.transfers.filter(row=>!row.relatedBookingId || !stayIds.has(row.relatedBookingId));
  const separateTickets = trip.tickets.filter(row=>!row.relatedBookingId || !stayIds.has(row.relatedBookingId));
  const action = 'inline-flex min-h-11 items-center gap-1 text-start text-sm text-brand font-semibold underline underline-offset-4';
  const badgeStyle = 'inline-block rounded-full px-2.5 py-1 text-xs font-medium ';
  const transferTitle = t('Трансфер из аэропорта','Airport transfer');
  const details = t('Открыть заявку','Open request');
  const item = (id: string, title: string, day: string|undefined, status: string, transfer: boolean, button: string, onOpen: () => void) => {
    const Icon=transfer?PlaneLanding:BedDouble;
    return <li key={id} className="flex min-w-0 items-start gap-3">
      <span className="mt-0.5 shrink-0 rounded-card bg-mist p-2.5 text-brand"><Icon size={18} aria-hidden/></span>
      <div className="min-w-0 break-words">
        <p className="font-semibold">{title}</p>
        <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted">
          {date(day)&&<time dateTime={day}>{date(day)}</time>}<span className={badgeStyle+'bg-mist text-ink'}>{status}</span>
        </p>
        <button type="button" className={action} onClick={onOpen}>{button}<ChevronRight size={14} aria-hidden/></button>
      </div>
    </li>;
  };
  const requestRows = (rows:CustomerEnquiry[],transfer:boolean) => rows.map(row=>item(row.id,
    transfer?transferTitle:guestSubject(row.subjectTitle,t),row.checkInDate,threadState(row,t),transfer,details,()=>openThread(row.id)));
  const ticketRows = (rows:ServiceTicket[]) => rows.map(row=>item(row.id,transferTitle,row.dateScheduled,
    bookingStatus(row.status),true,t('Открыть услугу','Open service'),()=>openTicket(row.id)));
  return <section data-my-trip="" aria-label={t('Моя поездка на Пхукет','My Phuket trip')} className="min-w-0 space-y-3">
    {stays.map(stay=>{
      const linkedRequests=trip.transfers.filter(row=>row.relatedBookingId===stay.id);
      const linkedTickets=trip.tickets.filter(row=>row.relatedBookingId===stay.id);
      const activeTransfer=linkedRequests.some(row=>row.status!=='closed')||linkedTickets.some(row=>row.status!=='cancelled');
      return <article key={stay.id} data-trip-stay="" className="space-y-2 rounded-card border border-line bg-white p-3.5 sm:p-5">
        <div className="flex min-w-0 items-start gap-3">
          <span className="mt-0.5 shrink-0 rounded-card bg-mist p-2.5 text-brand"><BedDouble size={20} aria-hidden/></span>
          <div className="min-w-0 break-words">
            <h2 className="text-base font-bold sm:text-lg">{stay.stayTitle}</h2>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              {date(stay.checkInDate)&&<time className="inline-flex items-center gap-1 text-sm text-muted" dateTime={stay.checkInDate}>
                <CalendarDays aria-hidden size={14}/>{date(stay.checkInDate)}
              </time>}
              <span className={badgeStyle+(stay.status==='active'&&!stay.arrivedAt?'bg-confirmed-50 text-confirmed':'bg-mist text-ink')}>{stay.status==='active'&&!stay.arrivedAt
                ?t('Проживание подтверждено','Stay confirmed'):bookingStatus(stay.status)}</span>
            </div>
            <button type="button" className={action} onClick={()=>openBooking(stay.id)}>{t('Детали проживания','Stay details')}<ChevronRight size={14} aria-hidden/></button>
          </div>
        </div>
        {(linkedRequests.length>0||linkedTickets.length>0)&&<ul className="border-t border-line pt-2 space-y-1">
          {requestRows(linkedRequests,true)}{ticketRows(linkedTickets)}
        </ul>}
        {!activeTransfer&&layantaraArrival(stay,uid,destinationId)&&
          <button type="button" className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-ctl bg-brand px-3 text-sm font-semibold text-white sm:w-auto" onClick={()=>addTransfer(stay.id)}>
            <PlaneLanding size={17} aria-hidden/>{t('Добавить трансфер','Add transfer')}
          </button>}
      </article>;
    })}
    {(stayRequests.length>0||separateTransfers.length>0||separateTickets.length>0)&&<ul data-trip-requests="" className="space-y-2 rounded-card border border-line bg-white p-3 sm:p-4">
      {requestRows(stayRequests,false)}{requestRows(separateTransfers,true)}{ticketRows(separateTickets)}
    </ul>}
    {stays.length===0&&<>
      {stayRequests.length===0&&separateTransfers.length===0&&separateTickets.length===0&&
        <p className="text-sm text-muted">{t('Когда отправите заявку на Layantara или трансфер, она появится здесь.','A stay request for Layantara or a transfer request will appear here after you send it.')}</p>}
      <button type="button" className={action} onClick={()=>addTransfer()}>{t('Подобрать трансфер без брони жилья','Find a transfer without a stay')}</button>
    </>}
  </section>;
}
