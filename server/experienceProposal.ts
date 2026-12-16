import { FieldValue, type Firestore } from 'firebase-admin/firestore'
import type { CustomerEnquiry } from '../src/types'
import { experienceProposal, fareText, type ExperienceRates } from '../src/domain/experienceProposal'
import { crmReplyPatch } from '../src/domain/crmThread'
import { canCommitPartner } from './partnerCommitment'

type Command = {id:string; version:number; action:'propose'|'accept'; rates?:ExperienceRates}
const key = (value:unknown) => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(value)

// The enquiry subscription is the single source for both parties. Only this
// transaction writes experienceProposal. A chat response cannot imply consent.
export async function changeExperienceProposal(db:Firestore, uid:string, input:Command) {
  if (!key(input?.id) || !Number.isSafeInteger(input.version) || input.version < 0 ||
      !['propose','accept'].includes(input.action)) return 400
  const ref = db.collection('enquiries').doc(input.id)
  const accepting = input.action === 'accept'
  return db.runTransaction(async tx => {
    const row = (await tx.get(ref)).data() as CustomerEnquiry | undefined
    if (!row || row.id !== ref.id || row.enquiryType !== 'experience_enquiry' || !row.experienceParty ||
        !row.targetOwnerId || row.userId === row.targetOwnerId ||
        (accepting ? row.userId : row.targetOwnerId) !== uid || !key(row.serviceId)) return 403
    const current = row.experienceProposal
    if (input.version !== (current?.version ?? 0) || (accepting && !current)) return 409
    if (current?.acceptedAt) return accepting ? 200 : 409
    if (row.status !== 'new' && row.status !== 'replied') return 409

    const listing = (await tx.get(db.collection('catalogOfferings').doc(row.serviceId))).data()
    if (listing?.approvalStatus !== 'approved' || listing.ownerId !== row.targetOwnerId ||
        listing.partnerId !== row.partnerId || listing.destinationId !== row.destinationId ||
        listing.pricingUnit !== 'per_person' || !Number.isInteger(listing.capacity) || listing.capacity < row.guests ||
        !key(listing.verticalId) || listing.verticalId === 'restaurants') return 409
    const category = (await tx.get(db.collection('catalogVerticals').doc(listing.verticalId))).data()
    if (!category?.isActive || !['experiences','custom'].includes(category.group) ||
        !await canCommitPartner(db,listing,tx,undefined,'experience_operator')) return 409

    const now = new Date()
    const proposal = experienceProposal(row,accepting ? current : input.rates,accepting ? input.version : input.version + 1,now)
    if (!proposal || (accepting && proposal.totalCents !== current.totalCents)) return 409
    if (accepting) proposal.acceptedAt = now.toISOString()
    const children = row.experienceParty.children
    const patch = crmReplyPatch(row,{
      senderRole:accepting ? 'client' : 'partner',
      senderName:accepting ? row.clientName : 'Partner',
      sentAtText:now.toISOString().slice(0,10),
      text:[
        (accepting ? 'Гость согласовал / Guest accepted' : 'Предложение / Offer')+' #'+proposal.version,
        proposal.route,
        (row.guests-children)+' × '+fareText(proposal.adultCents)+
          (children ? ' + '+children+' × '+fareText(proposal.childCents) : '')+' = '+fareText(proposal.totalCents),
        'До / Valid through '+proposal.expires
      ].join(' · ')
    })
    tx.update(ref,{...patch,experienceProposal:proposal,updatedAt:FieldValue.serverTimestamp()})
    return 200
  })
}
