import { AiParsedIntent, PickupSlot, ShopCategory } from '@/types/customer';

export const SHOP_CATEGORIES: ShopCategory[] = [
  'All',
  'Bakery',
  'Coffee',
  'Grocery',
  'Pharmacy',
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
];

export const AI_SAMPLE_PROMPTS = [
  'Fresh sourdough bread or croissants under ₹250 open now',
  'Quick iced oat latte ready in 15 mins',
  'Organic greens and cold-pressed juice nearby',
  'Everyday pharmacy wellness kit open now',
];

export function formatPriceMinor(priceMinor: number, currency = 'INR'): string {
  const major = priceMinor / 100;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    maximumFractionDigits: major % 1 === 0 ? 0 : 2,
  }).format(major);
}

const STOP_WORDS = new Set([
  'fresh',
  'near',
  'nearby',
  'me',
  'under',
  'below',
  'less',
  'than',
  'open',
  'now',
  'ready',
  'in',
  'mins',
  'minutes',
  'quick',
  'and',
  'or',
  'with',
  'for',
  'the',
  'a',
  'an',
  'rs',
  'inr',
]);

export function parseAiPreviewIntent(rawQuery: string): AiParsedIntent {
  const normalized = rawQuery.toLowerCase().trim();

  let detectedCategory: ShopCategory | null = null;
  if (/(bread|sourdough|croissant|bakery|pastry|loaf|babka)/.test(normalized)) {
    detectedCategory = 'Bakery';
  } else if (/(coffee|latte|espresso|cold brew|beans|cafe)/.test(normalized)) {
    detectedCategory = 'Coffee';
  } else if (/(fruit|spinach|greens|juice|produce|milk|veggie)/.test(normalized)) {
    detectedCategory = 'Produce';
  } else if (/(pharmacy|medicine|first aid|sunscreen|wellness|electrolyte)/.test(normalized)) {
    detectedCategory = 'Pharmacy';
  } else if (/(grocery|pasta|cheese|mozzarella|pantry)/.test(normalized)) {
    detectedCategory = 'Grocery';
  } else if (/(flower|bouquet|plant|gift)/.test(normalized)) {
    detectedCategory = 'Specialty';
  }

  const priceMatch = normalized.match(/(?:under|below|<|₹|rs\.?)\s*(\d{2,5})/i);
  const maxPriceMinor = priceMatch ? Number(priceMatch[1]) * 100 : null;

  const openOnly = /(open now|currently open|open)/.test(normalized);
  const fastPrepOnly = /(15\s*min|10\s*min|fast|quick|asap)/.test(normalized);

  const keywords = normalized
    .replace(/[₹,?!.]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length > 2 && !STOP_WORDS.has(token) && !/^\d+$/.test(token));

  return {
    rawQuery,
    keywords,
    detectedCategory,
    maxPriceMinor,
    openOnly,
    fastPrepOnly,
  };
}
