export type DirectRole = 'buyer' | 'supplier' | 'admin';
export type DirectAction =
  | 'accept'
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
  requestId: string;
  source: 'serviceProviders' | 'catalogOfferings';
  listingId: string;
  quantity: number;
  date: string;
  amountUsd: number;
  notes?: string;
}
export interface DirectOrder {
  quantity: number;
  id: string;
  buyerId: string;
  supplierId: string;
  title: string;
  date: string;
  notes: string;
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
  id: string;
  action: DirectAction;
  messageId?: string;
  reference?: string;
  amountUsd?: number;
  reason?: string;
}
