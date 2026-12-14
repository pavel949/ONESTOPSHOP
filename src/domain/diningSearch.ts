/** Restaurant directory cards carry no capacity, schedule or price guarantees. */
export function diningCounts(offers:number, directory:number, hasFilters:boolean) {
 const guides=hasFilters?0:directory
 return {offers,guides,total:offers+guides}
}
export function tableFits(remaining:number, guests:number, hour:number, preferred:string) {
 return Number.isSafeInteger(guests)&&guests>0&&guests<=remaining&&(!preferred||String(hour)===preferred)
}
