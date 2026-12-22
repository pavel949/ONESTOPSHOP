import apartments from './managedHomes.json'

// No room identifier or rental mandate was supplied for this resale.
// Its stable internal id is independent of any future public apartment number.
const saleOnly=[{
  id:'capri-managed', project:'capri-residence-bang-tao', label:null,
  ownershipType:'leasehold', sale:{mode:'buy_resale',status:'available',priceTHB:4800000}
}]

export const managedPortfolio=[...apartments,...saleOnly]
export const portfolioSales=managedPortfolio.flatMap(u=>{
  const sale=u.sale
  if(!sale||sale.mode!=='buy_resale'||sale.status!=='available'||
    !Number.isSafeInteger(sale.priceTHB)||sale.priceTHB<=0||u.ownershipType!=='leasehold')return []
  return [{id:u.id,project:u.project,label:u.label,ownershipType:u.ownershipType as 'leasehold',
    salePriceTHB:sale.priceTHB,dealMode:'buy_resale' as const}]
})
