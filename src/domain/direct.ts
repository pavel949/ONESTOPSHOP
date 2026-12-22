import {type CommissionPrecision} from './commissionMoney';
import type { DeliveryPoint } from './deliveryPoint';
export type DirectRole = 'buyer' | 'supplier' | 'admin';
export const incidentKinds = {
  yacht: ['weather', 'damage', 'insurance'],
  vehicle: ['damage', 'insurance'],
  home: ['guest', 'damage'],
} as const;
type IncidentKind = (typeof incidentKinds)[keyof typeof incidentKinds][number];
export type InspectionStage = 'pickup' | 'dropoff';
export interface Inspection {
  km: number;
  fuel: number;
  condition: string;
  photoHash: string;
  at: string;
  signedAt?: string;
}
export type DirectAction =
  | 'proposeDeduction'
  | 'acceptDeduction'
  | 'declineDeduction'
  | 'inspect'
  | 'signInspection'
  | 'crew'
  | 'reschedule'
  | 'incident'
  | 'accept'
  | 'agreeDeposit'
  | 'returnDeposit'
  | 'cancel'
  | 'receive'
  | 'complete'
  | 'approve'
  | 'dispute'
  | 'resolve'
  | 'refund'
  | 'claim'
  | 'collect'
  | 'reject'
  | 'remind'
  | 'message';
export interface DirectInput {
  touch?: string;
  requestId: string;
  source: 'serviceProviders' | 'catalogOfferings' | 'stays' | 'properties' | 'charters' | 'mobility';
  durationUnit?: 'days' | 'months';
  unitId?: string;
  guestsCount?: number;
  listingId: string;
  quantity: number;
  date: string;
  amountUsd: number;
  notes?: string;
  deliveryAddress?: string;
  deliveryPoint?: DeliveryPoint;
}
export interface DirectOrder {
  rentalTerms?: ReturnType<typeof import('./residenceTerms').rentalSnapshot> & {quotedThb?:number};
  pickup?: Inspection;
  dropoff?: Inspection;
  crew?: { codes: string[]; version: number; date: string };
  deduction?: { cents: number; reason: string; proposedAt: string; acceptedAt?: string; declinedAt?: string };
  retainedCents?: number;
  retainedRefundReference?: string;
  originalAmountUsd?: number;
  priceAmendment?: string;
  rental?: boolean;
  rentalKind?: keyof typeof incidentKinds;
  incident?: { id: string; kind: IncidentKind; reporter: DirectRole; openedAt: string; proposedDate?: string; proposedUsd?: number };
  holdExpiresAt?: string;
  expiredAt?: string;
  lockIds?: string[];
  endDate?: string;
  durationUnit?: 'days' | 'months';
  unitId?: string;
  guestsCount?: number;
  depositUsd?: number;
  depositAgreedAt?: string;
  depositReceivedAt?: string;
  depositReturnedAt?: string;
  depositReturnReference?: string;
  receivedTotalUsd?: number;
  refundedTotalUsd?: number;
  quantity: number;
  id: string;
  buyerId: string;
  supplierId: string;
  title: string;
  date: string;
  notes: string;
  deliveryAddress?: string;
  deliveryPoint?: DeliveryPoint;
  amountUsd: number;
  commissionPrecision?: CommissionPrecision;
  commissionUsd: number;
  collectedUsd: number;
  createdAt: string;
  status: 'requested' | 'accepted' | 'received' | 'completed' | 'approved' | 'cancelled' | 'refunded';
  dispute?: string;
  dueAt?: string;
  approvedAt?: string;
  receivedAt?: string;
  refundedAt?: string;
  claim?: { amountUsd: number; reference: string };
  payments: { amountUsd: number; reference: string; at: string }[];
  lastReminderAt?: string;
  termDays?: number;
  messages?: { id: string; sender: DirectRole; text: string; at: string }[];
}
export interface DirectCommand {
  depositUsd?: number;
  id: string;
  action: DirectAction;
  stage?: InspectionStage;
  inspection?: { km: number; fuel: number; condition: string; pixels: string };
  photoHash?: string;
  crew?: { codes: string[]; version: number; date: string };
  proposedDate?: string;
  proposedUsd?: number;
  deductionCents?: number;
  incidentKind?: IncidentKind;
  incidentId?: string;
  messageId?: string;
  reference?: string;
  amountUsd?: number;
  reason?: string;
}
