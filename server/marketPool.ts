import type {Firestore} from 'firebase-admin/firestore'

// Daily allocation for sales through this channel, inclusive of its confirmed seats.
// Suppliers can lower the quota below confirmed headcount to stop new sales.
export async function poolUsage(db:Firestore, listing:FirebaseFirestore.DocumentSnapshot, day:string,
 tx?:FirebaseFirestore.Transaction, current?:FirebaseFirestore.DocumentSnapshot){
 const capacity=listing.get('capacity')
 const ref=db.collection('supplierDailySeats').doc(listing.id+'__'+day)
 const override=await (tx?tx.get(ref):ref.get())
 const limit=override.exists&&override.get('ownerId')===listing.get('ownerId')?override.get('quota'):capacity
 const query=db.collection('bookings').where('stayId','==',listing.id).where('checkInDate','==',day)
 const rows=await (tx?tx.get(query):query.get())
 let used=0
 const session=current?.get('paymentReference')
 for(const other of rows.docs){
   if(other.id===current?.id)continue
   const status=other.get('status')
   if(!['escrow','active','completed'].includes(status)&&
     !(status==='pending'&&session&&other.get('paymentReference')===session))continue
   const seats=other.get('durationMonths')
   if(!Number.isSafeInteger(seats)||seats<1)return {quota:0,remaining:0}
   used+=seats
 }
 const quota=Number.isSafeInteger(capacity)&&capacity>0&&Number.isSafeInteger(limit)&&limit>=0?Math.min(capacity,limit):0
 return {quota,remaining:Math.max(0,quota-used)}
}
