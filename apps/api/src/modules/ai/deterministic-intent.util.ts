import { SmartSearchIntent } from '@quickpick/shared-types';

export interface CityContextItem {
  id: string;
  name: string;
  neighborhoods: string[];
}

export const ALLOWED_SHOP_CATEGORIES = [
  'Bakery',
  'Coffee',
  'Produce',
  'Grocery',
  'Pharmacy',
  'Specialty',
] as const;

const KNOWN_UNITS = new Set([
  'kg',
  'kgs',
  'g',
  'gm',
  'gms',
  'gram',
  'grams',
  'l',
  'litre',
  'litres',
  'liter',
  'liters',
  'ml',
  'pc',
  'pcs',
  'piece',
  'pieces',
  'dozen',
  'box',
  'boxes',
  'pack',
  'packs',
  'packet',
  'packets',
  'loaf',
  'loaves',
  'cup',
  'cups',
  'bottle',
  'bottles',
  'tub',
  'tubs',
  'slice',
  'slices',
]);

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
  'tomorrow',
  'morning',
  'evening',
  'afternoon',
  'tonight',
  'today',
  'asap',
  'now',
  'open',
  'currently',
  'please',
  'quickly',
  'quick',
  'ready',
  'fresh',
  'hot',
  'good',
  'something',
  'anything',
  'item',
  'items',
  'shop',
  'shops',
  'store',
  'stores',
  'hello',
  'hi',
  'hey',
  'help',
  'recommend',
  'suggest',
  'options',
  'best',
  'available',
]);

const CATEGORY_HINTS: Array<{ category: string; pattern: RegExp }> = [
  {
    category: 'Bakery',
    pattern: /(bakery|cake|cakes|pastry|pastries|croissant|puff|puffs|sourdough|bread|loaf|loaves|babka|bun|brioche)/,
  },
  {
    category: 'Coffee',
    pattern: /(coffee|latte|espresso|cold brew|beans|cafe|cappuccino)/,
  },
  {
    category: 'Produce',
    pattern: /(milk|spinach|greens|fruit|fruits|juice|juices|produce|vegetable|vegetables)/,
  },
  {
    category: 'Grocery',
    pattern: /(grocery|grocers|pantry|pasta|cheese|mozzarella|provisions|sweets|sweet|mirapakaya|bajji|bajjis)/,
  },
  {
    category: 'Pharmacy',
    pattern: /(pharmacy|chemist|medicine|first aid|sunscreen|wellness|electrolyte)/,
  },
  {
    category: 'Specialty',
    pattern: /(flower|flowers|bouquet|bouquets|plant|plants|floral|gift)/,
  },
];

/** Extracts quantity and explicit unit without inventing missing details. */
export function extractQuantityAndUnit(normalizedQuery: string): {
  quantity: number | null;
  unit: string | null;
} {
  const unitMatch = normalizedQuery.match(
    /\b(\d{1,3})\s*(kgs?|gms?|grams?|litres?|liters?|ml|pcs?|pieces?|dozen|boxes?|packs?|packets?|loaves?|loaf|cups?|bottles?|tubs?|slices?)\b/i,
  );
  if (unitMatch) {
    const rawUnit = unitMatch[2].toLowerCase();
    const normalizedUnit =
      rawUnit === 'kgs'
        ? 'kg'
        : rawUnit === 'pc' || rawUnit === 'pcs'
          ? 'pieces'
          : rawUnit;
    return {
      quantity: Number(unitMatch[1]),
      unit: normalizedUnit,
    };
  }

  const plainQtyMatch = normalizedQuery.match(/\b(\d{1,3})\s*(?:x\s*)?[a-z]/i);
  if (plainQtyMatch) {
    return { quantity: Number(plainQtyMatch[1]), unit: null };
  }

  if (/\bdozen\b/.test(normalizedQuery)) {
    return { quantity: 12, unit: 'dozen' };
  }

  return { quantity: null, unit: null };
}

/** Matches an explicit city/neighborhood or detects an unlisted named place cleanly. */
export function resolveCityOrLocation(
  rawQuery: string,
  normalizedQuery: string,
  cities: CityContextItem[],
): {
  cityId: string | null;
  cityName: string | null;
  locationPreference: string | null;
  strippedLocationTokens: Set<string>;
} {
  const strippedLocationTokens = new Set<string>();

  if (/\b(near me|nearby|around me)\b/.test(normalizedQuery)) {
    return {
      cityId: null,
      cityName: null,
      locationPreference: 'Near my location',
      strippedLocationTokens,
    };
  }

  for (const city of cities) {
    const lowerName = city.name.toLowerCase();
    const lowerId = city.id.toLowerCase();
    if (normalizedQuery.includes(lowerName) || normalizedQuery.includes(lowerId)) {
      lowerName.split(/\s+/).forEach((t) => strippedLocationTokens.add(t));
      strippedLocationTokens.add(lowerId);
      return {
        cityId: city.id,
        cityName: city.name,
        locationPreference: city.name,
        strippedLocationTokens,
      };
    }

    for (const hood of city.neighborhoods) {
      const lowerHood = hood.toLowerCase();
      if (normalizedQuery.includes(lowerHood)) {
        lowerHood.split(/\s+/).forEach((t) => strippedLocationTokens.add(t));
        return {
          cityId: city.id,
          cityName: city.name,
          locationPreference: hood,
          strippedLocationTokens,
        };
      }
    }
  }

  // Catch explicit "in <City>" phrases (e.g. "Find a bakery in Vizianagaram")
  const explicitPlaceMatch = rawQuery.match(/\b(?:in|at|around)\s+([A-Za-z][A-Za-z\s]{2,30}?)(?:[.?!]|$)/i);
  if (explicitPlaceMatch) {
    const candidate = explicitPlaceMatch[1].trim();
    const lowerCandidate = candidate.toLowerCase();
    if (!/\b(morning|evening|afternoon|tonight|today|tomorrow)\b/.test(lowerCandidate)) {
      lowerCandidate.split(/\s+/).forEach((t) => strippedLocationTokens.add(t));
      return {
        cityId: null,
        cityName: candidate,
        locationPreference: candidate,
        strippedLocationTokens,
      };
    }
  }

  return {
    cityId: null,
    cityName: null,
    locationPreference: null,
    strippedLocationTokens,
  };
}

/** Deterministic fallback NLP intent parser used cleanly when Gemini is unavailable or rejects/times out. */
export function parseDeterministicIntent(
  rawQuery: string,
  cities: CityContextItem[],
): SmartSearchIntent {
  const cleaned = rawQuery.trim();
  const normalized = cleaned.toLowerCase();

  const { quantity, unit } = extractQuantityAndUnit(normalized);

  let category: string | null = null;
  for (const hint of CATEGORY_HINTS) {
    if (hint.pattern.test(normalized)) {
      category = hint.category;
      break;
    }
  }

  const location = resolveCityOrLocation(cleaned, normalized, cities);

  let pickupPreference: string | null = null;
  let pickupSlotId: string | null = null;
  if (/tomorrow\s+morning/.test(normalized)) {
    pickupPreference = 'Tomorrow Morning';
    pickupSlotId = 'tomorrow-morning';
  } else if (/\btomorrow\b/.test(normalized)) {
    pickupPreference = 'Tomorrow';
    pickupSlotId = 'tomorrow-morning';
  } else if (/\b(evening|tonight)\b/.test(normalized)) {
    pickupPreference = 'Evening Pickup';
    pickupSlotId = 'slot-3';
  } else if (/\bafternoon\b/.test(normalized)) {
    pickupPreference = 'Afternoon Window';
    pickupSlotId = 'slot-1';
  } else if (/\b(asap|right now|immediately|15\s*min|10\s*min)\b/.test(normalized)) {
    pickupPreference = 'Express (15–20 mins)';
    pickupSlotId = 'asap';
  }

  const openOnly = /\b(open now|currently open|open)\b/.test(normalized);

  const tokens = normalized
    .replace(/[₹,.?!]/g, ' ')
    .split(/\s+/)
    .filter((token) => {
      if (!token || token.length < 2) return false;
      if (/^\d+$/.test(token)) return false;
      if (KNOWN_UNITS.has(token)) return false;
      if (STOP_WORDS.has(token)) return false;
      if (location.strippedLocationTokens.has(token)) return false;
      return true;
    });

  const categoryOnlyWords = new Set(['bakery', 'cafe', 'pharmacy', 'grocery', 'produce']);
  const productTokens = tokens.filter((t) => !categoryOnlyWords.has(t));
  const productQuery = productTokens.join(' ');
  const keywords = Array.from(new Set(tokens));

  const isAmbiguous = productQuery.length === 0 && category === null && location.locationPreference === null;
  const needsClarification = isAmbiguous;
  const clarificationPrompt = isAmbiguous
    ? 'Try naming an item or shop category (for example: "sourdough bread", "iced oat latte", or "nearby bakery").'
    : null;

  const confidence = needsClarification ? 0.3 : productQuery ? 0.78 : 0.72;

  return {
    rawQuery: cleaned,
    productQuery,
    keywords,
    quantity,
    unit,
    category,
    cityId: location.cityId,
    cityName: location.cityName,
    locationPreference: location.locationPreference,
    pickupPreference,
    pickupSlotId,
    openOnly,
    confidence,
    needsClarification,
    clarificationPrompt,
  };
}
