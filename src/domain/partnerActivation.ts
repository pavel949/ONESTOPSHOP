import type {PartnerAccount, PartnerTrack} from '../types'
import {isDemoDocument} from '../data/demoIds'
import {firstListing} from './partnerJourney'
import {catalogTrack, charterTrack} from './partnerScope'
import type {SupplyInput} from './supplyAudit'

type Listing = {
  id: string
  destinationId: string
  approvalStatus: string
  ownerId?: string
  partnerId?: string
  createdAt?: unknown
}
export type PartnerListing = Omit<Listing,'id'> & {
  key: string
  title: string
  track?: PartnerTrack
}
export const activationTasks = ['review','create','link','moderate','repair','approved'] as const
export type ActivationTask = typeof activationTasks[number]

function timestamp(row: object) {
  const stamp = 'createdAt' in row ? row.createdAt : undefined
  if (!stamp || typeof stamp !== 'object' || !('toMillis' in stamp) || typeof stamp.toMillis !== 'function') return
  const ms = stamp.toMillis()
  return Number.isSafeInteger(ms) && ms > 0 ? ms as number : undefined
}

// Only approved charters can be assigned. Other sources retain their existing handover workflow.
export function canLink(row: PartnerListing) {
  return !row.partnerId && !!row.ownerId && (!row.key.startsWith('charters:') || row.approvalStatus === 'approved')
}

// One agreement may cover many offers. Never join by company name or give credit to
// a different agreement merely because both use the same representative.
export function partnerInventory(data: Omit<SupplyInput,'partnerAccounts'|'destinationId'>) {
  const tracks = new Map(data.catalogVerticals.filter(v => v.isActive).map(v => [v.id, catalogTrack(v.group)]))
  const byAgreement = new Map<string, PartnerListing[]>()
  const byOwner = new Map<string, PartnerListing[]>()
  const unassigned = new Map<string, PartnerListing[]>()
  const seen = new Set<string>()
  function append(index: Map<string, PartnerListing[]>, id: string, item: PartnerListing) {
    const items = index.get(id)
    if (items) items.push(item)
    else index.set(id,[item])
  }
  function add(source: string, row: Listing, title: string, track?: PartnerTrack) {
    const key = source + ':' + row.id
    if (!row.id || seen.has(key) || isDemoDocument(source, row.id)) return
    seen.add(key)
    const {ownerId, partnerId, approvalStatus, destinationId, createdAt} = row
    const item = {key, title, track, ownerId, partnerId, approvalStatus, destinationId, createdAt}
    if (partnerId) append(byAgreement, partnerId, item)
    else if (ownerId && track && destinationId) {
      append(byOwner, JSON.stringify([destinationId,track,ownerId]), item)
      if (canLink(item)) append(unassigned, JSON.stringify([destinationId,track]), item)
    }
  }
  for (const p of data.propertyComplexes) add('properties',p,p.title+' · '+p.area,'property_owner')
  for (const p of data.providers) add('serviceProviders',p,p.name,'service_provider')
  for (const p of data.catalogOfferings) add('catalogOfferings',p,p.title+' · '+p.area,tracks.get(p.verticalId))
  for (const p of data.charters) add('charters',p,p.title+' · '+p.area,charterTrack(p.category))

  function activation(account: PartnerAccount) {
    const {id, userId, destinationId, track, status} = account
    const attached = byAgreement.get(id) ?? []
    const owned = byOwner.get(JSON.stringify([destinationId,track,userId])) ?? []
    const linked: PartnerListing[] = []
    const mismatched: PartnerListing[] = []
    for (const item of attached) {
      if (userId && destinationId && item.ownerId === userId && item.destinationId === destinationId && item.track === track) linked.push(item)
      else mismatched.push(item)
    }
    const listings = [...owned, ...linked]
    const milestone = firstListing(account,listings)
    const corrections = listings.filter(r => r.approvalStatus !== 'approved' && r.approvalStatus !== 'pending')
    const pending = listings.filter(r => r.approvalStatus === 'pending')
    const tasks: ActivationTask[] = []
    if (status === 'pending') tasks.push('review')
    if (status === 'approved') {
      if (mismatched.length || corrections.length) tasks.push('repair')
      if (pending.length) tasks.push('moderate')
      if (owned.some(canLink)) tasks.push('link')
      if (!listings.length && !mismatched.length) tasks.push('create')
      if (milestone.live) tasks.push('approved')
    }
    return {account, tasks, listings, milestone, mismatched, pending, corrections, appliedAt: timestamp(account)}
  }

  function transfers(account: PartnerAccount) {
    const key = JSON.stringify([account.destinationId,account.track])
    return (unassigned.get(key) ?? []).filter(r => r.ownerId !== account.userId)
  }
  return {activation, transfers}
}

export type PartnerActivation = ReturnType<ReturnType<typeof partnerInventory>['activation']>

export function activationOrder(a: PartnerActivation, b: PartnerActivation) {
  const rank = (item: PartnerActivation) => item.account.status === 'pending' ? 0 :
    item.account.status !== 'approved' ? 4 : !item.milestone.live ? 1 : item.tasks.length > 1 ? 2 : 3
  return rank(a) - rank(b) ||
    (a.appliedAt ?? Infinity) - (b.appliedAt ?? Infinity) || a.account.id.localeCompare(b.account.id)
}
