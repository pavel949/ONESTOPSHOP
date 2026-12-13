import type { DeliveryPoint } from './deliveryPoint';
export type DirectRole = 'buyer' | 'supplier' | 'admin';
export type DirectAction =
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
  rental?: boolean;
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
  messageId?: string;
  reference?: string;
  amountUsd?: number;
  reason?: string;
}
