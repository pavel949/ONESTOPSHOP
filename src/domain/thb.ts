/** Contract prices for property stay in baht whatever currency is selected. Written like every other price: ฿5,300,000. */
export const thb = (amount: number) => '฿' + amount.toLocaleString('en-US');
/** Rents in the catalogue, next to prices written by the currency switch: ฿45,000. Stored in satang. */
export const baht = (satang: number) => '฿' + (satang / 100).toLocaleString('en-US');
