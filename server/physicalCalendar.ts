import { createHash } from 'node:crypto';
import {
  FieldValue,
  type Firestore,
  type Transaction,
} from 'firebase-admin/firestore';
import { isDemoDocument } from '../src/data/seedPaths';

type Kind = 'unit' | 'vehicle' | 'yacht' | 'slot';
type Member = {
  source: string;
  listingId: string;
  unitId?: string;
  resourceId?: string;
};
type Bound = Member & {
  ownerId: string;
  pool?: string;
  capacity?: number;
  table?: boolean;
};
type Group = {
  kind: Kind;
  assetId: string;
  propertyId?: string;
  destinationId: string;
  members: Bound[];
};
const hash = (...parts: unknown[]) =>
  createHash('sha256').update(JSON.stringify(parts)).digest('hex');
const valid = (s: unknown): s is string =>
  typeof s === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(s);
function check(ok: unknown): asserts ok {
  if (!ok) throw new Error('Calendar binding unavailable');
}
const sourceOf = (m: Member) =>
  m.source === 'mobility' ? 'catalogOfferings' : m.source;
export function dayLink(db: Firestore, listingId: string, unitId?: string) {
  return db
    .collection('physicalCalendarLinks')
    .doc(listingId)
    .collection('targets')
    .doc(unitId ? 'unit_' + unitId : 'listing');
}
const slotLink = (db: Firestore, pool: string, resourceId: string) =>
  db.collection('physicalSlotLinks').doc(hash(pool, resourceId));
const memberKey = (m: Member) =>
  hash(m.source, m.listingId, m.unitId, m.resourceId);

async function verifyUnit(db: Firestore, tx: Transaction, g: Group) {
  const project = db.collection('properties').doc(g.propertyId!);
  const [property, unit, link] = await tx.getAll(
    project,
    project.collection('units').doc(g.assetId),
    db.collection('projectLinkKeys').doc(g.propertyId!),
  );
  check(
    property.get('destinationId') === g.destinationId &&
      unit.get('propertyId') === g.propertyId &&
      unit.get('status') === 'available',
  );
  if (link.exists) {
    const guide = await tx.get(
      db.collection('projectLinks').doc(link.get('guideId')),
    );
    check(
      guide.get('propertyId') === g.propertyId &&
        guide.get('completed') === true,
    );
  }
}

// Admin lookup returns just enough to extend the existing group.
export async function calendarMembers(
  db: Firestore,
  input: Pick<Group, 'kind' | 'assetId' | 'propertyId'>,
) {
  const { kind, propertyId, assetId } = input;
  check(
    valid(assetId) &&
      ['unit', 'vehicle', 'yacht', 'slot'].includes(kind) &&
      (kind === 'unit' ? valid(propertyId) : propertyId === undefined),
  );
  const calendar = (
    await db
      .collection('physicalCalendars')
      .doc(hash(kind, propertyId, assetId))
      .get()
  ).data() as Group | undefined;
  return {
    members:
      calendar?.members.map(({ source, listingId, unitId, resourceId }) => ({
        source,
        listingId,
        unitId,
        resourceId,
      })) ?? [],
  };
}

// Append only. Moving or deleting a mapping with live reservations requires a separate migration.
export async function linkCalendar(db: Firestore, uid: string, input: Group) {
  const { kind, assetId, propertyId, members } = input;
  check(
    valid(assetId) &&
      ['unit', 'vehicle', 'yacht', 'slot'].includes(kind) &&
      (kind === 'unit' ? valid(propertyId) : propertyId === undefined) &&
      Array.isArray(members) &&
      members.length >= 2 &&
      members.length <= 12,
  );
  const group = db
    .collection('physicalCalendars')
    .doc(hash(kind, propertyId, assetId));
  return db.runTransaction(async (tx) => {
    const old = (await tx.get(group)).data() as Group | undefined;
    const bindings: Bound[] = [];
    const links = [];
    let destinationId = '';
    for (const m of members) {
      const { source, listingId, unitId, resourceId } = m;
      check(
        valid(listingId) &&
          !isDemoDocument(sourceOf(m), listingId) &&
          (source === 'properties' ? valid(unitId) : unitId === undefined) &&
          (kind === 'slot' ? valid(resourceId) : resourceId === undefined),
      );
      check(
        kind === 'slot'
          ? ['catalogOfferings', 'serviceProviders'].includes(source)
          : kind === 'unit'
            ? ['properties', 'stays'].includes(source)
            : kind === 'yacht'
              ? source === 'charters'
              : ['charters', 'mobility'].includes(source),
      );
      const ref = db.collection(sourceOf(m)).doc(listingId);
      const row = (await tx.get(ref)).data();
      check(
        row &&
          valid(row.ownerId) &&
          row.approvalStatus === 'approved' &&
          valid(row.destinationId) &&
          (!destinationId || row.destinationId === destinationId),
      );
      destinationId = row.destinationId;
      const ownerId = row.ownerId;
      if (kind === 'slot') {
        const config = (
          await tx.get(
            db.collection('slotConfigs').doc(source + '_' + listingId),
          )
        ).data();
        check(
          config &&
            config.ownerId === ownerId &&
            config.destinationId === destinationId &&
            valid(config.pool),
        );
        const resource = config.resources.find(
          (r: { id: string }) => r.id === resourceId,
        );
        const table =
          source === 'catalogOfferings' && row.verticalId === 'restaurants';
        check(
          resource &&
            (!bindings.length ||
              (resource.capacity === bindings[0].capacity &&
                table === bindings[0].table)),
        );
        bindings.push({
          source,
          listingId,
          resourceId,
          ownerId,
          pool: config.pool,
          capacity: resource.capacity,
          table,
        });
        links.push(slotLink(db, config.pool, resourceId!));
      } else {
        check(!row.managedByTeam && !row.managedByInHouseTeam);
        if (source === 'charters')
          check(row.category === (kind === 'yacht' ? 'yacht' : 'car'));
        if (source === 'mobility') {
          check(valid(row.verticalId));
          check(
            (
              await tx.get(
                db.collection('catalogVerticals').doc(row.verticalId),
              )
            ).get('group') === 'mobility',
          );
        }
        if (unitId)
          check(
            (await tx.get(ref.collection('unitTypes').doc(unitId))).get(
              'availableCount',
            ) === 1,
          );
        const policy = db.collection('paymentPolicies').doc(source);
        const [base, custom] = await tx.getAll(
          policy,
          policy.collection('items').doc(listingId),
        );
        const mode =
          custom.get('ownerId') === ownerId
            ? custom.get('recipient')
            : 'inherit';
        check(
          (mode === 'inherit' ? base.get('recipient') : mode) === 'supplier',
        );
        bindings.push({
          source,
          listingId,
          ownerId,
          ...(unitId ? { unitId } : {}),
        });
        links.push(dayLink(db, listingId, unitId));
      }
    }
    check(new Set(links.map((l) => l.path)).size === links.length);
    const next: Group = {
      kind,
      assetId,
      destinationId,
      members: bindings,
      ...(propertyId ? { propertyId } : {}),
    };
    if (kind === 'unit') await verifyUnit(db, tx, next);
    if (old)
      check(
        old.destinationId === destinationId &&
          old.members.every((o) =>
            bindings.some(
              (b) =>
                memberKey(b) === memberKey(o) &&
                o.ownerId === b.ownerId &&
                o.pool === b.pool &&
                o.capacity === b.capacity &&
                o.table === b.table,
            ),
          ),
      );
    const saved = await tx.getAll(...links);
    for (const link of saved)
      check(!link.exists || link.get('group') === group.id);
    for (const link of saved)
      if (!link.exists) {
        if (kind !== 'slot')
          tx.set(link.ref.parent.parent!, { linked: true }, { merge: true });
        tx.create(link.ref, { group: group.id });
      }
    tx.set(
      group,
      { ...next, updatedBy: uid, updatedAt: FieldValue.serverTimestamp() },
      { merge: true },
    );
    tx.create(db.collection('auditLog').doc(), {
      action: 'physical_calendar_linked',
      by: uid,
      calendarId: group.id,
      members: bindings,
      at: FieldValue.serverTimestamp(),
    });
    return { calendarId: group.id, count: members.length };
  });
}

export async function dayGroup(
  db: Firestore,
  tx: Transaction,
  m: Member,
  ownerId: string,
  destinationId: string,
) {
  const link = await tx.get(dayLink(db, m.listingId, m.unitId));
  if (!link.exists) return;
  const ref = db.collection('physicalCalendars').doc(link.get('group'));
  const g = (await tx.get(ref)).data() as Group;
  check(
    g &&
      g.kind !== 'slot' &&
      g.destinationId === destinationId &&
      g.members.some(
        (p) => memberKey(p) === memberKey(m) && p.ownerId === ownerId,
      ),
  );
  if (g.kind === 'unit') await verifyUnit(db, tx, g);
  return { ref, members: g.members };
}

export async function slotGroup(
  db: Firestore,
  tx: Transaction,
  pool: string,
  resourceId: string,
  capacity: number,
  table: boolean,
) {
  const link = await tx.get(slotLink(db, pool, resourceId));
  if (!link.exists) return;
  const ref = db.collection('physicalCalendars').doc(link.get('group'));
  const g = (await tx.get(ref)).data() as Group;
  check(
    g?.kind === 'slot' &&
      g.members.some(
        (m) =>
          m.pool === pool &&
          m.resourceId === resourceId &&
          m.capacity === capacity &&
          m.table === table,
      ),
  );
  return { ref, members: g.members };
}
