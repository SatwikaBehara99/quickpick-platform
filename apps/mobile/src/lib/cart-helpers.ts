import {
  ProductModerationStatus,
  ProductSummary,
  ShopStatus,
  ShopSummary,
} from '@quickpick/shared-types';

export interface MobileCartItem {
  product: ProductSummary;
  shop: ShopSummary;
  quantity: number;
}

export interface PersistedMobileCartPayload {
  version: 1;
  ownerUserId: string | null;
  shopId: string;
  items: MobileCartItem[];
  pickupSlotId?: string;
  pickupNotes?: string;
  updatedAt: string;
}

export interface ParsedMobileCartResult {
  items: MobileCartItem[];
  ownerUserId: string | null;
  deferredOwnerUserId: string | null;
  pickupSlotId?: string;
  pickupNotes?: string;
  shouldClearStorage: boolean;
}

export interface StartupRevalidationGuard {
  active: boolean;
  bootRevision: number;
  currentRevision: number;
  expectedShopId: string;
  currentShopId: string | null;
  bootAuthEpoch: number;
  currentAuthEpoch: number;
}

export interface CartRevalidationResult {
  items: MobileCartItem[];
  changed: boolean;
  issues: string[];
}

export type AddCartOutcome =
  | { kind: 'added'; items: MobileCartItem[] }
  | { kind: 'unavailable'; reason: string }
  | { kind: 'shop_conflict'; existingShopName: string };

function isValidPersistedProduct(candidate: unknown, expectedShopId: string): candidate is ProductSummary {
  if (!candidate || typeof candidate !== 'object') return false;
  const p = candidate as Record<string, unknown>;
  return (
    typeof p.id === 'string' &&
    p.id.trim().length > 0 &&
    p.shopId === expectedShopId &&
    typeof p.name === 'string' &&
    p.name.trim().length > 0 &&
    typeof p.priceMinor === 'number' &&
    Number.isInteger(p.priceMinor) &&
    p.priceMinor >= 0 &&
    typeof p.stockCount === 'number' &&
    Number.isInteger(p.stockCount) &&
    p.stockCount > 0 &&
    p.isAvailable === true &&
    (p.moderationStatus === undefined || p.moderationStatus === ProductModerationStatus.APPROVED)
  );
}

function isValidPersistedShop(candidate: unknown, expectedShopId: string): candidate is ShopSummary {
  if (!candidate || typeof candidate !== 'object') return false;
  const s = candidate as Record<string, unknown>;
  return (
    s.id === expectedShopId &&
    typeof s.name === 'string' &&
    s.name.trim().length > 0 &&
    (s.status === undefined || s.status === ShopStatus.APPROVED)
  );
}

/**
 * Validates and restores a persisted Customer Mobile cart safely:
 * - Rejects malformed JSON or incompatible schema versions.
 * - Blocks cross-account leakage when ownerUserId differs from expectedUserId.
 * - Enforces single-shop restriction, positive integer stock/price, and approved product status.
 */
export function parsePersistedMobileCart(
  raw: string | null,
  expectedUserId: string | null = null,
  options?: { preserveAuthenticatedOffline?: boolean },
): ParsedMobileCartResult {
  const empty = (
    shouldClearStorage: boolean,
    deferredOwnerUserId: string | null = null,
  ): ParsedMobileCartResult => ({
    items: [],
    ownerUserId: expectedUserId,
    deferredOwnerUserId,
    shouldClearStorage,
  });

  if (!raw || !raw.trim()) {
    return empty(false);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return empty(true);
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return empty(true);
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.version !== 1 || typeof obj.shopId !== 'string' || !obj.shopId.trim()) {
    return empty(true);
  }

  const storedOwner =
    typeof obj.ownerUserId === 'string' && obj.ownerUserId.trim().length > 0
      ? obj.ownerUserId
      : null;

  if (!Array.isArray(obj.items) || obj.items.length === 0) {
    return empty(true);
  }

  const primaryShopId = obj.shopId;
  const validItems: MobileCartItem[] = [];
  const seenProductIds = new Set<string>();

  for (const rawEntry of obj.items) {
    if (!rawEntry || typeof rawEntry !== 'object') continue;
    const entry = rawEntry as Record<string, unknown>;
    if (!isValidPersistedProduct(entry.product, primaryShopId)) continue;
    if (!isValidPersistedShop(entry.shop, primaryShopId)) continue;
    if (
      typeof entry.quantity !== 'number' ||
      !Number.isInteger(entry.quantity) ||
      entry.quantity <= 0
    ) {
      continue;
    }
    if (seenProductIds.has(entry.product.id)) continue;

    seenProductIds.add(entry.product.id);
    const clampedQuantity = Math.min(entry.quantity, entry.product.stockCount);
    validItems.push({
      product: entry.product,
      shop: entry.shop,
      quantity: clampedQuantity,
    });
  }

  if (validItems.length === 0) {
    return empty(true);
  }

  // Never restore an authenticated user's saved cart for a guest or a different account.
  // If JWT verification failed transiently offline, defer without wiping valid stored cart.
  if (storedOwner !== null && storedOwner !== expectedUserId) {
    if (options?.preserveAuthenticatedOffline && expectedUserId === null) {
      return empty(false, storedOwner);
    }
    return empty(true);
  }

  return {
    items: validItems,
    ownerUserId: storedOwner,
    deferredOwnerUserId: null,
    pickupSlotId: typeof obj.pickupSlotId === 'string' ? obj.pickupSlotId : undefined,
    pickupNotes: typeof obj.pickupNotes === 'string' ? obj.pickupNotes.slice(0, 300) : undefined,
    shouldClearStorage: validItems.length !== obj.items.length,
  };
}

/** Ensures background startup revalidation never overwrites newer user mutations or logout state. */
export function shouldApplyStartupRevalidation(guard: StartupRevalidationGuard): boolean {
  if (!guard.active) return false;
  if (guard.bootRevision !== guard.currentRevision) return false;
  if (guard.bootAuthEpoch !== guard.currentAuthEpoch) return false;
  if (!guard.currentShopId || guard.currentShopId !== guard.expectedShopId) return false;
  return true;
}

/**
 * Revalidates locally restored cart items against fresh shop & catalog inventory before checkout.
 * Removes unavailable/unapproved items and clamps quantities exceeding live stockCount.
 */
export function reconcileCartWithLiveShop(
  items: MobileCartItem[],
  liveShop: ShopSummary | null,
): CartRevalidationResult {
  if (items.length === 0) {
    return { items: [], changed: false, issues: [] };
  }

  if (!liveShop || liveShop.status !== ShopStatus.APPROVED) {
    return {
      items: [],
      changed: true,
      issues: ['This shop is no longer approved or available for pickup pre-orders.'],
    };
  }

  if (!liveShop.isOpen) {
    return {
      items: items.map((item) => ({ ...item, shop: liveShop })),
      changed: false,
      issues: [`${liveShop.name} is currently closed for pre-orders.`],
    };
  }

  const liveProducts = new Map<string, ProductSummary>(
    (liveShop.products ?? []).map((p) => [p.id, p]),
  );

  const nextItems: MobileCartItem[] = [];
  const issues: string[] = [];
  let changed = false;

  for (const item of items) {
    const fresh = liveProducts.get(item.product.id);
    if (
      !fresh ||
      !fresh.isAvailable ||
      fresh.moderationStatus !== ProductModerationStatus.APPROVED ||
      fresh.stockCount <= 0
    ) {
      changed = true;
      issues.push(`${item.product.name} is no longer available and was removed from your cart.`);
      continue;
    }

    if (item.quantity > fresh.stockCount) {
      changed = true;
      issues.push(
        `Only ${fresh.stockCount} of ${fresh.name} remain in stock — quantity adjusted.`,
      );
      nextItems.push({ product: fresh, shop: liveShop, quantity: fresh.stockCount });
      continue;
    }

    if (fresh.priceMinor !== item.product.priceMinor) {
      changed = true;
    }

    nextItems.push({ product: fresh, shop: liveShop, quantity: item.quantity });
  }

  return { items: nextItems, changed, issues };
}

/**
 * Pure helper validating availability, positive stock, and single-shop cart rules.
 */
export function applyAddToCart(
  currentItems: MobileCartItem[],
  product: ProductSummary,
  shop: ShopSummary,
): AddCartOutcome {
  if (!shop.isOpen) {
    return {
      kind: 'unavailable',
      reason: `${shop.name} is currently closed for pre-orders.`,
    };
  }
  if (!product.isAvailable || product.stockCount <= 0) {
    return {
      kind: 'unavailable',
      reason: `${product.name} is currently out of stock.`,
    };
  }

  if (currentItems.length > 0 && currentItems[0].shop.id !== shop.id) {
    return {
      kind: 'shop_conflict',
      existingShopName: currentItems[0].shop.name,
    };
  }

  const existing = currentItems.find((item) => item.product.id === product.id);
  if (existing) {
    const nextQty = Math.min(product.stockCount, existing.quantity + 1);
    return {
      kind: 'added',
      items: currentItems.map((item) =>
        item.product.id === product.id ? { ...item, product, quantity: nextQty } : item,
      ),
    };
  }

  return {
    kind: 'added',
    items: [...currentItems, { product, shop, quantity: 1 }],
  };
}

/** Updates cart item quantity clamped strictly to [0, product.stockCount]. */
export function applyUpdateCartQuantity(
  currentItems: MobileCartItem[],
  productId: string,
  delta: number,
): MobileCartItem[] {
  return currentItems
    .map((item) => {
      if (item.product.id !== productId) return item;
      const clamped = Math.min(item.product.stockCount, Math.max(0, item.quantity + delta));
      return { ...item, quantity: clamped };
    })
    .filter((item) => item.quantity > 0);
}

export function computeCartTotals(items: MobileCartItem[]): {
  itemCount: number;
  subtotalMinor: number;
} {
  let itemCount = 0;
  let subtotalMinor = 0;
  for (const item of items) {
    itemCount += item.quantity;
    subtotalMinor += item.product.priceMinor * item.quantity;
  }
  return { itemCount, subtotalMinor };
}
