import { OrderStatus } from '@quickpick/shared-types';

export interface MobilePickupSlot {
  id: string;
  label: string;
  etaText: string;
  offsetMinutes: number;
}

export const MOBILE_CATEGORIES = [
  'All',
  'Bakery',
  'Coffee',
  'Grocery',
  'Pharmacy',
  'Produce',
  'Sweets & Snacks',
  'Stationery & Daily Needs',
  'Specialty',
] as const;

export const MOBILE_EXAMPLE_QUERIES = [
  'I want 2 sourdough loaves',
  'I need fresh milk for tomorrow morning.',
  'Find fresh birthday cakes',
  'Find a bakery in Vizianagaram',
] as const;

export const MOBILE_PICKUP_SLOTS: MobilePickupSlot[] = [
  { id: 'asap', label: 'Express Pickup (15–20 mins)', etaText: 'Ready in ~20 mins', offsetMinutes: 20 },
  { id: 'slot-1', label: 'Afternoon Window (12:30 – 1:00 PM)', etaText: 'Today afternoon', offsetMinutes: 60 },
  { id: 'slot-3', label: 'Evening Pickup (5:30 – 6:00 PM)', etaText: 'Today evening', offsetMinutes: 180 },
  { id: 'tomorrow-morning', label: 'Tomorrow Morning (8:30 – 9:00 AM)', etaText: 'Tomorrow AM', offsetMinutes: 720 },
];

export function formatPriceMinor(amountMinor: number, currency = 'INR'): string {
  const major = amountMinor / 100;
  if (currency === 'INR') {
    return Number.isInteger(major) ? `₹${major}` : `₹${major.toFixed(2)}`;
  }
  return `${currency} ${major.toFixed(2)}`;
}

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; tone: 'warning' | 'brand' | 'success' | 'danger' }
> = {
  [OrderStatus.PENDING]: { label: 'Waiting for shop', tone: 'warning' },
  [OrderStatus.CONFIRMED]: { label: 'Accepted', tone: 'brand' },
  [OrderStatus.PREPARING]: { label: 'Preparing', tone: 'brand' },
  [OrderStatus.READY_FOR_PICKUP]: { label: 'Ready for Pickup', tone: 'success' },
  [OrderStatus.PICKED_UP]: { label: 'Picked Up', tone: 'success' },
  [OrderStatus.CANCELLED]: { label: 'Cancelled', tone: 'danger' },
  [OrderStatus.REJECTED]: { label: 'Rejected', tone: 'danger' },
};

const ALLOWED_CUSTOMER_REDIRECT_PREFIXES = [
  '/(customer)',
  '/checkout',
  '/explore',
  '/list',
  '/orders',
  '/shop/',
  '/order/',
];

export function sanitizeCustomerRedirect(rawRedirect?: string | null): string | null {
  if (!rawRedirect) return null;
  const trimmed = rawRedirect.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) {
    return null;
  }
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed) || trimmed.includes('\\')) {
    return null;
  }
  const pathOnly = trimmed.split('?')[0].split('#')[0];
  if (
    ALLOWED_CUSTOMER_REDIRECT_PREFIXES.some(
      (prefix) => pathOnly === prefix || pathOnly.startsWith(prefix),
    )
  ) {
    return trimmed;
  }
  return null;
}
