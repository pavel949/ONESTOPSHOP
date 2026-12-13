import {
  doc,
  collection,
  runTransaction,
  serverTimestamp,
  type Firestore,
} from 'firebase/firestore';
// The index holds references only. Acquire both identifiers in one transaction.
async function keys(data: { email?: string; phone?: string }) {
  const entries = [
    data.email?.trim().toLowerCase(),
    data.phone?.replace(/\D/g, ''),
  ];
  return Promise.all(
    entries.flatMap((v, i) =>
      v
        ? [
            crypto.subtle
              .digest('SHA-256', new TextEncoder().encode(i + ':' + v))
              .then((hash) =>
                Array.from(new Uint8Array(hash), (n) =>
                  n.toString(16).padStart(2, '0'),
                ).join(''),
              ),
          ]
        : [],
    ),
  );
}
export async function persist<T extends { rev: number }>(
  database: Firestore,
  actor: string,
  kind: 'crmCampaigns' | 'crmClients' | 'crmPipelines' | 'crmOpportunities',
  id: string,
  data: T,
) {
  const ref = doc(database, kind, id);
  const event =
    kind === 'crmOpportunities' ? doc(collection(ref, 'history')) : null;
  await runTransaction(database, async (tx) => {
    const current = await tx.get(ref);
    if ((current.data()?.rev ?? 0) !== data.rev) throw Error('conflict');
    if (kind === 'crmClients' && id.startsWith('m_')) {
      const before = await keys(current.data() ?? {});
      const after = await keys(data as { email?: string; phone?: string });
      if (!after.length)
        throw Error(
          'Проверьте контакты. Укажите телефон или электронную почту.',
        );
      const refs = [...new Set([...before, ...after])].map((key) =>
        doc(database, 'crmContactKeys', key),
      );
      const locks = await Promise.all(refs.map((r) => tx.get(r)));
      for (const lock of locks) {
        const indexRef = lock.ref;
        if (after.includes(lock.id)) {
          if (lock.exists() && lock.get('contact') !== id)
            throw Error(
              'Проверьте контакты. Телефон или почта уже используются.',
            );
          if (!lock.exists()) tx.set(indexRef, { contact: id });
        } else if (lock.get('contact') === id) tx.delete(lock.ref);
      }
    }
    const value = {
      ...data,
      rev: data.rev + 1,
      updated: serverTimestamp(),
      editor: actor,
      ...(event ? { event: event.id } : {}),
    };
    tx.set(ref, value);
    if (event) tx.set(event, value);
  });
}
