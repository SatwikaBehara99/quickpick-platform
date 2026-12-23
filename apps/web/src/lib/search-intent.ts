import { ShopCategory } from '@/types/customer';

export interface StructuredSearchIntent {
  rawQuery: string;
  productQuery: string;
  keywords: string[];
  requestedItems: string[];
  quantity: number | null;
  category: ShopCategory | null;
  locationPreference: string | null;
  radiusKm: number | null;
  pickupPreference: string | null;
  pickupSlotId: string | null;
  maxPriceMinor: number | null;
  openOnly: boolean;
}

export const HERO_EXAMPLE_SEARCHES = [
  'I need 4 mirapakaya bajjis.',
  'Find apples within 5 km.',
  'I need fresh milk for tomorrow morning.',
  'Find a bakery near me.',
];

const STOP_WORDS = new Set([
  'i',
  'need',
  'want',
  'looking',
  'for',
  'find',
  'show',
  'me',
  'a',
  'an',
  'the',
  'some',
  'get',
  'order',
  'buy',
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
  'within',
  'inside',
  'up',
  'km',
  'kms',
  'kilometer',
  'kilometers',
  'radius',
  'same',
  'single',
  'one',
  'both',
  'together',
  'and',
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
  'fresh',
  'hot',
  'shop',
  'shops',
  'store',
  'stores',
]);

export function parseNaturalLanguageQuery(rawQuery: string): StructuredSearchIntent {
  const cleaned = rawQuery.trim();
  const normalized = cleaned.toLowerCase();

  const radiusMatch =
    normalized.match(
      /\b(?:within|inside|under|around|up to|radius(?:\s+of)?)\s*(\d{1,2}(?:\.\d+)?)\s*(?:km|kms|kilometer|kilometers)\b/i,
    ) ?? normalized.match(/\b(\d{1,2}(?:\.\d+)?)\s*(?:km|kms|kilometer|kilometers)\b/i);
  let radiusKm: number | null = null;
  if (radiusMatch) {
    const val = Number(radiusMatch[1]);
    if (Number.isFinite(val) && val >= 1 && val <= 50) {
      radiusKm = Math.round(val * 10) / 10;
    }
  } else if (/\b(near me|nearby|around me)\b/.test(normalized)) {
    radiusKm = 5;
  }

  const withoutRadius = normalized.replace(
    /\b(?:within|inside|under|around|up to|radius(?:\s+of)?)\s*\d+(?:\.\d+)?\s*(?:km|kms|kilometers?)\b/gi,
    ' ',
  );

  let quantity: number | null = null;
  const qtyMatch = withoutRadius.match(/\b(\d{1,3})\s*(?:x|pcs|pieces|nos|kg|kgs)?\s+[a-z]/i);
  if (qtyMatch) {
    quantity = Number(qtyMatch[1]);
  } else if (/\bdozen\b/.test(withoutRadius)) {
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
  } else if (/(milk|spinach|greens|fruit|apple|apples|juice|produce|vegetable|vegetables)/.test(normalized)) {
    category = 'Produce';
  } else if (/(bajji|mirapakaya|snack|grocery|eggs?|pasta|cheese|pantry)/.test(normalized)) {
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
      'vizianagaram',
      'fort road',
      'dasannapet',
      'kothapeta',
      'cantonment',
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

  const requestedItems: string[] = [];
  const multiText = withoutRadius
    .replace(/\b(?:from|in|at)\s+(?:the\s+)?(?:same|one|a\s+single)\s+(?:shop|store)\b/gi, ' ')
    .replace(/\b(?:near me|nearby|around me)\b/gi, ' ')
    .replace(/[₹.?!]/g, ' ');
  if (/\b(?:and|&)\b|,/.test(multiText)) {
    for (const part of multiText.split(/\s*(?:\band\b|&|,)\s*/)) {
      const partTokens = part
        .trim()
        .split(/\s+/)
        .filter((t) => t.length >= 2 && !/^\d+$/.test(t) && !STOP_WORDS.has(t));
      const phrase = partTokens.join(' ').trim();
      if (phrase && !requestedItems.includes(phrase)) requestedItems.push(phrase);
    }
  }

  const tokens = withoutRadius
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

  const productQuery =
    requestedItems.length >= 2
      ? requestedItems.join(', ')
      : (productTokens.length > 0 ? productTokens : tokens).join(' ');

  return {
    rawQuery: cleaned,
    productQuery,
    keywords: tokens,
    requestedItems: requestedItems.length >= 2 ? requestedItems : [],
    quantity,
    category,
    locationPreference,
    radiusKm,
    pickupPreference,
    pickupSlotId,
    maxPriceMinor,
    openOnly,
  };
}
