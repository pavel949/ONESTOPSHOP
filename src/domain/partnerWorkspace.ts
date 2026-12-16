import type {PartnerAccount,CatalogVertical} from '../types'
import {partnerCapability} from './partnerQueue'
import {revisionLane} from './supplyIntent'

// This is a UI hint only. It never assigns ownership or applies a commission.
export function partnerWorkspace(accounts: PartnerAccount[], selectedId: string | undefined,
  uid: string | undefined, destinationId: string, desk: string, verticals: CatalogVertical[]) {
  if (!selectedId || !uid || !destinationId) return
  const account = accounts.find(a=>a.id===selectedId && a.status==='approved' && a.userId===uid && a.destinationId===destinationId)
  if (!account || desk!==(account.track==='property_owner'?'owner':'provider')) return
  const {lane} = revisionLane(partnerCapability(account), account.portfolioSummary || '')
  const catalog = verticals.find(v=>v.isActive && v.id===lane &&
    (lane==='flowers' ? v.group==='services'||v.group==='mobility' : v.group==='experiences'||v.group==='custom'))
  const target = account.track==='property_owner' ? 'property' :
    lane==='yachts'||lane==='cars' ? 'fleet' :
    lane==='flowers' && catalog ? 'catalog' :
    account.track==='experience_operator' ? 'experience' : 'service'
  const serviceCategory = lane==='bikes' ? 'auto_rental' : lane==='transfers' ? 'transfer' : lane==='flowers' ? 'household' : undefined
  return {account, lane, target, serviceCategory, verticalId: catalog?.id} as const
}
