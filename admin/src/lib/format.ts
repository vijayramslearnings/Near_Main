import type { ApprovalStatus, OrderStatus, PaymentStatus, TransactionStatus } from './types';

export type Tone = 'green' | 'red' | 'amber' | 'blue' | 'violet' | 'slate' | 'cyan';

export function formatMoney(value: number | null | undefined): string {
  const amount = Number(value ?? 0);
  return amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function formatNumber(value: number | null | undefined): string {
  return Number(value ?? 0).toLocaleString();
}

function toDate(value?: string | null): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDate(value?: string | null): string {
  const date = toDate(value);
  if (!date) return '—';
  return date.toLocaleString(undefined, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDateShort(value?: string | null): string {
  const date = toDate(value);
  if (!date) return '—';
  return date.toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatRelative(value?: string | null): string {
  const date = toDate(value);
  if (!date) return '—';
  const diffMs = Date.now() - date.getTime();
  const minutes = Math.round(diffMs / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days} d ago`;
  return formatDateShort(value);
}

export function initialsOf(name: string | null | undefined): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

/** Display name of a populated reference, or a readable fallback for raw ids. */
export function refName(ref: unknown, fallback = '—'): string {
  if (!ref) return fallback;
  if (typeof ref === 'string') return /^[a-f0-9]{24}$/i.test(ref) ? fallback : ref;
  if (typeof ref === 'object' && 'name' in ref) {
    const name = (ref as { name?: unknown }).name;
    if (typeof name === 'string' && name) return name;
  }
  return fallback;
}

export function refId(ref: unknown): string {
  if (!ref) return '';
  if (typeof ref === 'string') return ref;
  if (typeof ref === 'object' && '_id' in ref) return String((ref as { _id: unknown })._id ?? '');
  return '';
}

export const ORDER_STATUSES: OrderStatus[] = [
  'placed',
  'accepted',
  'preparing',
  'ready',
  'picked_up',
  'delivered',
  'cancelled',
];

export const STATUS_LABELS: Record<OrderStatus, string> = {
  placed: 'Placed',
  accepted: 'Accepted',
  preparing: 'Preparing',
  ready: 'Ready',
  picked_up: 'Picked up',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

/** Mirrors the order state machine in api/src/services/order.service.ts. */
export const NEXT_STATUSES: Record<OrderStatus, OrderStatus[]> = {
  placed: ['accepted', 'cancelled'],
  accepted: ['preparing', 'cancelled'],
  preparing: ['ready', 'cancelled'],
  ready: ['picked_up', 'cancelled'],
  picked_up: ['delivered'],
  delivered: [],
  cancelled: [],
};

export const ORDER_STATUS_TONES: Record<OrderStatus, Tone> = {
  placed: 'slate',
  accepted: 'blue',
  preparing: 'amber',
  ready: 'violet',
  picked_up: 'cyan',
  delivered: 'green',
  cancelled: 'red',
};

export const APPROVAL_LABELS: Record<ApprovalStatus, string> = {
  pending: 'Pending review',
  approved: 'Approved',
  rejected: 'Rejected',
};

export const APPROVAL_TONES: Record<ApprovalStatus, Tone> = {
  pending: 'amber',
  approved: 'green',
  rejected: 'red',
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  pending: 'Pending',
  paid: 'Paid',
  failed: 'Failed',
  refunded: 'Refunded',
  cancelled: 'Cancelled',
};

export const PAYMENT_STATUS_TONES: Record<PaymentStatus, Tone> = {
  pending: 'amber',
  paid: 'green',
  failed: 'red',
  refunded: 'violet',
  cancelled: 'slate',
};

export const TRANSACTION_STATUS_TONES: Record<TransactionStatus, Tone> = {
  pending: 'amber',
  succeeded: 'green',
  failed: 'red',
  cancelled: 'slate',
};

export const DOC_TYPE_LABELS: Record<string, string> = {
  license: "Driver's licence",
  national_id: 'National ID',
  vehicle_registration: 'Vehicle registration',
  insurance: 'Insurance',
  photo: 'Profile photo',
};

export const DOC_TYPES = ['license', 'national_id', 'vehicle_registration', 'insurance', 'photo'] as const;

export function docLabel(type: string): string {
  return DOC_TYPE_LABELS[type] ?? type;
}

export function paymentMethodLabel(method: string): string {
  return method === 'cod' ? 'Cash on delivery' : method === 'card' ? 'Card' : method;
}
