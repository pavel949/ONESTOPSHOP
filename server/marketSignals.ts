import type { SupplyLane } from '../src/domain/supplyIntent';
import {onboardingSide, onboardingProps, type OnboardingKind} from '../src/domain/onboardingSignals';
import {bridgeVisits, rentToBuy, type JourneyRecord} from '../src/domain/rentToBuy';
import {shopTotals} from '../src/domain/storefrontSignals';
import type { Express } from 'express';
import { type Firestore, Timestamp } from 'firebase-admin/firestore';
import {
  isPlatformOwner,
  requireUser,
  ledgerDb,
} from './ledger';
import { createRateLimiter, clientIp } from './security';
import { isDemoDocument } from '../src/data/seedPaths';
type Signal = {
  name: string;
  sessionId?: string;
  props?: Record<string, unknown>;
};
const channels = [
  'google',
  'instagram',
  'facebook',
  'line',
  'telegram',
  'partner',
  'other',
  'organic',
];
export function signals(rows: Signal[], destination: string) {
  const sessions = new Map<
    string,
    {
      origin: string;
      search: boolean;
      zero: boolean;
      enquiry: boolean;
      contact: boolean;
      order: boolean;
      partner: boolean;
      applied: boolean;
    }
  >();
  for (const e of rows) {
    const p = e.props;
    if (!p || p.destination !== destination || !e.sessionId) continue;
    if (!sessions.has(e.sessionId)) {
      if (
        e.name !== 'tab_view' ||
        ![
          'home',
          'stays',
          'services',
          'experiences',
          'investments',
          'situations',
          'transport',
          'mobility',
          'become-partner',
          'relocation',
          'trip',
        ].includes(String(p.tab))
      )
        continue;
      sessions.set(e.sessionId, {
        origin: channels.includes(String(p.origin))
          ? String(p.origin)
          : 'organic',
        search: false,
        zero: false,
        enquiry: false,
        contact: false,
        order: false,
        partner: false,
        applied: false,
      });
    }
    const s = sessions.get(e.sessionId)!;
    if (e.name === 'search_submit') {
      s.search = true;
      s.zero ||= p.results === 0;
    }
    if (e.name === 'enquiry_submit') s.enquiry = true;
    if (e.name === 'contact_click') s.contact = true;
    if (e.name === 'order_submit') s.order = true;
    if (e.name === 'partner_submit') s.applied = true;
    if (e.name === 'tab_view' && p.tab === 'become-partner') s.partner = true;
  }
  const all = Array.from(sessions.values());
  return {
    visits: all.length,
    search: all.filter((s) => s.search).length,
    zero: all.filter((s) => s.zero).length,
    contact: all.filter((s) => s.contact).length,
    enquiries: all.filter((s) => s.enquiry).length,
    orders: all.filter((s) => s.order).length,
    partner: all.filter((s) => s.partner).length,
    applied: all.filter((s) => s.applied && s.partner).length,
    channels: channels
      .map((origin) => {
        const a = all.filter((s) => s.origin === origin);
        return {
          origin,
          visits: a.length,
          requests: a.filter((s) => s.enquiry || s.order).length,
        };
      })
      .filter((s) => s.visits),
  };
}
// Events arrive in server timestamp order. Count the first explicit choice per
// side, destination and session. A submission before that choice cannot qualify.
export function onboardingTotals(rows: Signal[], destination: string) {
  const sessions = new Map<string, {
    kind: OnboardingKind;
    channel?: SupplyLane;
    auth_gate: boolean;
    resume: boolean;
    blocked: boolean;
    submitted: boolean;
  }>();
  for (const { sessionId, name, props } of rows) {
    if (!sessionId || props?.destination !== destination) continue;
    if (name === 'onboarding') {
      const event = onboardingProps(props);
      if (!event) continue;
      const key = onboardingSide(event.kind) + ':' + sessionId;
      const prior = sessions.get(key);
      if (!prior && event.value === 'intent') {
        sessions.set(key, {kind: event.kind, channel: event.channel, auth_gate: false, resume: false, blocked: false, submitted: false});
      } else if (prior && !prior.submitted && event.value !== 'intent') {
        prior[event.value] = true;
      }
      continue;
    }
    if (name !== 'partner_submit' && name !== 'order_submit' && name !== 'enquiry_submit') continue;
    const session = sessions.get((name === 'partner_submit' ? 'supply:' : 'demand:') + sessionId);
    if (session) session.submitted = true;
  }
  const totals = () => ({started: 0, authGate: 0, resumed: 0, blocked: 0, submitted: 0});
  const sides = {demand: totals(), supply: totals()};
  const choices = new Map<string, ReturnType<typeof totals> & {
    kind: OnboardingKind;
    channel?: SupplyLane;
  }>();
  for (const session of sessions.values()) {
    const { kind, channel } = session;
    const key = kind + ':' + (channel || '');
    const byChoice = choices.get(key) ?? {kind, channel, ...totals()};
    choices.set(key, byChoice);
    for (const row of [byChoice, sides[onboardingSide(session.kind)]]) {
      row.started++;
      if (session.auth_gate) row.authGate++;
      if (session.resume) row.resumed++;
      if (session.blocked) row.blocked++;
      if (session.submitted) row.submitted++;
    }
  }
  return {
    ...sides,
    choices: Array.from(choices.values())
      .sort((a,b) => b.started - a.started || a.kind.localeCompare(b.kind)),
  };
}
export async function marketSnapshot(
  db: Firestore,
  destination: string,
  days: number,
) {
  const start = Date.now() - days * 86400000;
  return db.runTransaction(
    async (tx) => {
      const events = await tx.get(
        db
          .collection('analyticsEvents')
          .where('at', '>=', Timestamp.fromMillis(start))
          .orderBy('at')
          .select(
            'name',
            'sessionId',
            'props.destination',
            'props.origin',
            'props.results',
            'props.tab','props.storefront',
            'props.kind', 'props.value', 'props.channel',
          )
          .limit(20001),
      );
      if (events.size > 20000) throw Error('limit');
      const rows = events.docs.map((d) => d.data() as Signal);
      const traffic = signals(rows, destination);
      const sales: JourneyRecord[] = [];
      const names = [
        'stays',
        'properties',
        'charters',
        'serviceProviders',
        'catalogOfferings',
        'partnerAccounts',
        'bookings',
        'serviceTickets',
        'directOrders',
        'enquiries',
        'investmentInquiries',
        'deals',
      ];
      const groups = await Promise.all(
        names.map(async (source) => {
          const snap = await tx.get(
            db
              .collection(source)
              .where('destinationId', '==', destination)
              .select(
                'approvalStatus',
                'status',
                'directOrderId',
                'createdAt',
                'ownerId',
                'userId',
                'clientPhone', 'enquiryType', 'checkInDate', 'verticalKey', 'stage',
              )
              .limit(5001),
          );
          if (snap.size > 5000) throw Error('limit');
          if (['bookings', 'enquiries', 'investmentInquiries', 'deals'].includes(source)) {
            // The calendar copy of a direct order still proves a stay, so it is read before copies are dropped.
            for (const d of snap.docs) {
              if (isDemoDocument(source, d.id)) continue;
              const v = d.get('createdAt');
              sales.push({
                ...d.data(),
                source,
                at: (typeof v === 'string' ? Date.parse(v) : v?.toMillis?.()) || 0,
              } as JourneyRecord);
            }
          }
          const docs = snap.docs.filter(
            (d) => !isDemoDocument(source, d.id) && !d.get('directOrderId'),
          );
          const fresh = docs.filter((d) => {
            const v = d.get('createdAt');
            return (
              (typeof v === 'string' ? Date.parse(v) : v?.toMillis?.()) >= start
            );
          });
          const approved = docs.filter(
            (d) =>
              d.get('approvalStatus') === 'approved' ||
              d.get('status') === 'approved',
          );
          return {
            source,
            approved: approved.length,
            pending: docs.filter(
              (d) =>
                d.get('approvalStatus') === 'pending' ||
                d.get('status') === 'pending',
            ).length,
            owners: new Set(
              approved
                .map((d) => d.get('ownerId') || d.get('userId'))
                .filter(Boolean),
            ).size,
            created: fresh.length,
            completed: fresh.filter(
              (d) =>
                d.get('status') ===
                (source === 'directOrders' ? 'approved' : 'completed'),
            ).length,
            cancelled: fresh.filter((d) =>
              ['cancelled', 'refunded'].includes(d.get('status')),
            ).length,
          };
        }),
      );
      return {
        traffic,
        onboarding: onboardingTotals(rows, destination),
        storefronts: shopTotals(rows, destination),
        // Purchase records feed the rent-to-buy measure; they are not marketplace orders.
        groups: groups.filter(g => g.source !== 'investmentInquiries' && g.source !== 'deals'),
        rentToBuy: {...rentToBuy(sales, start), ...bridgeVisits(rows, destination)},
        asOf: events.readTime.toDate().toISOString(),
      };
    },
    { readOnly: true },
  );
}
export function registerMarketSignals(app: Express) {
  app.get(
    '/api/owner/market-signals',
    createRateLimiter({ windowMs: 60000, max: () => 10, key: clientIp }),
    async (req, res) => {
      res.set('Cache-Control', 'private, no-store');
      try {
        const db = ledgerDb();
        if (!db) return res.sendStatus(503);
        const user = await requireUser(req);
        if (!user) return res.sendStatus(401);
        if (
          !(await isPlatformOwner(user))
        )
          return res.sendStatus(403);
        const days = Number(req.query.days),
          d = req.query.destination;
        if (
          typeof d !== 'string' ||
          !/^[-a-zA-Z0-9_]{1,128}$/.test(d) ||
          ![7, 30, 90].includes(days)
        )
          return res.sendStatus(400);
        return res.json(await marketSnapshot(db, d, days));
      } catch {
        return res.sendStatus(503);
      }
    },
  );
}
