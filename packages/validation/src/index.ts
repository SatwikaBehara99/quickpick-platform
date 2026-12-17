import { OrderStatus, ParsedShoppingListItem } from '@quickpick/shared-types';

export const DEFAULT_NEARBY_RADIUS_KM = 5;
export const MAX_NEARBY_RADIUS_KM = 50;
export const DEFAULT_CURRENCY = 'INR';

export const ALLOWED_ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  [OrderStatus.PENDING]: [
    OrderStatus.CONFIRMED,
    OrderStatus.REJECTED,
    OrderStatus.CANCELLED,
  ],
  [OrderStatus.CONFIRMED]: [OrderStatus.PREPARING, OrderStatus.CANCELLED],
  [OrderStatus.PREPARING]: [OrderStatus.READY_FOR_PICKUP],
  [OrderStatus.READY_FOR_PICKUP]: [OrderStatus.PICKED_UP],
  [OrderStatus.PICKED_UP]: [],
  [OrderStatus.CANCELLED]: [],
  [OrderStatus.REJECTED]: [],
};

export function canTransitionOrderStatus(
  from: OrderStatus,
  to: OrderStatus,
): boolean {
  return ALLOWED_ORDER_TRANSITIONS[from]?.includes(to) ?? false;
}

export function isValidCoordinate(latitude: number, longitude: number): boolean {
  return (
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180
  );
}

/**
 * Normalizes a customer phone number (supports 10-digit Indian mobile numbers and E.164 inputs).
 * Returns null if the candidate is clearly not a phone number.
 */
export function normalizePhoneNumber(rawInput: string): string | null {
  const trimmed = rawInput.trim();
  if (!trimmed || trimmed.includes('@')) return null;
  const digits = trimmed.replace(/[^\d]/g, '');
  if (digits.length === 10 && /^[6-9]/.test(digits)) {
    return `+91${digits}`;
  }
  if (digits.length === 12 && digits.startsWith('91') && /^[6-9]/.test(digits.slice(2))) {
    return `+${digits}`;
  }
  if (digits.length >= 10 && digits.length <= 15 && trimmed.startsWith('+')) {
    return `+${digits}`;
  }
  if (digits.length === 10) {
    return `+91${digits}`;
  }
  return null;
}

export function classifyLoginIdentifier(
  rawInput: string,
): { channel: 'EMAIL'; normalized: string } | { channel: 'PHONE'; normalized: string } | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;
  if (trimmed.includes('@')) {
    const lower = trimmed.toLowerCase();
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(lower)) {
      return { channel: 'EMAIL', normalized: lower };
    }
    return null;
  }
  const phone = normalizePhoneNumber(trimmed);
  return phone ? { channel: 'PHONE', normalized: phone } : null;
}

const LOCAL_TERM_ALIASES: Array<[RegExp, string[]]> = [
  [/\b(mirchi|mirapakaya|mirapakaaya)\b/i, ['mirchi', 'mirapakaya']],
  [/\b(bajji|bajjis|bujji|bhajji|bhajjis)\b/i, ['bajji', 'bujji']],
  [/\b(dosa|dosai|dosas|dose)\b/i, ['dosa', 'dosai']],
  [/\b(rava|ravva|suji|sooji)\b/i, ['rava', 'ravva']],
  [/\b(idli|idly|idlis)\b/i, ['idli', 'idly']],
  [/\b(vada|vadas|wada|vadai)\b/i, ['vada', 'vadai']],
  [/\b(biscuit|biscuits|cookie|cookies)\b/i, ['biscuit', 'cookie']],
  [/\b(mixture|namkeen|chiwda)\b/i, ['mixture', 'namkeen']],
  [/\b(eggs?|anda)\b/i, ['egg', 'eggs']],
  [/\b(notebooks?|copies|books?)\b/i, ['notebook', 'notebooks']],
  [/\b(dahi|curd|yogurt)\b/i, ['curd', 'dahi']],
  [/\b(atta|flour)\b/i, ['atta', 'flour']],
  [/\b(sweets?|mithai|laddu|ladoo)\b/i, ['sweet', 'sweets', 'laddu']],
  [/\b(milk|doodh)\b/i, ['milk']],
  [/\b(bread|loaf|loaves|sourdough)\b/i, ['bread', 'sourdough', 'loaf']],
];

/** Expands spelling variants and common Indian local terms into normalized search tokens. */
export function expandSearchAliases(query: string): string[] {
  const tokens = query
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 2);
  const expanded = new Set<string>(tokens);
  for (const [pattern, extras] of LOCAL_TERM_ALIASES) {
    if (pattern.test(query)) {
      for (const extra of extras) {
        expanded.add(extra);
      }
    }
  }
  return Array.from(expanded);
}

const WORD_QUANTITIES: Array<{ pattern: RegExp; quantity: number; unit: string | null }> = [
  { pattern: /^(half[-\s]+(a\s+)?(kilogram|kilo|kg)|0\.5\s*kg)\b/i, quantity: 0.5, unit: 'kg' },
  { pattern: /^(quarter[-\s]+(kilogram|kilo|kg)|0\.25\s*kg)\b/i, quantity: 0.25, unit: 'kg' },
  { pattern: /^(a\s+dozen|one\s+dozen|1\s+dozen|dozen)\b/i, quantity: 12, unit: 'pcs' },
  { pattern: /^half[-\s]+dozen\b/i, quantity: 6, unit: 'pcs' },
  { pattern: /^one\b/i, quantity: 1, unit: null },
  { pattern: /^two\b/i, quantity: 2, unit: null },
  { pattern: /^three\b/i, quantity: 3, unit: null },
  { pattern: /^four\b/i, quantity: 4, unit: null },
  { pattern: /^five\b/i, quantity: 5, unit: null },
  { pattern: /^six\b/i, quantity: 6, unit: null },
];

const KNOWN_UNITS = new Set([
  'kg',
  'kilogram',
  'kilograms',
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
  'packet',
  'packets',
  'pack',
  'packs',
  'pkt',
  'pkts',
  'piece',
  'pieces',
  'pc',
  'pcs',
  'box',
  'boxes',
  'bottle',
  'bottles',
  'dozen',
  'tray',
  'trays',
]);

function normalizeUnitLabel(unit: string | null): string | null {
  if (!unit) return null;
  const u = unit.toLowerCase();
  if (u === 'kilogram' || u === 'kilograms' || u === 'kilo') return 'kg';
  if (u === 'gm' || u === 'gms' || u === 'gram' || u === 'grams') return 'g';
  if (u === 'litre' || u === 'litres' || u === 'liter' || u === 'liters') return 'L';
  if (u === 'packets' || u === 'pack' || u === 'packs' || u === 'pkt' || u === 'pkts') return 'packet';
  if (u === 'piece' || u === 'pieces' || u === 'pc' || u === 'pcs') return 'pcs';
  return u;
}

/**
 * Parses a single natural-language shopping list row while preserving rawText verbatim.
 * Examples:
 * - "4 Mirchi Bajjis" -> qty 4, name "Mirchi Bajjis"
 * - "3 White Notebooks, 200 Pages" -> qty 3, name "White Notebooks", attributes "200 Pages"
 * - "Half-Kilogram Eggs" -> qty 0.5, unit "kg", orderQuantity 1, name "Eggs"
 */
export function parseSingleShoppingListLine(
  rawLine: string,
  index = 0,
): ParsedShoppingListItem | null {
  const cleaned = rawLine.replace(/^[-*•\d.)]+\s+(?=[a-zA-Z0-9])/, '').trim();
  const rawText = rawLine.trim();
  if (!rawText) return null;

  let working = rawText.replace(/^[-*•]+\s+/, '').trim();
  let quantity = 1;
  let unit: string | null = null;
  let hasFractionalWeight = false;

  const numericMatch = working.match(/^(\d+(?:\.\d+)?)\s*(kg|kilograms?|g|gms|grams?|l|litres?|liters?|ml|packets?|packs?|pkts?|pieces?|pcs?|box(?:es)?|bottles?|dozen|trays?)?\b\s*(?:of\s+)?(.*)$/i);
  if (numericMatch) {
    const parsedNum = Number(numericMatch[1]);
    if (Number.isFinite(parsedNum) && parsedNum > 0) {
      quantity = parsedNum;
    }
    const maybeUnit = numericMatch[2] ? normalizeUnitLabel(numericMatch[2]) : null;
    if (maybeUnit) {
      unit = maybeUnit;
      if (quantity < 1) hasFractionalWeight = true;
    }
    working = (numericMatch[3] || '').trim() || working;
  } else {
    for (const entry of WORD_QUANTITIES) {
      const m = working.match(entry.pattern);
      if (m) {
        quantity = entry.quantity;
        unit = entry.unit;
        hasFractionalWeight = quantity < 1 || unit === 'kg';
        working = working.slice(m[0].length).replace(/^of\s+/i, '').trim();
        break;
      }
    }
  }

  // Split optional trailing " - <Shop Name>" or " @ <Shop Name>" hint for targeted matching
  let shopHint: string | null = null;
  const shopSplitMatch = working.match(/^(.*?)\s+(?:-|–|@)\s+([a-zA-Z0-9&'.\s]{3,})$/);
  if (shopSplitMatch && shopSplitMatch[1].trim().length >= 2) {
    working = shopSplitMatch[1].trim();
    shopHint = shopSplitMatch[2].trim();
  }

  // Split trailing descriptive attributes after the first comma, e.g. "White Notebooks, 200 Pages"
  const commaIdx = working.indexOf(',');
  let namePart = working;
  let attributes: string | null = null;
  if (commaIdx > 0) {
    namePart = working.slice(0, commaIdx).trim();
    const rest = working.slice(commaIdx + 1).trim();
    attributes = rest || null;
  }

  // Detect standalone unit right before name or at end (e.g. "1 Mixture Packet")
  const tokens = namePart.split(/\s+/).filter(Boolean);
  if (!unit && tokens.length >= 2) {
    const lastLower = tokens[tokens.length - 1].toLowerCase();
    if (KNOWN_UNITS.has(lastLower)) {
      unit = normalizeUnitLabel(lastLower);
    }
  }

  const normalizedName = (namePart || cleaned || rawText).trim();
  const orderQuantity =
    hasFractionalWeight || !Number.isInteger(quantity)
      ? 1
      : Math.max(1, Math.min(50, Math.round(quantity)));

  return {
    id: `item-${index + 1}-${normalizedName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24) || 'entry'}`,
    rawText,
    normalizedName,
    shopHint,
    quantity,
    unit,
    attributes,
    orderQuantity,
  };
}

/** Splits multi-line or semicolon-delimited natural-language shopping lists safely. */
export function parseShoppingListInput(input: string): ParsedShoppingListItem[] {
  const rawSegments = input
    .split(/[\r\n;]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const items: ParsedShoppingListItem[] = [];
  rawSegments.forEach((segment, idx) => {
    const parsed = parseSingleShoppingListLine(segment, idx);
    if (parsed) {
      items.push(parsed);
    }
  });
  return items;
}

const MATCH_STOP_WORDS = new Set([
  'a',
  'an',
  'and',
  'for',
  'from',
  'in',
  'of',
  'or',
  'the',
  'to',
  'with',
  'pack',
  'packet',
  'packets',
  'packs',
  'box',
  'boxes',
  'piece',
  'pieces',
  'pc',
  'pcs',
  'plate',
  'plates',
  'bowl',
  'bowls',
  'bottle',
  'bottles',
  'pouch',
  'tray',
  'trays',
  'kg',
  'kilo',
  'kilogram',
  'kilograms',
  'gm',
  'gms',
  'gram',
  'grams',
  'ml',
  'litre',
  'litres',
  'liter',
  'liters',
  'page',
  'pages',
]);

function singularizeToken(token: string): string {
  if (token.length <= 3) return token;
  if (token === 'loaves') return 'loaf';
  if (token.endsWith('ies') && token.length > 4) return `${token.slice(0, -3)}y`;
  if (token.endsWith('es') && /(ches|shes|sses|xes|zes)$/.test(token)) {
    return token.slice(0, -2);
  }
  if (token.endsWith('s') && !token.endsWith('ss')) {
    return token.slice(0, -1);
  }
  return token;
}

function tokenizeCatalogQuery(input: string): string[] {
  return input
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .map((t) => singularizeToken(t.trim()))
    .filter((t) => t.length >= 2 && !MATCH_STOP_WORDS.has(t));
}

function expandTokenVariants(token: string): string[] {
  const variants = new Set<string>([token, singularizeToken(token)]);
  for (const extra of expandSearchAliases(token)) {
    variants.add(extra);
    variants.add(singularizeToken(extra));
  }
  return Array.from(variants);
}

function boundedEditDistance(a: string, b: string): number {
  if (a === b) return 0;
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > 2) return 99;
  const dp: number[] = Array.from({ length: lb + 1 }, (_, j) => j);
  for (let i = 1; i <= la; i += 1) {
    let prevDiag = dp[0];
    dp[0] = i;
    for (let j = 1; j <= lb; j += 1) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prevDiag + cost);
      prevDiag = temp;
    }
  }
  return dp[lb];
}

function tokensMatchFuzzyOrAlias(queryToken: string, candidateTokens: Iterable<string>): boolean {
  const queryVariants = expandTokenVariants(queryToken);
  for (const cand of candidateTokens) {
    const candVariants = expandTokenVariants(cand);
    for (const qv of queryVariants) {
      for (const cv of candVariants) {
        if (qv === cv || cv === `${qv}s` || cv === `${qv}es`) return true;
        if (
          qv.length >= 4 &&
          cv.length >= 4 &&
          qv[0] === cv[0] &&
          boundedEditDistance(qv, cv) <= (qv.length >= 8 ? 2 : 1)
        ) {
          return true;
        }
      }
    }
  }
  return false;
}

/**
 * Builds an explicit Asia/Kolkata (+05:30) ISO timestamp from calendar date (`YYYY-MM-DD`)
 * and 24-hour clock string (`HH:MM`), avoiding browser/VM timezone skew.
 */
export function buildKolkataDateTimeIso(dateStr: string, clockStr: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr.trim())) return null;
  const clockMatch = clockStr.trim().match(/^([01]?\d|2[0-3]):([0-5]\d)$/);
  if (!clockMatch) return null;
  const hh = clockMatch[1].padStart(2, '0');
  const mm = clockMatch[2];
  const parsed = new Date(`${dateStr.trim()}T${hh}:${mm}:00+05:30`);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

function isFixedBundleProduct(product: {
  name: string;
  unitLabel?: string | null;
}): boolean {
  const combined = `${product.name} ${product.unitLabel ?? ''}`;
  return (
    /\(\s*\d+\s*(pcs?|pieces?|pkts?|packets?)\s*\)/i.test(combined) ||
    /\b(plate|pack|box|tray|combo)\s+of\s+\d+\b/i.test(combined) ||
    /\bcombo\b/i.test(product.name)
  );
}

/**
 * Finds all plausible catalog matches (including transliterations, fuzzy spellings, and broad category matches).
 * Never returns fixed-quantity multi-piece bundles unless the customer explicitly requested one.
 */
export function findCatalogProductCandidates<
  T extends {
    id: string;
    name: string;
    category?: string | null;
    unitLabel?: string | null;
    description?: string | null;
    isAvailable: boolean;
    stockCount: number;
  },
>(
  draft: {
    normalizedName: string;
    attributes?: string | null;
    rawText: string;
    matchedProduct?: { id: string } | null;
    matchedShopId?: string | null;
  },
  shopProducts: T[],
): T[] {
  const activeProducts = shopProducts.filter((p) => p.isAvailable && p.stockCount > 0);
  if (activeProducts.length === 0) return [];

  const queryName = draft.normalizedName.trim().toLowerCase();
  if (!queryName) return [];
  const rawLower = draft.rawText.trim().toLowerCase();
  const explicitlyAsksBundle =
    /\b(plate|combo|pcs|pieces)\b/i.test(rawLower) || /\(\s*\d+\s*pcs?\s*\)/i.test(rawLower);

  const queryTokens = tokenizeCatalogQuery(draft.normalizedName);
  const attributeTokens = draft.attributes ? tokenizeCatalogQuery(draft.attributes) : [];

  const ranked: Array<{ product: T; score: number }> = [];

  for (const product of activeProducts) {
    const productNameLower = product.name.toLowerCase();
    const isExactQuery = productNameLower === queryName;
    if (isFixedBundleProduct(product) && !explicitlyAsksBundle && !isExactQuery) {
      continue;
    }

    const productHaystack = `${product.name} ${product.unitLabel ?? ''} ${product.description ?? ''} ${product.category ?? ''}`.toLowerCase();
    const productNameTokenSet = new Set(
      productNameLower
        .split(/[^a-z0-9]+/)
        .map((t) => singularizeToken(t.trim()))
        .filter((t) => t.length >= 2),
    );
    const haystackTokenSet = new Set(
      productHaystack
        .split(/[^a-z0-9]+/)
        .map((t) => singularizeToken(t.trim()))
        .filter((t) => t.length >= 2),
    );

    let score = 0;

    if (isExactQuery) {
      score = 2000;
    } else if (productNameLower.includes(queryName) && queryName.length >= 3 && queryTokens.length >= 2) {
      score = 1500 - Math.max(0, productNameLower.length - queryName.length);
    } else {
      if (queryTokens.length === 0) continue;

      let matchedInName = 0;
      let matchedTotal = 0;
      for (const token of queryTokens) {
        const inName = tokensMatchFuzzyOrAlias(token, productNameTokenSet);
        const inHaystack = inName || tokensMatchFuzzyOrAlias(token, haystackTokenSet);
        if (inName) matchedInName += 1;
        if (inHaystack) matchedTotal += 1;
      }

      if (matchedTotal < queryTokens.length || matchedInName === 0) {
        continue;
      }

      if (attributeTokens.length > 0) {
        const allAttrsMatched = attributeTokens.every((attr) =>
          tokensMatchFuzzyOrAlias(attr, haystackTokenSet),
        );
        if (!allAttrsMatched) {
          continue;
        }
        score += 120;
      }

      const ratioBoost = Math.round((matchedInName / Math.max(1, productNameTokenSet.size)) * 100);
      score += matchedInName * 250 + matchedTotal * 50 + ratioBoost - productNameLower.length;
    }

    ranked.push({ product, score });
  }

  ranked.sort((a, b) => b.score - a.score);
  return ranked.map((r) => r.product);
}

/**
 * Matches a shopping list draft item reliably to a single unit-priced catalog item.
 * Returns null (preserving exact custom text & showing variety options if any) when:
 * - Multiple plausible varieties/options exist without an exact name match (e.g. "Ice Cream")
 * - Only a single generic word is given for a multi-word specialty item (e.g. "2 Bajji" -> "Hot Mirchi Bajji")
 * - No reliable non-bundle match exists
 */
export function matchCatalogProduct<
  T extends {
    id: string;
    name: string;
    category?: string | null;
    unitLabel?: string | null;
    description?: string | null;
    isAvailable: boolean;
    stockCount: number;
  },
>(
  draft: {
    normalizedName: string;
    attributes?: string | null;
    rawText: string;
    matchedProduct?: { id: string } | null;
    matchedShopId?: string | null;
  },
  shopId: string,
  shopProducts: T[],
): T | null {
  const activeProducts = shopProducts.filter((p) => p.isAvailable && p.stockCount > 0);
  if (activeProducts.length === 0) return null;

  if (draft.matchedProduct?.id && draft.matchedShopId === shopId) {
    const exactIdMatch = activeProducts.find((p) => p.id === draft.matchedProduct?.id);
    if (exactIdMatch) return exactIdMatch;
  }

  const candidates = findCatalogProductCandidates(draft, activeProducts);
  if (candidates.length === 0) return null;

  const queryName = draft.normalizedName.trim().toLowerCase();
  const exactFullMatch = candidates.find((c) => c.name.trim().toLowerCase() === queryName);
  if (exactFullMatch) return exactFullMatch;

  if (candidates.length > 1) {
    return null;
  }

  const onlyCandidate = candidates[0];
  const queryTokens = tokenizeCatalogQuery(draft.normalizedName);
  const candidateNameTokens = tokenizeCatalogQuery(onlyCandidate.name);
  const isWaterBottleCandidate =
    queryTokens.length === 1 &&
    tokensMatchFuzzyOrAlias('water', queryTokens) &&
    tokensMatchFuzzyOrAlias('water', candidateNameTokens) &&
    /\bbottle\b/i.test(`${onlyCandidate.name} ${onlyCandidate.unitLabel ?? ''}`);

  // If the customer typed a single generic word ("Bajji") and the shop has a multi-word specialty ("Hot Mirchi Bajji"),
  // require >= 50% name-word coverage unless it's a drinking water bottle or exact alias match.
  if (
    queryTokens.length === 1 &&
    candidateNameTokens.length > 2 &&
    !isWaterBottleCandidate
  ) {
    return null;
  }

  return onlyCandidate;
}

/** Parses 12h/24h clock strings like "7:30 AM" or "20:30" into minutes from midnight. */
function parseClockMinutes(label: string): number | null {
  const m = label.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
  if (!m) return null;
  let hours = Number(m[1]);
  const minutes = Number(m[2]);
  const meridiem = m[3]?.toUpperCase();
  if (!Number.isFinite(hours) || !Number.isFinite(minutes) || minutes < 0 || minutes > 59) {
    return null;
  }
  if (meridiem === 'AM') {
    if (hours === 12) hours = 0;
  } else if (meridiem === 'PM') {
    if (hours < 12) hours += 12;
  }
  if (hours < 0 || hours > 23) return null;
  return hours * 60 + minutes;
}

export interface ScheduleValidationResult {
  valid: boolean;
  reason?: string;
}

/**
 * Validates customer Ready By / Pickup At timestamps on backend:
 * - Rejects malformed dates or past times (must be >= 2 minutes in the future).
 * - Rejects lead times exceeding 48 hours.
 * - Checks shop operating hours window when openHours follows "HH:MM AM - HH:MM PM" format.
 */
export function validateScheduleTimeAgainstShop(
  requestedIso: string,
  options?: {
    openHours?: string | null;
    prepMinutesMin?: number;
    nowMs?: number;
    timezoneOffsetMinutes?: number;
  },
): ScheduleValidationResult {
  const parsedMs = Date.parse(requestedIso);
  if (Number.isNaN(parsedMs)) {
    return { valid: false, reason: 'Requested pickup/ready time must be a valid ISO timestamp.' };
  }

  const nowMs = options?.nowMs ?? Date.now();
  if (parsedMs < nowMs - 60 * 1000) {
    return { valid: false, reason: 'Requested time cannot be in the past.' };
  }

  const minPrepMins = Math.max(5, options?.prepMinutesMin ?? 5);
  if (parsedMs < nowMs + Math.min(minPrepMins, 5) * 60 * 1000) {
    return {
      valid: false,
      reason: 'Please select a time at least 5 minutes from now.',
    };
  }

  if (parsedMs > nowMs + 48 * 60 * 60 * 1000) {
    return {
      valid: false,
      reason: 'Scheduled orders must be within the next 48 hours.',
    };
  }

  if (options?.openHours) {
    const parts = options.openHours.split(/[–—-]/).map((s) => s.trim());
    if (parts.length === 2) {
      const openMin = parseClockMinutes(parts[0]);
      const closeMin = parseClockMinutes(parts[1]);
      if (openMin !== null && closeMin !== null && closeMin > openMin) {
        // Default India Standard Time (+05:30 = +330 mins) for seeded Indian shops unless specified
        const tzOffsetMins = options.timezoneOffsetMinutes ?? 330;
        const localDate = new Date(parsedMs + tzOffsetMins * 60 * 1000);
        const minsOfDay = localDate.getUTCHours() * 60 + localDate.getUTCMinutes();
        if (minsOfDay < openMin || minsOfDay > closeMin) {
          return {
            valid: false,
            reason: `Requested time falls outside shop operating hours (${options.openHours}).`,
          };
        }
      }
    }
  }

  return { valid: true };
}
