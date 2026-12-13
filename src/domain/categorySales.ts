import type {BookingRecord,CatalogOffering,CatalogVertical,CharterListing,Invoice,ServiceProvider,ServiceTicket} from '../types';
import {reportableInvoice} from './financialSummary';
import {branch,carPath,servicePath,yachtPath,type Branch} from './marketTree';
import {catalogServicePath,catalogTourRoot} from './storefrontSearch';

export type SalesScope={destination:string;providers:ServiceProvider[];catalogOfferings:CatalogOffering[];catalogVerticals:CatalogVertical[];charters:CharterListing[];bookings:BookingRecord[];tickets:ServiceTicket[];invoices:Invoice[]};

// A merchandising signal from loaded platform invoices only. No extrapolation to supplier receipts.
export function categorySales(s:SalesScope){
  const byId=<T extends {id:string}>(list:T[])=>new Map(list.map(r=>[r.id,r]));
  const verticals=byId(s.catalogVerticals);
  const categories=new Map<string,Branch|null>();
  function add(id:string,category:Branch){
    categories.set(id,categories.has(id)?null:category);
  }
  for(const row of s.providers)if(row.destinationId===s.destination)add(row.id,servicePath(row)[0]);
  for(const row of s.charters)if(row.destinationId===s.destination)add(row.id,row.category==='car'?carPath[0]:yachtPath[0]);
  for(const row of s.catalogOfferings){
    const v=verticals.get(row.verticalId);
    if(row.destinationId===s.destination&&v)add(row.id,['mobility','services'].includes(v.group)?catalogServicePath(row,v)[0]:catalogTourRoot(row,v));
  }
  const stays=byId(s.bookings),jobs=byId(s.tickets);
  const paid=s.invoices.filter(i=>i.destinationId===s.destination&&i.status==='paid');
  const count=new Map<string,number>();
  for(const i of paid)count.set(i.referenceId,(count.get(i.referenceId)??0)+1);
  const totals=new Map<string,{category:Branch;orders:number;cents:number}>();
  for(const i of paid){
    if(!i.referenceId||count.get(i.referenceId)!==1||i.reviewRequired||!reportableInvoice(i)||i.amount<=0)continue;
    const order=i.billingType==='service'?jobs.get(i.referenceId):i.billingType==='rental'?stays.get(i.referenceId):undefined;
    if(!order||order.status!=='completed'||order.destinationId!==s.destination||order.userId!==i.userId||
      order.paymentReference!==i.paymentReference||('directOrderId' in order&&order.directOrderId))continue;
    const [id,owner,amount]='providerId' in order?[order.providerId,order.providerOwnerId,order.price]:[order.stayId,order.stayOwnerId,order.totalAmount];
    if(i.payeeId!==owner||Math.round(amount*100)!==Math.round(i.amount*100))continue;
    const category=categories.get(id)??(!categories.has(id)&&'stayId' in order&&['short_term_rental','long_term_rental'].includes(order.verticalKey||'')?
      order.durationUnit==='days'?branch('rent_short','Посуточно','Nightly'):branch('rent_long','Помесячно','Monthly'):null);
    if(!category)continue;
    const row=totals.get(category.id)??{category,orders:0,cents:0};
    row.orders++;
    row.cents+=Math.round(i.platformCommission*100);
    totals.set(category.id,row);
  }
  return [...totals.values()].sort((a,b)=>b.cents-a.cents||b.orders-a.orders);
}
