import { PickupSlot, ShopCategory } from '@/types/customer';

export const SHOP_CATEGORIES: ShopCategory[] = [
  'All',
  'Food & Tiffins',
  'Sweets & Snacks',
  'Bakery',
  'Grocery',
  'Pharmacy',
  'Stationery & Daily Needs',
  'Coffee',
  'Produce',
  'Specialty',
];

export const PICKUP_SLOTS: PickupSlot[] = [
  {
    id: 'asap',
    label: 'Express Pickup',
    windowText: 'Ready in 15–20 mins',
    offsetMinutes: 20,
    badge: 'Fastest',
  },
  {
    id: 'slot-1',
    label: 'Afternoon Window',
    windowText: 'In ~2 hours',
    offsetMinutes: 120,
  },
  {
    id: 'slot-2',
    label: 'Tea-Time Window',
    windowText: 'In ~4 hours',
    offsetMinutes: 240,
  },
  {
    id: 'slot-3',
    label: 'Evening Commute',
    windowText: 'In ~6 hours',
    offsetMinutes: 360,
  },
  {
    id: 'tomorrow-morning',
    label: 'Tomorrow Morning',
    windowText: 'Next morning pickup (8:00 AM)',
    offsetMinutes: 720,
  },
];

export function formatPriceMinor(priceMinor: number, currency = 'INR'): string {
  const major = priceMinor / 100;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    maximumFractionDigits: major % 1 === 0 ? 0 : 2,
  }).format(major);
}
