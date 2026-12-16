import type { Timestamp } from 'firebase/firestore'
import { validDay } from './managedStock'

export type EvidenceScope = {
  source: 'properties' | 'serviceProviders' | 'catalogOfferings' | 'charters'
  mode: 'rent' | 'sale' | 'offer'
  listingId: string
  destinationId: string
  ownerId: string
  partnerId: string
  listingUpdatedAt?: Timestamp
}
export type EvidenceDraft = {
  sourceRef: string
  verifiedOn: string
  responsible: string
  permission: 'confirmed' | 'unknown' | 'revoked'
  permissionRef: string
  validUntil: string
  reviewBy: string
}
export type EvidenceRecord = EvidenceScope & EvidenceDraft & {
  rev: number
  editor: string
  event: string
  updated: Timestamp
}

export const evidenceId = (s: EvidenceScope) => [s.source,s.mode,s.destinationId,s.listingId].join('~')

export function sameEvidenceScope(a: EvidenceScope, b: EvidenceScope) {
  return evidenceId(a) === evidenceId(b) && a.ownerId === b.ownerId && a.partnerId === b.partnerId &&
    !!a.listingUpdatedAt && !!b.listingUpdatedAt && a.listingUpdatedAt.isEqual(b.listingUpdatedAt)
}

export function evidenceDraft(value?: EvidenceDraft): EvidenceDraft {
  return {
    sourceRef: value?.sourceRef.trim() ?? '',
    responsible: value?.responsible.trim() ?? '',
    verifiedOn: value?.verifiedOn ?? '',
    reviewBy: value?.reviewBy ?? '',
    permission: value?.permission ?? 'unknown',
    permissionRef: value?.permissionRef.trim() ?? '',
    validUntil: value?.validUntil ?? '',
  }
}

export function validEvidence(d: EvidenceDraft, today: string) {
  return d.sourceRef.trim().length >= 3 && d.sourceRef.length <= 300 &&
    !!d.responsible.trim() && d.responsible.length <= 100 &&
    validDay(d.verifiedOn) && d.verifiedOn <= today &&
    validDay(d.reviewBy) && d.reviewBy >= d.verifiedOn &&
    ['confirmed','unknown','revoked'].includes(d.permission) && d.permissionRef.length <= 300 &&
    (d.permission === 'unknown' || d.permissionRef.trim().length >= 3) &&
    (!d.validUntil || validDay(d.validUntil))
}

// An unchanged submission is not a new check. A change of listing version
// is a new review even if the underlying documents are still the same.
export function unchangedEvidence(scope: EvidenceScope, record: EvidenceRecord | undefined, draft: EvidenceDraft) {
  return !!record && sameEvidenceScope(scope,record) &&
    JSON.stringify(evidenceDraft(record)) === JSON.stringify(evidenceDraft(draft))
}

export type EvidenceProblem = 'missing' | 'changed' | 'invalid' | 'due' | 'unknown' | 'revoked' | 'expired'
export function evidenceProblems(scope: EvidenceScope, record: EvidenceRecord | undefined, today: string): EvidenceProblem[] {
  if (!record) return ['missing']
  if (!sameEvidenceScope(scope,record)) return ['changed']
  if (!validEvidence(record,today)) return ['invalid']
  const issues: EvidenceProblem[] = []
  if (record.reviewBy <= today) issues.push('due')
  if (record.permission !== 'confirmed') issues.push(record.permission)
  else if (record.validUntil && record.validUntil < today) issues.push('expired')
  return issues
}
