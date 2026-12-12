export function refundProof(data: unknown, intent: string, amount: number, invoice: string) {
  const r = data as {id?:string; payment_intent?:string; status?:string; currency?:string;
    amount?:number; metadata?:{invoiceId?:string}};
  if (!r || typeof r.id !== 'string' || !/^re_[a-zA-Z0-9_]+$/.test(r.id) ||
      r.payment_intent !== intent || r.currency !== 'usd' || r.metadata?.invoiceId !== invoice ||
      !Number.isSafeInteger(amount) || amount <= 0 || r.amount !== amount) return null;
  return { id: r.id, confirmed: r.status === 'succeeded' };
}
