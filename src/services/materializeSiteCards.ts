import {doc, runTransaction, serverTimestamp, type Firestore} from 'firebase/firestore'
import {siteCardRecord} from '../domain/siteCards'

/** Explicit administrator action. Existing edits are never overwritten.
 * All reads precede writes; a conflicting edit forces a retry.
 * No collection other than offerEdits is touched. */
export async function materializeSiteCards(db: Firestore, ids: readonly string[], uid: string) {
  if (!uid) throw Error('admin-required')
  const unique = [...new Set(ids)]
  if (unique.length > 2000) throw Error('too-many-cards')
  const plan = unique.map(id => ({id, record: siteCardRecord(id)}))
  const skipped = plan.filter(row => !row.record).map(row => row.id)
  let created = 0, existing = 0
  for (let start = 0; start < plan.length; start += 30) {
    const group = plan.slice(start, start + 30).filter(row => row.record)
      .map(row => ({...row, ref: doc(db, 'offerEdits', row.id)}))
    if (!group.length) continue
    const count = await runTransaction(db, async tx => {
      const snapshots = await Promise.all(group.map(row => tx.get(row.ref)))
      let added = 0
      for (const [index, row] of group.entries()) {
        if (snapshots[index].exists()) continue
        tx.set(row.ref, {...row.record, id: row.id, updatedBy: uid, updatedAt: serverTimestamp()})
        added++
      }
      return added
    })
    created += count
    existing += group.length - count
  }
  return {created, existing, skipped}
}
