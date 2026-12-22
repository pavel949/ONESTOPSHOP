import type {CustomerEnquiry} from '../types'
import {validDeparturePreference, validExperienceDate} from './experiencePreferences'

export type ExperienceRates = {
  route: string
  adultCents: number
  childCents: number
  expires: string
}
export type ExperienceProposal = ExperienceRates & {
  version: number
  totalCents: number
  acceptedAt?: string
}

// Tour catalogue amounts are in USD. Never infer a child fare or a party
// split from a message or accept a caller's precomputed total.
export function fareCents(value:string) {
  const match = /^(\d{1,7})(?:[.,](\d{1,2}))?$/.exec(value.trim())
  if (!match) return
  return Number(match[1]) * 100 + Number((match[2] || '').padEnd(2,'0'))
}

export const fareText = (cents:number) => (cents / 100).toFixed(2) + ' USD'

export function proposalTotal(guests:number, children:number, adultCents:number, childCents:number) {
  if (!Number.isInteger(guests) || guests < 1 || guests > 100 ||
      !Number.isInteger(children) || children < 0 || children >= guests ||
      !Number.isSafeInteger(adultCents) || adultCents <= 0 || adultCents > 100_000_000 ||
      !Number.isSafeInteger(childCents) || childCents < 0 || childCents > 100_000_000 ||
      (!children && childCents !== 0)) return
  return (guests - children) * adultCents + children * childCents
}

type RequestRow = Pick<CustomerEnquiry, 'experienceParty' | 'guests' | 'checkInDate' | 'destinationId'>

export function validProposalWindow(row:RequestRow, expires:string, now = new Date()) {
  return !!row.checkInDate && typeof row.experienceParty?.departure === 'string' &&
    validDeparturePreference(row.checkInDate, row.experienceParty.departure, row.destinationId, now) &&
    typeof expires === 'string' && expires <= row.checkInDate && validExperienceDate(expires, row.destinationId, now)
}

export function experienceProposal(row:RequestRow, rates:ExperienceRates, version:number, now = new Date()):ExperienceProposal | undefined {
  if (!row.experienceParty || !rates || typeof rates.route !== 'string' || !rates.route.trim() ||
      rates.route.length > 300 || !validProposalWindow(row,rates.expires,now)) return
  const totalCents = proposalTotal(row.guests, row.experienceParty.children, rates.adultCents, rates.childCents)
  if (!totalCents) return
  return {route:rates.route.trim(), adultCents:rates.adultCents, childCents:rates.childCents,
    expires:rates.expires, totalCents, version}
}
