import type { ConstructionStage, Deal, DealStage, DealStageEntry, PhysicalUnit, ProjectPhase, ProjectUpdate } from '../types';

/** Order of a normal purchase. 'lost' is outside the line: any open deal can fall out. */
export const DEAL_STAGES: DealStage[] = ['inquiry', 'viewing', 'reserved', 'contract', 'paying', 'handover', 'closed'];

export const DEAL_STAGE_LABEL: Record<DealStage, { ru: string; en: string }> = {
  inquiry: { ru: 'Заявка', en: 'Enquiry' },
  viewing: { ru: 'Просмотр', en: 'Viewing' },
  reserved: { ru: 'Резерв', en: 'Reserved' },
  contract: { ru: 'Договор', en: 'Contract' },
  paying: { ru: 'Оплата по плану', en: 'Paying' },
  handover: { ru: 'Передача', en: 'Handover' },
  closed: { ru: 'Закрыта', en: 'Closed' },
  lost: { ru: 'Отказ', en: 'Lost' },
};

export function isOpenDeal(stage: DealStage): boolean {
  return stage !== 'closed' && stage !== 'lost';
}

/** Stages a deal may move to from `from`: one step forward (or a skip ahead), never back, 'lost' while open. */
export function nextDealStages(from: DealStage): DealStage[] {
  if (!isOpenDeal(from)) return [];
  const i = DEAL_STAGES.indexOf(from);
  return [...DEAL_STAGES.slice(i + 1), 'lost'];
}

export function canMoveDeal(from: DealStage, to: DealStage): boolean {
  return nextDealStages(from).includes(to);
}

export function advanceDeal(deal: Deal, to: DealStage, by: string, at: string): Deal {
  if (!canMoveDeal(deal.stage, to)) {
    throw new Error(`Deal cannot move from ${deal.stage} to ${to}`);
  }
  const entry: DealStageEntry = { stage: to, at, by };
  return { ...deal, stage: to, stageHistory: [...deal.stageHistory, entry] };
}

/** Deal states that still hold a unit: nobody else may reserve it. */
export function dealHoldsUnit(stage: DealStage): boolean {
  return stage === 'reserved' || stage === 'contract' || stage === 'paying' || stage === 'handover';
}

const STAGE_RANK: Record<ConstructionStage, number> = {
  presale: 0,
  foundation: 1,
  structure: 2,
  finishing: 3,
  handover_ready: 4,
};

export function constructionRank(stage: ConstructionStage): number {
  return STAGE_RANK[stage];
}

export interface ProjectStatus {
  /** 'offplan' while any phase is still building, 'ready' when all are handed over, 'unknown' with no data. */
  kind: 'offplan' | 'ready' | 'unknown';
  /** Least advanced phase: the project is only as far along as its slowest phase. */
  stage?: ConstructionStage;
  /** Latest handover quarter among phases still under construction, e.g. "Q3 2027". */
  handoverQuarter?: string;
  progressPct?: number;
}

/** "Q3 2027" -> 2027.3 for ordering; unknown formats sort last. */
function quarterKey(q: string): number {
  const m = /Q([1-4])\s*(\d{4})/i.exec(q);
  return m ? Number(m[2]) + Number(m[1]) / 10 : Infinity;
}

/**
 * One status for the whole project from its phases and its progress feed.
 * The feed's newest `progressPct` wins; without it the stage gives a coarse figure.
 */
export function deriveProjectStatus(phases: ProjectPhase[], updates: ProjectUpdate[] = []): ProjectStatus {
  if (!phases.length) return { kind: 'unknown' };
  const slowest = phases.reduce((a, b) => (constructionRank(b.constructionStage) < constructionRank(a.constructionStage) ? b : a));
  const building = phases.filter((p) => p.constructionStage !== 'handover_ready');
  const kind = building.length ? 'offplan' : 'ready';
  const quarters = building.map((p) => p.handoverQuarter).filter((q): q is string => !!q);
  const handoverQuarter = quarters.length ? quarters.reduce((a, b) => (quarterKey(b) > quarterKey(a) ? b : a)) : undefined;
  const newest = [...updates]
    .filter((u) => typeof u.progressPct === 'number')
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  const coarse = [0, 15, 45, 80, 100][constructionRank(slowest.constructionStage)];
  return {
    kind,
    stage: slowest.constructionStage,
    handoverQuarter,
    progressPct: kind === 'ready' ? 100 : newest?.progressPct ?? coarse,
  };
}

/** Units still free to sell, counted from the units themselves instead of a hand-typed number. */
export function unitsLeft(units: PhysicalUnit[], phaseId?: string): number {
  return units.filter((u) => (!phaseId || u.phaseId === phaseId) && u.status === 'available' && u.offers.some((o) => o.mode === 'sale')).length;
}

export interface DealChain {
  developerId?: string;
  projectId: string;
  phaseId?: string;
  buildingId?: string;
  unitId?: string;
}

/** Fills the missing links of a chain from the unit, so a deal opened on a unit always knows its phase and building. */
export function completeChain(chain: DealChain, unit?: Pick<PhysicalUnit, 'id' | 'phaseId' | 'buildingId'>): DealChain {
  if (!unit) return chain;
  return { ...chain, unitId: chain.unitId || unit.id, phaseId: chain.phaseId || unit.phaseId, buildingId: chain.buildingId || unit.buildingId };
}

// --- Bodies written to Firestore (timestamps are added by the service) ---

const cleanId = (raw: string): string => raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
const clamp = (v: string | undefined, max: number): string => (v ?? '').trim().slice(0, max);

export interface DealInput extends DealChain {
  userId: string;
  destinationId: string;
  dealMode: Deal['dealMode'];
  projectCode?: string;
  projectTitle: string;
  ownerId: string;
  unitName?: string;
  clientName: string;
  clientEmail: string;
  clientPhone?: string;
  budgetUsd: number;
  source?: string;
  notes?: string;
  inquiryId?: string;
}

/** A new deal always starts as an 'inquiry' with one history entry; optional fields are left out when empty. */
export function buildDealBody(id: string, input: DealInput, at: string): Deal {
  const body: Deal = {
    id: cleanId(id),
    userId: cleanId(input.userId),
    destinationId: cleanId(input.destinationId),
    dealMode: input.dealMode,
    projectId: cleanId(input.projectId),
    projectTitle: clamp(input.projectTitle, 160) || 'Project',
    ownerId: cleanId(input.ownerId),
    clientName: clamp(input.clientName, 120) || 'Buyer',
    clientEmail: clamp(input.clientEmail, 160) || 'buyer@example.com',
    budgetUsd: Math.max(1, Number(input.budgetUsd) || 1),
    stage: 'inquiry',
    stageHistory: [{ stage: 'inquiry', at, by: cleanId(input.userId) }],
  };
  if (input.projectCode) body.projectCode = clamp(input.projectCode, 40);
  if (input.developerId) body.developerId = cleanId(input.developerId);
  if (input.phaseId) body.phaseId = cleanId(input.phaseId);
  if (input.buildingId) body.buildingId = cleanId(input.buildingId);
  if (input.unitId) body.unitId = cleanId(input.unitId);
  if (input.unitName) body.unitName = clamp(input.unitName, 120);
  if (input.clientPhone) body.clientPhone = clamp(input.clientPhone, 40);
  if (input.source) body.source = clamp(input.source, 60);
  if (input.notes) body.notes = clamp(input.notes, 1000);
  if (input.inquiryId) body.inquiryId = cleanId(input.inquiryId);
  return body;
}

export function buildDeveloperBody(
  input: Partial<import('../types').DeveloperProfile> & { id: string; destinationId: string; name: string }
): import('../types').DeveloperProfile {
  const num = (v: unknown, min: number, max: number, fallback: number) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
  };
  const body: import('../types').DeveloperProfile = {
    id: cleanId(input.id),
    destinationId: cleanId(input.destinationId),
    name: clamp(input.name, 120),
    foundedYear: num(input.foundedYear, 1900, 2100, new Date().getFullYear()),
    completedProjectsCount: num(input.completedProjectsCount, 0, 100000, 0),
    activeProjectsCount: num(input.activeProjectsCount, 0, 100000, 0),
    totalUnitsDelivered: num(input.totalUnitsDelivered, 0, 1000000, 0),
    avgProjectedYieldPct: num(input.avgProjectedYieldPct, 0, 100, 0),
    specialtyArea: clamp(input.specialtyArea, 120),
    ownershipFocus: clamp(input.ownershipFocus, 160),
    trackRecordSummary: clamp(input.trackRecordSummary, 600),
    trackRecordSummaryRu: clamp(input.trackRecordSummaryRu, 600),
    verifiedTier: input.verifiedTier ?? 'boutique_verified',
    warrantyYears: num(input.warrantyYears, 0, 30, 0),
    status: input.status === 'published' ? 'published' : 'draft',
  };
  if (input.website) body.website = clamp(input.website, 200);
  if (input.whatsapp) body.whatsapp = clamp(input.whatsapp, 40);
  if (input.logoUrl) body.logoUrl = clamp(input.logoUrl, 500);
  if (input.description) body.description = clamp(input.description, 2000);
  if (input.descriptionRu) body.descriptionRu = clamp(input.descriptionRu, 2000);
  return body;
}

export function buildProjectUpdateBody(
  id: string,
  propertyId: string,
  ownerId: string,
  input: { date: string; title: string; body?: string; stage?: ConstructionStage; progressPct?: number; photos?: string[] }
): ProjectUpdate {
  const out: ProjectUpdate = {
    id: cleanId(id),
    propertyId: cleanId(propertyId),
    ownerId: cleanId(ownerId),
    date: /^\d{4}-\d{2}-\d{2}$/.test(input.date) ? input.date : new Date().toISOString().slice(0, 10),
    title: clamp(input.title, 120) || 'Update',
  };
  if (input.body) out.body = clamp(input.body, 2000);
  if (input.stage) out.stage = input.stage;
  if (typeof input.progressPct === 'number' && Number.isFinite(input.progressPct)) {
    out.progressPct = Math.min(100, Math.max(0, Math.round(input.progressPct)));
  }
  if (input.photos?.length) out.photos = input.photos.slice(0, 12);
  return out;
}
