import type {
  ConstructionStage,
  ContentAttachment,
  ContentAudience,
  DealStage,
  DocumentRecord,
  DocumentType,
  ProjectOwner,
  ProjectPhase,
  ProjectPostKind,
  ProjectUpdate,
} from '../types';
import { constructionRank } from './deals';

export const POST_KINDS: ProjectPostKind[] = ['progress', 'report', 'offer', 'news', 'meeting'];

export const POST_KIND_LABEL: Record<ProjectPostKind, { ru: string; en: string }> = {
  progress: { ru: 'Ход стройки', en: 'Progress' },
  report: { ru: 'Отчёт', en: 'Report' },
  offer: { ru: 'Спецпредложение', en: 'Special offer' },
  news: { ru: 'Новость', en: 'News' },
  meeting: { ru: 'Встреча', en: 'Meeting' },
};

export const DOC_TYPES: DocumentType[] = ['brochure', 'floorplan', 'price_list', 'permit', 'report', 'contract', 'receipt', 'handover_act', 'tech_passport', 'other'];

export const DOC_TYPE_LABEL: Record<DocumentType, { ru: string; en: string }> = {
  brochure: { ru: 'Брошюра', en: 'Brochure' },
  floorplan: { ru: 'Планировка', en: 'Floor plan' },
  price_list: { ru: 'Прайс-лист', en: 'Price list' },
  permit: { ru: 'Разрешение', en: 'Permit' },
  report: { ru: 'Отчёт', en: 'Report' },
  contract: { ru: 'Договор', en: 'Contract' },
  receipt: { ru: 'Чек', en: 'Receipt' },
  handover_act: { ru: 'Акт приёмки', en: 'Handover act' },
  tech_passport: { ru: 'Техпаспорт', en: 'Technical passport' },
  other: { ru: 'Документ', en: 'Document' },
};

/** A buyer joins the owners' circle once the deal reaches this stage. */
export const OWNER_FROM_STAGE: DealStage = 'contract';
const OWNER_STAGES: DealStage[] = ['contract', 'paying', 'handover', 'closed'];

export function becomesOwnerAt(stage: DealStage): boolean {
  return OWNER_STAGES.includes(stage);
}

export const todayIso = (d: Date = new Date()): string => d.toISOString().slice(0, 10);

/** An offer is live until the end of its last day; without a date it stays until removed. */
export function isOfferActive(u: Pick<ProjectUpdate, 'kind' | 'validUntil'>, today: string = todayIso()): boolean {
  return u.kind !== 'offer' || !u.validUntil || u.validUntil >= today;
}

export interface FeedViewer {
  /** Bought in this project, owns it, or is an admin. */
  seesOwnersContent: boolean;
  /** Admins also see expired offers so they can clean them up. */
  seesExpired?: boolean;
  today?: string;
}

/** What one viewer sees of a feed, newest first. The same rule runs again in Firestore rules for the audience part. */
export function visibleUpdates(updates: ProjectUpdate[], viewer: FeedViewer): ProjectUpdate[] {
  const today = viewer.today ?? todayIso();
  return updates
    .filter((u) => u.audience === 'public' || viewer.seesOwnersContent)
    .filter((u) => viewer.seesExpired || isOfferActive(u, today))
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
}

export function activeOffers(updates: ProjectUpdate[], viewer: FeedViewer): ProjectUpdate[] {
  return visibleUpdates(updates, viewer).filter((u) => u.kind === 'offer');
}

/** The feed without offers (they have their own block). */
export function feedWithoutOffers(updates: ProjectUpdate[], viewer: FeedViewer): ProjectUpdate[] {
  return visibleUpdates(updates, viewer).filter((u) => u.kind !== 'offer');
}

/** Title and body in the reader's language, falling back to the other one. */
export function localizedPost(u: Pick<ProjectUpdate, 'title' | 'body' | 'titleRu' | 'bodyRu'>, lang: 'ru' | 'en'): { title: string; body?: string } {
  if (lang === 'ru') return { title: u.titleRu || u.title, body: u.bodyRu || u.body };
  return { title: u.title || u.titleRu || '', body: u.body || u.bodyRu };
}

/**
 * Phase stage is the single truth. A post that reports a further stage proposes to move the phase;
 * it never proposes to move it back.
 */
export function phaseStageProposal(
  post: Pick<ProjectUpdate, 'stage' | 'phaseId'>,
  phases: Pick<ProjectPhase, 'id' | 'constructionStage'>[]
): { phaseId: string; stage: ConstructionStage } | null {
  if (!post.stage || !post.phaseId) return null;
  const phase = phases.find((p) => p.id === post.phaseId);
  if (!phase) return null;
  return constructionRank(post.stage) > constructionRank(phase.constructionStage) ? { phaseId: phase.id, stage: post.stage } : null;
}

// --- bodies ---

const cleanId = (raw: string): string => raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
const clamp = (v: string | undefined, max: number): string => (v ?? '').trim().slice(0, max);
const isHttps = (u: string): boolean => /^https:\/\/\S+$/.test(u);

export interface PostInput {
  kind: ProjectPostKind;
  audience: ContentAudience;
  date: string;
  title: string;
  body?: string;
  titleRu?: string;
  bodyRu?: string;
  stage?: ConstructionStage;
  phaseId?: string;
  progressPct?: number;
  photos?: string[];
  attachments?: ContentAttachment[];
  validUntil?: string;
  sourceUrl?: string;
  batchId?: string;
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;

export function buildPostBody(id: string, propertyId: string, ownerId: string, input: PostInput): ProjectUpdate {
  const out: ProjectUpdate = {
    id: cleanId(id),
    propertyId: cleanId(propertyId),
    ownerId: cleanId(ownerId),
    kind: POST_KINDS.includes(input.kind) ? input.kind : 'news',
    audience: input.audience === 'owners' ? 'owners' : 'public',
    date: ISO.test(input.date) ? input.date : todayIso(),
    title: clamp(input.title, 120) || clamp(input.titleRu, 120) || 'Update',
  };
  if (input.body) out.body = clamp(input.body, 2000);
  if (input.titleRu) out.titleRu = clamp(input.titleRu, 120);
  if (input.bodyRu) out.bodyRu = clamp(input.bodyRu, 2000);
  if (input.stage) out.stage = input.stage;
  if (input.phaseId) out.phaseId = cleanId(input.phaseId);
  if (typeof input.progressPct === 'number' && Number.isFinite(input.progressPct)) {
    out.progressPct = Math.min(100, Math.max(0, Math.round(input.progressPct)));
  }
  if (input.photos?.length) out.photos = input.photos.filter(isHttps).slice(0, 12);
  const files = (input.attachments ?? []).filter((a) => isHttps(a.url)).slice(0, 10);
  if (files.length) out.attachments = files.map((a) => ({ name: clamp(a.name, 120) || 'file', url: a.url }));
  if (input.validUntil && ISO.test(input.validUntil) && out.kind === 'offer') out.validUntil = input.validUntil;
  if (input.sourceUrl && isHttps(input.sourceUrl) && input.sourceUrl.length <= 300) out.sourceUrl = input.sourceUrl;
  if (input.batchId) out.batchId = cleanId(input.batchId);
  return out;
}

export function buildDocumentBody(
  id: string,
  propertyId: string,
  ownerId: string,
  input: { title: string; docType: DocumentType; audience: ContentAudience; url: string; unitId?: string; sizeLabel?: string }
): DocumentRecord {
  if (!isHttps(input.url)) throw new Error('Document URL must be https');
  const out: DocumentRecord = {
    id: cleanId(id),
    propertyId: cleanId(propertyId),
    ownerId: cleanId(ownerId),
    title: clamp(input.title, 120) || 'Document',
    docType: DOC_TYPES.includes(input.docType) ? input.docType : 'other',
    audience: input.audience === 'owners' ? 'owners' : 'public',
    url: input.url.slice(0, 1000),
  };
  if (input.unitId) out.unitId = cleanId(input.unitId);
  if (input.sizeLabel) out.sizeLabel = clamp(input.sizeLabel, 20);
  return out;
}

export function buildOwnerBody(uid: string, propertyId: string, dealId: string | undefined, unitId: string | undefined, since: string): ProjectOwner {
  const out: ProjectOwner = { uid: cleanId(uid), propertyId: cleanId(propertyId), since: ISO.test(since) ? since : todayIso() };
  if (dealId) out.dealId = cleanId(dealId);
  if (unitId) out.unitId = cleanId(unitId);
  return out;
}

/** One post to several projects: ids are derived from one batch so they stay traceable. */
export function batchIdFor(now: number = Date.now()): string {
  return `batch_${now}`;
}
