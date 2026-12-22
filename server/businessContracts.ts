import type { Express } from 'express';
import {
  FieldPath,
  FieldValue,
  type Firestore,
  type DocumentData,
} from 'firebase-admin/firestore';
import { isLedgerAdmin, ledgerDb, requireUser } from './ledger';
import { clientIp, createRateLimiter } from './security';
import {
  contractModes,
  contractSources,
  type BusinessContract,
  type ContractDraft,
} from '../src/domain/businessContracts';

type User = { uid: string; email?: string };
class ContractError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
function check(
  ok: unknown,
  why = 'Проверьте поля договора.',
  code = 400,
): asserts ok {
  if (!ok) throw new ContractError(code, why);
}
const id = (v: unknown): v is string =>
  typeof v === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(v);
const validDate = (v: string) =>
  typeof v === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(v) &&
  Number.isFinite(Date.parse(v)) &&
  new Date(v).toISOString().startsWith(v);
function text(v: unknown, max: number) {
  check(typeof v === 'string' && v.trim() && v.length <= max);
  return v.trim();
}
function assetTitle(d: DocumentData) {
  return (
    [d.titleRu, d.title, d.name]
      .find((v) => typeof v === 'string' && v.trim())
      ?.slice(0, 240) ?? 'Без названия'
  );
}
const fields =
  'id revision assetSource assetId destinationId mode partnerId counterparty start end rateBps reference terms'.split(
    ' ',
  );
function parse(d: ContractDraft): ContractDraft {
  check(
    d &&
      Object.keys(d).every((k) => fields.includes(k)) &&
      id(d.id) &&
      id(d.assetId) &&
      id(d.destinationId),
  );
  check(
    Number.isSafeInteger(d.revision) &&
      d.revision >= 0 &&
      typeof d.assetSource === 'string' &&
      Object.hasOwn(contractSources, d.assetSource),
  );
  check(
    typeof d.mode === 'string' &&
      Object.hasOwn(contractModes, d.mode) &&
      (d.partnerId === null || id(d.partnerId)),
  );
  check(
    validDate(d.start) && validDate(d.end) && d.start <= d.end,
    'Проверьте даты начала и окончания договора.',
  );
  check(
    Number.isSafeInteger(d.rateBps) && d.rateBps >= 0 && d.rateBps <= 10000,
    'Ставка должна быть от 0 до 100%.',
  );
  return {
    ...d,
    terms: text(d.terms, 2400),
    reference: text(d.reference, 120),
    counterparty: text(d.counterparty, 180),
  };
}
const collection = 'businessContracts';
export async function writeContract(
  db: Firestore,
  user: User,
  body: { action: 'save' | 'void'; draft: ContractDraft; reason?: string },
) {
  const draft = parse(body.draft);
  const reason =
    body.action === 'void' || draft.revision
      ? text(body.reason, 350)
      : 'Регистрация';
  const ref = db.doc(collection + '/' + draft.id);
  return db.runTransaction(async (tx) => {
    check(await isLedgerAdmin(user, tx), 'Недостаточно прав.', 403);
    const prev = (await tx.get(ref)).data() as BusinessContract | undefined;
    check(
      (prev?.revision ?? 0) === draft.revision &&
        (!prev ||
          (prev.state === 'active' &&
            prev.assetSource === draft.assetSource &&
            prev.assetId === draft.assetId &&
            prev.destinationId === draft.destinationId)),
      'Карточка уже изменилась. Обновите список.',
      409,
    );
    const key = draft.assetSource + '_' + draft.assetId;
    // Serialize *all* changes to a listing, including concurrent first inserts with different document IDs.
    const lock = db.doc('businessContractLocks/' + key);
    await tx.get(lock);
    const meta = {
      updatedBy: user.uid,
      updatedAt: new Date().toISOString(),
      reason,
      revision: draft.revision + 1,
    };
    let next: BusinessContract;
    if (body.action === 'void') {
      check(prev, 'Нет такого договора.', 404);
      next = { ...prev, ...meta, state: 'void' };
    } else {
      check(body.action === 'save');
      const asset = (
        await tx.get(db.doc(draft.assetSource + '/' + draft.assetId))
      ).data();
      check(
        asset &&
          asset.destinationId === draft.destinationId &&
          id(asset.ownerId) &&
          (!prev || prev.ownerId === asset.ownerId),
        'Объект или его владелец изменился. Проверьте привязку.',
        409,
      );
      check(
        !asset.partnerId || asset.partnerId === draft.partnerId,
        'Укажите партнёра из карточки объекта.',
      );
      if (draft.partnerId) {
        const p = (
          await tx.get(db.doc('partnerAccounts/' + draft.partnerId))
        ).data();
        check(
          p?.status === 'approved' &&
            p.destinationId === draft.destinationId &&
            p.userId === asset.ownerId,
          'Проверьте статус, регион и владельца учётной записи партнёра.',
        );
      }
      const intervals = await tx.get(
        db
          .collection(collection)
          .where('assetId', '==', draft.assetId)
          .select('assetSource', 'state', 'start', 'end'),
      );
      for (const d of intervals.docs) {
        if (
          d.id === draft.id ||
          d.get('assetSource') !== draft.assetSource ||
          d.get('state') === 'void'
        )
          continue;
        check(
          d.get('end') < draft.start || d.get('start') > draft.end,
          'На эти даты уже есть договор по этой записи. Дата окончания входит в срок.',
          409,
        );
      }
      next = {
        ...draft,
        ...meta,
        state: 'active',
        ownerId: asset.ownerId,
        title: assetTitle(asset),
      };
    }
    tx.set(lock, { version: FieldValue.increment(1) });
    tx.create(ref.collection('versions').doc(String(next.revision)), next);
    tx.set(ref, next);
    return next;
  });
}
const pageSize = 40;
export function registerBusinessContracts(app: Express) {
  app.post(
    '/api/admin/contracts',
    createRateLimiter({ windowMs: 60000, max: () => 120, key: clientIp }),
    async (req, res) => {
      res.set('Cache-Control', 'private, no-store');
      try {
        const db = ledgerDb();
        if (!db) return res.sendStatus(503);
        const actor = await requireUser(req);
        if (!actor) return res.sendStatus(401);
        check(await isLedgerAdmin(actor), 'Недостаточно прав.', 403);
        const { action, destinationId, assetSource, cursor, contractId } =
          req.body ?? {};
        if (action === 'save' || action === 'void')
          return res.json({ record: await writeContract(db, actor, req.body) });
        check(id(destinationId));
        if (action === 'history') {
          check(id(contractId) && (!cursor || Number.isSafeInteger(cursor)));
          const ref = db.doc(collection + '/' + contractId);
          check(
            (await ref.get()).get('destinationId') === destinationId,
            'Договор не найден.',
            404,
          );
          const q = ref
            .collection('versions')
            .orderBy('revision', 'desc')
            .limit(pageSize + 1);
          const docs = (await (cursor ? q.startAfter(cursor) : q).get()).docs;
          return res.json({
            rows: docs.slice(0, pageSize).map((d) => d.data()),
            cursor:
              docs.length > pageSize
                ? docs[pageSize - 1].get('revision')
                : null,
          });
        }
        check(
          action === 'list' ||
            (action === 'assets' &&
              typeof assetSource === 'string' &&
              Object.hasOwn(contractSources, assetSource)),
        );
        check(cursor == null || id(cursor));
        const q = db
          .collection(action === 'list' ? collection : assetSource)
          .where('destinationId', '==', destinationId)
          .orderBy(FieldPath.documentId())
          .limit(pageSize + 1);
        const source =
          action === 'assets'
            ? q.select('titleRu', 'title', 'name', 'ownerId', 'partnerId')
            : q;
        const docs = (await (cursor ? source.startAfter(cursor) : source).get())
          .docs;
        return res.json({
          rows: docs
            .slice(0, pageSize)
            .map((d) =>
              action === 'list'
                ? d.data()
                : {
                    id: d.id,
                    title: assetTitle(d.data()),
                    ownerId: d.get('ownerId') ?? '',
                    partnerId: d.get('partnerId') ?? null,
                  },
            ),
          cursor: docs.length > pageSize ? docs[pageSize - 1].id : null,
        });
      } catch (e) {
        if (e instanceof ContractError)
          return res.status(e.status).json({ error: e.message });
        return res
          .status(503)
          .json({
            error:
              'Нет подтверждения от сервера. Обновите список перед повторной попыткой.',
          });
      }
    },
  );
}
