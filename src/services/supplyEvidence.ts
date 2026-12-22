import {
  collection, doc, getDocsFromServer, limit, orderBy, query, runTransaction, serverTimestamp,
  where, type Firestore,
} from 'firebase/firestore'
import { destinationDay } from '../domain/destinationClock'
import {
  evidenceDraft, evidenceId, sameEvidenceScope, unchangedEvidence, validEvidence,
  type EvidenceDraft, type EvidenceRecord, type EvidenceScope,
} from '../domain/supplyEvidence'

export async function loadEvidence(db: Firestore, region: string) {
  const records = await getDocsFromServer(query(collection(db,'supplyEvidence'), where('destinationId','==',region)))
  return new Map(records.docs.map(d => [d.id, d.data() as EvidenceRecord]))
}

export async function recentEvidence(db: Firestore, scope: EvidenceScope) {
  const history = collection(db,'supplyEvidence',evidenceId(scope),'history')
  const records = await getDocsFromServer(query(history,orderBy('rev','desc'),limit(10)))
  return records.docs.map(d => d.data() as EvidenceRecord)
}

export async function saveEvidence(
  db: Firestore, editor: string, scope: EvidenceScope, input: EvidenceDraft, expectedRevision: number,
) {
  const draft = evidenceDraft(input)
  if (!editor || !scope.listingUpdatedAt || !scope.ownerId || !validEvidence(draft,destinationDay(scope.destinationId)))
    throw Error('invalid')
  const ref = doc(db,'supplyEvidence',evidenceId(scope))
  const history = doc(collection(ref,'history'))
  await runTransaction(db, async tx => {
    const [previous,listing] = await Promise.all([tx.get(ref),tx.get(doc(db,scope.source,scope.listingId))])
    const row = listing.data()
    if ((previous.get('rev') ?? 0) !== expectedRevision || !row || !['approved','pending'].includes(row.approvalStatus) ||
        !sameEvidenceScope(scope, { ...scope, listingId:row.id, destinationId:row.destinationId,
          ownerId:row.ownerId, partnerId:row.partnerId??'', listingUpdatedAt:row.updatedAt }) ||
        (scope.source==='properties' && !row.dealModes?.some((m:string)=>m.startsWith(scope.mode==='rent'?'rent_':'buy_'))))
      throw Error('stale')
    if (unchangedEvidence(scope,previous.data() as EvidenceRecord | undefined,draft)) throw Error('unchanged')
    const record = { ...scope, ...draft, editor, rev: expectedRevision+1, event:history.id, updated:serverTimestamp() }
    tx.set(ref,record)
    tx.set(history,record)
  })
}
