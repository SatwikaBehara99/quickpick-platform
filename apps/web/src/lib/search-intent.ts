import { ShopCategory } from '@/types/customer';

export interface StructuredSearchIntent {
  rawQuery: string;
  productQuery: string;
  keywords: string[];
  quantity: number | null;
  category: ShopCategory | null;
  locationPreference: string | null;
  pickupPreference: string | null;
  pickupSlotId: string | null;
  maxPriceMinor: number | null;
  openOnly: boolean;
}

export const HERO_EXAMPLE_SEARCHES = [
  'I need 4 mirapakaya bajjis.',
  'Find a birthday cake near me.',
  'I need fresh milk for tomorrow morning.',
  'Find a nearby bakery with vegetable puffs.',
];

const STOP_WORDS = new Set([
  'i',
  'need',
  'want',
  'looking',
  'for',
  'find',
  'me',
  'a',
  'an',
  'the',
  'some',
  'get',
  'order',
  'with',
  'from',
  'near',
  'nearby',
  'around',
  'here',
  'at',
  'in',
  'on',
  'to',
  'by',
  'tomorrow',
  'morning',
  'evening',
  'afternoon',
  'tonight',
  'today',
  'asap',
  'now',
  'open',
  'under',
  'below',
  'less',
  'than',
  'rs',
  'inr',
  'please',
  'quickly',
  'quick',
  'ready',
]);

export function parseNaturalLanguageQuery(rawQuery: string): StructuredSearchIntent {
  const cleaned = rawQuery.trim();
  const normalized = cleaned.toLowerCase();

  let quantity: number | null = null;
  const qtyMatch = normalized.match(/\b(\d{1,3})\s*(?:x|pcs|pieces|nos)?\s+[a-z]/i);
  if (qtyMatch) {
    quantity = Number(qtyMatch[1]);
  } else if (/\bdozen\b/.test(normalized)) {
    quantity = 12;
  }

  let category: ShopCategory | null = null;
  if (
    /(bakery|cake|pastry|croissant|puff|puffs|sourdough|bread|loaf|babka|bun)/.test(
      normalized,
    )
  ) {
    category = 'Bakery';
  } else if (/(coffee|latte|espresso|cold brew|beans|cafe)/.test(normalized)) {
    category = 'Coffee';
  } else if (/(milk|spinach|greens|fruit|juice|produce|vegetable)/.test(normalized)) {
    category = 'Produce';
  } else if (/(bajji|mirapakaya|snack|grocery|pasta|cheese|pantry)/.test(normalized)) {
    category = 'Grocery';
  } else if (/(pharmacy|medicine|first aid|sunscreen|wellness|electrolyte)/.test(normalized)) {
    category = 'Pharmacy';
  } else if (/(flower|bouquet|plant|gift)/.test(normalized)) {
    category = 'Specialty';
  }

  let locationPreference: string | null = null;
  if (/\b(near me|nearby|around me)\b/.test(normalized)) {
    locationPreference = 'Near my location';
  } else {
    const knownPlaces = [
      'indiranagar',
      'koramangala',
      'jayanagar',
      'bandra',
      'lower parel',
      'jubilee hills',
      'bengaluru',
      'mumbai',
      'hyderabad',
      'pune',
      'delhi',
    ];
    const matchedPlace = knownPlaces.find((p) => normalized.includes(p));
    if (matchedPlace) {
      locationPreference = matchedPlace
        .split(' ')
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' ');
    }
  }

  let pickupPreference: string | null = null;
  let pickupSlotId: string | null = null;
  if (/tomorrow\s+morning/.test(normalized)) {
    pickupPreference = 'Tomorrow Morning';
    pickupSlotId = 'tomorrow-morning';
  } else if (/\b(evening|tonight)\b/.test(normalized)) {
    pickupPreference = 'Evening Pickup';
    pickupSlotId = 'slot-3';
  } else if (/\bafternoon\b/.test(normalized)) {
    pickupPreference = 'Afternoon Window';
    pickupSlotId = 'slot-1';
  } else if (/\b(asap|right now|immediately|quick|15\s*min|10\s*min)\b/.test(normalized)) {
    pickupPreference = 'Express (15–20 mins)';
    pickupSlotId = 'asap';
  }

  const priceMatch = normalized.match(/(?:under|below|<|₹|rs\.?)\s*(\d{2,5})/i);
  const maxPriceMinor = priceMatch ? Number(priceMatch[1]) * 100 : null;

  const openOnly = /\b(open now|currently open|open)\b/.test(normalized);

  const tokens = normalized
    .replace(/[₹,.?!]/g, ' ')
    .split(/\s+/)
    .filter((token) => {
      if (!token || token.length < 2) return false;
      if (/^\d+$/.test(token)) return false;
      if (STOP_WORDS.has(token)) return false;
      return true;
    });

  const productTokens = tokens.filter(
    (t) =>
      ![
        'bakery',
        'cafe',
        'shop',
        'store',
        'pharmacy',
        'grocery',
        'indiranagar',
        'koramangala',
        'bandra',
        'bengaluru',
        'mumbai',
        'hyderabad',
        'pune',
        'delhi',
      ].includes(t),
  );

  const productQuery = (productTokens.length > 0 ? productTokens : tokens).join(' ');

  return {
    rawQuery: cleaned,
    productQuery,
    keywords: tokens,
    quantity,
    category,
    locationPreference,
    pickupPreference,
    pickupSlotId,
    maxPriceMinor,
    openOnly,
  };
}
